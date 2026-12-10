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
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * What each grade was given for, in a real WebView: the journal lists the teacher's label with the topic and maximum from
 * the student's syllabus, and Бакалавр lists the latest grades. Synthetic pages in their own profile; no account is used.
 */
@RunWith(AndroidJUnit4::class)
class JournalWorksQaTest {
    private companion object { const val PROFILE = "qa-journal-works" }
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private lateinit var scenario: ActivityScenario<DownloadsActivity>
    private lateinit var web: WebView
    private lateinit var adapter: MobilePageAdapter
    private val requested = CopyOnWriteArrayList<String>()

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
        capture("works-failed")
        fail(message + ": " + eval("JSON.stringify({adapted:document.documentElement.className,works:document.querySelectorAll('.univer-app-work').length,note:document.querySelector('.univer-app-work-note')?.textContent})"))
    }

    private fun open(path: String) {
        val arrived = CountDownLatch(1)
        instrumentation.runOnMainSync {
            web.webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
                    val route = request.url.path.orEmpty().trimEnd('/')
                    requested.add(route)
                    val body = when (route) {
                        "/student/attendance/full/2026/1", "/student/attendance/full" -> journalPage
                        "/student/bachelor" -> shell("<table class='inner'><tr><td><li>Отделение: </li></td><td>русское</td><td><li>Специальность: </li></td><td>6B01234 Синтетическая безопасность</td></tr></table><table class='mt'><tr><td>Главная</td></tr></table>")
                        "/student/umkd/0/2026/1" -> courses
                        "/student/umkd/7001/2026/1" -> shell("<a href='/student/interactive/syllabus/print/9001/2'>Силлабус</a>")
                        "/student/interactive/syllabus/print/9001/2" -> syllabus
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
        Thread.sleep(150)
        val image = instrumentation.uiAutomation.takeScreenshot()
        assertNotNull(image)
        val directory = File(instrumentation.targetContext.getExternalFilesDir(null), "qa").apply { mkdirs() }
        File(directory, "$name.png").outputStream().use { image.compress(Bitmap.CompressFormat.PNG, 100, it) }
        image.recycle()
    }

    private fun scrollTo(selector: String) {
        // Only the picture: what stands above the list is hidden so the list is on the first screen.
        eval("(function(){var t=document.querySelector('$selector');var s=document.querySelector('.univer-app-attendance-tools');if(s)s.style.display='none';window.scrollTo(0,0);window.scrollTo(0,Math.max(0,t.getBoundingClientRect().top+window.scrollY-140));})()")
        Thread.sleep(400)
    }

    private fun dark(on: Boolean) {
        eval("window.__univerDark=$on;document.documentElement.classList.toggle('univer-app-dark',$on);window.__univerPaletteV1.sync(document,$on)")
        waitFor("Theme switched", "document.documentElement.classList.contains('univer-app-dark')===$on")
    }

    private fun width(dp: Int) = instrumentation.runOnMainSync {
        web.layoutParams = web.layoutParams.apply { this.width = (dp * web.resources.displayMetrics.density).toInt(); this.height = android.view.ViewGroup.LayoutParams.MATCH_PARENT }
    }

    @Test fun journalNamesWhatEachGradeWasGivenForAndBachelorListsTheLatest() {
        open("/student/attendance/full/2026/1")
        waitFor("The journal adapted", "document.documentElement.classList.contains('univer-mobile')")
        waitFor("The class log toggle", "document.querySelector('.univer-app-attendance-details-toggle')")
        waitFor("The class log is open", "(function(){var b=document.querySelector('.univer-app-attendance-details-toggle');if(b.getAttribute('aria-expanded')!=='true')b.click();return b.getAttribute('aria-expanded')==='true'})()")
        waitFor("The syllabus topics reached the grades", "document.querySelector('.univer-app-work-topic')?.textContent.includes('Источники по истории степи')")
        assertEquals("true", eval("Array.from(document.querySelectorAll('.univer-app-work')).some(li=>li.textContent.includes('в силлабусе нет такого занятия'))"))
        assertEquals("\"Темы взяты из вашего силлабуса по номеру занятия. В журнале их нет.\"", eval("document.querySelector('.univer-app-work-note').textContent"))
        listOf(360, 320).forEach { dp ->
            width(dp)
            waitFor("No page-wide overflow at $dp dp", "document.documentElement.scrollWidth<=innerWidth+2")
            scrollTo(".univer-app-work")
            capture("works-journal-$dp-light")
        }
        dark(true)
        scrollTo(".univer-app-work")
        capture("works-journal-320-dark")

        width(320)
        open("/student/bachelor/")
        waitFor("Latest grades panel with a topic", "document.querySelector('.univer-app-overview-recent-list')?.textContent.includes('Источники по истории степи')")
        assertEquals("3", eval("document.querySelectorAll('.univer-app-overview-recent-list>li').length.toString()").trim('"'))
        scrollTo(".univer-app-overview-recent")
        capture("works-bachelor-320-dark")
        dark(false)
        capture("works-bachelor-320-light")
        instrumentation.runOnMainSync { adapter.apply(false, AppLanguage.RUSSIAN) }
        waitFor("Original removes the lists", "!document.querySelector('.univer-app-work,.univer-app-overview-recent')")
        assertTrue("Only observed GET pages: $requested", requested.filter { it != "/favicon.ico" }.all { it.startsWith("/student/") })
    }

    private fun shell(content: String) = "<html><head><meta charset='utf-8'></head><body><table class='wrappertable'><tr id='l1'><td class='header'>КазНУ</td></tr><tr id='l4'><td class='center'>$content</td></tr></table></body></html>"
    private val courses = shell("""<table class="mt"><tr><td><table class="inner"><tr><th></th><th>Дисциплина</th><th>Тип</th></tr>
        <tr class="link" id="7001"><td></td><td>История</td><td>Обязательная</td></tr></table></td></tr></table>""")

    private fun matrix(id: String, period: String, cells: List<Triple<String, String, String>>) =
        "<div class='inner'><table class='inner' id='$id'><tr><th rowspan='2' title='$period'>$period</th>" + cells.joinToString("") { "<th>${it.first}</th>" } +
            "<th></th><th>Сумма</th></tr><tr>" + cells.joinToString("") { "<td title='${it.second}'>${it.third}</td>" } + "<td title=''></td><td>0</td></tr></table></div>"
    private fun lesson(name: String, tables: String) = "<tr><td class='lt'></td><td class='ts'><a class='lt' href='/student/attendance/show/1/2026/1'>$name - Образцов О. О. (Русский)</a></td><td class='rt'></td></tr><tr><td colspan='3'>$tables</td></tr>"
    private val journalPage = "<html><head><meta charset='utf-8'></head><body><script>try{localStorage.setItem('univer.app.account.v1','qa')}catch(e){}</script>" +
        "<table class='wrappertable'><tr id='l1'><td class='header'>КазНУ</td></tr><tr id='l4'><td class='center'><table class='mt'><tr><td class='ct'>Журнал посещений и успеваемости</td></tr>" +
        "<tr><td class='ct'>История ([РК1 + РК2 + Экз] (100)) 01.09.2026 - 12.12.2026</td></tr>" +
        lesson("лекция", matrix("lectures", "РК1 (100)", listOf(Triple("15.09", "", "")))) +
        lesson("семинар", matrix("seminars", "РК1 (100)", listOf(Triple("19.10", "семинар 2", "20"), Triple("23.10", "семинар 9", "7"), Triple("30.10", "семинар 3", "н")))) +
        lesson("СРО/СРОП", matrix("sro", "РК2 (100)", listOf(Triple("05.11", "СРО/СРОП 8", "19")))) +
        "<tr><td class='ct'><b>РК1 (100): </b>27 <b>РК2 (100): </b>19</td></tr></table></td></tr></table></body></html>"
    private val syllabus: String get() {
        fun entry(type: String, name: String, topic: String, score: Int) = "<tr><td><div><div><div>$type:</div><div><div>$name</div></div></div><div><div><div><div>$topic</div></div></div></div><div><div>$score</div></div></div></td></tr>"
        fun week(n: Int, rows: String) = "<tr><td class='it'>$n</td><td colspan='3'><table class='full-width'><tbody>$rows</tbody></table></td></tr>"
        return "<div id='content'><table class='students'><tbody><tr><td class='label'>Академический год</td><td class='text'>2026</td></tr><tr><td class='label'>Образовательная программа</td><td class='text'>Группа №: 1 (Образовательная программа: 6B01234 Синтетическая программа, Языковое отделение: русское);</td></tr></tbody></table><table class='students'><tbody>" +
            week(2, entry("семинар", "семинар 2", "Источники по истории степи", 25)) +
            week(8, entry("СРО/СРОП", "СРО/СРОП 8", "Эссе о городах Великого шёлкового пути и торговых связях между оазисами Средней Азии", 20)) + "</tbody></table></div>"
    }
}
