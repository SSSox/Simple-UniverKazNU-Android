package com.univerflow.kaznu

import com.univerflow.kaznu.data.SectionStore
import com.univerflow.kaznu.domain.SavedSections
import com.univerflow.kaznu.web.SectionMessage
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class SavedSectionsTest {
    @get:Rule val folder = TemporaryFolder()

    private val mark = "a18ae7593"
    private fun message(kind: String, data: String, owner: String = mark, lang: String = "ru") =
        "univer-sections:{\"v\":1,\"owner\":\"$owner\",\"lang\":\"$lang\",\"kind\":\"$kind\",\"data\":$data}"
    private val book = "{\"terms\":[{\"title\":\"1 Семестр\",\"courses\":[{\"name\":\"Социология\",\"credits\":\"5\",\"total\":\"90\",\"letter\":\"A-\",\"teacher\":\"Тестов А. А.\"}]}]}"
    private val umkd = "{\"year\":\"2026\",\"term\":\"1\",\"title\":\"Текущий семестр\",\"courses\":[{\"id\":\"102514\",\"name\":\"Социология\",\"type\":\"Обязательная\"}]}"
    private val teachers = "{\"advisor\":{\"name\":\"Тестова А. С.\",\"email\":\"\",\"phone\":\"\"},\"term\":\"1 Семестр\",\"list\":[{\"name\":\"Тестов А. А.\",\"courses\":[\"Социология\"]}]}"

    @Test fun `page messages become copies and anything out of shape is dropped`() {
        val copy = SectionMessage.parse(message("recbook", book))!!
        assertEquals(SavedSections.Kind.RECORD_BOOK, copy.kind)
        assertEquals("Тестов А. А.", (copy.data as SavedSections.RecordBook).terms[0].courses[0].teacher)
        val list = SectionMessage.parse(message("umkd", umkd))!!.data as SavedSections.Materials
        assertEquals("/student/umkd/102514/2026/1", list.path(list.courses[0]))
        assertNotNull(SectionMessage.parse(message("teachers", teachers)))
        assertNull(SectionMessage.parse(message("recbook", book, owner = "")))
        listOf("acc-1", "a", "A1", "a123456789", "a12g").forEach { assertNull("only a mark's shape: $it", SectionMessage.parse(message("recbook", book, owner = it))) }
        assertTrue(SavedSections.coursePath(list.path(list.courses[0])))
        listOf("/student/umkd/1/2026/1/../../user/logout", "/user/logout", "//evil.test/student/umkd/1/2026/1", "/student/umkd/1/2026/1?x")
            .forEach { assertFalse("not a course address: $it", SavedSections.coursePath(it)) }
        assertNull(SectionMessage.parse(message("recbook", book, lang = "de")))
        assertNull("a course number is digits only", SectionMessage.parse(message("umkd", umkd.replace("102514", "../x"))))
        assertNull(SectionMessage.parse(message("umkd", umkd.replace("\"2026\"", "\"26/../x\""))))
        assertNull(SectionMessage.parse(message("recbook", book.replace("Социология", "x".repeat(201)))))
        assertNull(SectionMessage.parse(message("notes", book)))
        assertNull(SectionMessage.parse("univer-sections:[]"))
    }

    @Test fun `the native mark is the page's mark and pages map to their copy`() {
        assertEquals(mark, SavedSections.mark(" Student01 "))
        assertEquals("ab795433b", SavedSections.mark("Тест.Аккаунт"))
        assertEquals("", SavedSections.mark("  "))
        assertEquals(SavedSections.Kind.RECORD_BOOK, SavedSections.kindOf("/student/recbook/"))
        assertEquals(SavedSections.Kind.MATERIALS, SavedSections.kindOf("/student/umkd"))
        assertEquals(SavedSections.Kind.TEACHERS, SavedSections.kindOf("/student/advicer/"))
        assertNull(SavedSections.kindOf("/student/umkd/102514/2026/1"))
        assertNull(SavedSections.kindOf(null))
    }

    @Test fun `the store keeps one account's copies with their date and language`() {
        val store = SectionStore(folder.root.resolve("sections.json"))
        store.keep(SectionMessage.parse(message("recbook", book))!!, store.generation, now = 1000)
        store.keep(SectionMessage.parse(message("teachers", teachers, lang = "kz"))!!, store.generation, now = 2000)
        val kept = store.read(mark)!!
        assertEquals(1000L, kept.recordBook!!.saved)
        assertEquals("kz", kept.teachers!!.language)
        assertNull("a copy read in another language is not shown", kept.inLanguage("ru")!!.teachers)
        assertNull(kept.inLanguage("en"))
        assertNotNull(kept.inLanguage("kz")!!.teachers)
    }

    @Test fun `another account's copy replaces the file, and a known other owner deletes it`() {
        val file = folder.root.resolve("sections.json")
        val store = SectionStore(file)
        store.keep(SectionMessage.parse(message("recbook", book))!!, store.generation)
        store.keep(SectionMessage.parse(message("umkd", umkd, owner = "a1234567"))!!, store.generation)
        val kept = store.read()!!
        assertEquals("a1234567", kept.owner)
        assertNull("the first account's record book is gone", kept.recordBook)
        assertNull(store.read(mark))
        assertFalse(file.exists())
    }

    @Test fun `sign-out erases the file and a write that began before it is dropped`() {
        val file = folder.root.resolve("sections.json")
        val store = SectionStore(file)
        val since = store.generation
        store.keep(SectionMessage.parse(message("recbook", book))!!, since)
        store.erase()
        assertFalse(file.exists())
        assertNull(store.keep(SectionMessage.parse(message("umkd", umkd))!!, since))
        assertNull(store.read())
        assertTrue(store.keep(SectionMessage.parse(message("umkd", umkd))!!, store.generation) != null)
    }

    @Test fun `a damaged or oversized file reads as nothing`() {
        val file = folder.root.resolve("sections.json")
        file.writeText("{\"v\":1,\"owner\":")
        assertNull(SectionStore(file).read())
        file.writeText(" ".repeat(SectionStore.MAX_SIZE + 1))
        assertNull(SectionStore(file).read())
    }
}
