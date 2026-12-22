package com.univerflow.kaznu.grades

import android.Manifest
import android.app.Notification
import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobScheduler
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.content.pm.ApplicationInfo
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import androidx.core.app.NotificationChannelCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.edit
import com.univerflow.kaznu.R
import com.univerflow.kaznu.data.AppPreferences
import com.univerflow.kaznu.data.GradeStore
import com.univerflow.kaznu.ui.StudentNotification
import com.univerflow.kaznu.domain.GradeChange
import com.univerflow.kaznu.launch.LaunchTarget
import com.univerflow.kaznu.ui.context
import com.univerflow.kaznu.ui.withDeadline
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.Locale

/**
 * Retry policy for a background grade check: retry ONLY a [GradeCheck.Outcome.FAILED] read after 1 minute and 5
 * minutes, then fall back to the normal schedule. Never retries when signed out or disallowed; the looks that follow a
 * successful read are [GradeWindow]'s.
 */
internal object GradeRetry {
    val DELAYS_MS = longArrayOf(60_000L, 5 * 60_000L)
    val MAX_FAILURES = DELAYS_MS.size + 1

    data class Decision(val failures: Int, val retryAfterMs: Long?)

    fun next(previousFailures: Int, outcome: GradeCheck.Outcome, allowed: Boolean): Decision {
        val clamped = previousFailures.coerceIn(0, MAX_FAILURES)
        return when (outcome) {
            GradeCheck.Outcome.FAILED -> {
                if (!allowed) Decision(0, null)
                else {
                    val count = minOf(clamped + 1, MAX_FAILURES)
                    Decision(count, DELAYS_MS.getOrNull(count - 1))
                }
            }
            GradeCheck.Outcome.BASED, GradeCheck.Outcome.UNCHANGED, GradeCheck.Outcome.NOTIFIED, GradeCheck.Outcome.SIGNED_OUT ->
                Decision(0, null)
            GradeCheck.Outcome.SKIPPED ->
                Decision(if (allowed) clamped else 0, null)
        }
    }
}

/**
 * The looks after the student leaves the app (the user's choice of 11 Dec 2026): the first after [FIRST_MS], then one
 * every [EVERY_MS] (JobScheduler gives nothing shorter) until [LENGTH_MS] after leaving. Each look that finds the
 * session alive renews it, so the session lasts for this window and no longer; after it only the 3-hour job is left.
 * Times are SystemClock.elapsedRealtime: a restart of the phone ends the window.
 */
internal object GradeWindow {
    const val FIRST_MS = 10 * 60_000L
    const val EVERY_MS = 15 * 60_000L
    const val LENGTH_MS = 2 * 60 * 60_000L

    /** When the window began, or 0: a start written before a reboot (or without a boot count) is no start. */
    fun start(leftAt: Long, leftBoot: Int, boot: Int) = if (leftBoot != -1 && leftBoot == boot) leftAt else 0L

    /** The delay to the next look after one that ended with [outcome] at [now], or null when no further look is due. */
    fun next(outcome: GradeCheck.Outcome, leftAt: Long, now: Long, allowed: Boolean): Long? {
        if (!allowed || leftAt <= 0 || now < leftAt) return null
        return when (outcome) {
            GradeCheck.Outcome.BASED, GradeCheck.Outcome.UNCHANGED, GradeCheck.Outcome.NOTIFIED, GradeCheck.Outcome.FAILED ->
                EVERY_MS.takeIf { now + it <= leftAt + LENGTH_MS }
            GradeCheck.Outcome.SIGNED_OUT, GradeCheck.Outcome.SKIPPED -> null
        }
    }
}

/**
 * «Следить за оценками в фоне», off until the student turns it on. On: a JobScheduler job looks at the journal about
 * every [PERIOD] with a network, only while the site's session lasts; off, paused or signed out: no job and no saved
 * grades. After a look finds the session over, no further look goes out until the app shows a page again. A failed
 * read retries once after 1 minute and once after 5 minutes, then waits for the normal period. After the student leaves,
 * [GradeWindow] adds its looks; while the main screen is in front, it asks for one every [IN_FRONT_EVERY] ([lookInFront]).
 */
object GradeAlerts {
    const val JOB = 7401
    /** The looks of [GradeWindow] after the app goes to the background, one waiting at a time. */
    const val AFTER_LEAVING = 7403
    /** One-shot retry after a failed background read (1 min, then 5 min). */
    const val RETRY = 7404
    /** Between two looks while the app is open: as often as the Windows app looks. */
    const val IN_FRONT_EVERY = 5 * 60_000L
    private const val DEADLINE = 90_000L
    private const val TAG = "GradeCheck"
    private const val CHANNEL = "grades"
    private const val PERIOD = 3 * 60 * 60_000L
    private const val FLEX = 60 * 60_000L
    private const val STATE = "grade_alerts"
    private const val WAITING = "signed_out"
    private const val FAILURES = "failures"
    private const val LEFT_AT = "left_at"
    private const val LEFT_BOOT = "left_boot"

