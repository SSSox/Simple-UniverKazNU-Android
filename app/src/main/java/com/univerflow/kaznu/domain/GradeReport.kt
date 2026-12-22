package com.univerflow.kaznu.domain

/**
 * The journal's grades for a printable report: the term, the name in the site header and each course's control-period
 * totals as the page read them. Any script on the site could send the same message, so the checks here are the only
 * trust: a field of the wrong kind, too long or too many voids the whole report, like «Скачать все».
 * [goal] is the level chosen on the page (`PASS`, `GOOD` or `TOP`; null for none): what is left is counted to it.
 */
data class GradeReport(val term: Term?, val student: String, val courses: List<Course>, val goal: Band? = null) {
    val unexcusedAbsences: Int get() = courses.sumOf { it.absences }
    val excusedAbsences: Int get() = courses.sumOf { it.excused }

    /** [term] 1 is the autumn term, 2 the spring term and 3 the summer term of the academic year starting in [year]. */
    data class Term(val year: Int, val term: Int)
    /**
     * [absences] counts «н» (unexcused). [excused] is the count of excused marks. [exam] is true when the heading names
     * the formula «[РК1 + РК2 + Экз] (100)» (or a state exam, ГЭК, in its place), so [ExamNeed] can count what the exam needs. [works] are the graded class
     * cells in page order, each with the teacher's label from its title; null when the reading did not list them.
     */
    data class Course(
        val name: String,
        val scores: List<Score>,
        val absences: Int = 0,
        val excused: Int = 0,
        val exam: Boolean = false,
        val works: List<Work>? = null,
        val final: Final? = null,
    )
    /**
     * A graded exam as Бакалавр read it from the current attestation: the exam score, the course total («Сумма») and the
     * site's letter ("" when it gave none).
     */
    data class Final(val exam: String, val total: String, val letter: String) {
        /** F and FX are a failed course whatever its points are: 56 with FX is not «удовлетворительно». */
        val failed: Boolean get() = letter == "F" || letter == "FX"
    }
    /** One graded class: the teacher's label ("семинар 2") and its score ("15"). */
    data class Work(val label: String, val value: String)
    /** A control period ("РК1") with its maximum and grade as written ("100", "63", "12,5"); either may be empty. */
    data class Score(val label: String, val max: String, val value: String)

    companion object {
        const val MESSAGE_PREFIX = "univer-report:"
        const val MAX_LENGTH = 64 * 1024
        const val MAX_COURSES = 60
        const val MAX_SCORES = 8
        const val MAX_ABSENCES = 999
        const val MAX_WORKS = 400
        private val GOALS = mapOf("pass" to Band.PASS, "good" to Band.GOOD, "top" to Band.TOP)
        private val SPACES = Regex("\\s+")
        private val LABEL = Regex("^[\\p{L}\\p{N}*.()]{1,16}$")
        private val AMOUNT = Regex("^(?:-?\\d{1,6}(?:[.,]\\d{1,6})?)?$")

        /**
         * The decoded message (maps, lists, strings and numbers, as JSON gives them) as a report; null unless it is
         * version 1 with 1–[MAX_COURSES] courses of at most [MAX_SCORES] scores each.
         */
        fun of(message: Map<String, Any?>): GradeReport? {
            if (whole(message["v"]) != 1) return null
            val term = message["term"].let { if (it == null) null else term(it) ?: return null }
            val student = text(message["student"], 120, allowEmpty = true) ?: return null
            val list = message["courses"] as? List<*> ?: return null
            if (list.isEmpty() || list.size > MAX_COURSES) return null
            val courses = list.map { course(it) ?: return null }
            // No goal is null or absent; any other value is not one of the three and voids the report.
            val goal = message["goal"]?.let { GOALS[it as? String] ?: return null }
            return GradeReport(term, student, courses, goal)
        }

        internal fun term(value: Any): Term? {
            val map = value as? Map<*, *> ?: return null
            val year = whole(map["year"]) ?: return null
            val term = whole(map["term"]) ?: return null
            return if (year in 2000..2100 && term in 1..3) Term(year, term) else null
        }

        internal fun course(value: Any?): Course? {
            val map = value as? Map<*, *> ?: return null
            val name = text(map["name"], 200) ?: return null
            val list = map["scores"] as? List<*> ?: return null
            if (list.size > MAX_SCORES) return null
            val scores = list.map { item ->
                val score = item as? Map<*, *> ?: return null
                val label = (score["label"] as? String)?.takeIf(LABEL::matches) ?: return null
                val max = (score["max"] as? String)?.trim()?.takeIf(AMOUNT::matches) ?: return null
                val grade = (score["value"] as? String)?.trim()?.takeIf(AMOUNT::matches) ?: return null
                Score(label, max, grade)
            }
            val absences = absenceCount(map, "absences") ?: return null
            val excused = absenceCount(map, "excused") ?: return null
            // Absent is false; anything but a boolean voids the report.
            val exam = if ("exam" in map) map["exam"] as? Boolean ?: return null else false
            // Absent is null; a list that is too long voids the course, a malformed class is only left out.
            val works = if ("works" in map) works(map["works"]) ?: return null else null
            // Absent is null; a malformed exam is only left out, the totals stay.
            val final = map["final"]?.let(::final)
            return Course(name, scores, absences, excused, exam, works, final)
        }

        private val FINAL_SCORE = Regex("^\\d{1,3}(?:[.,]\\d{1,2})?$")
        private val LETTER = Regex("^(?:[A-D][+-]?|FX?)$")

        internal fun final(value: Any?): Final? {
            val map = value as? Map<*, *> ?: return null
            val exam = (map["exam"] as? String)?.takeIf(FINAL_SCORE::matches) ?: return null
            val total = (map["total"] as? String)?.takeIf(FINAL_SCORE::matches) ?: return null
            val letter = (map["letter"] as? String)?.takeIf { it.isEmpty() || LETTER.matches(it) } ?: return null
            return Final(exam, total, letter)
        }

        private fun works(value: Any?): List<Work>? {
            val list = value as? List<*> ?: return null
            if (list.size > MAX_WORKS) return null
            return list.mapNotNull { item ->
                val work = item as? Map<*, *> ?: return@mapNotNull null
                val label = text(work["label"], 60) ?: return@mapNotNull null
                val grade = (work["value"] as? String)?.trim()?.takeIf { it.isNotEmpty() && AMOUNT.matches(it) } ?: return@mapNotNull null
                Work(label, grade)
            }
        }

        private fun absenceCount(course: Map<*, *>, key: String): Int? =
            if (key in course) whole(course[key])?.takeIf { it in 0..MAX_ABSENCES } else 0

        private fun whole(value: Any?): Int? = (value as? Number)?.toDouble()?.takeIf { it % 1.0 == 0.0 && it in -1e6..1e6 }?.toInt()

        /** Collapsed whitespace, no control characters, 1..[limit] characters (or empty when allowed). */
        private fun text(value: Any?, limit: Int, allowEmpty: Boolean = false): String? {
            val raw = value as? String ?: return null
            if (raw.any { it.isISOControl() && it != '\n' && it != '\t' }) return null
            val clean = raw.replace(SPACES, " ").trim()
            return clean.takeIf { it.length <= limit && (allowEmpty || it.isNotEmpty()) }
        }
    }
}
