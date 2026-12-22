package com.univerflow.kaznu.web

import org.junit.Assert.*
import org.junit.Test
import com.univerflow.kaznu.domain.AppLanguage
import com.univerflow.kaznu.domain.StartPage

class SitePolicyTest {
    @Test fun onlyExplicitUserNavigationCanLaunchAnExternalApplication() {
        val target = "https://example.org/lecture"
        assertTrue(SitePolicy.externalNavigation(target, true, false, "GET"))
        assertFalse(SitePolicy.externalNavigation(target, false, true, "GET"))
        assertFalse(SitePolicy.externalNavigation(target, true, true, "GET"))
        assertFalse(SitePolicy.externalNavigation(target, true, false, "POST"))
        listOf("javascript:alert(1)", "intent://example.org/", "file:///sdcard/a", "https://user@example.org/",
            "http:relative", "https:///missing-host", "https://example.org/\n").forEach {
            assertFalse(it, SitePolicy.externalNavigation(it, true, false, "GET"))
        }
        assertTrue(SitePolicy.external("mailto:help@example.org"))
        assertTrue(SitePolicy.external("tel:+77001234567"))
    }
    @Test fun onlyTheJournalItselfGivesTheBackgroundCheckItsBase() {
        assertTrue(SitePolicy.journalPage("https://univer.kaznu.kz/student/attendance/full/"))
        assertTrue(SitePolicy.journalPage("https://univer.kaznu.kz/student/attendance/full/2026/1/"))
        for (url in listOf("https://univer.kaznu.kz/student/attendance/", "http://univer.kaznu.kz/student/attendance/full/",
            "https://univer.kaznu.kz.example.com/student/attendance/full/", "https://univer.kaznu.kz/student/myschedule/",
            "https://univer.kaznu.kz/student/attendance/fullX/", null))
            assertFalse(url, SitePolicy.journalPage(url))
        assertTrue(SitePolicy.gradesPage("https://univer.kaznu.kz/student/bachelor/"))
        assertTrue(SitePolicy.gradesPage("https://univer.kaznu.kz/student/attendance/full/"))
        assertFalse(SitePolicy.gradesPage("https://univer.kaznu.kz/student/bachelor/umkd/"))
        assertFalse(SitePolicy.gradesPage("https://univer.kaznu.kz/student/myschedule/"))
    }

    @Test fun aNewSessionStartsThroughTheFlagOfTheAppLanguage() {
        // Without the server session the site answers in Kazakh: the first request sets the chosen language.
        assertEquals("https://univer.kaznu.kz/lang/change/ru/", SitePolicy.startUrl(null, AppLanguage.RUSSIAN))
        assertEquals("https://univer.kaznu.kz/lang/change/en/", SitePolicy.startUrl("_ga=GA1.1; user_login=x", AppLanguage.ENGLISH))
        assertEquals("https://univer.kaznu.kz/lang/change/kz/", SitePolicy.startUrl("", AppLanguage.KAZAKH))
        // An existing session keeps its language and opens the start page directly.
        assertEquals(SitePolicy.startPageUrl(StartPage.DEFAULT), SitePolicy.startUrl("_ga=GA1.1; ASP.NET_SessionId=abc; cookiesession1=x", AppLanguage.RUSSIAN))
        assertEquals("https://univer.kaznu.kz/lang/change/ru/", SitePolicy.startUrl("my.ASP.NET_SessionId=abc", AppLanguage.RUSSIAN))
    }

