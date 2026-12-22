package com.univerflow.kaznu

import com.univerflow.kaznu.domain.ExamItem
import com.univerflow.kaznu.domain.ExamKind
import com.univerflow.kaznu.domain.ExamPlan
import com.univerflow.kaznu.domain.TermPhase
import com.univerflow.kaznu.domain.TermPlan
import com.univerflow.kaznu.domain.Timetable
import com.univerflow.kaznu.domain.WidgetRow
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.GregorianCalendar
import java.util.TimeZone

/** The term's classes go on, are over with a session ahead, or are over with nothing ahead. */
class TermPlanTest {
    private val almaty: TimeZone = TimeZone.getTimeZone("Asia/Almaty")
    private fun at(day: Int, hour: Int, minute: Int = 0) = GregorianCalendar(almaty).apply { clear(); set(2026, 11, day, hour, minute) }.timeInMillis
    private fun date(day: Int) = Timetable.epochDay(at(day, 12), almaty)
    private fun lesson(day: Int, until: String?) = mapOf("day" to day, "start" to "09:00", "end" to "09:50", "subject" to "Социология",
        "type" to "лекция", "room" to "309", "faculty" to "ФИТ", "teacher" to "", "from" to until?.let { "2026-09-01" }, "until" to until)
    /** The week of Monday 7 December 2026 (the student's last visit), classes dated through Saturday 12 December. */
    private fun week(vararg lessons: Map<String, Any?>, second: List<Map<String, Any?>>? = null) = Timetable.restore(mapOf("v" to 1,
        "week" to "2026-12-07", "saved" to at(7, 10), "owner" to "acc", "lessons" to lessons.toList()) +
        (second?.let { mapOf("second" to mapOf("week" to "2026-11-30", "lessons" to it)) } ?: emptyMap()))!!
    private val dated = week(lesson(0, "2026-12-12"), lesson(5, "2026-12-12"))
    private fun exam(day: Int, hour: Int, subject: String = "Психология", consult: Boolean = false, kind: ExamKind = ExamKind.EXAM) =
        ExamItem(kind, subject, date(day), hour * 60, "ФИТ · 116 а", consult)
    private val session = ExamPlan(at(10, 9), listOf(exam(14, 13, "Казахский язык"), exam(22, 15, consult = true), exam(23, 8, ),
        exam(24, 11, "Информационная безопасность")))

    @Test fun classesGoOnThroughTheLastCourseDay() {
        assertEquals(TermPhase.CLASSES, TermPlan.of(dated, session, at(12, 23, 59), almaty).phase)
        assertEquals("a midterm or exam during the term never ends it", TermPhase.CLASSES, TermPlan.of(dated, session, at(9, 12), almaty).phase)
    }

    @Test fun afterTheLastCourseDayOnlyTheSessionAheadIsShown() {
        val plan = TermPlan.of(dated, session, at(22, 12), almaty)
        assertEquals(TermPhase.SESSION, plan.phase)
        assertEquals("the exam of the 14th is over; the consultation stays", listOf("Психология", "Психология", "Информационная безопасность"), plan.ahead.map { it.subject })
        assertTrue(plan.ahead.first().consult)
        // The widget: today's items without a heading, later days under theirs.
        assertEquals(listOf(WidgetRow.Day(date(22)), WidgetRow.Exam(exam(22, 15, consult = true)), WidgetRow.Day(date(23)), WidgetRow.Exam(exam(23, 8)),
            WidgetRow.Day(date(24)), WidgetRow.Exam(exam(24, 11, "Информационная безопасность"))), plan.widgetRows(date(22)))
        assertEquals("the consultation begins next", at(22, 15), plan.nextChange(at(22, 12), almaty))
    }

    @Test fun anItemStaysWhileItMayBeUnderWayAndOnlyAConsultationLeftIsStillASession() {
        val consultOnly = ExamPlan(at(10, 9), listOf(exam(22, 15, consult = true)))
        assertEquals(TermPhase.SESSION, TermPlan.of(dated, consultOnly, at(22, 17, 59), almaty).phase)
        assertEquals("three hours after it began it is over", TermPhase.BREAK, TermPlan.of(dated, consultOnly, at(22, 18), almaty).phase)
    }

    @Test fun nothingAheadIsTheBreak() {
        assertEquals(TermPhase.BREAK, TermPlan.of(dated, session, at(25, 9), almaty).phase)
        assertEquals("no exams saved", TermPhase.BREAK, TermPlan.of(dated, null, at(14, 9), almaty).phase)
        val plan = TermPlan.of(dated, ExamPlan(at(10, 9), emptyList()), at(14, 9), almaty)
        assertEquals(TermPhase.BREAK, plan.phase)
        assertTrue(plan.widgetRows(date(14)).isEmpty())
        assertNull(plan.nextChange(at(14, 9), almaty))
    }

    @Test fun theNeighbouringWeekCountsAndAnUndatedClassKeepsTheSavedWeek() {
        val later = week(lesson(0, "2026-12-12"), second = listOf(lesson(1, "2026-12-19")))
        assertEquals("the other week's classes run a week longer", TermPhase.CLASSES, TermPlan.of(later, session, at(18, 9), almaty).phase)
        assertEquals(TermPhase.SESSION, TermPlan.of(later, session, at(20, 9), almaty).phase)
        val undated = week(lesson(0, "2026-12-12"), lesson(1, null))
        assertNull(TermPlan.lastDay(undated))
        assertEquals(TermPhase.CLASSES, TermPlan.of(undated, session, at(25, 9), almaty).phase)
        assertEquals("no saved week: nothing to tell", TermPhase.CLASSES, TermPlan.of(null, session, at(22, 9), almaty).phase)
        assertEquals("a week without classes", TermPhase.CLASSES, TermPlan.of(week(), session, at(22, 9), almaty).phase)
    }
}
