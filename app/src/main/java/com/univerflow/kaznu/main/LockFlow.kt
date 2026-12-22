package com.univerflow.kaznu.main

import com.univerflow.kaznu.data.CipherKey
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.univerflow.kaznu.AppState
import com.univerflow.kaznu.R
import com.univerflow.kaznu.UniverViewModel
import com.univerflow.kaznu.domain.UnlockResult
import com.univerflow.kaznu.ui.BiometricUi
import com.univerflow.kaznu.ui.AppLockSession
import com.univerflow.kaznu.ui.LockUi
import com.univerflow.kaznu.ui.attempt
import com.univerflow.kaznu.ui.launchCatching
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/**
 * The app lock on the main screen: the unlock screen over the page, the one-time PIN offer, setting,
 * changing and turning off the PIN, biometric enrolment and unlock, and the window's screenshot protection.
 */
class LockFlow(private val activity: AppCompatActivity, private val model: UniverViewModel, private val lockUi: LockUi, private val host: Host) {
    interface Host : ScreenFeedback {
        val sessionChanging: Boolean
        /** A signed-in service (Moodle) is open, or its closed window still shows while it fades: always kept out of screenshots. */
        val serviceOpen: Boolean
        /** The offline screen shows saved grades, classes or exams: kept out of screenshots and recents, like the page under a lock. */
        val savedDataShown: Boolean
        /** Hides the page from view and accessibility while the account is locked, and pauses automation; or shows it again. */
        fun coverPage(covered: Boolean)
        fun dismissDialogs()
        /** "Forgot the PIN": erase the account here; signing in again is the only way back. */
        fun eraseAccount()
    }

    /** Whether the activity is resumed; with a PIN the window is secure whenever it is not. */
    var inForeground = false
    // The PIN offer is made once per run; a rotation with the dialog open does not make it twice.
    private var offerShown = false
    private var biometricPrompting = false
    // The biometric prompt opens by itself once per lock; after that it is the student's choice.
    private var biometricAutoShown = false
    // Set while the unlock screen is up: whether it offers the biometric key.
    private var unlockBiometric: Boolean? = null
    private val autoBiometricTask = Runnable { promptBiometricUnlock() }
    private val offerPinTask = Runnable {
        val state = model.state.value
        if (offerShown || activity.isFinishing || activity.isDestroyed || !state.ready || state.locked || !state.hasCredentials || state.paused ||
            state.lock.enabled || state.lock.offerHandled || model.credentials == null || host.sessionChanging || lockUi.isShowing) return@Runnable
        offerShown = true
        host.track(MaterialAlertDialogBuilder(activity).setIcon(R.drawable.ic_lock)
            .setTitle(host.text(R.string.offer_pin_title)).setMessage(host.text(R.string.offer_pin_message)).setCancelable(false)
            .setPositiveButton(host.text(R.string.offer_pin_set)) { _, _ -> answerPinOffer(); startPinSetup() }
            .setNegativeButton(host.text(R.string.offer_pin_later)) { _, _ -> answerPinOffer() }.show())
    }

    val showing get() = lockUi.isShowing

    fun close() {
        activity.window.decorView.removeCallbacks(autoBiometricTask)
        activity.window.decorView.removeCallbacks(offerPinTask)
    }

    fun restore(saved: Bundle?) { offerShown = saved?.getBoolean(OFFER_SHOWN) ?: false }

    fun save(outState: Bundle) { outState.putBoolean(OFFER_SHOWN, offerShown) }

    /** The window is secure (no screenshots, no recent-apps picture) wherever an account or a PIN could show. */
    fun forceSecure() = WindowSecurity.forced(pinShown = lockUi.isShowing, locked = model.state.value.locked || AppLockSession.locked,
        lockEnabled = model.state.value.lock.enabled, inForeground = inForeground, savedDataShown = host.savedDataShown)

    fun applyWindowSecurity() {
        val state = model.state.value
        val secure = !state.hasCredentials || host.serviceOpen || forceSecure()
        // Every render asks; only a change reaches the window manager (a flag set again still relayouts the window).
        val window = activity.window
        if (secure != (window.attributes.flags and WindowManager.LayoutParams.FLAG_SECURE != 0)) {
            if (secure) window.addFlags(WindowManager.LayoutParams.FLAG_SECURE) else window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
        }
        val screenshots = !state.lock.enabled
        if (Build.VERSION.SDK_INT >= 33 && recentsScreenshots != screenshots) {
            recentsScreenshots = screenshots
            activity.setRecentsScreenshotEnabled(screenshots)
        }
    }

    /** What the recent-apps picture was last set to in this screen; null before the first call. */
    private var recentsScreenshots: Boolean? = null

