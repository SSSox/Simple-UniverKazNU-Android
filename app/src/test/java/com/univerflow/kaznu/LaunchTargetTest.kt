package com.univerflow.kaznu

import com.univerflow.kaznu.domain.ExamItem
import com.univerflow.kaznu.domain.ExamKind
import com.univerflow.kaznu.domain.ExamReminder
import com.univerflow.kaznu.launch.LaunchTarget
import com.univerflow.kaznu.today.ExamReminders
import com.univerflow.kaznu.web.AppSection
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class LaunchTargetTest {
    @Test fun onlyTheAppsOwnRequestWithAKnownNameOpensASection() {
        assertEquals(LaunchTarget.SCHEDULE, LaunchTarget.parse(LaunchTarget.ACTION, "SCHEDULE"))
        assertEquals(AppSection.JOURNAL, LaunchTarget.parse(LaunchTarget.ACTION, "JOURNAL")!!.section)
        assertNull("Downloads is a screen of the app, not a page", LaunchTarget.parse(LaunchTarget.ACTION, "DOWNLOADS")!!.section)
        // The launcher's own start, another action, a missing or unknown name: the usual start page.
        assertNull(LaunchTarget.parse("android.intent.action.MAIN", "SCHEDULE"))
        assertNull(LaunchTarget.parse(LaunchTarget.ACTION, null))
        assertNull(LaunchTarget.parse(LaunchTarget.ACTION, "schedule"))
        assertNull(LaunchTarget.parse(LaunchTarget.ACTION, "HOME"))
        // An address never stands in for a name: another app cannot send the main screen somewhere.
        assertNull(LaunchTarget.parse(LaunchTarget.ACTION, "https://univer.kaznu.kz/student/myschedule/"))
        assertNull(LaunchTarget.parse(LaunchTarget.ACTION, "https://example.com/"))
    }

    /** An exam reminder used to open the week of classes; its page is fixed here, never taken from the Intent. */
    @Test fun examRemindersOpenTheirOwnTimetables() {
        assertEquals("https://univer.kaznu.kz/student/myexam/schedule/", LaunchTarget.parse(LaunchTarget.ACTION, "EXAMS")!!.url)
        assertEquals("https://univer.kaznu.kz/student/mymidterm/schedule/", LaunchTarget.MIDTERMS.url)
        assertNull(LaunchTarget.EXAMS.section)
        assertNull(LaunchTarget.DOWNLOADS.url)
        assertEquals(AppSection.SCHEDULE.url, LaunchTarget.SCHEDULE.url)
        assertEquals(true, LaunchTarget.EXAMS.shows("https://univer.kaznu.kz/student/myexam/schedule"))
        assertEquals(true, LaunchTarget.EXAMS.shows("https://univer.kaznu.kz/student/myexam/schedule/"))
        assertEquals(false, LaunchTarget.EXAMS.shows("https://univer.kaznu.kz/student/mymidterm/schedule/"))
        assertEquals(false, LaunchTarget.EXAMS.shows("https://univer.kaznu.kz/student/myschedule/"))
        assertEquals(false, LaunchTarget.EXAMS.shows("https://example.com/student/myexam/schedule/"))
        assertEquals(false, LaunchTarget.EXAMS.shows(null))
        assertEquals(true, LaunchTarget.EXAMS.shows("https://univer.kaznu.kz/student/myexam/schedule/?v=1#top"))
        assertEquals(false, LaunchTarget.EXAMS.shows("https://univer.kaznu.kz/student/myexam/schedules"))
        assertEquals(true, LaunchTarget.SCHEDULE.shows("https://univer.kaznu.kz/student/myschedule/"))
        assertEquals(false, LaunchTarget.DOWNLOADS.shows("https://univer.kaznu.kz/"))
    }

    @Test fun aReminderOpensTheTimetableOfItsKind() {
        fun reminder(kind: ExamKind) = ExamReminder(0L, ExamItem(kind, "Социология", 0L, 600, "101"), false)
        assertEquals(LaunchTarget.EXAMS, ExamReminders.target(listOf(reminder(ExamKind.EXAM), reminder(ExamKind.MIDTERM))))
        assertEquals(LaunchTarget.MIDTERMS, ExamReminders.target(listOf(reminder(ExamKind.MIDTERM))))
    }

    /** Recents restarts a task with the Intent that opened it: a widget's «Расписание» must not beat the start page then. */
    @Test fun aRequestReplayedFromRecentsOpensTheStartPage() {
        assertNull(LaunchTarget.parse(LaunchTarget.ACTION, "SCHEDULE", android.content.Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY))
        assertEquals(LaunchTarget.SCHEDULE, LaunchTarget.parse(LaunchTarget.ACTION, "SCHEDULE", android.content.Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}
