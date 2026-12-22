package com.univerflow.kaznu.today

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.AlarmManagerCompat
import androidx.core.app.NotificationChannelCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.edit
import com.univerflow.kaznu.R
import com.univerflow.kaznu.data.AppPreferences
import com.univerflow.kaznu.data.ExamStore
import com.univerflow.kaznu.ui.StudentNotification
import com.univerflow.kaznu.domain.ExamItem
import com.univerflow.kaznu.domain.ExamKind
import com.univerflow.kaznu.domain.ExamReminder
import com.univerflow.kaznu.domain.Timetable
import com.univerflow.kaznu.launch.LaunchTarget
import com.univerflow.kaznu.ui.context
import java.util.TimeZone

/**
 * Reminders for the exams and midterms of the saved lists, under the same switch and lead time as [ClassReminders]:
 * one at 19:00 the evening before and one lead minutes before the start. Same mechanics too: one alarm at a time
 * (exact where Android allows, otherwise the ten minutes before), the last reminder shown is remembered so an early
 * alarm does not bring it up twice, and a PIN reduces the text to the time. It has its own channel, so the student can
 * silence exams without silencing classes, and the evening notice is not cut short by the exam starting.
 * [TodaySync] sets the alarm again after a restart.
 */
object ExamReminders {
    private const val CHANNEL = "exams"
    private const val EXTRA_AT = "at"
    private const val MINUTE = 60_000L
    private const val WINDOW = 10 * MINUTE
    private const val STATE = "exam_reminders"
    private const val SHOWN = "shown"

