package com.univerflow.kaznu

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.univerflow.kaznu.domain.AppLanguage
import com.univerflow.kaznu.domain.AppTheme
import com.univerflow.kaznu.domain.StartPage
import com.univerflow.kaznu.domain.Credentials
import com.univerflow.kaznu.domain.HomeShortcuts
import com.univerflow.kaznu.domain.LockSettings
import com.univerflow.kaznu.domain.NoticeScan
import com.univerflow.kaznu.domain.ReminderSettings
import com.univerflow.kaznu.domain.Notices
import com.univerflow.kaznu.domain.SiteNotice
import com.univerflow.kaznu.domain.ShortcutRequest
import com.univerflow.kaznu.domain.Shortcuts
import com.univerflow.kaznu.domain.SessionRepository
import com.univerflow.kaznu.domain.TextZoom
import com.univerflow.kaznu.domain.UnlockResult
import com.univerflow.kaznu.web.RecoveryBackoff
import com.univerflow.kaznu.web.SessionGuard
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.InternalCoroutinesApi
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.job
import kotlinx.coroutines.withContext
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

data class AppState(val ready: Boolean = false, val language: AppLanguage = AppLanguage.RUSSIAN,
    val hasCredentials: Boolean = false, val paused: Boolean = false, val storageError: Boolean = false,
    val mobileLayout: Boolean = true, val textZoom: Int = TextZoom.DEFAULT, val animations: Boolean = true,
    val shortcuts: HomeShortcuts = HomeShortcuts(), val lock: LockSettings = LockSettings(),
    /** The protected account exists but the PIN (or biometrics) has not opened it in this run: nothing is loaded or shown. */
    val locked: Boolean = false,
    val theme: AppTheme = AppTheme.SYSTEM,
    val startPage: StartPage = StartPage.DEFAULT,
    val notices: List<SiteNotice> = emptyList(),
    val manualLogin: Boolean = false,
    /** Links to other sites open in the system browser, not in the app's link window. */
    val externalLinks: Boolean = false,
    /** «Напоминать о парах» and how long before a class. */
    val reminders: ReminderSettings = ReminderSettings(),
    /** «Следить за оценками в фоне». */
    val gradeAlerts: Boolean = false) {
    val canBrowse: Boolean get() = hasCredentials || manualLogin
}

