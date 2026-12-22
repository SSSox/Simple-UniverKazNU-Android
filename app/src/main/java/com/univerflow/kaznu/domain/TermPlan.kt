package com.univerflow.kaznu.domain

import java.util.TimeZone

/** Where the study year stands for the phone's saved copies. */
enum class TermPhase {
    /** Classes go on, or the phone cannot tell that they ended: the saved week as before. */
    CLASSES,
    /** Every class of the term is over and consultations or exams are still ahead: only those are shown. */
    SESSION,
    /** Every class of the term is over and nothing is ahead: «Пар нет до следующего семестра». */
    BREAK,
}

/**
 * What the widget, the offline schedule and the offline screen show of the term: [phase] and, in a session, the
 * consultations, exams and midterms still ahead ([ahead], soonest first).
 *
 * The term counts as over only when every class of the saved week and its neighbour has course dates and the last of them
 * has passed. A copy with an undated class keeps the saved week as before: the site gave no end, so the phone does not guess
 * one. Midterms and exams during the term never end it.
 */
data class TermPlan(val phase: TermPhase, val ahead: List<ExamItem>) {
    /** [ahead] by day, soonest first; [inDays] counts from [today]. */
    fun days(today: Long): List<OfflineDigest.ExamDay> =
        ahead.groupBy { it.date }.map { (date, items) -> OfflineDigest.ExamDay(date, date - today, items) }

    /** The widget's rows in a session: each day's heading (never today's, which the widget's own heading names), then its items. */
    fun widgetRows(today: Long): List<WidgetRow> = days(today).flatMap { day ->
        listOf(WidgetRow.Day(day.date)) + day.exams.map { WidgetRow.Exam(it) }
    }

    /** The next moment an item of [ahead] begins or is over, when the widget changes on its own; null without one. */
    fun nextChange(now: Long, zone: TimeZone): Long? =
        ahead.flatMap { listOf(it.startAt(zone), it.startAt(zone) + UNDER_WAY) }.filter { it > now }.minOrNull()

    companion object {
        /** An exam, midterm or consultation stays ahead this long after it starts: it may still be under way. */
        const val UNDER_WAY = 3 * 60 * 60_000L

        /** The last day of the term's classes; null when a class has no course dates, or there is no class at all. */
        fun lastDay(timetable: Timetable): Long? {
            val all = timetable.lessons + timetable.alternate?.lessons.orEmpty()
            if (all.isEmpty()) return null
            return all.maxOf { it.until ?: return null }
        }

        /** Every saved item not yet over by [now], soonest first (a consultation before an exam at the same time). */
        fun ahead(exams: ExamPlan?, now: Long, zone: TimeZone): List<ExamItem> = exams?.items.orEmpty()
            .filter { it.startAt(zone) + UNDER_WAY > now }
            .sortedWith(compareBy<ExamItem>({ it.startAt(zone) }, { !it.consult }))

        fun of(timetable: Timetable?, exams: ExamPlan?, now: Long, zone: TimeZone): TermPlan {
            val last = timetable?.let(::lastDay)
            if (last == null || Timetable.epochDay(now, zone) <= last) return TermPlan(TermPhase.CLASSES, emptyList())
            val ahead = ahead(exams, now, zone)
            return TermPlan(if (ahead.isEmpty()) TermPhase.BREAK else TermPhase.SESSION, ahead)
        }
    }
}
