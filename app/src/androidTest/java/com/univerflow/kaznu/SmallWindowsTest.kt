package com.univerflow.kaznu

import android.annotation.SuppressLint
import android.os.Build
import android.view.View
import android.view.inspector.WindowInspector
import android.widget.TextView
import androidx.appcompat.view.menu.MenuItemImpl
import androidx.core.view.get
import androidx.core.view.size
import androidx.recyclerview.widget.RecyclerView
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.univerflow.kaznu.data.DownloadRepository
import com.univerflow.kaznu.databinding.ActivityMainBinding
import com.univerflow.kaznu.domain.AppLanguage
import com.univerflow.kaznu.domain.DownloadRecord
import com.univerflow.kaznu.domain.DownloadState
import com.univerflow.kaznu.domain.NoticeDetail
import com.univerflow.kaznu.domain.NoticeKind
import com.univerflow.kaznu.domain.SiteNotice
import com.univerflow.kaznu.main.MainChrome
import com.univerflow.kaznu.main.NoticesSheet
import com.univerflow.kaznu.ui.DownloadsActivity
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.util.Calendar
import java.util.UUID

/** «⋮», «Ещё», the notifications sheet and the Downloads list: each says in words or pictures what it holds. */
@RunWith(AndroidJUnit4::class)
class SmallWindowsTest {
    private val context get() = InstrumentationRegistry.getInstrumentation().targetContext

    @SuppressLint("RestrictedApi")
    @Test fun everyRowOfTheOverflowMenuHasItsPicture() {
        ActivityScenario.launch(MainActivity::class.java).use { scenario ->
            scenario.onActivity { activity ->
                val menu = activity.findViewById<com.google.android.material.appbar.MaterialToolbar>(R.id.toolbar).menu
                for (index in 0 until menu.size) {
                    val item = menu[index]
                    assertNotNull(item.title.toString(), item.icon)
                    assertTrue(item.title.toString(), (item as MenuItemImpl).shouldShowIcon())
                }
            }
        }
    }

    @Test fun moreSaysHowManyNotificationsAreUnread() {
        ActivityScenario.launch(MainActivity::class.java).use { scenario ->
            scenario.onActivity { activity ->
                val binding = ActivityMainBinding.inflate(activity.layoutInflater)
                val chrome = MainChrome(activity, binding)
                fun row() = chrome.moreMenu {}.menu.findItem(R.id.more_notices).title.toString()
                assertEquals("Уведомления", row())
                chrome.notices(2, AppState(language = AppLanguage.RUSSIAN))
                assertEquals("Уведомления (2)", row())
                chrome.notices(0, AppState(language = AppLanguage.RUSSIAN))
                assertEquals("Уведомления", row())
            }
        }
    }

    @Test fun aNoticeThatIsOnlyACountSaysWhatATapDoes() {
        assumeTrue("WindowInspector needs API 29", Build.VERSION.SDK_INT >= 29)
        val bare = SiteNotice("counter:a", NoticeKind.COUNTER, "Задолженности", "https://univer.kaznu.kz/student/fail/", 1, firstSeen = 2)
        val counted = SiteNotice("counter:b", NoticeKind.COUNTER, "Тестирование", "https://univer.kaznu.kz/student/TestList", 1, firstSeen = 1,
            details = listOf(NoticeDetail("Психология", "30.11.2026")))
        ActivityScenario.launch(MainActivity::class.java).use { scenario ->
            lateinit var sheet: NoticesSheet
            scenario.onActivity { activity ->
                sheet = NoticesSheet(activity, {}, {}, {}, {})
                sheet.show(AppState(language = AppLanguage.RUSSIAN, notices = listOf(bare, counted)))
            }
            Thread.sleep(800)
            scenario.onActivity {
                val list = WindowInspector.getGlobalWindowViews().firstNotNullOf { it.findViewById<android.view.ViewGroup>(R.id.notices_list) }
                fun text(row: Int) = list.getChildAt(row).findViewById<TextView>(R.id.notice_text).text.toString()
                assertEquals("Нажмите, чтобы открыть раздел", text(0))
                assertEquals("A screen reader says the tap itself", "Задолженности (1)", list.getChildAt(0).contentDescription)
                assertEquals("• Психология, до 30.11.2026", text(1))
                fun all() = list.rootView.findViewById<View>(R.id.notices_read_all).visibility
                assertEquals("Two to mark at once", View.VISIBLE, all())
                sheet.render(AppState(language = AppLanguage.RUSSIAN, notices = listOf(bare)))
                assertEquals("One has its own check mark", View.GONE, all())
                sheet.dismiss()
            }
        }
    }

