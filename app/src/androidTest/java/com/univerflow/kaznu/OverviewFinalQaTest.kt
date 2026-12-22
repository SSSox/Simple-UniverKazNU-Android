package com.univerflow.kaznu

import android.graphics.Bitmap
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.webkit.ProfileStore
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.univerflow.kaznu.domain.AppLanguage
import com.univerflow.kaznu.ui.DownloadsActivity
import com.univerflow.kaznu.web.MobilePageAdapter
import com.univerflow.kaznu.web.configureSecureSettings
import org.junit.After
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import java.io.ByteArrayInputStream
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * Бакалавр's grades panel after an exam, in a real WebView: a course with its exam graded shows the exam and the site's
 * total with its letter, one still before the exam shows its midterms only. Synthetic pages in their own profile; no
 * account is used. Writes qa/overview-final-{light,dark}.png, and qa/journal-final-{list,card}-{light,dark}.png for the
 * journal page, which shows the same exam and total.
 */
@RunWith(AndroidJUnit4::class)
class OverviewFinalQaTest {
    private companion object { const val PROFILE = "qa-overview-final" }
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private lateinit var scenario: ActivityScenario<DownloadsActivity>
    private lateinit var web: WebView
    private lateinit var adapter: MobilePageAdapter

    @Before fun setup() {
        scenario = ActivityScenario.launch(DownloadsActivity.intent(instrumentation.targetContext, AppLanguage.RUSSIAN))
        scenario.onActivity { activity ->
            web = WebView(activity)
            if (WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
                ProfileStore.getInstance().getOrCreateProfile(PROFILE)
                WebViewCompat.setProfile(web, PROFILE)
            }
            web.configureSecureSettings()
            activity.setContentView(web)
            adapter = MobilePageAdapter(web, allowDocumentStart = false, nativeChrome = true)
        }
    }

    @After fun close() {
        instrumentation.runOnMainSync { adapter.close(); web.destroyFixture() }
        scenario.close()
        instrumentation.runOnMainSync { if (WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) runCatching { ProfileStore.getInstance().deleteProfile(PROFILE) } }
    }

    private fun eval(source: String): String {
        val latch = CountDownLatch(1)
        var result = "null"
        instrumentation.runOnMainSync { web.evaluateJavascript(source) { result = it; latch.countDown() } }
        assertTrue("JavaScript callback", latch.await(10, TimeUnit.SECONDS))
        return result
    }

    private fun waitFor(message: String, expression: String) {
        val deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(25)
        while (System.nanoTime() < deadline) {
            if (eval("(function(){try{return !!($expression);}catch(_){return false;}})()") == "true") return
            Thread.sleep(100)
        }
        capture("overview-final-failed")
        fail(message + ": " + eval("document.documentElement.className+' '+(document.querySelector('.univer-app-overview-grades')?.textContent||'no panel')"))
    }

