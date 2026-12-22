package com.univerflow.kaznu

import android.content.Context
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.view.View
import android.view.ViewGroup
import android.widget.BaseAdapter
import android.widget.FrameLayout
import android.widget.ListView
import android.widget.TextView
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.univerflow.kaznu.domain.AppLanguage
import com.univerflow.kaznu.domain.ExamItem
import com.univerflow.kaznu.domain.ExamKind
import com.univerflow.kaznu.domain.ExamPlan
import com.univerflow.kaznu.domain.Timetable
import com.univerflow.kaznu.domain.TimetableLesson
import com.univerflow.kaznu.domain.TodayPlan
import com.univerflow.kaznu.today.TodayWidget
import com.univerflow.kaznu.ui.context
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import java.util.TimeZone

/**
 * The «Сегодня» widget drawn from a made-up week (never the saved one) into qa/widget-*.png, on a grey stand-in for the
 * wallpaper, in the light and dark theme, with a PIN, without a saved week, after the day's classes and once the week has
 * run out. Its list gets the rows TodayWidgetService hands the launcher. [HOME] is the height a 3×2 widget gets on the
 * Pixel emulator, where the list scrolls.
 */
@RunWith(AndroidJUnit4::class)
class WidgetQaTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val zone = TimeZone.getTimeZone("Asia/Almaty")
    // Wednesday 18 November 2026.
    private val wednesday = 20_775L
    private val monday = wednesday - 2

    private fun lesson(day: Int, start: String, end: String, subject: String, type: String, room: String) = TimetableLesson(day,
        start.minutes(), end.minutes(), subject, type, room, "ФИТ", "Сарсембаев Р. М.", null, null)

    private fun String.minutes() = split(':').let { it[0].toInt() * 60 + it[1].toInt() }

    private val week = Timetable("qa", monday, Timetable.at(monday, 9 * 60, zone), listOf(
        lesson(2, "08:00", "08:50", "Политология", "лекция", "309"),
        lesson(2, "09:00", "09:50", "Культурология", "семинар", "233"),
        lesson(2, "10:00", "10:50", "Введение в информационную безопасность и защиту данных", "лабораторное занятие", "416а"),
        lesson(2, "11:00", "11:50", "Алгоритмы и структуры данных", "лекция", "Б-1"),
        lesson(2, "12:00", "12:50", "Английский язык", "практическое занятие", "120"),
        lesson(3, "08:00", "08:50", "Философия", "лекция", "309")))

    private fun themed(dark: Boolean): Context {
        val context = instrumentation.targetContext
        val configuration = Configuration(context.resources.configuration)
        configuration.uiMode = (configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK.inv()) or
            if (dark) Configuration.UI_MODE_NIGHT_YES else Configuration.UI_MODE_NIGHT_NO
        return context.createConfigurationContext(configuration)
    }

    private fun render(name: String, timetable: Timetable?, now: Long, dark: Boolean = false, hidden: Boolean = false, heightDp: Int = TALL,
        language: AppLanguage = AppLanguage.RUSSIAN, picked: Long? = null, exams: ExamPlan? = null, widthDp: Int = 300,
        check: (View, List<View>) -> Unit = { _, _ -> }) {
        instrumentation.runOnMainSync {
            val context = themed(dark)
            val density = context.resources.displayMetrics.density
            val width = (widthDp * density).toInt()
            val height = (heightDp * density).toInt()
            val parent = FrameLayout(context)
            val view = TodayWidget.draw(context, timetable, exams, now, zone, language, 0, picked).apply(context, parent)
            // What the launcher does with TodayWidgetService's rows.
            val rows = TodayWidget.rows(context, TodayWidget.content(timetable, exams, now, zone, picked), hidden, language, zone, now).map { it.apply(context, parent) }
            view.findViewById<ListView>(R.id.widget_list).adapter = object : BaseAdapter() {
                override fun getCount() = rows.size
                override fun getItem(position: Int) = rows[position]
                override fun getItemId(position: Int) = position.toLong()
                override fun getView(position: Int, convertView: View?, group: ViewGroup) = rows[position]
            }
            parent.addView(view, FrameLayout.LayoutParams(width, height))
            val margin = (16 * density).toInt()
            parent.setPadding(margin, margin, margin, margin)
            parent.measure(View.MeasureSpec.makeMeasureSpec(width + 2 * margin, View.MeasureSpec.EXACTLY),
                View.MeasureSpec.makeMeasureSpec(height + 2 * margin, View.MeasureSpec.EXACTLY))
            parent.layout(0, 0, parent.measuredWidth, parent.measuredHeight)
            val bitmap = Bitmap.createBitmap(parent.width, parent.height, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)
            canvas.drawColor(if (dark) Color.rgb(48, 52, 58) else Color.rgb(196, 202, 210))
            parent.draw(canvas)
            val folder = File(context.getExternalFilesDir(null), "qa").apply { mkdirs() }
            File(folder, "widget-$name.png").outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
            check(view, rows)
        }
    }

    private fun View.text(id: Int) = findViewById<TextView>(id).text.toString()
    private fun View.shown(id: Int) = findViewById<View>(id).visibility == View.VISIBLE
    private fun List<View>.subjects() = mapNotNull { it.findViewById<TextView>(R.id.widget_subject)?.text?.toString() }
    private fun words() = AppLanguage.RUSSIAN.context(instrumentation.targetContext)

    @Test
    fun drawsTheDayInBothThemesFromTheClassUnderWay() {
        val now = Timetable.at(wednesday, 10 * 60 + 20, zone)
        listOf(false, true).forEach { dark ->
            render(if (dark) "dark" else "light", week, now, dark = dark) { view, rows ->
                // The two finished classes are gone; the one under way leads and is marked; only today is on screen, as
                // the heading says: tomorrow is one press of › away.
                assertEquals(listOf("Введение в информационную безопасность и защиту данных", "Алгоритмы и структуры данных", "Английский язык"), rows.subjects())
                assertEquals(words().getString(R.string.widget_today), view.text(R.id.widget_title))
                assertFalse("no day before today", view.shown(R.id.widget_previous))
                assertTrue(view.shown(R.id.widget_next))
                assertTrue(rows[0].contentDescription.toString().startsWith(words().getString(R.string.widget_now)))
                // Only the class under way says so in words; the next classes do not.
                assertEquals("Идёт сейчас", rows[0].findViewById<TextView>(R.id.widget_now).text.toString())
                assertTrue(rows[0].shown(R.id.widget_now))
                assertTrue(rows.drop(1).none { it.findViewById<View>(R.id.widget_now)?.visibility == View.VISIBLE })
                assertTrue("the room comes first", rows[0].findViewById<TextView>(R.id.widget_detail).text.startsWith(words().getString(R.string.widget_room, "416а")))
                assertFalse(view.shown(R.id.widget_note))
            }
        }
        render("kazakh", week, now, language = AppLanguage.KAZAKH)
        render("home", week, now, heightDp = HOME) { view, _ ->
            assertTrue("a 3×2 widget scrolls to today's last class", view.findViewById<ListView>(R.id.widget_list).canScrollVertically(1))
        }
    }

    @Test
    fun aPinHidesEveryClassButItsTime() {
        render("pin", week, Timetable.at(wednesday, 10 * 60 + 20, zone), hidden = true) { _, rows ->
            assertTrue(rows.subjects().all { it == words().getString(R.string.widget_class) })
            assertTrue(rows.mapNotNull { it.findViewById<View>(R.id.widget_detail) }.none { it.visibility == View.VISIBLE })
            assertEquals("10:00", rows[0].findViewById<TextView>(R.id.widget_start).text.toString())
        }
    }

    @Test
    fun withoutASavedWeekItSaysWhereTheClassesComeFrom() {
        render("empty", null, Timetable.at(wednesday, 9 * 60, zone), heightDp = HOME) { view, rows ->
            assertEquals(words().getString(R.string.widget_empty), view.text(R.id.widget_note))
            assertTrue(rows.isEmpty())
            assertFalse(view.shown(R.id.widget_list))
            assertEquals("", view.text(R.id.widget_footer))
        }
    }

    @Test
    fun afterTheLastClassItShowsTomorrow() {
        render("tomorrow", week, Timetable.at(wednesday, 18 * 60, zone), heightDp = HOME) { view, rows ->
            // «Сегодня  ср, 18 ноября», «Пары на сегодня закончились», then «Завтра  чт, 19 ноября» over Thursday's class.
            assertEquals(words().getString(R.string.widget_today), view.text(R.id.widget_title))
            assertTrue(view.text(R.id.widget_date).contains("18"))
            assertEquals(words().getString(R.string.widget_finished), view.text(R.id.widget_note))
            assertEquals(words().getString(R.string.widget_tomorrow), rows[0].text(R.id.widget_day))
            assertEquals("Философия", rows.subjects().first())
        }
    }

    @Test
    fun theArrowsShowOneDayAndTheHeadingNamesIt() {
        val now = Timetable.at(wednesday, 10 * 60 + 20, zone)
        render("next-day", week, now, heightDp = HOME, picked = wednesday + 1) { view, rows ->
            assertEquals(words().getString(R.string.widget_tomorrow), view.text(R.id.widget_title))
            assertTrue(view.text(R.id.widget_date).contains("19"))
            assertEquals("Thursday's classes alone, no other day's heading", listOf("Философия"), rows.subjects())
            assertTrue(rows.none { it.findViewById<View>(R.id.widget_day) != null })
            assertTrue(view.shown(R.id.widget_previous))
            assertTrue(view.shown(R.id.widget_next))
        }
        // The last day the arrows reach, a Tuesday without classes: named, said to be free, no › further.
        render("free-day", week, now, heightDp = HOME, picked = wednesday + 6) { view, rows ->
            assertEquals("Вторник", view.text(R.id.widget_title))
            assertEquals(words().getString(R.string.widget_day_free), view.text(R.id.widget_note))
            assertTrue(rows.isEmpty())
            assertFalse(view.shown(R.id.widget_next))
        }
    }

    @Test
    fun aPickedDayStaysWithinTheWeekAndGoesBackToToday() {
        val context = instrumentation.targetContext
        val id = 987_654
        val now = Timetable.at(wednesday, 10 * 60, zone)
        try {
            com.univerflow.kaznu.today.WidgetDays.move(context, id, -1, now, zone)
            assertEquals("never before today", null, com.univerflow.kaznu.today.WidgetDays.picked(context, id, now, zone))
            repeat(10) { com.univerflow.kaznu.today.WidgetDays.move(context, id, 1, now, zone) }
            assertEquals("six days ahead at most", wednesday + 6, com.univerflow.kaznu.today.WidgetDays.picked(context, id, now, zone))
            val later = now + com.univerflow.kaznu.today.WidgetDays.HOLD
            assertEquals("back to today after a while", null, com.univerflow.kaznu.today.WidgetDays.picked(context, id, later, zone))
            assertEquals(now + com.univerflow.kaznu.today.WidgetDays.HOLD, com.univerflow.kaznu.today.WidgetDays.expiry(context, intArrayOf(id), now, zone))
            // A tap on another day's heading: today at once.
            com.univerflow.kaznu.today.WidgetDays.move(context, id, com.univerflow.kaznu.today.WidgetDays.TODAY, now, zone)
            assertEquals(null, com.univerflow.kaznu.today.WidgetDays.picked(context, id, now, zone))
        } finally {
            com.univerflow.kaznu.today.WidgetDays.forget(context, intArrayOf(id))
        }
    }

    @Test
    fun onceTheSavedWeekHasRunOutItKeepsShowingItsClasses() {
        // Three months on: an undated class is kept three weeks, so only the last saved schedule is left to show.
        val later = Timetable.at(wednesday + 91, 9 * 60, zone)
        render("last-known", week, later, heightDp = HOME) { view, rows ->
            assertEquals(words().getString(R.string.widget_last_known), view.text(R.id.widget_note))
            assertTrue("the day's classes still ahead, from the last saved week", rows.subjects().contains("Английский язык"))
            assertTrue(view.text(R.id.widget_footer).isNotEmpty())
        }
    }

    @Test
    fun whenTheLauncherAsksForRowsTheHeadingIsDrawnForTheSameMoment() {
        // Seen 10 Dec 2026: the noon heading «Сегодня» was deferred with the screen off, the launcher fetched the rows
        // later in the evening, and Thursday's heading stood over Friday's classes. Fetching rows must redraw the heading.
        val evening = Timetable.at(wednesday, 18 * 60, zone)
        val published = mutableListOf<Pair<Int, android.widget.RemoteViews>>()
        val context = instrumentation.targetContext
        val factory = com.univerflow.kaznu.today.TodayWidgetService.Rows(context, 7, read = { week }, readExams = { null }, clock = { evening },
            zoneOf = { zone }, pickedOf = { _, _ -> null }, publish = { id, views -> published += id to views })
        factory.onDataSetChanged()
        assertEquals(1, published.size)
        assertEquals(7, published[0].first)
        val language = com.univerflow.kaznu.data.AppPreferences(context).language
        instrumentation.runOnMainSync {
            val heading = published[0].second.apply(context, FrameLayout(context))
            assertEquals(language.context(context).getString(R.string.widget_today), heading.text(R.id.widget_title))
            assertEquals(language.context(context).getString(R.string.widget_finished), heading.text(R.id.widget_note))
        }
        // The rows: «Завтра» over Thursday's one class, then the later days.
        assertEquals(TodayPlan.list(week, evening, zone)?.rows?.size, factory.count)
    }

    // The same classes with course dates through Saturday 21 November, and the session after them.
    private val dated = week.copy(lessons = week.lessons.map { it.copy(from = monday - 77, until = monday + 5) })
    private fun item(day: Long, time: String, subject: String, consult: Boolean = false) =
        ExamItem(ExamKind.EXAM, subject, day, time.minutes(), "ФИТ · 116 а", consult)
    private val session = ExamPlan(Timetable.at(monday, 9 * 60, zone), listOf(
        item(wednesday + 6, "15:00", "Психология", consult = true), item(wednesday + 7, "08:30", "Психология"),
        item(wednesday + 8, "11:00", "Введение в информационную безопасность и защиту данных"), item(wednesday + 12, "17:00", "Политология")))

    @Test
    fun onceTheTermsClassesAreOverItShowsOnlyTheSessionAndThenSaysSo() {
        // Tuesday 24 November, the day of the consultation: no classes from the dated week, only the session ahead.
        val tuesday = Timetable.at(wednesday + 6, 12 * 60, zone)
        listOf(false, true).forEach { dark ->
            render(if (dark) "session-dark" else "session-light", dated, tuesday, dark = dark, exams = session) { view, rows ->
                assertEquals(words().getString(R.string.widget_session), view.text(R.id.widget_title))
                assertFalse(view.shown(R.id.widget_previous)); assertFalse(view.shown(R.id.widget_next))
                assertFalse(view.shown(R.id.widget_note))
                assertEquals(listOf("Психология", "Психология", "Введение в информационную безопасность и защиту данных", "Политология"), rows.subjects())
                // Drawn like a class: today's heading first, then time, subject, «place · kind»; nothing under way yet.
                assertEquals("Сегодня", rows[0].text(R.id.widget_day))
                assertEquals("15:00", rows[1].text(R.id.widget_start))
                assertEquals("ФИТ · 116 а · консультация", rows[1].text(R.id.widget_detail))
                assertFalse(rows[1].shown(R.id.widget_now))
                assertEquals(4, rows.count { it.findViewById<TextView>(R.id.widget_day) != null })
            }
        }
        render("session-narrow", dated, tuesday, exams = session, widthDp = 220, heightDp = HOME)
        render("session-pin", dated, tuesday, exams = session, hidden = true) { _, rows ->
            assertEquals(listOf("Консультация", "Экзамен", "Экзамен", "Экзамен"), rows.subjects())
            assertTrue(rows.mapNotNull { it.findViewById<View>(R.id.widget_detail) }.none { it.visibility == View.VISIBLE })
        }
        // After the last exam: no rows, and the widget says it plainly.
        val after = Timetable.at(wednesday + 20, 12 * 60, zone)
        listOf(false, true).forEach { dark ->
            render(if (dark) "break-dark" else "break-light", dated, after, dark = dark, exams = session) { view, rows ->
                assertEquals(words().getString(R.string.term_break), view.text(R.id.widget_note))
                assertTrue(rows.isEmpty())
                assertFalse(view.shown(R.id.widget_next))
            }
        }
        // Still within the course dates: the classes as before.
        render("term-end", dated, Timetable.at(wednesday, 10 * 60 + 20, zone), exams = session) { _, rows ->
            assertTrue(rows.subjects().contains("Английский язык"))
        }
    }

    private companion object {
        const val HOME = 210
        const val TALL = 290
    }
}
