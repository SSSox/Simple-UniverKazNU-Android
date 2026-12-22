package com.univerflow.kaznu

import com.univerflow.kaznu.domain.ExamNeed
import com.univerflow.kaznu.domain.GradeReport
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.roundToLong

class ExamNeedTest {
    /** The site's total in ten-thousandths: 0.3·РК1 + 0.3·РК2 + 0.4·экзамен. */
    private fun total(a: Double, b: Double, exam: Int) = (3000 * a + 3000 * b).roundToLong() + 4000L * exam

    @Test fun theExamScoreIsTheLeastWholeScoreThatReachesTheMarkForEveryPairOfMidterms() {
        val pairs = (1..100).flatMap { a -> (1..100).map { b -> a.toDouble() to b.toDouble() } } +
            listOf(87.5 to 50.25, 0.1 to 0.1, 99.99 to 100.0, 33.3 to 66.7)
        pairs.forEach { (a, b) ->
            val plan = ExamNeed.of(a, b)!!
            assertEquals(listOf(50, 70, 90), plan.needs.map { it.mark })
            plan.needs.forEach { need ->
                val goal = 10000L * need.mark
                when (need.state) {
                    ExamNeed.State.OUT -> assertTrue("$a/$b", total(a, b, 100) < goal)
                    // The exam itself needs 50 whatever the midterms give.
                    ExamNeed.State.FLOOR -> { assertEquals(50, need.score); assertTrue("$a/$b", total(a, b, 49) >= goal) }
                    ExamNeed.State.NEED -> {
                        assertTrue("$a/$b → ${need.score}", need.score in 50..100)
                        assertTrue(total(a, b, need.score) >= goal)
                        assertTrue(total(a, b, need.score - 1) < goal)
                    }
                }
            }
        }
    }

    @Test fun theSameCoursesAsThePageGiveTheSameAnswers() {
        // tests/dom/exam-plan.test.cjs: 87 and 50 give 41,1 now, the floor of 50 for 50, 73 for 70, 90 out of reach.
        val plan = ExamNeed.of(87.0, 50.0)!!
        assertEquals(41.1, plan.now, 1e-9)
        assertEquals(listOf(50, 73, 123), plan.needs.map { it.score })
        assertEquals(listOf(ExamNeed.State.FLOOR, ExamNeed.State.NEED, ExamNeed.State.OUT), plan.needs.map { it.state })
        assertEquals(listOf(50, 50, 75), ExamNeed.of(100.0, 100.0)!!.needs.map { it.score })
        assertEquals(ExamNeed.State.FLOOR, ExamNeed.of(100.0, 100.0)!!.needs[0].state)
        for ((a, b) in listOf(0.0 to 50.0, 50.0 to 0.0, 101.0 to 50.0, -5.0 to 60.0)) assertNull("$a/$b", ExamNeed.of(a, b))
    }

    @Test fun aReportCourseHasAPlanOnlyWithTheFormulaAndBothMidterms() {
        fun course(exam: Boolean, vararg scores: Pair<String, String>) =
            GradeReport.Course("Социология", scores.map { GradeReport.Score(it.first, "100", it.second) }, exam = exam)
        assertNotNull(ExamNeed.of(course(true, "РК1" to "87", "РК2" to "50")))
        assertNotNull(ExamNeed.of(course(true, "АБ1" to "87", "АБ2" to "50,5")))
        assertNull(ExamNeed.of(course(false, "РК1" to "87", "РК2" to "50")))
        assertNull(ExamNeed.of(course(true, "РК1" to "87", "РК2" to "0")))
        assertNull(ExamNeed.of(course(true, "РК1" to "87")))
        assertNull(ExamNeed.of(course(true, "РК1" to "87", "РК2" to "50", "Экз" to "60")))
        // A graded exam (read from the attestation) ends the plan, whatever the message says.
        assertNull(ExamNeed.of(course(true, "РК1" to "87", "РК2" to "50").copy(final = GradeReport.Final("86", "73", "B"))))
        assertNull(ExamNeed.of(GradeReport.Course("X", listOf(GradeReport.Score("РК1", "25", "20"), GradeReport.Score("РК2", "25", "20")), exam = true)))
        // The message: a boolean or nothing; anything else voids the course.
        assertTrue(GradeReport.course(mapOf("name" to "X", "scores" to emptyList<Any>(), "exam" to true))!!.exam)
        assertFalse(GradeReport.course(mapOf("name" to "X", "scores" to emptyList<Any>()))!!.exam)
        assertNull(GradeReport.course(mapOf("name" to "X", "scores" to emptyList<Any>(), "exam" to "yes")))
    }
}