    /** Sets (or removes) the alarm for the next reminder. Reads a file: off the main thread. */
    fun schedule(context: Context) {
        val app = context.applicationContext
        val alarms = app.getSystemService(AlarmManager::class.java) ?: return
        val settings = AppPreferences(app).reminders
        val shown = ReminderMark.shown(state(app), SHOWN, TimeZone.getDefault())
        val next = if (settings.enabled) ExamStore.read(app)?.next(System.currentTimeMillis() + MINUTE / 2, TimeZone.getDefault(), settings.lead * MINUTE, shown) else null
        if (!settings.enabled) StudentNotification.EXAM.withdraw(app)
        if (next == null) { alarms.cancel(alarm(app, 0)); return }
        val intent = alarm(app, next.at)
        runCatching {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms())
                AlarmManagerCompat.setExactAndAllowWhileIdle(alarms, AlarmManager.RTC_WAKEUP, next.at, intent)
            else alarms.setWindow(AlarmManager.RTC_WAKEUP, next.at - WINDOW, WINDOW, intent)
        }
    }

    /** Sign-out: no alarm, no reminder left on screen and nothing remembered. */
    fun cancel(context: Context) {
        val app = context.applicationContext
        app.getSystemService(AlarmManager::class.java)?.cancel(alarm(app, 0))
        StudentNotification.EXAM.withdraw(app)
        state(app).edit(commit = true) { clear() }
    }

    private fun state(context: Context) = context.getSharedPreferences(STATE, Context.MODE_PRIVATE)

    /** The reminder due at [at] is still in the saved lists and reminders are on: says so, then sets the next one. */
    internal fun remind(context: Context, at: Long) {
        val app = context.applicationContext
        val settings = AppPreferences(app).reminders
        val now = System.currentTimeMillis()
        val zone = TimeZone.getDefault()
        val shown = ReminderMark.shown(state(app), SHOWN, TimeZone.getDefault())
        val due = if (settings.enabled && at > shown) ExamStore.read(app)?.due(at, now, zone, settings.lead * MINUTE).orEmpty() else emptyList()
        if (due.isNotEmpty()) ReminderMark.keep(state(app), SHOWN, at, TimeZone.getDefault())
        if (due.isNotEmpty() && allowed(app)) {
            // The permission can be taken away between the check and the call.
            StudentNotification.EXAM.post(app) { hidden -> notification(app, due, now, hidden) }
        }
        schedule(app)
    }

    private fun allowed(context: Context) = NotificationManagerCompat.from(context).areNotificationsEnabled() &&
        (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)

    /**
     * [reminders]: all due at one moment, soonest first; the first gives the title, every one gets a line.
     * [hidden]: a PIN is set, so only the kind of event and the times show.
     */
    /** A tap opens the timetable the reminder is about (the first one's, when both kinds are due at once), not the classes. */
    internal fun target(reminders: List<ExamReminder>): LaunchTarget =
        if (reminders.first().item.kind == ExamKind.EXAM) LaunchTarget.EXAMS else LaunchTarget.MIDTERMS

    internal fun notification(context: Context, reminders: List<ExamReminder>, now: Long, hidden: Boolean): Notification {
        val reminder = reminders.first()
        val words = AppPreferences(context).language.context(context)
        NotificationManagerCompat.from(context).createNotificationChannel(
            NotificationChannelCompat.Builder(CHANNEL, NotificationManagerCompat.IMPORTANCE_DEFAULT)
                .setName(words.getString(R.string.channel_exams)).setDescription(words.getString(R.string.channel_exams_description)).build())
        val zone = TimeZone.getDefault()
        val item = reminder.item
        val start = reminders.maxOf { it.item.startAt(zone) }
        fun kindOf(of: ExamItem) = words.getString(if (of.kind == ExamKind.EXAM) R.string.exam_kind_exam else R.string.exam_kind_midterm)
        fun startsOf(of: ExamItem) = words.getString(R.string.reminder_starts, Timetable.clock(of.minute))
        fun details(of: ExamItem) = listOfNotNull(of.place.takeIf { it.isNotEmpty() }?.let { words.getString(R.string.widget_room, it) }, startsOf(of)).joinToString(" · ")
        // Each reminder speaks for itself: an evening-before one and a lead one can fall on the same moment.
        fun soonOf(of: ExamReminder) = words.getString(if (of.evening) R.string.exam_tomorrow else R.string.exam_soon, kindOf(of.item))
        fun titleOf(of: ExamReminder): String {
            val minutes = ((of.item.startAt(zone) - now + MINUTE - 1) / MINUTE).toInt().coerceAtLeast(1)
            return if (of.evening) words.getString(R.string.exam_tomorrow_title, kindOf(of.item), of.item.subject)
                else words.getString(R.string.exam_title, minutes, kindOf(of.item), of.item.subject)
        }
        val soon = soonOf(reminder)
        val starts = startsOf(item)
        val title = titleOf(reminder)
        val hiddenLines = reminders.map { "${soonOf(it)} · ${startsOf(it.item)}" }.distinct()
        val lines = reminders.map { "${titleOf(it)} · ${details(it.item)}" }
        val open = PendingIntent.getActivity(context, 7, target(reminders).intent(context), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val base = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_calendar)
            .setColor(ContextCompat.getColor(context, R.color.md_primary))
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setContentIntent(open)
            .setAutoCancel(true)
            .setOnlyAlertOnce(true)
            .setTimeoutAfter((start - now + 2 * 60 * MINUTE).coerceAtLeast(MINUTE))
        // Several at once: every one gets a line (with a PIN only its kind and time), so none of them goes unsaid.
        val several = reminders.size > 1
        val publicText = if (several) hiddenLines.drop(1).joinToString(" · ").let { if (it.isEmpty()) starts else "$starts · $it" } else starts
        val publicStyle = if (several) NotificationCompat.InboxStyle().also { style -> hiddenLines.forEach(style::addLine) } else null
        val public = NotificationCompat.Builder(context, CHANNEL).setSmallIcon(R.drawable.ic_calendar).setContentTitle(soon)
            .setContentText(publicText).setStyle(publicStyle).build()
        if (hidden) return base.setContentTitle(soon).setContentText(publicText).setStyle(publicStyle)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC).build()
        base.setContentTitle(title).setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setPublicVersion(public)
        if (several) {
            val inbox = NotificationCompat.InboxStyle()
            lines.forEach(inbox::addLine)
            base.setContentText(lines.drop(1).joinToString(" · ")).setStyle(inbox).setNumber(reminders.size)
        } else base.setContentText(details(item))
        return base.build()
    }

    private fun alarm(context: Context, at: Long) = PendingIntent.getBroadcast(context, 6,
        Intent(context, ReminderReceiver::class.java).putExtra(EXTRA_AT, at), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

    /** The alarm itself: explicit, not exported. */
    class ReminderReceiver : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            val at = intent.getLongExtra(EXTRA_AT, 0)
            Background.run(this) { remind(context, at) }
        }
    }
}