    @Test fun onlyExactFlagRoutesSelectAppLanguage() {
        assertEquals(AppLanguage.KAZAKH, SitePolicy.languageChange(SitePolicy.ORIGIN + "/lang/change/kz/"))
        assertEquals(AppLanguage.RUSSIAN, SitePolicy.languageChange(SitePolicy.ORIGIN + "/lang/change/ru"))
        assertEquals(AppLanguage.ENGLISH, SitePolicy.languageChange(SitePolicy.ORIGIN + "/lang/change/en/"))
        listOf("https://evil.test/lang/change/en/", "http://univer.kaznu.kz/lang/change/en/",
            "${SitePolicy.ORIGIN}/student/transcript/6/", "${SitePolicy.ORIGIN}/lang/change/fr/",
            "${SitePolicy.ORIGIN}/lang/change/en/extra", "${SitePolicy.ORIGIN}/lang/change/%65n/").forEach {
            assertNull(it, SitePolicy.languageChange(it))
        }
    }
    @Test fun printRoutesIncludeLanguagesAndSemestersButExcludeActionsAndDownloads() {
        listOf("/student/iup/0", "/student/iup/1/2/", "/student/transcript/", "/student/transcript/2/",
            "/student/recbook/6/", "/student/interactive/syllabus/print/8843/2").forEach {
            assertTrue(it, SitePolicy.printDocument(SitePolicy.ORIGIN + it))
        }
        listOf("/student/umkd/get/42/99/2026/1", "/student/profile/", "/student/contract/list/",
            "/student/transcript/delete", "/student/interactive/syllabus/list/").forEach {
            assertFalse(it, SitePolicy.printDocument(SitePolicy.ORIGIN + it))
        }
    }
    /** The home tab is Бакалавр: it opens it and is lit only there; the news light their own drawer item. */
    @Test fun homeTabOpensBachelorAndIsLitOnlyThere() {
        assertEquals("https://univer.kaznu.kz/student/bachelor/", AppSection.HOME.url)
        assertEquals(AppSection.HOME, SitePolicy.section(SitePolicy.ORIGIN + "/student/bachelor/"))
        assertEquals(AppSection.HOME, SitePolicy.section(SitePolicy.ORIGIN + "/student/bachelor"))
        for (other in listOf("/ssc/", "/student/bachelor/x", "/student/bachelors/", "/newsx/", "/news/student/1/x"))
            assertNull(other, SitePolicy.section(SitePolicy.ORIGIN + other))
        // The news are a drawer item of their own (the bottom bar has no news tab).
        for (news in listOf("/", "/news/student/1/", "/news/student/2", "/my/news/", "/my/news/3"))
            assertEquals(news, AppSection.NEWS, SitePolicy.section(SitePolicy.ORIGIN + news))
        assertEquals(AppSection.GPA, SitePolicy.section(SitePolicy.ORIGIN + "/my/calculatorgpa/"))
        assertEquals(AppSection.PLAN, SitePolicy.section(SitePolicy.ORIGIN + "/student/educplan/"))
        assertEquals(AppSection.EXAMS, SitePolicy.section(SitePolicy.ORIGIN + "/student/myexam/schedule/"))
        assertEquals(AppSection.EXAMS, SitePolicy.section(SitePolicy.ORIGIN + "/student/myexam/schedule/2026/1"))
        assertNull(SitePolicy.section(SitePolicy.ORIGIN + "/student/mymidterm/schedule/"))
        assertEquals(AppSection.DEBTS, SitePolicy.section(SitePolicy.ORIGIN + "/student/fail/"))
        assertEquals(AppSection.RETAKES, SitePolicy.section(SitePolicy.ORIGIN + "/student/failfx/"))
        assertEquals(AppSection.ADVISOR, SitePolicy.section(SitePolicy.ORIGIN + "/student/advicer/"))
        assertNull(SitePolicy.section("https://univer.kaznu.kz.evil.test/student/bachelor/"))
        // The news stay the site's own start route, and a chosen start page keeps its address.
        assertEquals("https://univer.kaznu.kz/", SitePolicy.HOME)
        assertEquals(SitePolicy.HOME, SitePolicy.startPageUrl(StartPage.NEWS))
    }
    @Test fun drawerSectionsFollowTheCurrentStudentRoute() {
        assertEquals(AppSection.SCHEDULE, SitePolicy.section(SitePolicy.ORIGIN + "/student/myschedule/2026/1"))
        assertEquals(AppSection.JOURNAL, SitePolicy.section(SitePolicy.ORIGIN + "/student/attendance/full/2026/1"))
        assertEquals(AppSection.MATERIALS, SitePolicy.section(SitePolicy.ORIGIN + "/student/umkd/42/2026/1"))
        assertEquals(AppSection.ATTESTATION, SitePolicy.section(SitePolicy.ORIGIN + "/student/attestation/2025/2"))
        assertEquals(AppSection.DISTANCE, SitePolicy.section(SitePolicy.ORIGIN + "/student/discussion/task/list/536582/101966/2026/1/9/"))
        assertNull(SitePolicy.section(SitePolicy.ORIGIN + "/student/attestations/"))
        assertEquals("https://univer.kaznu.kz/student/discussion/index/", AppSection.DISTANCE.url)
        assertNull(SitePolicy.section(SitePolicy.ORIGIN + "/student/myschedulex/"))
        assertNull(SitePolicy.section("https://univer.kaznu.kz.evil.test/student/myschedule/"))
        assertEquals("https://univer.kaznu.kz/student/attendance/full/", AppSection.JOURNAL.url)
    }
    @Test fun documentRoutingRejectsOffOriginAndUnsafeProtocols() {
        listOf("http://univer.kaznu.kz/student/transcript/", "https://univer.kaznu.kz.evil.test/student/transcript/",
            "https://user@univer.kaznu.kz/student/transcript/", "https://univer.kaznu.kz:8443/student/transcript/",
            "javascript:alert(1)").forEach { assertFalse(it, SitePolicy.printDocument(it)) }
    }
    @Test fun windowsRoutesForNewsSchedulePrintAndGuides() {
        assertEquals(SitePolicy.ORIGIN + "/news/student", SitePolicy.newsShortcut(SitePolicy.ORIGIN + "/"))
        assertEquals(SitePolicy.ORIGIN + "/news/student/3", SitePolicy.newsShortcut(SitePolicy.ORIGIN + "/my/news/3"))
        assertEquals(SitePolicy.ORIGIN + "/news/student", SitePolicy.newsShortcut(SitePolicy.ORIGIN + "/my/news/1"))
        // The menu of /my/… pages links to an address the site answers with 404.
        listOf("/my/monrknews/", "/my/monrknews").forEach {
            assertEquals(SitePolicy.ORIGIN + "/student/monrknews/", SitePolicy.newsShortcut(SitePolicy.ORIGIN + it))
        }
        assertNull(SitePolicy.newsShortcut(SitePolicy.ORIGIN + "/student/monrknews/"))
        assertNull(SitePolicy.newsShortcut("https://univer.kaznu.kz.evil.test/my/monrknews/"))
        assertNull(SitePolicy.newsShortcut(SitePolicy.ORIGIN + "/?lang=kz"))
        assertNull(SitePolicy.newsShortcut(SitePolicy.ORIGIN + "/student/bachelor/"))
        assertNull(SitePolicy.newsShortcut("https://univer.kaznu.kz.evil.test/"))
        assertTrue(SitePolicy.printDocument(SitePolicy.ORIGIN + "/student/myschedule/print/2026/1"))
        assertTrue(SitePolicy.documentDownload(SitePolicy.ORIGIN + "/files/guide/Student_Guide.PDF"))
        assertTrue(SitePolicy.documentDownload(SitePolicy.ORIGIN + "/student/umkd/get/1/2/2026/1"))
        assertFalse(SitePolicy.documentDownload(SitePolicy.ORIGIN + "/student/umkd/"))
        assertFalse(SitePolicy.documentDownload("https://example.org/guide.pdf"))
    }
    @Test fun onlySectionPagesAreReopenedAfterAnAutomaticLogin() {
        listOf("/student/umkd/", "/student/myschedule/2026/1", "/student/attendance/full/", "/ssc/UserServiceList", "/news/student/3").forEach {
            assertTrue(it, SitePolicy.resumable(SitePolicy.ORIGIN + it))
        }
        listOf("/", "/my/news/2", "/user/login", "/user/logout", "/user/loginMoodle", "/lang/change/kz/",
            "/student/attentionStudents/12", "/student/attention", "/student/umkd/get/1/2/2026/1", "/student/transcript/",
            "/files/guide.pdf").forEach { assertFalse(it, SitePolicy.resumable(SitePolicy.ORIGIN + it)) }
        assertFalse(SitePolicy.resumable("https://evil.test/student/umkd/"))
        assertTrue(SitePolicy.loginPage(SitePolicy.ORIGIN + "/user/login?ReturnUrl=%2F"))
        assertFalse("Moodle's entry is not the session-ended form", SitePolicy.loginPage(SitePolicy.ORIGIN + "/user/loginMoodle"))
    }
    @Test fun onlyAPlainPageOnANamedHostIsATeachersLink() {
        listOf("https://drive.google.com/file/d/1/view", "http://lib.kaznu.kz/book?id=3", "https://moodle.kaznu.kz/course/view.php?id=7",
            "https://xn--80ak6aa92e.xn--p1ai/").forEach { assertTrue(it, SitePolicy.studyLink(it)) }
        listOf("https://univer.kaznu.kz/student/umkd/", "https://UNIVER.kaznu.kz/x", "mailto:a@example.org", "tel:+7700",
            "https://user@example.org/", "https://192.168.1.10/", "https://0x7f.1/", "https://[::1]/", "https://localhost/",
            "https://example.org./", "ftp://example.org/", "javascript:alert(1)", "https://example.org/\n", null)
            .forEach { assertFalse(it.toString(), SitePolicy.studyLink(it)) }
        listOf("http://printer.local/a", "https://wiki.internal/x", "http://router.lan/", "https://box.LOCALHOST/")
            .forEach { assertFalse("a local network name: $it", SitePolicy.studyLink(it)) }
        val material = "https://univer.kaznu.kz/student/umkd/get/3321866/99281/2026/1"
        assertTrue(SitePolicy.materialLink(material, "https://drive.google.com/file/d/1/view"))
        assertFalse(SitePolicy.materialLink(material, "https://univer.kaznu.kz/student/umkd/"))
        assertFalse(SitePolicy.materialLink("https://univer.kaznu.kz/files/guide.pdf", "https://drive.google.com/x"))
        assertFalse(SitePolicy.materialLink("https://univer.kaznu.kz.evil.test/student/umkd/get/1/2/2026/1", "https://drive.google.com/x"))
    }
    @Test fun onlyTheSuppliedNoticePageOnTheTrustedOriginIsTheReadNotice() {
        listOf("/student/attentionStudents/12", "/student/attentionStudents/12/", "/student/attentionStudents/7?from=menu").forEach {
            assertTrue(it, SitePolicy.readNotice(SitePolicy.ORIGIN + it))
        }
        listOf("/student/attention", "/student/attentionStudents/", "/student/attentionStudents/12/edit", "/student/attentionStudents/x",
            "/student/umkd/").forEach { assertFalse(it, SitePolicy.readNotice(SitePolicy.ORIGIN + it)) }
        assertFalse(SitePolicy.readNotice("https://univer.kaznu.kz.evil.test/student/attentionStudents/12"))
        assertFalse(SitePolicy.readNotice("http://univer.kaznu.kz/student/attentionStudents/12"))
        assertFalse(SitePolicy.readNotice(null))
    }
    @Test fun onlyTheSitesOwnRouteIsTheOnlineTest() {
        assertTrue(SitePolicy.onlineTest("https://univer.kaznu.kz/student/AuthorizationOnOnlineTestForm"))
        assertTrue(SitePolicy.onlineTest("https://univer.kaznu.kz/student/authorizationononlinetestform/"))
        listOf("https://univer.kaznu.kz/student/AuthorizationOnOnlineTestForm/1", "https://univer.kaznu.kz/student/TestList",
            "http://univer.kaznu.kz/student/AuthorizationOnOnlineTestForm", "https://univer.kaznu.kz.evil.test/student/AuthorizationOnOnlineTestForm", null)
            .forEach { assertFalse(it.toString(), SitePolicy.onlineTest(it)) }
    }
    @Test fun onlyTheExactPortalOverHttpsIsTheOnlineTestsExit() {
        listOf("https://online-test.kaznu.kz/Account/LoginFromUniver?token=abc", "https://ONLINE-TEST.kaznu.kz/", "https://online-test.kaznu.kz:443/x")
            .forEach { assertTrue(it, SitePolicy.onlineTestPortal(it)) }
        listOf("http://online-test.kaznu.kz/x", "https://online-test.kaznu.kz:8443/x", "https://online-test.kaznu.kz.evil.test/x",
            "https://evil-online-test.kaznu.kz/x", "https://user@online-test.kaznu.kz/x", "https://online-test.kaznu.kz@evil.test/x",
            "https://online-test.kaznu.kz/x\nSet-Cookie:a", "https://univer.kaznu.kz/student/AuthorizationOnOnlineTestForm", "javascript:alert(1)", null)
            .forEach { assertFalse(it.toString(), SitePolicy.onlineTestPortal(it)) }
    }
    @Test fun onlyTheArmedServerRedirectAfterTheStudentsTapOpensThePortal() {
        val portal = "https://online-test.kaznu.kz/Account/LoginFromUniver?token=abc"
        assertTrue(SitePolicy.onlineTestExit(portal, "GET", redirect = true, armed = true))
        assertFalse(SitePolicy.onlineTestExit(portal, "GET", redirect = false, armed = true))
        assertFalse(SitePolicy.onlineTestExit(portal, "GET", redirect = true, armed = false))
        assertFalse(SitePolicy.onlineTestExit(portal, "POST", redirect = true, armed = true))
        assertFalse(SitePolicy.onlineTestExit("https://moodle.kaznu.kz/login", "GET", redirect = true, armed = true))
        val route = "https://univer.kaznu.kz/student/AuthorizationOnOnlineTestForm"
        assertTrue(SitePolicy.onlineTestTap(route, "GET", userGesture = true, redirect = false))
        assertFalse(SitePolicy.onlineTestTap(route, "GET", userGesture = false, redirect = false))
        assertFalse(SitePolicy.onlineTestTap(route, "GET", userGesture = true, redirect = true))
        assertFalse(SitePolicy.onlineTestTap("https://univer.kaznu.kz/student/TestList", "GET", userGesture = true, redirect = false))
    }
    @Test fun thePortalOpensInTheLinkWindowUnlessLinksGoToTheBrowser() {
        val portal = "https://online-test.kaznu.kz/Account/LoginFromUniver?token=abc"
        assertEquals(LinkOpening.APP, LinkPolicy.open(portal, preferBrowser = false, windowAvailable = true))
        assertEquals(LinkOpening.BROWSER, LinkPolicy.open(portal, preferBrowser = true, windowAvailable = true))
    }
    @Test fun theChosenStartPageOpensOnlyWithASessionAndBachelorIsTheDefault() {
        val session = "ASP.NET_SessionId=abc; _ga=1"
        assertEquals("https://univer.kaznu.kz/student/bachelor/", SitePolicy.startUrl(session, AppLanguage.RUSSIAN))
        assertEquals("https://univer.kaznu.kz/", SitePolicy.startUrl(session, AppLanguage.RUSSIAN, StartPage.NEWS))
        assertEquals("https://univer.kaznu.kz/student/bachelor/", SitePolicy.startUrl(session, AppLanguage.RUSSIAN, StartPage.BACHELOR))
        // Without the server session the flag link comes first, whatever the choice, so no Kazakh page shows.
        assertEquals("https://univer.kaznu.kz/lang/change/en/", SitePolicy.startUrl(null, AppLanguage.ENGLISH, StartPage.BACHELOR))
        assertTrue(SitePolicy.hasSession(session))
        assertFalse(SitePolicy.hasSession("_ga=1"))
        assertTrue(SitePolicy.trusted(SitePolicy.startPageUrl(StartPage.BACHELOR)))
        assertEquals(PageShape.BACHELOR, PageShapes.of(SitePolicy.startPageUrl(StartPage.BACHELOR)))
        assertEquals(PageShape.NEWS, PageShapes.of(SitePolicy.startPageUrl(StartPage.NEWS)))
        // Nothing saved (a new install, or an update by someone who never chose) opens Бакалавр; a saved choice of news stays.
        assertEquals(StartPage.BACHELOR, StartPage.fromCode(null))
        assertEquals(StartPage.BACHELOR, StartPage.fromCode("unknown"))
        assertEquals(StartPage.NEWS, StartPage.fromCode(StartPage.NEWS.code))
        assertEquals(StartPage.BACHELOR, StartPage.fromCode(StartPage.BACHELOR.code))
    }

    @Test fun logoutIsRecognisedWhateverTheCaseOrEncodingOfItsPath() {
        listOf("https://univer.kaznu.kz/user/logout", "https://univer.kaznu.kz/User/Logout/",
            "https://univer.kaznu.kz/user/log%6Fut").forEach { assertTrue(it, SitePolicy.logout(it)) }
        listOf("https://univer.kaznu.kz/user/login", "https://evil.test/user/logout",
            "https://univer.kaznu.kz/user/logout/x").forEach { assertFalse(it, SitePolicy.logout(it)) }
    }
}
