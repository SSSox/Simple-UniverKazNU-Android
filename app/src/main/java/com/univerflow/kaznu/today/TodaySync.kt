package com.univerflow.kaznu.today

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.univerflow.kaznu.data.ExamStore
import com.univerflow.kaznu.data.TimetableStore
import com.univerflow.kaznu.ui.StudentNotification

/** Keeps the widget and the class reminder in step with the saved week, the settings and the phone's clock. */
object TodaySync {
    /**
     * A new week, a reminder setting or the language changed. Reads a file: off the main thread. Scheduling and
     * [erase] hold one lock, so a schedule that read the week just before a sign-out cannot set its alarm after the
     * sign-out cancelled it: it either runs first (and is cancelled) or after (and finds nothing saved).
     */
    fun changed(context: Context) = synchronized(this) {
        TodayWidget.refresh(context)
        ClassReminders.schedule(context)
        ExamReminders.schedule(context)
    }

    /** New exams, midterms or consultations were saved; after the term's classes the widget shows them. Under the same lock as [erase]. */
    fun examsChanged(context: Context) = synchronized(this) {
        TodayWidget.refresh(context)
        ExamReminders.schedule(context)
    }

    /** Invalidate the launcher's rows as soon as the PIN setting is saved. */
    fun pinChanged(context: Context, enabled: Boolean) {
        if (enabled) StudentNotification.withdrawPrevious(context)
        TodayWidget.refresh(context)
    }

    /** Sign-out: the week, its alarm and its reminder go, and the widget shows that nothing is saved. */
    fun erase(context: Context) = synchronized(this) {
        TimetableStore.erase(context)
        ClassReminders.cancel(context)
        ExamStore.erase(context)
        ExamReminders.cancel(context)
        WidgetDays.clear(context)
        TodayWidget.refresh(context)
    }

    /**
     * A restart drops alarms; a new clock, zone or language changes what the widget says. Manifest-registered for
     * broadcasts Android still delivers that way, and not exported: only the system sends them.
     */
    class TimeEvents : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            if (intent.action in ACTIONS) Background.run(this) { changed(context) }
        }

        private companion object {
            val ACTIONS = setOf(Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED, Intent.ACTION_TIME_CHANGED,
                Intent.ACTION_TIMEZONE_CHANGED, Intent.ACTION_LOCALE_CHANGED)
        }
    }
}
