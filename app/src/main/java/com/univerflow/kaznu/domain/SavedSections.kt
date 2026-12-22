package com.univerflow.kaznu.domain

import java.util.Locale

/**
 * Saved copies of three slow sections (plan stage 7): the record book, the current term's УМКД course list and the
 * term's teachers with the advisor. Each is the parsed text the page scripts send (`univer-sections:`), never markup,
 * with the moment it was saved and the language it was read in. The copies belong to one account: [owner] is the mark the
 * sign-in leaves in the site's storage (univer-automation.js `accountMark`), and a copy of another account is dropped.
 * Pure Kotlin; the file is [com.univerflow.kaznu.data.SectionStore].
 */
data class SavedSections(val owner: String, val recordBook: Saved<RecordBook>? = null, val materials: Saved<Materials>? = null,
                         val teachers: Saved<Teachers>? = null) {
    data class Saved<T>(val saved: Long, val language: String, val data: T)

    data class RecordBook(val terms: List<Term>) {
        data class Term(val title: String, val courses: List<Course>)
        data class Course(val name: String, val credits: String, val total: String, val letter: String, val teacher: String)
    }

    /** The УМКД list of one term; each course opens at [path]. */
    data class Materials(val year: String, val term: String, val title: String, val courses: List<Course>) {
        data class Course(val id: String, val name: String, val type: String)

        fun path(course: Course) = "/student/umkd/${course.id}/$year/$term"
    }

    data class Teachers(val advisor: Contact?, val term: String, val list: List<Teacher>) {
        data class Contact(val name: String, val email: String, val phone: String)
        data class Teacher(val name: String, val courses: List<String>)
    }

    enum class Kind(val code: String) { RECORD_BOOK("recbook"), MATERIALS("umkd"), TEACHERS("teachers") }

    /** One copy from a page, before it is saved. */
    data class Copy(val owner: String, val language: String, val kind: Kind, val data: Any)

    val empty: Boolean get() = recordBook == null && materials == null && teachers == null

    fun has(kind: Kind): Boolean = when (kind) {
        Kind.RECORD_BOOK -> recordBook != null
        Kind.MATERIALS -> materials != null
        Kind.TEACHERS -> teachers != null
    }

    /** These copies with [copy] in its place, saved at [now]; another account's copies are not kept. */
    fun with(copy: Copy, now: Long): SavedSections {
        val base = if (copy.owner == owner) this else SavedSections(copy.owner)
        return when (copy.kind) {
            Kind.RECORD_BOOK -> base.copy(recordBook = Saved(now, copy.language, copy.data as RecordBook))
            Kind.MATERIALS -> base.copy(materials = Saved(now, copy.language, copy.data as Materials))
            Kind.TEACHERS -> base.copy(teachers = Saved(now, copy.language, copy.data as Teachers))
        }
    }

    /** Only the copies read in [language]; null when none is left. */
    fun inLanguage(language: String): SavedSections? = SavedSections(owner, recordBook?.takeIf { it.language == language },
        materials?.takeIf { it.language == language }, teachers?.takeIf { it.language == language }).takeUnless { it.empty }

    fun toMap(): Map<String, Any?> = mapOf("v" to 1, "owner" to owner,
        Kind.RECORD_BOOK.code to recordBook?.let { part(it, recordMap(it.data)) },
        Kind.MATERIALS.code to materials?.let { part(it, materialsMap(it.data)) },
        Kind.TEACHERS.code to teachers?.let { part(it, teachersMap(it.data)) })

    companion object {
        const val MESSAGE_PREFIX = "univer-sections:"
        const val MAX_LENGTH = 65536
        const val MAX_TEXT = 200
        const val MAX_OWNER = 40
        const val MAX_TERMS = 16
        const val MAX_COURSES = 60
        const val MAX_TEACHERS = 40
        /** How deep a message or the file nests: root, part, data, list, item, list of names. */
        const val DEPTH = 5
        private val LANGUAGES = setOf("ru", "kz", "en")
        private val DIGITS = Regex("\\d{1,12}")
        private val YEAR = Regex("\\d{4}")
        private val TERM = Regex("\\d{1,2}")
        private val PAGES = listOf(Regex("^/student/recbook/?$", RegexOption.IGNORE_CASE) to Kind.RECORD_BOOK,
            Regex("^/student/umkd/?$", RegexOption.IGNORE_CASE) to Kind.MATERIALS,
            Regex("^/student/advicer/?$", RegexOption.IGNORE_CASE) to Kind.TEACHERS)

        /** Which copy the page at [path] has, if any. */
        fun kindOf(path: String?): Kind? = path?.let { p -> PAGES.firstOrNull { it.first.matches(p) }?.second }

        /** The account mark univer-automation.js leaves for [login]: FNV-1a of the trimmed, lower-case login. */
        fun mark(login: String): String {
            val text = login.trim().lowercase(Locale.ROOT)
            if (text.isEmpty()) return ""
            var hash = 0x811c9dc5.toInt()
            text.forEach { hash = (hash xor it.code) * 0x01000193 }
            return "a" + (hash.toLong() and 0xffffffffL).toString(16)
        }

        /** A page's copy (`{v:1, owner, lang, kind, data}`); anything out of shape or over the bounds is null. */
        fun copy(map: Map<String, Any?>): Copy? {
            if ((map["v"] as? Number)?.toInt() != 1) return null
            val owner = owner(map["owner"]) ?: return null
            val language = (map["lang"] as? String)?.takeIf { it in LANGUAGES } ?: return null
            val kind = Kind.entries.firstOrNull { it.code == map["kind"] } ?: return null
            val data = map["data"] as? Map<*, *> ?: return null
            val parsed: Any = when (kind) {
                Kind.RECORD_BOOK -> recordBook(data)
                Kind.MATERIALS -> materials(data)
                Kind.TEACHERS -> teachers(data)
            } ?: return null
            return Copy(owner, language, kind, parsed)
        }

        /** A saved file; anything out of shape is null, a part out of shape is left out. */
        fun restore(map: Map<String, Any?>): SavedSections? {
            if ((map["v"] as? Number)?.toInt() != 1) return null
            val owner = owner(map["owner"]) ?: return null
            return SavedSections(owner, saved(map[Kind.RECORD_BOOK.code], ::recordBook), saved(map[Kind.MATERIALS.code], ::materials),
                saved(map[Kind.TEACHERS.code], ::teachers))
        }

        /** Only what [mark] can produce: «a» and up to eight hex digits. */
        private val OWNER = Regex("^a[0-9a-f]{1,8}$")
        private val COURSE_PATH = Regex("^/student/umkd/[0-9]{1,12}/[0-9]{4}/[0-9]{1,2}$")

        private fun owner(value: Any?) = (value as? String)?.takeIf { it.length <= MAX_OWNER && OWNER.matches(it) }

        /** Whether [path] is a saved course's address as [Materials.path] builds it, the only thing a copy may open. */
        fun coursePath(path: String) = COURSE_PATH.matches(path)

        private fun <T> saved(value: Any?, read: (Map<*, *>) -> T?): Saved<T>? {
            val map = value as? Map<*, *> ?: return null
            val at = (map["saved"] as? Number)?.toLong()?.takeIf { it > 0 } ?: return null
            val language = (map["lang"] as? String)?.takeIf { it in LANGUAGES } ?: return null
            return read(map["data"] as? Map<*, *> ?: return null)?.let { Saved(at, language, it) }
        }

        private fun text(map: Map<*, *>, key: String): String? = when (val v = map[key]) {
            null -> ""
            is String -> v.takeIf { it.length <= MAX_TEXT }?.trim()
            else -> null
        }

        private fun maps(value: Any?, max: Int): List<Map<*, *>>? {
            val list = value as? List<*> ?: return null
            if (list.size > max) return null
            return list.map { it as? Map<*, *> ?: return null }
        }

        fun recordBook(data: Map<*, *>): RecordBook? {
            val terms = maps(data["terms"], MAX_TERMS)?.map { term ->
                val courses = maps(term["courses"], MAX_COURSES)?.map { c ->
                    RecordBook.Course(text(c, "name")?.ifEmpty { null } ?: return null, text(c, "credits") ?: return null,
                        text(c, "total") ?: return null, text(c, "letter") ?: return null, text(c, "teacher") ?: return null)
                } ?: return null
                RecordBook.Term(text(term, "title") ?: return null, courses)
            }?.filter { it.courses.isNotEmpty() } ?: return null
            return terms.takeIf { it.isNotEmpty() }?.let(::RecordBook)
        }

        fun materials(data: Map<*, *>): Materials? {
            val year = (data["year"] as? String)?.takeIf(YEAR::matches) ?: return null
            val term = (data["term"] as? String)?.takeIf(TERM::matches) ?: return null
            val courses = maps(data["courses"], MAX_COURSES)?.map { c ->
                Materials.Course((c["id"] as? String)?.takeIf(DIGITS::matches) ?: return null, text(c, "name")?.ifEmpty { null } ?: return null,
                    text(c, "type") ?: return null)
            } ?: return null
            if (courses.isEmpty()) return null
            return Materials(year, term, text(data, "title") ?: return null, courses)
        }

        fun teachers(data: Map<*, *>): Teachers? {
            val advisor = when (val a = data["advisor"]) {
                null -> null
                is Map<*, *> -> Teachers.Contact(text(a, "name")?.ifEmpty { null } ?: return null, text(a, "email") ?: return null,
                    text(a, "phone") ?: return null)
                else -> return null
            }
            val list = maps(data["list"], MAX_TEACHERS)?.map { t ->
                val courses = (t["courses"] as? List<*>)?.takeIf { it.size <= 12 }?.map { (it as? String)?.takeIf { s -> s.length <= MAX_TEXT } ?: return null }
                    ?: return null
                Teachers.Teacher(text(t, "name")?.ifEmpty { null } ?: return null, courses)
            } ?: return null
            if (advisor == null && list.isEmpty()) return null
            return Teachers(advisor, text(data, "term") ?: return null, list)
        }

        private fun part(saved: Saved<*>, data: Map<String, Any?>) = mapOf("saved" to saved.saved, "lang" to saved.language, "data" to data)

        private fun recordMap(book: RecordBook) = mapOf("terms" to book.terms.map { term ->
            mapOf("title" to term.title, "courses" to term.courses.map {
                mapOf("name" to it.name, "credits" to it.credits, "total" to it.total, "letter" to it.letter, "teacher" to it.teacher)
            })
        })

        private fun materialsMap(list: Materials) = mapOf("year" to list.year, "term" to list.term, "title" to list.title,
            "courses" to list.courses.map { mapOf("id" to it.id, "name" to it.name, "type" to it.type) })

        private fun teachersMap(teachers: Teachers) = mapOf("advisor" to teachers.advisor?.let { mapOf("name" to it.name, "email" to it.email, "phone" to it.phone) },
            "term" to teachers.term, "list" to teachers.list.map { mapOf("name" to it.name, "courses" to it.courses) })
    }
}
