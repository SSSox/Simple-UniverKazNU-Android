package com.univerflow.kaznu.main

import com.univerflow.kaznu.R
import com.univerflow.kaznu.web.SitePolicy
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PageTitlesTest {
    private fun of(path: String) = PageTitles.of(SitePolicy.ORIGIN + path)

    @Test fun pagesWithLongSiteHeadingsHaveShortNames() {
        assertEquals(R.string.cabinet, of("/student/bachelor/"))
        assertEquals(R.string.title_personal, of("/student/mydata/edit/"))
        assertEquals(R.string.title_request, of("/ssc/StatementPage?statementId=12"))
        assertEquals(R.string.title_requests, of("/ssc/StatementList"))
        assertEquals(R.string.title_surveys, of("/student/rating/"))
        assertEquals(R.string.title_faq, of("/my/faq"))
        assertEquals(R.string.title_password, of("/user/pass/"))
        assertEquals(R.string.title_messages, of("/my/messages/index/"))
        assertEquals(R.string.title_appeals, of("/my/appeals/index/"))
    }

    /** One questionnaire, one file's page or an unknown route keeps the site's own heading. */
    @Test fun otherPagesKeepTheSitesHeading() {
        listOf("/student/rating/12", "/ssc/Statement/5", "/student/faqs", "/my/faq/3").forEach { assertNull(it, of(it)) }
        assertNull(PageTitles.of("https://univer.kaznu.kz.evil.test/my/faq"))
        assertNull(PageTitles.of(null))
    }
}