    // On a 360 dp phone the title used to break inside the word: the button beside it took the room.
    @Test fun theNotificationsTitleStaysOnOneLineOnANarrowPhone() {
        val density = context.resources.displayMetrics.density
        ActivityScenario.launch(MainActivity::class.java).use { scenario ->
            scenario.onActivity { activity ->
                for (language in AppLanguage.entries) {
                    val labels = com.univerflow.kaznu.ui.LanguageResources(activity).of(language)
                    val form = com.univerflow.kaznu.databinding.NoticesSheetBinding.inflate(android.view.LayoutInflater.from(labels))
                    form.noticesReadAll.visibility = View.VISIBLE
                    form.root.measure(View.MeasureSpec.makeMeasureSpec((360 * density).toInt(), View.MeasureSpec.EXACTLY),
                        View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED))
                    assertEquals("$language", 1, form.noticesTitle.lineCount)
                    assertEquals("$language", 1, form.noticesReadAll.lineCount)
                }
            }
        }
    }

    @Test fun aDownloadsDayIsWrittenInWordsAndTheYearOnlyWhenItIsAnother() {
        val repository = DownloadRepository.get(context)
        runBlocking { repository.awaitLoaded() }
        val year = Calendar.getInstance()[Calendar.YEAR]
        val mark = UUID.randomUUID().toString().take(8)
        fun record(name: String, at: Long) = DownloadRecord("qa-$mark-$name", "$name $mark.pdf", null, "application/pdf",
            DownloadState.CANCELED, 0, -1, at, at, "Социология (Системы информационной безопасности)")
        fun moment(year: Int) = Calendar.getInstance().apply { clear(); set(year, Calendar.JANUARY, 1, 0, 5) }.timeInMillis
        val records = listOf(record("этот", moment(year)), record("прошлый", moment(year - 1)))
        records.forEach { repository.upsert(it, persistNow = false) }
        try {
            ActivityScenario.launch<DownloadsActivity>(DownloadsActivity.intent(context, AppLanguage.RUSSIAN)).use { scenario ->
                scenario.onActivity { it.findViewById<TextView>(R.id.downloads_search).text = mark }
                var rows = emptyMap<String, View>()
                val end = System.currentTimeMillis() + 10_000
                while (rows.size != 2 && System.currentTimeMillis() < end) {
                    Thread.sleep(200)
                    scenario.onActivity { activity ->
                        val list = activity.findViewById<RecyclerView>(R.id.downloads_list)
                        rows = (0 until list.childCount).map(list::getChildAt).filter { it.findViewById<View?>(R.id.download_name) != null }
                            .associateBy { it.findViewById<TextView>(R.id.download_name).text.toString().substringBefore(' ') }
                            .filterKeys { it == "этот" || it == "прошлый" }
                    }
                }
                scenario.onActivity {
                    fun meta(name: String) = rows.getValue(name).findViewById<TextView>(R.id.download_meta).text.toString()
                    assertTrue(meta("этот"), meta("этот").contains("1 января") && !meta("этот").contains("$year"))
                    assertTrue(meta("прошлый"), meta("прошлый").contains("1 января ${year - 1}"))
                    val course = rows.getValue("этот").findViewById<TextView>(R.id.download_source)
                    assertEquals("The course is not cut", 0, course.layout.getEllipsisCount(course.lineCount - 1))
                }
            }
        } finally { records.forEach { repository.remove(it.id) } }
    }
}
