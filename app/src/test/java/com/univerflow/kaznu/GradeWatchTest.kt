package com.univerflow.kaznu

import com.univerflow.kaznu.data.GradeStore
import com.univerflow.kaznu.domain.GradeChange
import com.univerflow.kaznu.domain.GradeReport
import com.univerflow.kaznu.domain.GradeTotals
import com.univerflow.kaznu.grades.GradeCheck.Outcome
import com.univerflow.kaznu.grades.GradeRetry
import com.univerflow.kaznu.grades.GradeWindow
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

/** Retry schedule for failed grade checks and backwards-compatible GradeStore behaviour. */
class GradeWatchTest {
    @get:Rule val folder = TemporaryFolder()

    private fun course(name: String, vararg scores: Pair<String, String>) =
        GradeReport.Course(name, scores.map { GradeReport.Score(it.first, "100", it.second) })

    private fun totals(term: GradeReport.Term?, vararg courses: GradeReport.Course) =
        GradeTotals(term, "ru", courses.toList())

    @Test fun failedReadsRetryAfterOneMinuteThenFiveMinutesThenReturnToNormalSchedule() {
        val first = GradeRetry.next(0, Outcome.FAILED, allowed = true)
        assertEquals(GradeRetry.Decision(1, 60_000L), first)

        val second = GradeRetry.next(first.failures, Outcome.FAILED, allowed = true)
        assertEquals(GradeRetry.Decision(2, 300_000L), second)

        var failures = second.failures
        repeat(5) {
            val later = GradeRetry.next(failures, Outcome.FAILED, allowed = true)
            assertNull("after two short retries, fall back to the normal periodic schedule", later.retryAfterMs)
            assertEquals(3, later.failures)
            failures = later.failures
        }

        // A successful read resets failures and never chains another check.
        val recovered = GradeRetry.next(failures, Outcome.UNCHANGED, allowed = true)
        assertEquals(GradeRetry.Decision(0, null), recovered)

        // The next failure starts the 1 min -> 5 min cycle again.
        assertEquals(GradeRetry.Decision(1, 60_000L), GradeRetry.next(recovered.failures, Outcome.FAILED, allowed = true))
    }

    @Test fun nonFailureOutcomesAndSignedOutOrDisallowedStatesNeverRetry() {
        for (success in listOf(Outcome.BASED, Outcome.UNCHANGED, Outcome.NOTIFIED)) {
            assertEquals(GradeRetry.Decision(0, null), GradeRetry.next(2, success, allowed = true))
        }
        // Signed out never retries and clears failure count.
        assertEquals(GradeRetry.Decision(0, null), GradeRetry.next(1, Outcome.SIGNED_OUT, allowed = true))
        assertEquals(GradeRetry.Decision(0, null), GradeRetry.next(0, Outcome.SIGNED_OUT, allowed = false))
        // A failure when disallowed (signed out, foreground, paused or off) never retries.
        assertEquals(GradeRetry.Decision(0, null), GradeRetry.next(0, Outcome.FAILED, allowed = false))
        assertEquals(GradeRetry.Decision(0, null), GradeRetry.next(1, Outcome.FAILED, allowed = false))
        // Skipped never schedules a retry.
        assertNull(GradeRetry.next(0, Outcome.SKIPPED, allowed = true).retryAfterMs)
        assertNull(GradeRetry.next(1, Outcome.SKIPPED, allowed = false).retryAfterMs)
    }

