package com.univerflow.kaznu

import androidx.core.app.NotificationCompat
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.univerflow.kaznu.domain.ExamItem
import com.univerflow.kaznu.domain.ExamKind
import com.univerflow.kaznu.domain.ExamReminder
import com.univerflow.kaznu.domain.Timetable
import com.univerflow.kaznu.today.ExamReminders
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.util.TimeZone

/** Reminders due at one moment share a notification: every exam has a line, and under a PIN no subject shows. */
@RunWith(AndroidJUnit4::class)
class ExamReminderNotificationTest {
    private val context = InstrumentationRegistry.getInstrumentation().targetContext
    private val zone = TimeZone.getDefault()
    private val today = System.currentTimeMillis() / 86_400_000L + 1

    private fun reminders(): List<ExamReminder> {
        val soon = ExamItem(ExamKind.EXAM, "Синтетика-алгебра", today, 19 * 60 + 15, "101")
        val tomorrow = ExamItem(ExamKind.MIDTERM, "Синтетика-физика", today + 1, 10 * 60, "")
        val at = Timetable.at(today, 19 * 60, zone)
        return listOf(ExamReminder(at, soon, false), ExamReminder(at, tomorrow, true))
    }

    private fun lines(notification: android.app.Notification) =
        notification.extras.getCharSequenceArray(NotificationCompat.EXTRA_TEXT_LINES)?.map(CharSequence::toString).orEmpty()

    @Test fun everyExamDueAtOneMomentGetsItsOwnLine() {
        val now = Timetable.at(today, 19 * 60, zone)
        val shown = ExamReminders.notification(context, reminders(), now, hidden = false)
        val lines = lines(shown)
        assertEquals(2, lines.size)
        assertTrue(lines[0], lines[0].contains("Синтетика-алгебра"))
        assertTrue(lines[1], lines[1].contains("Синтетика-физика"))
        assertEquals(2, shown.number)
        // The two lines speak differently: one is minutes away, the other is tomorrow's.
        assertFalse(lines[0].substringBefore(":") == lines[1].substringBefore(":"))
    }

    @Test fun underAPinBothExamsShowOnlyTheirKindAndTime() {
        val now = Timetable.at(today, 19 * 60, zone)
        val hidden = ExamReminders.notification(context, reminders(), now, hidden = true)
        val lines = lines(hidden)
        assertEquals(2, lines.size)
        val everything = lines.joinToString() + hidden.extras.getCharSequence(NotificationCompat.EXTRA_TITLE) +
            hidden.extras.getCharSequence(NotificationCompat.EXTRA_TEXT)
        assertFalse(everything, everything.contains("Синтетика"))
        assertTrue(lines[0], lines[0].contains("19:15"))
        assertTrue(lines[1], lines[1].contains("10:00"))
    }
}