    fun showUnlockScreen(state: AppState) {
        host.dismissDialogs()
        host.coverPage(true)
        val biometric = state.lock.biometric && BiometricUi.available(activity)
        if (lockUi.isShowing && unlockBiometric == biometric) { applyWindowSecurity(); autoPromptBiometric(); return }
        unlockBiometric = biometric
        lockUi.enter(R.string.lock_unlock_title, R.string.lock_unlock_hint, closeable = false, biometric = biometric, forgot = true,
            verify = { model.unlockWithPin(it) }, onVerified = { it.fill('\u0000') },
            onBiometric = ::promptBiometricUnlock, onForgot = ::confirmForgottenPin, onWiped = { host.message(R.string.lock_wiped) })
        applyWindowSecurity()
        autoPromptBiometric()
    }

    fun releaseUnlockScreen() {
        if (unlockBiometric == null) return
        activity.window.decorView.removeCallbacks(autoBiometricTask)
        unlockBiometric = null
        biometricAutoShown = false
        lockUi.hide(animated = true)
        host.coverPage(false)
        applyWindowSecurity()
    }

    fun autoPromptBiometric() {
        if (unlockBiometric != true || biometricAutoShown || !inForeground || !model.state.value.locked) return
        biometricAutoShown = true
        activity.window.decorView.removeCallbacks(autoBiometricTask)
        activity.window.decorView.post(autoBiometricTask)
    }

    private fun promptBiometricUnlock() {
        if (biometricPrompting || !inForeground || activity.isFinishing || activity.isDestroyed ||
            unlockBiometric != true || !model.state.value.locked) return
        biometricPrompting = true
        activity.lifecycleScope.launch {
            val cipher = try { model.biometricUnlockCipher() }
            catch (cancelled: CancellationException) { biometricPrompting = false; throw cancelled }
            catch (_: Exception) { null }
            if (activity.isFinishing || activity.isDestroyed || !inForeground || !model.state.value.locked) {
                biometricPrompting = false; return@launch
            }
            if (cipher == null) { biometricPrompting = false; host.message(R.string.bio_changed); return@launch }
            BiometricUi.prompt(activity, CipherKey.of(cipher), host.text(R.string.bio_prompt_title), host.text(R.string.bio_prompt_subtitle), host.text(R.string.bio_use_pin),
                onSuccess = { opened ->
                    activity.lifecycleScope.launch {
                        val result = try { model.unlockWithBiometric(CipherKey(opened)) } catch (cancelled: CancellationException) { biometricPrompting = false; throw cancelled }
                        catch (_: Exception) { UnlockResult.Unavailable }
                        biometricPrompting = false
                        if (activity.isFinishing || activity.isDestroyed) return@launch
                        if (result is UnlockResult.BiometricInvalid) host.message(R.string.bio_changed)
                        else if (result !is UnlockResult.Success) host.message(R.string.lock_unavailable)
                    }
                },
                onFailure = { biometricPrompting = false })
        }
    }

    /** "Forgot the PIN": the only way back is to erase the account here and sign in again, which keeps the PIN unguessable. */
    private fun confirmForgottenPin() {
        host.track(MaterialAlertDialogBuilder(activity).setIcon(R.drawable.ic_delete)
            .setTitle(host.text(R.string.lock_forgot_title)).setMessage(host.text(R.string.lock_forgot_message))
            .setNegativeButton(host.text(R.string.cancel), null)
            .setPositiveButton(host.text(R.string.lock_forgot_action)) { _, _ -> host.eraseAccount() }.show())
    }

    /** Offers the PIN once to anyone who has an account and has not answered yet (new sign-ins and existing users alike). */
    fun maybeOfferPin() {
        val early = model.state.value
        if (offerShown || !early.ready || !early.hasCredentials || early.lock.enabled || early.lock.offerHandled) return
        activity.window.decorView.removeCallbacks(offerPinTask)
        activity.window.decorView.postDelayed(offerPinTask, 900)
    }

    private fun answerPinOffer() { activity.launchCatching { model.markLockOfferHandled() } }

    /** New PIN twice, then (when the phone has biometrics) the offer to sign in faster with them. */
    fun startPinSetup() {
        if (model.credentials == null || model.state.value.lock.enabled) return
        lockUi.create(closeable = true, accept = { pin ->
            attempt(false) {
                model.enableLock(pin)
                true
            }
        }, onAccepted = {
            if (!activity.isFinishing && !activity.isDestroyed) {
                host.message(R.string.pin_enabled_msg)
                if (!model.state.value.locked && !host.sessionChanging && !lockUi.isShowing) offerBiometric()
                applyWindowSecurity()
            }
        }, onClose = { applyWindowSecurity() })
        applyWindowSecurity()
    }