    @Test fun afterLeavingLooksComeEveryFifteenMinutesForTwoHoursAndThenStop() {
        val minute = 60_000L
        val leftAt = 5_000_000L
        // The first look runs 10 minutes after leaving; each one that reads the journal asks for the next in 15.
        var now = leftAt + GradeWindow.FIRST_MS
        val looks = mutableListOf(10L)
        while (true) {
            val next = GradeWindow.next(Outcome.UNCHANGED, leftAt, now, allowed = true) ?: break
            assertEquals(15 * minute, next)
            now += next
            looks += (now - leftAt) / minute
        }
        assertEquals(listOf(10L, 25L, 40L, 55L, 70L, 85L, 100L, 115L), looks)
        // A new grade, a first base and a read that failed after its short retries keep the window going.
        for (outcome in listOf(Outcome.NOTIFIED, Outcome.BASED, Outcome.FAILED)) {
            assertEquals(15 * minute, GradeWindow.next(outcome, leftAt, leftAt + 10 * minute, allowed = true))
        }
        // A look due later than two hours after leaving is not asked for, even when the system ran this one late.
        assertNull(GradeWindow.next(Outcome.UNCHANGED, leftAt, leftAt + 106 * minute, allowed = true))
        assertNull(GradeWindow.next(Outcome.UNCHANGED, leftAt, leftAt + 5 * 60 * minute, allowed = true))
    }

    @Test fun theWindowEndsWhenTheSessionIsOverTheAppIsBackOrThePhoneRestarted() {
        val minute = 60_000L
        val leftAt = 5_000_000L
        val now = leftAt + 10 * minute
        assertNull(GradeWindow.next(Outcome.SIGNED_OUT, leftAt, now, allowed = true))
        assertNull(GradeWindow.next(Outcome.SKIPPED, leftAt, now, allowed = true))
        // Tracking off, paused, the app in front or waiting for a sign-in.
        assertNull(GradeWindow.next(Outcome.UNCHANGED, leftAt, now, allowed = false))
        // The 3-hour job with no leave on record (the app came back, or tracking was just turned on).
        assertNull(GradeWindow.next(Outcome.UNCHANGED, 0, now, allowed = true))
        // After a restart the clock starts again below the saved moment.
        assertNull(GradeWindow.next(Outcome.UNCHANGED, leftAt, 60_000L, allowed = true))
    }

    private fun withWorks(course: GradeReport.Course, vararg works: Pair<String, String>) =
        course.copy(works = works.map { GradeReport.Work(it.first, it.second) })

    @Test fun aMalformedClassIsLeftOutWithoutVoidingTheReading() {
        val score = mapOf("label" to "РК1", "max" to "100", "value" to "71")
        val works = listOf(mapOf("label" to "семинар\u0001 2", "value" to "15"), mapOf("label" to "семинар 3", "value" to "н"),
            mapOf("label" to "семинар 4", "value" to "12"))
        val totals = GradeTotals.of(mapOf("v" to 1, "term" to null, "lang" to "ru",
            "courses" to listOf(mapOf("name" to "Социология", "scores" to listOf(score), "works" to works))))
        assertEquals(listOf(GradeReport.Work("семинар 4", "12")), totals!!.courses.single().works)
    }

    @Test fun aNewGradeNamesTheClassesBehindIt() {
        val term = GradeReport.Term(2026, 1)
        val store = GradeStore(folder.newFile("grades-works.json"), useAtomicFile = false)
        // Only Социология listed its classes when the base was kept: Право names none, since nothing says which are new.
        val first = totals(term, withWorks(course("Социология", "РК1" to "60"), "семинар 1" to "20"), course("Право", "РК1" to "50"))
        assertTrue(store.keep(first, store.generation))
        val second = totals(term,
            withWorks(course("Социология", "РК1" to "75"), "семинар 1" to "20", "семинар 2" to "15", "семинар 2" to "0"),
            withWorks(course("Право", "РК1" to "62"), "СРО 1" to "12"))
        val changes = second.changesFrom(store.baseSnapshot(second))
        assertEquals(listOf("семинар 2"), changes.single { it.course == "Социология" }.works.map { it.label })
        assertEquals("a course whose classes were not kept before names none",
            emptyList<GradeReport.Work>(), changes.single { it.course == "Право" }.works)

        // Kept and read back from the file; a repeated label counts by its place, a changed score is new again.
        assertTrue(store.keep(second, store.generation))
        val third = totals(term,
            withWorks(course("Социология", "РК1" to "80"), "семинар 1" to "20", "семинар 2" to "15", "семинар 2" to "5"),
            withWorks(course("Право", "РК1" to "62"), "СРО 1" to "12"))
        val next = third.changesFrom(store.baseSnapshot(third))
        assertEquals(listOf(GradeChange("Социология", "РК1", "80", "100", listOf(GradeReport.Work("семинар 2", "5")))), next)
    }