class UniverViewModel(
    private val repository: SessionRepository,
    private val onPinProtectionChanged: suspend (Boolean) -> Unit = {},
) : ViewModel() {
    private val mutableState = MutableStateFlow(AppState())
    val state = mutableState.asStateFlow()
    var credentials: Credentials? = null
        private set
    // Univer answers the login POST and the AJAX re-authentication after 20-30 s; waiting 60 s keeps a
    // normal slow answer from being reported as a failure.
    val guard = SessionGuard(loginTimeout = 60_000, reauthenticationTimeout = 60_000)
    // Observed live: Univer answers the Moodle entry's login POST after 20–30 s. The service window
    // itself gives up after 90 s, so the submit is not called stalled before 80 s.
    val singleSignOnGuard = SessionGuard(loginTimeout = 80_000, reauthenticationTimeout = 80_000)
    /**
     * The site session must still be wiped after an accepted logout or credential change; the Activity clears it once
     * done. The storage marker also survives process death, before the next screen opens the site.
     */
    var sessionClearPending = false
        private set
    /** Ends with every logout, wipe and account change: a notification read started before it is discarded. */
    var noticeSession = 0
        private set
    /** The stored list still holds a previous account's notifications because clearing it failed. */
    private var noticesClearPending = false
    /** In memory only: the section to reopen after the next automatic sign-in of the main window. */
    val resumeTarget = com.univerflow.kaznu.web.ResumeTarget()
    /** Automatic reloads of a page that failed to load, and recreations of a screen whose renderer was lost. */
    val pageRecovery = RecoveryBackoff()
    val rendererRecovery = RecoveryBackoff(longArrayOf(1_000, 5_000, 30_000, 120_000, 300_000))
    private val changes = Mutex()
    private var languageVersion = 0L
    private var persistedLanguage = AppLanguage.RUSSIAN

    private val initialization = viewModelScope.async {
        try {
            val loaded = repository.load()
            credentials = loaded.credentials
            sessionClearPending = loaded.sessionClearPending
            persistedLanguage = loaded.language
            mutableState.value = AppState(true, loaded.language, loaded.credentials != null || loaded.lock.enabled, loaded.paused,
                loaded.storageError, loaded.mobileLayout, loaded.textZoom, loaded.animations, loaded.shortcuts,
                loaded.lock, locked = loaded.lock.enabled, theme = loaded.theme, notices = loaded.notices, manualLogin = loaded.manualLogin,
                externalLinks = loaded.externalLinks, reminders = loaded.reminders, gradeAlerts = loaded.gradeAlerts, startPage = loaded.startPage)
        } catch (cancelled: CancellationException) { throw cancelled }
        catch (_: Exception) {
            guard.stop()
            mutableState.update { it.copy(ready = true, paused = true, storageError = true) }
        }
    }

    // Activity recreation cancels the waiter, not an accepted settings operation. All work still
    // belongs to the ViewModel and is cancelled when the ViewModel itself is cleared.
    private suspend fun <T> retained(action: suspend () -> T): T =
        viewModelScope.async(start = CoroutineStart.UNDISPATCHED) {
            withContext(Dispatchers.Main.immediate) {
                ensureActive()
                initialization.await()
                action()
            }
        }.await()

    // Like [retained]: an accepted save/logout finishes even when the Activity that asked is recreated.
    private suspend fun <T> sessionChange(done: () -> Unit = {}, action: suspend () -> T): T =
        viewModelScope.async(Dispatchers.Main.immediate, start = CoroutineStart.UNDISPATCHED) {
            try {
                initialization.await()
                changes.withLock { action() }
            } finally { done() }
        }.await()

    /**
     * An unlock check: like [sessionChange], but the asker's cancellation (the pad hidden or entered again) cancels the
     * check too, so a dismissed pad never leaves a guess (PBKDF2) still to start. A PIN change or removal is an accepted
     * settings operation instead and, like a save, outlives its screen ([sessionChange]). A vault call
     * that already ran still answers ([com.univerflow.kaznu.data.committedOn]); its follow-up then runs in [settle].
     */
    @OptIn(InternalCoroutinesApi::class)
    private suspend fun <T> verification(done: () -> Unit = {}, action: suspend () -> T): T {
        val asker = currentCoroutineContext().job
        val work = viewModelScope.async(Dispatchers.Main.immediate + com.univerflow.kaznu.data.VerificationAsker(asker),
            start = CoroutineStart.UNDISPATCHED) {
            try {
                initialization.await()
                changes.withLock {
                    // The asker may be cancelled (the pad hidden) while this waited; then no guess may start.
                    asker.ensureActive()
                    ensureActive()
                    action()
                }
            } finally { done() }
        }
        // Cancelled together with the asker, at once: not only once the asker resumes from await, by which time the
        // vault's dispatcher could already have started the guess.
        val link = asker.invokeOnCompletion(onCancelling = true, invokeImmediately = true) { work.cancel() }
        return try { work.await() } catch (cancelled: CancellationException) { work.cancel(); throw cancelled }
        finally { link.dispose() }
    }

    suspend fun save(login: String, password: String) = sessionChange {
        val next = Credentials(login.trim(), password)
        require(next.login.isNotEmpty() && next.password.isNotEmpty())
        // A locked vault refuses the write: refuse before the session clear is recorded, not after.
        check(!mutableState.value.locked) { "Locked" }
        val previous = credentials
        val changed = previous == null || previous.login != next.login || previous.password != next.password
        if (changed) {
            repository.beginSessionClear()
            sessionClearPending = true
        }
        repository.saveCredentials(next)
        credentials = next
        if (changed) { guard.reset(); singleSignOnGuard.reset() } else { guard.retry(); singleSignOnGuard.retry() }
        mutableState.update { it.copy(hasCredentials = true, paused = false, storageError = false, manualLogin = false) }
        // Another account's notifications are not this one's.
        if (previous?.login != next.login) {
            noticeSession++
            if (mutableState.value.notices.isNotEmpty() || noticesClearPending) clearNotices()
        } else if (noticesClearPending) clearNotices() // a logout whose clear failed: retry it now
    }

    suspend fun setLanguage(language: AppLanguage) = retained {
        val version = ++languageVersion
        mutableState.update { it.copy(language = language) }
        try {
            changes.withLock {
                repository.setLanguage(language)
                persistedLanguage = language
            }
        } catch (cancelled: CancellationException) { throw cancelled }
        catch (failure: Exception) {
            // Only the latest request can roll back, and only to a successfully saved value.
            if (version == languageVersion) mutableState.update { it.copy(language = persistedLanguage) }
            throw failure
        }
    }

    suspend fun pauseAutoLogin() = sessionChange {
        guard.stop()
        singleSignOnGuard.stop()
        repository.setAutoLoginPaused(true)
        mutableState.update { it.copy(paused = true) }
    }

    /** Opens the real site's login without asking the vault for a password. The browser keeps its normal session. */
    suspend fun startManualLogin() = sessionChange {
        check(!state.value.hasCredentials && !state.value.lock.enabled && !sessionClearPending)
        repository.setManualLogin(true)
        guard.stop(); singleSignOnGuard.stop()
        mutableState.update { it.copy(manualLogin = true, paused = false, storageError = false) }
    }

    /** Logout (or removal of the saved account) as one accepted transaction; the caller then wipes the session. */
    suspend fun endSession(delete: Boolean) = sessionChange {
        guard.stop()
        singleSignOnGuard.stop()
        // Removing the account records the session clear in the same write that marks the records for deletion, so a
        // process killed between the two can never keep the saved password while the session is being wiped.
        if (delete) repository.beginAccountErase() else repository.beginSessionClear()
        sessionClearPending = true
        resumeTarget.url = null; resumeTarget.pending = false
        mutableState.update { it.copy(paused = true, manualLogin = false) }
        clearNotices()
        if (delete) {
            // Signed out whatever the files do: the site session is wiped and the password leaves memory all the same.
            val failure = try { repository.deleteCredentials(); null }
            catch (cancelled: CancellationException) { throw cancelled }
            catch (error: Exception) { error }
            credentials = null
            // The PIN protected only this account: it goes with it.
            mutableState.update { it.copy(hasCredentials = false, paused = true, storageError = failure != null, locked = false,
                lock = LockSettings(offerHandled = it.lock.offerHandled, autoLockMs = it.lock.autoLockMs)) }
            failure?.let { throw it }
        }
    }

    suspend fun sessionCleared() = sessionChange {
        repository.finishSessionClear()
        sessionClearPending = false
    }

    suspend fun setMobileLayout(enabled: Boolean) = retained {
        changes.withLock {
            repository.setMobileLayout(enabled)
            mutableState.update { it.copy(mobileLayout = enabled) }
        }
    }

    suspend fun setTextZoom(percent: Int) = retained {
        val value = TextZoom.clamp(percent)
        changes.withLock {
            if (value == mutableState.value.textZoom) return@withLock
            repository.setTextZoom(value)
            mutableState.update { it.copy(textZoom = value) }
        }
    }

    suspend fun setAnimations(enabled: Boolean) = retained {
        changes.withLock {
            repository.setAnimations(enabled)
            mutableState.update { it.copy(animations = enabled) }
        }
    }

    suspend fun setExternalLinks(enabled: Boolean) = retained {
        changes.withLock {
            repository.setExternalLinks(enabled)
            mutableState.update { it.copy(externalLinks = enabled) }
        }
    }

    suspend fun setStartPage(page: StartPage) = retained {
        changes.withLock {
            repository.setStartPage(page)
            mutableState.update { it.copy(startPage = page) }
        }
    }

    suspend fun setReminders(settings: ReminderSettings) = retained {
        changes.withLock {
            repository.setReminders(settings)
            mutableState.update { it.copy(reminders = settings) }
        }
    }

    suspend fun setGradeAlerts(enabled: Boolean) = retained {
        changes.withLock {
            repository.setGradeAlerts(enabled)
            mutableState.update { it.copy(gradeAlerts = enabled) }
        }
    }

    /** Stores the theme; the screen applies it (recreating itself) only after it is saved. */
    suspend fun setTheme(theme: AppTheme) = retained {
        changes.withLock {
            repository.setTheme(theme)
            mutableState.update { it.copy(theme = theme) }
        }
    }

    /** Applies a validated pin or tile-order request; false when it is rejected (malformed or over the limit). */
    suspend fun updateShortcuts(request: ShortcutRequest): Boolean = retained {
        changes.withLock {
            val next = Shortcuts.apply(mutableState.value.shortcuts, request) ?: return@withLock false
            if (next != mutableState.value.shortcuts) {
                repository.setShortcuts(next)
                mutableState.update { it.copy(shortcuts = next) }
            }
            true
        }
    }

    /**
     * Applies a page read and returns the notifications that became unread. Ignored while signed out, paused or locked,
     * and when [session] has ended: a read from a previous session or account must not refill the list.
     */
    suspend fun applyNoticeScan(scan: NoticeScan, session: Int = noticeSession): List<SiteNotice> = retained {
        changes.withLock {
            val state = mutableState.value
            if (session != noticeSession || !state.canBrowse || state.paused || state.locked) return@withLock emptyList()
            val next = Notices.merge(state.notices, scan, System.currentTimeMillis())
            if (next == state.notices && !noticesClearPending) return@withLock emptyList()
            repository.setNotices(next)
            noticesClearPending = false
            mutableState.update { it.copy(notices = next) }
            Notices.newlyUnread(state.notices, next)
        }
    }

    suspend fun markNoticeRead(key: String) = updateNotices { Notices.markRead(it, key) }

    suspend fun markAllNoticesRead() = updateNotices(Notices::markAllRead)

    private suspend fun updateNotices(change: (List<SiteNotice>) -> List<SiteNotice>) = retained {
        changes.withLock {
            val next = change(mutableState.value.notices)
            if (next != mutableState.value.notices || noticesClearPending) {
                repository.setNotices(next)
                noticesClearPending = false
                mutableState.update { it.copy(notices = next) }
            }
        }
    }

    /**
     * Inside a session change (the lock is held): ends the [noticeSession] and empties the list. A failed write must
     * not fail the logout or account change, so it leaves an empty list on screen and is retried on the next write.
     */
    private suspend fun clearNotices() {
        noticeSession++
        mutableState.update { it.copy(notices = emptyList()) }
        noticesClearPending = try { repository.setNotices(emptyList()); false }
        catch (cancelled: CancellationException) { noticesClearPending = true; throw cancelled }
        catch (_: Exception) { true }
    }

    /**
     * Loading the site again. A student who signed out stays signed out through Retry, Refresh and a restored page:
     * only their own "Sign in" ([signIn]) ends that pause. A stop is lifted so sign-in can try again after a failure,
     * but the attempt limits keep counting (SessionGuard.retry): a wrong saved password is not resent on every press.
     */
    suspend fun retrySignIn(signIn: Boolean) { if (signIn || !state.value.paused) resumeAutoLogin() }

    suspend fun resumeAutoLogin() = sessionChange {
        repository.setAutoLoginPaused(false)
        guard.retry()
        singleSignOnGuard.retry()
        pageRecovery.reset(); rendererRecovery.reset()
        mutableState.update { it.copy(paused = false) }
    }

    // App lock: with it enabled, [credentials] stays null until a PIN or biometrics opens it, and again after each lock.

    private suspend fun wiped() {
        clearNotices()
        guard.stop()
        singleSignOnGuard.stop()
        sessionClearPending = true
        resumeTarget.url = null; resumeTarget.pending = false
        credentials = null
        mutableState.update { it.copy(hasCredentials = false, paused = true, storageError = false, locked = false,
            lock = LockSettings(offerHandled = it.lock.offerHandled, autoLockMs = it.lock.autoLockMs)) }
    }

    private suspend fun handle(result: UnlockResult): UnlockResult {
        when (result) {
            is UnlockResult.Success -> {
                credentials = result.credentials
                mutableState.update { it.copy(locked = false) }
            }
            UnlockResult.Wiped -> wiped()
            UnlockResult.BiometricInvalid -> mutableState.update { it.copy(lock = it.lock.copy(biometric = false)) }
            else -> Unit
        }
        return result
    }

    /** How the private copies are taken; a test sees them through this. */
    internal var copyDigits: (CharArray) -> CharArray = { it.copyOf() }

    /**
     * The vault reads private copies of the entered digits, taken before anything suspends and erased once the change
     * is over. The change runs in viewModelScope and outlives a recreated screen (rotation, theme or language change),
     * which erases its own arrays when its work is cancelled: reading those, a check would guess, or store, blank digits.
     */
    private suspend fun <T> withDigits(
        first: CharArray, second: CharArray?, cancellable: Boolean = false,
        action: suspend (CharArray, CharArray?) -> T,
    ): T {
        val one = copyDigits(first)
        val two = second?.let(copyDigits)
        // Erased by the work itself, whether it reached the vault or was cancelled while waiting for start-up or the lock.
        val wipe = { one.fill('\u0000'); two?.fill('\u0000'); Unit }
        val change: suspend () -> T = { action(one, two) }
        return if (cancellable) verification(wipe, change) else sessionChange(wipe, change)
    }

    /**
     * What follows a finished vault call: once the repository has answered (opened, wiped, changed), memory and state
     * must follow it even if the work is cancelled now. The vault call itself (PBKDF2) stays cancellable.
     */
    private suspend fun <T> settle(block: suspend () -> T): T = withContext(NonCancellable) { block() }

    suspend fun unlockWithPin(pin: CharArray): UnlockResult = withDigits(pin, null, cancellable = true) { digits, _ ->
        val result = repository.unlockWithPin(digits)
        settle { handle(result) }
    }

    suspend fun unlockWithBiometric(key: com.univerflow.kaznu.domain.BiometricKey): UnlockResult = verification {
        val result = repository.unlockWithBiometric(key)
        settle { handle(result) }
    }

    /** The cipher for the biometric prompt, or null when biometrics cannot unlock (not enabled, or the phone's biometrics changed). */
    suspend fun biometricUnlockCipher(): com.univerflow.kaznu.domain.BiometricKey? = sessionChange {
        val cipher = repository.biometricUnlockCipher()
        if (cipher == null && mutableState.value.lock.biometric) mutableState.update { it.copy(lock = it.lock.copy(biometric = false)) }
        cipher
    }

    /**
     * Locks the app: the password leaves memory. The locked state is published before the vault write, so an "open"
     * snapshot cannot paint the signed-in site while the key is erased.
     */
    suspend fun lockNow() = sessionChange {
        if (!mutableState.value.lock.enabled || mutableState.value.locked) return@sessionChange
        credentials = null
        mutableState.update { it.copy(locked = true) }
        repository.lockNow()
    }

    /** Protects the saved account with [pin]; the account must be unlocked (entered or opened) at this moment. */
    suspend fun enableLock(pin: CharArray) = withDigits(pin, null) { digits, _ ->
        val current = credentials ?: error("No account to protect")
        repository.enableLock(current, digits)
        mutableState.update { it.copy(lock = it.lock.copy(enabled = true, offerHandled = true), locked = false) }
        pinProtectionChanged(true)
    }

    /** The PIN is already saved: a failure to tidy the widget or notifications must not report the PIN change as failed. */
    private suspend fun pinProtectionChanged(enabled: Boolean) {
        try { onPinProtectionChanged(enabled) } catch (cancelled: CancellationException) { throw cancelled } catch (_: Exception) { }
    }

    suspend fun changePin(oldPin: CharArray, newPin: CharArray): UnlockResult =
        withDigits(oldPin, newPin) { old, new ->
            val result = repository.changePin(old, new!!)
            settle { handle(result) }
        }

    suspend fun disableLock(pin: CharArray): UnlockResult = withDigits(pin, null) { digits, _ ->
        val disabled = repository.disableLock(digits)
        settle {
            val result = handle(disabled)
            if (result is UnlockResult.Success) {
                mutableState.update { it.copy(lock = it.lock.copy(enabled = false, biometric = false)) }
                pinProtectionChanged(false)
            }
            result
        }
    }

    suspend fun biometricEnrollCipher() = sessionChange { repository.biometricEnrollCipher() }
    suspend fun finishBiometric(key: com.univerflow.kaznu.domain.BiometricKey) = sessionChange {
        repository.finishBiometric(key)
        mutableState.update { it.copy(lock = it.lock.copy(biometric = true)) }
    }
    suspend fun removeBiometric() = sessionChange {
        repository.removeBiometric()
        mutableState.update { it.copy(lock = it.lock.copy(biometric = false)) }
    }

    suspend fun setAutoLockMs(milliseconds: Long) = retained {
        changes.withLock {
            repository.setAutoLockMs(milliseconds)
            mutableState.update { it.copy(lock = it.lock.copy(autoLockMs = com.univerflow.kaznu.domain.AutoLock.normalize(milliseconds))) }
        }
    }

    /** The "protect sign-in with a PIN" offer was answered; it is not made again. */
    suspend fun markLockOfferHandled() = retained {
        changes.withLock {
            repository.markLockOfferHandled()
            mutableState.update { it.copy(lock = it.lock.copy(offerHandled = true)) }
        }
    }
}
