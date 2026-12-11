package com.univerflow.kaznu

import android.graphics.Bitmap
import android.view.View
import android.view.ViewGroup
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.core.view.GravityCompat
import androidx.drawerlayout.widget.DrawerLayout
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.webkit.ProfileStore
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.google.android.material.appbar.MaterialToolbar
import com.google.android.material.bottomnavigation.BottomNavigationView
import com.univerflow.kaznu.domain.AppLanguage
import com.univerflow.kaznu.domain.HomeShortcuts
import com.univerflow.kaznu.web.MobilePageAdapter
import com.univerflow.kaznu.web.ShortcutBridge
import com.univerflow.kaznu.web.configureSecureSettings
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.io.ByteArrayInputStream
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * Release and README pictures: the app's own bar, bottom bar and menu around synthetic pages. The pages run in their
 * own WebView profile laid over the site's area, so nothing of the configured account is drawn or changed, and every
 * request is answered locally. Writes qa/release-*.png.
 */
@RunWith(AndroidJUnit4::class)
class ReleaseShotsQaTest {
    private companion object { const val PROFILE = "qa-release-shots" }
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private lateinit var web: WebView
    private lateinit var adapter: MobilePageAdapter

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
        throw AssertionError(message + ": " + eval("document.documentElement.className+' '+document.querySelectorAll('.univer-app-quick a').length"))
    }

    private fun open(path: String) {
        val arrived = CountDownLatch(1)
        instrumentation.runOnMainSync {
            web.webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
                    val body = when (request.url.path.orEmpty().trimEnd('/')) {
                        "/student/bachelor" -> bachelor
                        "/student/myschedule" -> schedule
                        "/student/attendance/full", "/student/attendance/full/2026/1" -> journal
                        "/student/attestation" -> attestation
                        "/my/calculatorgpa" -> calculator
                        else -> null
                    }
                    if (request.url.path.orEmpty().endsWith(".png")) {
                        val shapes = when (request.url.lastPathSegment) {
                            "kz.png" -> "<rect width='24' height='16' fill='#00a9ce'/><circle cx='12' cy='8' r='4' fill='#ffd046'/>"
                            "ru.png" -> "<rect width='24' height='16' fill='white'/><path d='M0 8h24' stroke='#2456a4' stroke-width='5'/><path d='M0 13h24' stroke='#d84247' stroke-width='5'/>"
                            "en.png" -> "<rect width='24' height='16' fill='#2456a4'/><path d='M0 8h24M12 0v16' stroke='white' stroke-width='4'/><path d='M0 8h24M12 0v16' stroke='#d84247' stroke-width='2'/>"
                            else -> "<rect width='24' height='16' fill='#cfd8e3'/>"
                        }
                        return WebResourceResponse("image/svg+xml", "UTF-8", ByteArrayInputStream("<svg xmlns='http://www.w3.org/2000/svg' width='24' height='16'>$shapes</svg>".toByteArray()))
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
        waitFor("Adapted", "document.documentElement.classList.contains('univer-mobile')")
    }

    private fun chromeShows(scenario: ActivityScenario<MainActivity>, title: String, tab: Int): Boolean {
        var same = false
        scenario.onActivity { activity ->
            val menu = activity.findViewById<BottomNavigationView>(R.id.bottom_nav).menu
            same = activity.findViewById<MaterialToolbar>(R.id.toolbar).title?.toString() == title &&
                (0 until menu.size()).all { menu.getItem(it).isChecked == (menu.getItem(it).itemId == tab) }
        }
        return same
    }

    private fun capture(name: String, scenario: ActivityScenario<MainActivity>, title: String, tab: Int) {
        val painted = CountDownLatch(1)
        instrumentation.runOnMainSync {
            web.postVisualStateCallback(System.nanoTime(), object : WebView.VisualStateCallback() {
                override fun onComplete(requestId: Long) { painted.countDown() }
            })
        }
        assertTrue(painted.await(10, TimeUnit.SECONDS))
        instrumentation.waitForIdleSync()
        Thread.sleep(900)
        // The app's own bar and tabs follow the real page under the fixture, opened by the same tab or menu item: the
        // picture is taken once they name the section, with no load in progress, and kept only if they still do.
        repeat(120) {
            var idle = false
            scenario.onActivity { idle = it.findViewById<View>(R.id.loading).visibility != View.VISIBLE }
            if (!idle || !chromeShows(scenario, title, tab)) { Thread.sleep(250); return@repeat }
            Thread.sleep(400)
            val image = instrumentation.uiAutomation.takeScreenshot()
            if (chromeShows(scenario, title, tab)) {
                val directory = File(instrumentation.targetContext.getExternalFilesDir(null), "qa").apply { mkdirs() }
                File(directory, "$name.png").outputStream().use { image.compress(Bitmap.CompressFormat.PNG, 100, it) }
                image.recycle()
                return
            }
            image.recycle()
        }
        throw AssertionError("The bar kept another title than $title")
    }

    @Test fun releasePictures() {
        val scenario = ActivityScenario.launch(MainActivity::class.java)
        try {
            var ready = false
            val deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(30)
            while (!ready && System.nanoTime() < deadline) {
                scenario.onActivity { ready = it.findViewById<View>(R.id.bottom_bar).isShown && it.findViewById<View>(R.id.setup_container).visibility != View.VISIBLE }
                if (!ready) Thread.sleep(250)
            }
            assumeTrue("Needs the configured account with its bottom bar", ready)
            Thread.sleep(4000) // The start page settles before the fixture covers it.
            scenario.onActivity { activity ->
                web = WebView(activity)
                if (WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
                    ProfileStore.getInstance().getOrCreateProfile(PROFILE)
                    WebViewCompat.setProfile(web, PROFILE)
                }
                web.configureSecureSettings()
                web.setBackgroundColor(0xFFF1F4F7.toInt())
                activity.findViewById<FrameLayout>(R.id.web_container).addView(web,
                    FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
                adapter = MobilePageAdapter(web, allowDocumentStart = false, nativeChrome = true)
                adapter.shortcuts = ShortcutBridge.script(HomeShortcuts())
            }

            open("/student/bachelor/")
            waitFor("Student card", "document.querySelector('.univer-app-overview-card-name')")
            waitFor("Tiles", "document.querySelectorAll('.univer-app-quick>.univer-app-tile').length>=8")
            Thread.sleep(1500)
            capture("release-bachelor", scenario, "Мой кабинет", R.id.tab_home)

            scenario.onActivity { it.findViewById<BottomNavigationView>(R.id.bottom_nav).selectedItemId = R.id.tab_journal }
            open("/student/attendance/full/2026/1")
            waitFor("Grade list", "document.querySelector('.univer-app-work')")
            eval("Array.from(document.querySelectorAll('button,[role=tab],[role=radio]')).find(function(b){return b.textContent.trim()==='Базы данных'}).click()")
            waitFor("Grade list shown", "Array.from(document.querySelectorAll('.univer-app-works')).some(function(w){return w.offsetParent})")
            Thread.sleep(1000)
            val scrolled = eval("(function(){var t=Array.from(document.querySelectorAll('.univer-app-works')).find(function(w){return w.offsetParent});t.scrollIntoView({block:'start'});window.scrollBy(0,-12);" +
                "return [document.querySelectorAll('.univer-app-works').length,Math.round(t.getBoundingClientRect().top),scrollY,document.scrollingElement.scrollHeight,innerHeight].join(',');})()")
            android.util.Log.i("ReleaseShots", "journal $scrolled")
            Thread.sleep(500)
            capture("release-journal", scenario, "Успеваемость", R.id.tab_journal)

            scenario.onActivity { it.findViewById<com.google.android.material.navigation.NavigationView>(R.id.navigation).menu.performIdentifierAction(R.id.nav_gpa, 0) }
            open("/my/calculatorgpa/")
            waitFor("Courses from the attestation", "document.querySelectorAll('#gpa-table tr:not([data-univer-gpa-off]) .credit-input').length>=4&&document.getElementById('resultCell').textContent!=='0.00'")
            Thread.sleep(800)
            capture("release-gpa", scenario, "Калькулятор GPA", 0)

            scenario.onActivity { it.findViewById<BottomNavigationView>(R.id.bottom_nav).selectedItemId = R.id.tab_home }
            open("/student/bachelor/")
            waitFor("Student card", "document.querySelector('.univer-app-overview-card-name')")
            scenario.onActivity { it.findViewById<DrawerLayout>(R.id.drawer).openDrawer(GravityCompat.START, false) }
            capture("release-menu", scenario, "Мой кабинет", R.id.tab_home)
        } finally {
            if (::web.isInitialized) instrumentation.runOnMainSync { adapter.close(); (web.parent as? ViewGroup)?.removeView(web); web.destroyFixture() }
            scenario.close()
            instrumentation.runOnMainSync { if (WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) runCatching { ProfileStore.getInstance().deleteProfile(PROFILE) } }
        }
    }

    private val menu = "<div id='menu-home'><table id='tools'><tr><td class='center'>" +
        listOf("Учёба" to listOf("/student/myschedule/" to "Расписание", "/student/attendance/full/" to "Журнал посещений и успеваемости",
            "/student/attestation/" to "Текущая аттестация", "/student/umkd/" to "УМКД", "/student/messages/" to "Сообщения"),
            "Сервисы" to listOf("/my/docs/" to "Документы", "/my/calculatorgpa/" to "Калькулятор GPA"))
            .joinToString("") { (title, links) ->
                "<table class='tool'><tr><td><ul>" + links.joinToString("") { "<li><a href='${it.first}'>${it.second}</a></li>" } +
                    "</ul></td></tr><tr><td class='bottom-center'>$title</td></tr></table>"
            } + "</td></tr></table></div>"
    private fun shell(content: String) = "<html><head><meta charset='utf-8'><meta name='viewport' content='width=1000'></head><body>" +
        "<script>try{localStorage.setItem('univer.app.account.v1','qa')}catch(e){}</script>" +
        "<table class='wrappertable'><tr id='l1'><td class='header'>Казахский национальный университет имени аль-Фараби " +
        "<a href='/lang/change/kz/'><img src='/content/icons/kz.png'></a><img src='/content/icons/ru.png'><a href='/lang/change/en/'><img src='/content/icons/en.png'></a></td></tr>" +
        "<tr id='l2'><td><table class='inner'><tr><td class='center'><div id='logo'>Univer 2.0</div><div class='links'><a href='/user/pass/'>Демо Студент</a><br><a href='/user/logout'>Выход</a></div></td></tr></table></td></tr>" +
        "<tr id='l3'><td><table class='inner'><tr><td class='left'></td><td class='center'>" +
        "<a href='/news/student'><div class='left'></div><div class='center'>Главная</div><div class='right'></div></a>" +
        "<a class='active' href='/student/bachelor/'><div class='left'></div><div class='center'>Бакалавр</div><div class='right'></div></a>" +
        "<a href='/ssc/'><div class='left'></div><div class='center'>E-услуги</div><div class='right'></div></a></td><td class='right'></td></tr></table></td></tr>" +
        "<tr id='l4'><td class='center'>$menu$content</td></tr></table></body></html>"
    private fun panel(title: String, cell: String, body: String) = "<table class='mt'><tr><td class='lt'></td><td class='ct'>$title</td><td class='rt'></td></tr>" +
        "<tr><td class='lt'></td><td class='$cell'>$body</td><td class='rt'></td></tr></table>"
    private fun pair(label: String, value: String) = "<td><li>$label</li></td><td>$value</td>"

    private val bachelor = shell(panel("", "ct message", "<ul><li>GPA = 3,42</li><li>Годовой GPA = 3,58</li></ul>") +
        panel("Информационный бюллетень", "ct", "<ol><li>Регистрация на весенний семестр открыта до 20 января.</li></ol>") +
        panel("Личные данные", "ct", "<img src='/p.png'><b>Демо Студент Тестович</b><br><ul><li><a href='/doc'>Руководство</a></li></ul>") +
        panel("Обучение", "tt", "<div class='inner'><table class='inner'><tr>" + pair("Форма обучения:", "Очная") + pair("Уровень обучения:", "Бакалавриат") + "</tr><tr>" +
            pair("Факультет:", "Факультет информационных технологий") + pair("Специальность:", "6B06101 - Информационные системы") + "</tr></table></div>"))

    private fun lessonCell(name: String, kind: String, room: String) = "<td><div class='groups'><div><p>$name</p><p class='params'><span>$room</span><span>$kind</span></p><p>Преподаватель Демо</p></div></div></td>"
    private val schedule = shell("<table class='mt'><tr><td class='ct'>Расписание</td></tr><tr><td class='ts'><select id='weekSelect'>" +
        "<option value='/student/myschedule/2026/1/07.12.2026/13.12.2026/' selected>Неделя 15. 07.12.2026 - 13.12.2026</option></select></td></tr>" +
        "<tr><td><table class='schedule'><tr><th></th><th>Пн</th><th>Вт</th><th>Ср</th><th>Чт</th><th>Пт</th><th>Сб</th></tr>" +
        "<tr><td class='time'>09:00 - 09:50</td>" + lessonCell("Базы данных", "лекция", "ауд. 112").repeat(6) + "</tr>" +
        "<tr><td class='time'>10:00 - 10:50</td>" + lessonCell("Алгоритмы и структуры данных", "семинар", "ауд. 305").repeat(6) + "</tr>" +
        "<tr><td class='time'>12:00 - 12:50</td>" + lessonCell("Английский язык", "практика", "ауд. 410").repeat(6) + "</tr></table></td></tr></table>")

    private fun matrix(id: String, period: String, cells: List<Triple<String, String, String>>) =
        "<div class='inner'><table class='inner' id='$id'><tr><th rowspan='2' title='$period'>$period</th>" + cells.joinToString("") { "<th>${it.first}</th>" } +
            "<th></th><th>Сумма</th></tr><tr>" + cells.joinToString("") { "<td title='${it.second}'>${it.third}</td>" } + "<td title=''></td><td>0</td></tr></table></div>"
    private fun lesson(kind: String, tables: String) = "<tr><td class='lt'></td><td class='ts'><a class='lt' href='/student/attendance/show/1/2026/1'>$kind - Демо Д. Д. (Русский)</a></td><td class='rt'></td></tr><tr><td colspan='3'>$tables</td></tr>"
    private val journal = shell("<table class='mt'><tr><td class='ct'>Журнал посещений и успеваемости</td></tr>" +
        "<tr><td class='ct'>Базы данных ([РК1 + РК2 + Экз] (100)) 01.09.2026 - 20.12.2026</td></tr>" +
        lesson("семинар", matrix("db-sem-1", "РК1 (100)", listOf(Triple("08.09", "семинар 1", "18"), Triple("15.09", "семинар 2", "20"), Triple("22.09", "семинар 3", "н"), Triple("29.09", "семинар 4", "17")))) +
        lesson("СРО/СРОП", matrix("db-sro-1", "РК1 (100)", listOf(Triple("06.10", "СРО 1", "19")))) +
        lesson("семинар", matrix("db-sem-2", "РК2 (100)", listOf(Triple("03.11", "семинар 8", "16"), Triple("10.11", "семинар 9", "20")))) +
        "<tr><td class='ct'><b>РК1 (100): </b>92 <b>РК2 (100): </b>78</td></tr>" +
        "<tr><td class='ct'>Английский язык ([РК1 + РК2 + Экз] (100)) 01.09.2026 - 20.12.2026</td></tr>" +
        lesson("практика", matrix("en-pr-1", "РК1 (100)", listOf(Triple("09.09", "практика 1", "20"), Triple("16.09", "практика 2", "19")))) +
        "<tr><td class='ct'><b>РК1 (100): </b>95 <b>РК2 (100): </b></td></tr></table>")

    private val options = "<option value='' data-gpa='0' selected>--</option>" + listOf("4" to "A", "3,67" to "A-", "3,33" to "B+", "3" to "B", "2,67" to "B-", "2,33" to "C+",
        "2" to "C", "1,67" to "C-", "1,33" to "D+", "1" to "D", "0" to "F").joinToString("") { "<option value='${it.first}' data-gpa='${it.first}'>${it.first} (${it.second})</option>" }
    private val calcRow = "<tr><td colspan='2'><input style='width:100%;' type='text'></td><td colspan='2'><input class='credit-input' type='number'></td><td colspan='2'><select class='mark-select'>$options</select></td></tr>"
    private val scale = listOf(listOf("A", "4,0", "95-100"), listOf("A-", "3,67", "90-94"), listOf("B+", "3,33", "85-89"), listOf("B", "3,0", "80-84"), listOf("B-", "2,67", "75-79"),
        listOf("C+", "2,33", "70-74"), listOf("C", "2,0", "65-69"), listOf("C-", "1,67", "60-64"), listOf("D+", "1,33", "55-59"), listOf("D", "1,0", "50-54"), listOf("FX", "0,5", "25-49"),
        listOf("F", "0", "0-24")).joinToString("") { "<tr><td>" + it.joinToString("</td><td>") + "</td><td>-</td></tr>" }
    /** The site's own calculateGPA, as served on /my/calculatorgpa/. */
    private val siteScript = """<script>(function(){var t=document.getElementById('gpa-table'),r=document.getElementById('resultCell');
        function n(v){var s=String(v==null?'':v).trim();if(!s)return NaN;s=s.replace(',','.').replace(/[^0-9.\-]/g,'');return s===''?NaN:Number(s);}
        function c(){var w=0,k=0;t.querySelectorAll('tr').forEach(function(row){var ci=row.querySelector('.credit-input'),s=row.querySelector('.mark-select');if(!ci||!s)return;
        var kk=n(ci.value);if(!isFinite(kk)||kk<=0)return;var o=s.options[s.selectedIndex],g=n(o?(o.getAttribute('data-gpa')||o.value):'');if(!isFinite(g)||g<=0)return;w+=g*kk;k+=kk;});
        r.textContent=(k>0?w/k:0).toFixed(2);}
        t.querySelectorAll('.credit-input,.mark-select').forEach(function(e){e.addEventListener('input',c);e.addEventListener('change',c);});c();})();</script>"""
    private val calculator = shell("<table class='mt'><tr><td class='ct'>Калькулятор GPA</td></tr><tr><td><table><tr><td style='width:50%'><table id='gpa-table' class='inner'>" +
        "<tr><th colspan='2'>Дисциплина</th><th colspan='2'>Количество кредитов</th><th colspan='2'>Оценка</th></tr>" + calcRow.repeat(6) +
        "</table><div class='result'><b>Общий GPA:</b> <span id='resultCell'>0.00</span></div></td><td style='width:50%'><table id='scale' class='inner'>" +
        "<tr><th>Оценка по буквенной системе</th><th>Цифровой эквивалент баллов</th><th>%-ное содержание</th><th>Оценка по традиционной системе</th></tr>" + scale +
        "</table></td></tr></table></td></tr></table>" + siteScript)
    private val attestation = shell("<table class='mt'><tr><td class='ct'>Аттестация студента</td></tr><tr><td><table class='inner'><tr><th>Дисциплина</th><th>Кред.</th><th>РК1</th><th>РК2</th><th>ПА*</th><th>Сумма</th><th>GPA</th><th>Букв.</th><th>Значение</th></tr>" +
        "<tr><td>Алгоритмы и структуры данных</td><td>5</td><td>98</td><td>96</td><td>92</td><td>94</td><td>4</td><td>A</td><td>отл.</td></tr>" +
        "<tr><td>Базы данных</td><td>5</td><td>92</td><td>78</td><td>0</td><td>0</td><td>0</td><td>F</td><td>неуд.</td></tr>" +
        "<tr><td>Английский язык</td><td>3</td><td>95</td><td>88</td><td>86</td><td>89</td><td>3.33</td><td>B+</td><td>хор.</td></tr>" +
        "<tr><td>Дискретная математика</td><td>4</td><td>84</td><td>80</td><td>79</td><td>81</td><td>3</td><td>B</td><td>хор.</td></tr>" +
        "<tr><td>GPA(2026-2027 уч. год)- 3.42</td><td colspan='8'>Освоено кредитов - 17</td></tr></table></td></tr></table>")
}
