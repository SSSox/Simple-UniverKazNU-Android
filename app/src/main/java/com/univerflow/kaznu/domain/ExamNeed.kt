package com.univerflow.kaznu.domain

import kotlin.math.ceil
import kotlin.math.roundToLong

/**
 * What the exam has to bring for the marks 50, 70 and 90, for a course whose heading names the site formula
 * «[РК1 + РК2 + Экз] (100)» (or a state exam, ГЭК, in its place). The weights are not in that line; the site's own «Сумма» on /student/attestation/ is
 * 0.3·РК1 + 0.3·РК2 + 0.4·экзамен (checked live on 13 Dec 2026). Same rule as `examNeeds` in univer-attendance.js.
 */
object ExamNeed {
    /** The least exam score that closes a course (the owner's word, 13 Dec 2026), whatever the midterms give. */
    const val FLOOR = 50
    /** [State.FLOOR]: the formula reaches the mark with less than [FLOOR], and the exam itself needs [FLOOR]. */
    enum class State { NEED, FLOOR, OUT }
    /** [score] is the least whole exam score out of 100 that brings the total to [mark], never below [FLOOR]. */
    data class Need(val mark: Int, val score: Int, val state: State)
    /** [now] is the total the midterms give without the exam. */
    data class Plan(val now: Double, val needs: List<Need>)

    /** Null unless both midterms are above 0 (a midterm at 0 is not set yet) and at most 100. */
    fun of(first: Double, second: Double): Plan? {
        if (!(first > 0 && first <= 100 && second > 0 && second <= 100)) return null
        // Ten-thousandths of a point, so no float error moves a mark.
        val base = (3000 * first + 3000 * second).roundToLong()
        return Plan(base / 10000.0, ScoreBand.MARKS.map { mark ->
            val need = ceil((10000.0 * mark - base) / 4000).toInt()
            when {
                need > 100 -> Need(mark, need, State.OUT)
                need < FLOOR -> Need(mark, FLOOR, State.FLOOR)
                else -> Need(mark, need, State.NEED)
            }
        })
    }

    /** The plan of a report course: exactly two periods ending in 1 and 2, each out of 100 (or without a maximum). */
    fun of(course: GradeReport.Course): Plan? {
        if (!course.exam || course.final != null || course.scores.size != 2) return null
        val first = course.scores.firstOrNull { it.label.endsWith("1") } ?: return null
        val second = course.scores.firstOrNull { it.label.endsWith("2") } ?: return null
        if (listOf(first, second).any { it.max.isNotEmpty() && ScoreBand.number(it.max) != 100.0 }) return null
        return of(ScoreBand.number(first.value) ?: return null, ScoreBand.number(second.value) ?: return null)
    }
}