    /** Settings changes and the sign-out erase run one after another, so an older "off" never lands after a newer "on". */
    val lane: CoroutineDispatcher = Dispatchers.IO.limitedParallelism(1)

    /** The main screen is in front: it reads the journal itself, so a background look is not needed. */
    @Volatile var appVisible = false

    /** Tracking as the settings say ([enabled]: on and not paused): sets the job, or removes it with what it kept. */
    fun sync(context: Context, enabled: Boolean) {
        val app = context.applicationContext
        val scheduler = app.getSystemService(JobScheduler::class.java) ?: return
        if (!enabled) { erase(app); return }
        // Scheduling again would restart the period; a job already waiting is left as it is.
        if (scheduler.getPendingJob(JOB) != null) return
        runCatching {
            scheduler.schedule(JobInfo.Builder(JOB, ComponentName(app, GradeCheckJob::class.java))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPeriodic(PERIOD, FLEX)
                .setPersisted(true)
                .build())
        }
    }

    private fun bootCount(app: Context) = try { Settings.Global.getInt(app.contentResolver, Settings.Global.BOOT_COUNT, -1) } catch (_: Exception) { -1 }

    /** The app went to the background with tracking on: [GradeWindow] starts, replaced by the next leave. */
    fun left(context: Context) {
        val app = context.applicationContext
        // A student the site signed out has nothing to check until a page shows again.
        if (state(app).getBoolean(WAITING, false)) return
        state(app).edit { remove(FAILURES); putLong(LEFT_AT, SystemClock.elapsedRealtime()); putInt(LEFT_BOOT, bootCount(app)) }
        runCatching {
            app.getSystemService(JobScheduler::class.java)?.run {
                cancel(RETRY)
                schedule(look(app, AFTER_LEAVING, GradeWindow.FIRST_MS))
            }
        }
    }

    private fun look(app: Context, id: Int, delay: Long) = JobInfo.Builder(id, ComponentName(app, GradeCheckJob::class.java))
        .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
        .setMinimumLatency(delay)
        .build()

    /**
     * One look while the main screen is in front, asked for every [IN_FRONT_EVERY]: the same read as in the background,
     * with the page in view still winning over it. Nothing is scheduled from here and a failure waits for the next one.
     */
    suspend fun lookInFront(context: Context) {
        val app = context.applicationContext
        val outcome = try {
            withDeadline(DEADLINE) { GradeCheck(app, allowed = { withContext(Dispatchers.IO) { allowedInFront(app) } }).run() }
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            GradeCheck.Outcome.FAILED
        }
        if (app.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0) Log.d(TAG, "in front: $outcome")
    }

    /** The app is in front again: it reads the journal itself. */
    fun returned(context: Context) {
        val app = context.applicationContext
        state(app).edit { remove(FAILURES); remove(LEFT_AT); remove(LEFT_BOOT) }
        runCatching { app.getSystemService(JobScheduler::class.java)?.run { cancel(AFTER_LEAVING); cancel(RETRY) } }
    }

    /**
     * Records a background check's [outcome] and schedules what follows it while tracking is still allowed and
     * [current] still matches the session that started the check: a short [RETRY] for [GradeCheck.Outcome.FAILED],
     * otherwise the next look of [GradeWindow] if the student left recently enough. Must run on [lane].
     */
    internal fun record(context: Context, outcome: GradeCheck.Outcome, current: () -> Boolean = { true }) {
        if (!current()) return
        val app = context.applicationContext
        val prefs = state(app)
        val mayRetry = allowed(app)
        val decision = GradeRetry.next(prefs.getInt(FAILURES, 0), outcome, mayRetry)
        prefs.edit(commit = true) {
            if (decision.failures == 0) remove(FAILURES) else putInt(FAILURES, decision.failures)
        }
        val scheduler = app.getSystemService(JobScheduler::class.java) ?: return
        val delay = decision.retryAfterMs
        if (delay != null) {
            runCatching { scheduler.schedule(look(app, RETRY, delay)) }
            return
        }
        runCatching { scheduler.cancel(RETRY) }
        // The window's start is uptime: after a reboot it says nothing, so the window is over.
        val leftAt = GradeWindow.start(prefs.getLong(LEFT_AT, 0), prefs.getInt(LEFT_BOOT, -1), bootCount(app))
        val next = GradeWindow.next(outcome, leftAt, SystemClock.elapsedRealtime(), mayRetry)
        if (next == null) {
            // The window is over: its start is not kept, so a later 3-hour look (after a restart, say) cannot reopen it.
            if (prefs.contains(LEFT_AT)) prefs.edit(commit = true) { remove(LEFT_AT); remove(LEFT_BOOT) }
            return
        }
        runCatching { scheduler.schedule(look(app, AFTER_LEAVING, next)) }
    }