    @Test fun gradeStoreStillReadsExistingStoredFilesWithoutCoursesField() {
        val file = folder.newFile("grades.json")
        // Legacy format written before course names were also recorded.
        file.writeText("""{"v":1,"terms":[{"term":"2026/1","lang":"ru","values":{"социология|РК1":"85","право|РК1":"60"}}]}""")
        val store = GradeStore(file, useAtomicFile = false)

        val sameTerm = totals(GradeReport.Term(2026, 1),
            course("Социология", "РК1" to "85", "РК2" to "71"),
            course("Право", "РК1" to "60"))
        val baseMap = store.base(sameTerm)
        assertNotNull(baseMap)
        assertEquals("85", baseMap!![GradeTotals.key("Социология", "РК1")])
        assertEquals(listOf(GradeChange("Социология", "РК2", "71", "100")), sameTerm.changesFrom(store.baseSnapshot(sameTerm)))

        // A new term with completely different courses under the same legacy file is silent.
        val newCourses = totals(GradeReport.Term(2026, 1), course("Химия", "РК1" to "90"))
        assertEquals(emptyList<GradeChange>(), newCourses.changesFrom(store.baseSnapshot(newCourses)))
    }

    @Test fun gradeStoreTracksEmptyCourseNamesAcrossTermsAndRespectsGenerationAndVersion() {
        val file = folder.newFile("grades-new.json")
        val store = GradeStore(file, useAtomicFile = false)

        val emptyTerm = totals(null,
            course("Физика", "РК1" to ""),
            course("История", "РК1" to ""),
            course("Литература", "РК1" to ""))
        val gen = store.generation
        val ver = store.version
        assertTrue(store.keep(emptyTerm, gen, after = ver))

        // First real grade in the same term IS announced.
        val firstGrade = totals(null,
            course("Физика", "РК1" to "88"),
            course("История", "РК1" to ""),
            course("Литература", "РК1" to ""))
        assertEquals(listOf(GradeChange("Физика", "РК1", "88", "100")), firstGrade.changesFrom(store.baseSnapshot(firstGrade)))

        // Different term with no overlapping courses is silent even though the previous term had only empty scores.
        val otherTerm = totals(null, course("Химия", "РК1" to "92"), course("Биология", "РК1" to "80"))
        assertEquals(emptyList<GradeChange>(), otherTerm.changesFrom(store.baseSnapshot(otherTerm)))

        // Stale version or erased generation is refused.
        assertFalse(store.keep(firstGrade, gen, after = ver))
        store.erase()
        assertFalse(store.keep(firstGrade, gen))
        assertNull(store.base(firstGrade))
    }

    @Test fun aReadingTooLargeToStoreLeavesTheKeptBaseReadable() {
        val store = GradeStore(folder.newFile("grades-huge.json"), useAtomicFile = false)
        val autumn = totals(GradeReport.Term(2026, 1), course("Социология", "РК1" to "60"))
        assertTrue(store.keep(autumn, store.generation))
        val name = "Дисциплина ".repeat(10)
        val huge = totals(GradeReport.Term(2026, 2), *Array(3000) { course("$name$it", "РК1" to "50") })
        assertFalse(store.keep(huge, store.generation))
        assertNotNull("the autumn base must still read back", store.baseSnapshot(autumn))
    }

    @Test fun aWindowStartedBeforeARebootIsOver() {
        assertEquals(5_000L, GradeWindow.start(5_000L, leftBoot = 7, boot = 7))
        assertEquals(0L, GradeWindow.start(5_000L, leftBoot = 7, boot = 8))
        assertEquals(0L, GradeWindow.start(5_000L, leftBoot = -1, boot = -1))
        assertNull(GradeWindow.next(Outcome.UNCHANGED, GradeWindow.start(5_000L, 7, 8), 6_000L, allowed = true))
    }
}
