package com.univerflow.kaznu.grades

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class JournalFetchTest {
    @Test
    fun readsQuotedAndPlainCharsets() {
        assertEquals("windows-1251", JournalFetch.encoding("text/html; charset=\"windows-1251\"").name().lowercase())
        assertEquals("windows-1251", JournalFetch.encoding("text/html;Charset=windows-1251").name().lowercase())
        assertEquals("UTF-8", JournalFetch.encoding("text/html").name())
        assertEquals("UTF-8", JournalFetch.encoding("text/html; charset=no-such-set").name())
    }

    @Test
    fun seesTheSignInFormWhateverItsQuoting() {
        assertTrue(JournalFetch.loginPage("<form id=\"login_frm\">"))
        assertTrue(JournalFetch.loginPage("<form id='login_frm'>"))
        assertTrue(JournalFetch.loginPage("<form ID=login_frm method=post>"))
        assertFalse(JournalFetch.loginPage("<form id=\"login_frm2\">"))
        assertFalse(JournalFetch.loginPage("<table class=\"mt\">"))
        assertFalse(JournalFetch.loginPage("<div data-id=\"login_frm\">"))
        assertFalse(JournalFetch.loginPage("<form id=\"login_frm-x\">"))
    }

    @Test
    fun pageTextBecomesOneLineLiteral() {
        val literal = jsLiteral("a\u2028b\u2029c\n\"d")
        assertFalse(literal.contains('\u2028') || literal.contains('\u2029') || literal.contains('\n'))
        assertTrue(literal.contains("\\u2028") && literal.contains("\\u2029"))
    }
}