    private fun offerBiometric() {
        if (!BiometricUi.available(activity) || model.state.value.lock.biometric) return
        host.track(MaterialAlertDialogBuilder(activity).setIcon(R.drawable.ic_fingerprint)
            .setTitle(host.text(R.string.offer_bio_title)).setMessage(host.text(R.string.offer_bio_message)).setCancelable(false)
            .setPositiveButton(host.text(R.string.offer_bio_enable)) { _, _ -> enrollBiometric {} }
            .setNegativeButton(host.text(R.string.offer_bio_later), null).show())
    }

    /** Asks for the fingerprint or face that will open the PIN-protected key; [done] runs whatever the outcome. */
    fun enrollBiometric(done: () -> Unit) {
        // One enrolment at a time: a second tap would make a new biometric key while the first prompt still uses the old.
        if (biometricEnrolling) { done(); return }
        biometricEnrolling = true
        val finish = { biometricEnrolling = false; done() }
        activity.lifecycleScope.launch {
            val cipher = attempt<com.univerflow.kaznu.domain.BiometricKey?>(null) { model.biometricEnrollCipher() }
                ?: run { host.message(R.string.bio_unavailable); finish(); return@launch }
            if (activity.isFinishing || activity.isDestroyed) { finish(); return@launch }
            BiometricUi.prompt(activity, CipherKey.of(cipher), host.text(R.string.bio_prompt_title), host.text(R.string.bio_prompt_enroll_subtitle), host.text(R.string.cancel),
                onSuccess = { ready ->
                    activity.lifecycleScope.launch {
                        val enrolled = attempt(false) { model.finishBiometric(CipherKey(ready)); true }
                        host.message(if (enrolled) R.string.bio_enabled_msg else R.string.storage_error)
                        finish()
                    }
                },
                onFailure = { finish() })
        }
    }

    private var biometricEnrolling = false

    fun removeBiometric() { activity.launchCatching({ host.message(R.string.storage_error) }) { model.removeBiometric() } }

    /** Current PIN, then a new one twice. Nothing changes until the new PIN is stored. */
    fun changePin() {
        lockUi.enter(R.string.lock_verify_title, null, closeable = true, biometric = false, forgot = false,
            verify = { model.unlockWithPin(it) }, keepOpen = true, onWiped = { host.message(R.string.lock_wiped) },
            onVerified = { old ->
                var outcome: UnlockResult? = null
                lockUi.create(R.string.lock_new_title, closeable = true, accept = { new ->
                    val result = changeWithVerifiedPin(old, new) { current, next -> model.changePin(current, next) }
                    outcome = result
                    result is UnlockResult.Success || result == UnlockResult.Wiped
                }, onAccepted = {
                    if (!activity.isFinishing && !activity.isDestroyed) {
                        when (outcome) {
                            is UnlockResult.Success -> host.message(R.string.pin_changed_msg)
                            UnlockResult.Wiped -> host.message(R.string.lock_wiped)
                            else -> Unit
                        }
                        applyWindowSecurity()
                    }
                }, onClose = { applyWindowSecurity() }, onCleared = { old.fill('\u0000') })
            }, onClose = { applyWindowSecurity() })
        applyWindowSecurity()
    }

    /** Turning the PIN off asks for it first: a borrowed phone cannot simply remove the protection. */
    fun disablePin() {
        lockUi.enter(R.string.security_disable_title, R.string.security_disable_message, closeable = true, biometric = false, forgot = false,
            verify = { model.disableLock(it) }, onWiped = { host.message(R.string.lock_wiped) },
            onVerified = {
                it.fill('\u0000')
                if (!activity.isFinishing && !activity.isDestroyed) {
                    host.message(R.string.pin_disabled_msg)
                    applyWindowSecurity()
                }
            }, onClose = { applyWindowSecurity() })
        applyWindowSecurity()
    }

    private companion object { const val OFFER_SHOWN = "pin_offer_shown" }
}

/**
 * One try of the "new PIN" step with the current PIN [old] checked before it. Every try hands [change] its own copy:
 * closing the screen (which erases [old]) while the check runs cannot blank the digits still to be read, and a try
 * that could not store the new PIN leaves [old] for the next one instead of guessing with erased digits, which would
 * spend attempts toward the wipe. [old] is erased once the change is over: stored, wiped, or the screen's work cancelled.
 */
internal suspend fun changeWithVerifiedPin(old: CharArray, new: CharArray, change: suspend (CharArray, CharArray) -> UnlockResult): UnlockResult {
    val attempt = old.copyOf()
    try {
        val result = change(attempt, new)
        if (result is UnlockResult.Success || result == UnlockResult.Wiped) old.fill('\u0000')
        return result
    } catch (cancelled: CancellationException) {
        old.fill('\u0000')
        throw cancelled
    } finally {
        attempt.fill('\u0000')
    }
}
