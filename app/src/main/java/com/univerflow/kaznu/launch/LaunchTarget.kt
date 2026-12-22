package com.univerflow.kaznu.launch

import android.content.Context
import android.content.Intent
import com.univerflow.kaznu.MainActivity
import com.univerflow.kaznu.web.AppSection
import com.univerflow.kaznu.web.SitePolicy

/**
 * Where a launcher shortcut, the widget or a notification asks the main screen to go. The Intent carries only one of
 * these names, never an address: the main screen is exported for the launcher, so any app can send it this request,
 * and the worst it can do is open a section the student could open from the drawer. It still waits for the account
 * and the PIN.
 */
enum class LaunchTarget(val section: AppSection?, private val page: String? = null) {
    SCHEDULE(AppSection.SCHEDULE), JOURNAL(AppSection.JOURNAL), MATERIALS(AppSection.MATERIALS), DOWNLOADS(null),

    /** The exam and midterm timetables, opened by their reminders: only the current term's own address counts as shown. */
    EXAMS(null, "/student/myexam/schedule/"), MIDTERMS(null, "/student/mymidterm/schedule/");

    /** The page this request opens; null for a screen of the app (Downloads). */
    val url: String? get() = section?.url ?: page?.let { SitePolicy.ORIGIN + it }

    /** Whether the main screen already shows that page, so nothing is loaded again. */
    fun shows(current: String?): Boolean = when {
        section != null -> SitePolicy.section(current) == section
        page != null -> current?.substringBefore('#')?.substringBefore('?')?.trimEnd('/').equals(SitePolicy.ORIGIN + page.trimEnd('/'), ignoreCase = true)
        else -> false
    }

    /**
     * Brings the running main screen forward (onNewIntent) instead of opening a second one with a second WebView;
     * windows over it (Downloads, a link, a file) close first.
     */
    fun intent(context: Context): Intent = Intent(context, MainActivity::class.java)
        .setAction(ACTION)
        .putExtra(EXTRA, name)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)

    companion object {
        const val ACTION = "com.univerflow.kaznu.action.OPEN"
        const val EXTRA = "target"

        /**
         * A request opened from Recents is no request: the system starts a task again with the Intent that first opened
         * it, so a task the widget or a shortcut started would reopen that section instead of the chosen start page.
         */
        fun parse(action: String?, name: String?, flags: Int = 0): LaunchTarget? =
            if (action != ACTION || name == null || flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) null
            else entries.firstOrNull { it.name == name }

        /** Another app may send extras that fail to unparcel: they read as no request. */
        fun of(intent: Intent?): LaunchTarget? = intent?.let { runCatching { parse(it.action, it.getStringExtra(EXTRA), it.flags) }.getOrNull() }
    }
}