    /** Off, pause or sign-out: no job, no saved grades, no notification left. */
    fun erase(context: Context) {
        val app = context.applicationContext
        runCatching { app.getSystemService(JobScheduler::class.java)?.run { cancel(JOB); cancel(AFTER_LEAVING); cancel(RETRY) } }
        GradeStore.of(app).erase()
        state(app).edit(commit = true) { clear() }
        withdraw(app)
    }

    fun withdraw(context: Context) = StudentNotification.GRADE.withdraw(context.applicationContext)

    /** May a background look go out now? Reads preferences: off the main thread. */
    fun allowed(context: Context): Boolean = !appVisible && allowedInFront(context)

    /** May the open app look now? As [allowed], with the main screen in front. */
    private fun allowedInFront(context: Context): Boolean =
        !state(context).getBoolean(WAITING, false) && GradeCheck.allowedBy(AppPreferences(context))

    /** The session was over: wait for the app to show a page before looking again. */
    fun signedOut(context: Context) {
        val app = context.applicationContext
        state(app).edit(commit = true) { putBoolean(WAITING, true); remove(FAILURES); remove(LEFT_AT) }
        runCatching { app.getSystemService(JobScheduler::class.java)?.run { cancel(AFTER_LEAVING); cancel(RETRY) } }
    }

    /** A page of the site is on screen, so the session is back. Reads preferences: off the main thread. */
    fun sessionBack(context: Context) {
        val state = state(context)
        if (state.getBoolean(WAITING, false) || state.contains(FAILURES)) {
            state.edit(commit = true) { remove(WAITING); remove(FAILURES) }
        }
    }

    private fun state(context: Context) = context.applicationContext.getSharedPreferences(STATE, Context.MODE_PRIVATE)

    /** Says what is new; with a PIN set, only that there are new grades. */
    fun notify(context: Context, changes: List<GradeChange>) {
        val app = context.applicationContext
        if (changes.isEmpty() || !NotificationManagerCompat.from(app).areNotificationsEnabled()) return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(app, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        StudentNotification.GRADE.post(app) { hidden -> notification(app, changes, hidden) }
    }

    /** [hidden]: a PIN is set, so no course and no grade show. */
    internal fun notification(context: Context, changes: List<GradeChange>, hidden: Boolean): Notification {
        val words = AppPreferences(context).language.context(context)
        NotificationManagerCompat.from(context).createNotificationChannel(
            NotificationChannelCompat.Builder(CHANNEL, NotificationManagerCompat.IMPORTANCE_DEFAULT)
                .setName(words.getString(R.string.channel_grades)).setDescription(words.getString(R.string.channel_grades_description)).build())
        val open = PendingIntent.getActivity(context, 4, LaunchTarget.JOURNAL.intent(context), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val some = words.getString(R.string.grades_appeared)
        val base = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_grades)
            .setColor(ContextCompat.getColor(context, R.color.md_primary))
            .setCategory(NotificationCompat.CATEGORY_STATUS)
            .setContentIntent(open)
            .setAutoCancel(true)
        if (hidden) return base.setContentTitle(some).setVisibility(NotificationCompat.VISIBILITY_PUBLIC).build()
        val lines = changes.map { line(words, it) }
        val public = NotificationCompat.Builder(context, CHANNEL).setSmallIcon(R.drawable.ic_grades).setContentTitle(some).build()
        return base.setContentTitle(words.getString(if (changes.size == 1) R.string.grade_new else R.string.grades_new))
            .setContentText(lines.joinToString("; "))
            .setStyle(NotificationCompat.BigTextStyle().bigText(lines.take(MAX_LINES).joinToString("\n")))
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setPublicVersion(public).build()
    }

    /**
     * "Социология, РК1 — 71", or with the classes behind it "Социология · Семинар 4 — 15, СРО 2 — 10 (РК1: 71)"; at
     * most [MAX_WORKS] classes, then "…".
     */
    internal fun line(words: Context, change: GradeChange): String {
        if (change.works.isEmpty()) return words.getString(R.string.grade_line, change.course, change.label, change.score)
        val named = change.works.take(MAX_WORKS).joinToString(", ") { work ->
            words.getString(R.string.grade_work, work.label.replaceFirstChar { it.titlecase(Locale.ROOT) }, work.value)
        } + if (change.works.size > MAX_WORKS) ", …" else ""
        return words.getString(R.string.grade_line_works, change.course, named, change.label, change.score)
    }

    private const val MAX_LINES = 8
    private const val MAX_WORKS = 3
}