    private fun open(path: String) {
        val arrived = CountDownLatch(1)
        instrumentation.runOnMainSync {
            web.webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
                    val body = when (request.url.path.orEmpty().trimEnd('/')) {
                        "/student/bachelor" -> shell("<table class='mt'><tr><td class='ct'>Главная</td></tr></table>")
                        "/student/attendance/full" -> journal
                        "/student/attestation" -> attestation
                        "/student/myschedule" -> shell("<table class='schedule'><tr><th>Время</th><th>Пн</th></tr></table>")
                        else -> null
                    }
                    return WebResourceResponse("text/html", "UTF-8", if (body == null) 404 else 200,
                        if (body == null) "Not Found" else "OK", emptyMap(), ByteArrayInputStream(body.orEmpty().toByteArray()))
                }
                override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) { adapter.pageStarted(url) }
                override fun onPageFinished(view: WebView, url: String?) { adapter.apply(true, AppLanguage.RUSSIAN); arrived.countDown() }
            }
            web.loadUrl("https://univer.kaznu.kz$path")
        }
        assertTrue("Fixture navigation", arrived.await(15, TimeUnit.SECONDS))
    }

    private fun capture(name: String) {
        val painted = CountDownLatch(1)
        instrumentation.runOnMainSync {
            web.postVisualStateCallback(System.nanoTime(), object : WebView.VisualStateCallback() {
                override fun onComplete(requestId: Long) { painted.countDown() }
            })
        }
        assertTrue("Fixture painted before its screenshot", painted.await(10, TimeUnit.SECONDS))
        instrumentation.waitForIdleSync()
        Thread.sleep(400)
        val image = instrumentation.uiAutomation.takeScreenshot()
        assertNotNull(image)
        val directory = File(instrumentation.targetContext.getExternalFilesDir(null), "qa").apply { mkdirs() }
        File(directory, "$name.png").outputStream().use { image.compress(Bitmap.CompressFormat.PNG, 100, it) }
        image.recycle()
    }

    private fun dark(on: Boolean) {
        eval("window.__univerDark=$on;document.documentElement.classList.toggle('univer-app-dark',$on);window.__univerPaletteV1.sync(document,$on)")
        waitFor("Theme switched", "document.documentElement.classList.contains('univer-app-dark')===$on")
    }

    @Test fun gradedExamShowsExamAndTotalBesideCoursesBeforeTheirExam() {
        open("/student/bachelor/")
        waitFor("Exam and total drawn", "document.querySelector('.univer-app-overview-grades .univer-app-overview-score-total')")
        assertEquals("\"B+\"", eval("document.querySelector('.univer-app-overview-score-total .univer-app-overview-score-letter').textContent"))
        assertEquals("1", eval("document.querySelectorAll('.univer-app-overview-score-total').length.toString()").trim('"'))
        eval("(function(){var p=document.querySelector('.univer-app-overview-grades');window.scrollTo(0,Math.max(0,p.getBoundingClientRect().top+scrollY-24));})()")
        Thread.sleep(400)
        capture("overview-final-light")
        dark(true)
        Thread.sleep(400)
        capture("overview-final-dark")
        dark(false)
    }

    @Test fun journalShowsTheExamAndTheCourseTotal() {
        open("/student/attendance/full/")
        waitFor("Journal total drawn", "document.querySelector('.univer-app-progress-final .univer-app-progress-letter')")
        assertEquals("\"B+\"", eval("document.querySelector('.univer-app-attendance-overview-final .univer-app-overview-score-letter').textContent"))
        assertEquals("0", eval("document.querySelectorAll('.univer-app-attendance-summary')[0].querySelectorAll('.univer-app-exam').length.toString()").trim('"'))
        val list = "(function(){var p=document.querySelector('.univer-app-attendance-overview');window.scrollTo(0,Math.max(0,p.getBoundingClientRect().top+scrollY-16));})()"
        val card = "(function(){var p=document.querySelectorAll('.univer-app-attendance-summary')[0];window.scrollTo(0,Math.max(0,p.getBoundingClientRect().top+scrollY-120));})()"
        for (theme in listOf("light", "dark")) {
            if (theme == "dark") dark(true)
            eval(list); Thread.sleep(400); capture("journal-final-list-$theme")
            eval(card); Thread.sleep(400); capture("journal-final-card-$theme")
        }
        dark(false)
    }

    private fun shell(content: String) = "<html><head><meta charset='utf-8'></head><body><table class='wrappertable'><tr id='l1'><td class='header'>КазНУ</td></tr><tr id='l4'><td class='center'>$content</td></tr></table></body></html>"
    private fun course(name: String, totals: String) = "<tr><td class='ct'>$name ([РК1 + РК2 + Экз] (100)) 01.09.2026 - 20.12.2026</td></tr><tr><td class='ct'><b>$totals</b></td></tr>" + lesson(name.length)
    private fun lesson(id: Int) = "<tr><td class='ts'><a class='lt' href='/student/attendance/show/$id/2026/1'>лекция - Преподаватель</a></td></tr>" +
        "<tr><td><table class='inner'><tr><th rowspan='2'>РК1 (100)</th><th>01.09</th><th>08.09</th></tr><tr><td title='лекция 1'>9</td><td title='лекция 2'>10</td></tr></table></td></tr>"
    private val journal = shell("<table class='mt'><tr><td class='ct'>Журнал посещений и успеваемости</td></tr>" +
        course("Английский язык", "РК1 (100): 95 РК2 (100): 88") + course("Базы данных", "РК1 (100): 92 РК2 (100): 78") +
        course("Дискретная математика", "РК1 (100): 64 РК2 (100): 0") + "</table>")
    private val attestation = shell("<table class='mt'><tr><td class='ct'>Аттестация студента</td></tr><tr><td><table class='inner'><tr><th>Дисциплина</th><th>Кред.</th><th>РК1</th><th>РК2</th><th>ПА*</th><th>Сумма</th><th>GPA</th><th>Букв.</th><th>Значение</th></tr>" +
        "<tr><td>Английский язык</td><td>3</td><td>95</td><td>88</td><td>86</td><td>89</td><td>3,33</td><td>B+</td><td>хор.</td></tr>" +
        "<tr><td>Базы данных</td><td>5</td><td>92</td><td>78</td><td>0</td><td>51</td><td>0</td><td>F</td><td>неуд.</td></tr>" +
        "<tr><td>Дискретная математика</td><td>4</td><td>64</td><td>0</td><td>0</td><td>19</td><td>0</td><td>F</td><td>неуд.</td></tr></table></td></tr></table>")
}
