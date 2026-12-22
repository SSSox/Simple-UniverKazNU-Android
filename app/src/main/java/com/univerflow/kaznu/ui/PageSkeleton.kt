package com.univerflow.kaznu.ui

import android.content.Context
import android.graphics.Canvas
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.graphics.RectF
import android.util.AttributeSet
import android.view.View
import androidx.core.graphics.withScale
import com.univerflow.kaznu.R
import com.univerflow.kaznu.web.PageShape
import com.univerflow.kaznu.web.PageShapes

/**
 * The first screen of the adapted page while it loads: the site's tabs and section menu stand exactly where they will
 * be, with quiet placeholders where that page's blocks will appear. Every page has its own drawing, measured on the
 * phone layout (see [PageShapes]), so the placeholder and the page it leaves for line up. Nothing here loops; the bar
 * under the app bar shows the wait. All measures are the page's own CSS pixels, which are dp at the normal text size.
 */
class PageSkeleton @JvmOverloads constructor(context: Context, attrs: AttributeSet? = null) : View(context, attrs) {
    private var shape = PageShape.NEWS
    private var document = false
    private var activeTab = 0
    private var w = 0f
    private val full get() = w - 2 * EDGE
    private val bottom get() = height / density
    private val density = resources.displayMetrics.density
    private val rect = RectF()
    private val ground = context.getColor(R.color.md_background)
    private val surface = paint(R.color.skeleton_surface)
    private val line = paint(R.color.skeleton_line).apply { style = Paint.Style.STROKE; strokeWidth = 1f }
    private val dashed = paint(R.color.skeleton_line).apply {
        style = Paint.Style.STROKE; strokeWidth = 1f; pathEffect = DashPathEffect(floatArrayOf(4f, 3f), 0f)
    }
    private val bar = paint(R.color.skeleton_bar)
    private val tint = paint(R.color.skeleton_tint)
    private val accent = paint(R.color.skeleton_accent)
    private val onAccent = paint(R.color.skeleton_on_accent)

    /** Home tiles the student has (the built-in ones left and the pins), so the home placeholder ends where its tiles do. */
    var tiles = 11
        set(value) {
            if (field == value) return
            field = value
            invalidate()
        }

    private fun paint(color: Int) = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = context.getColor(color) }

    /** Takes the shape of the page at [url]. */
    fun show(url: String?) {
        val next = PageShapes.of(url)
        val tab = PageShapes.tab(url)
        if (!document && next == shape && tab == activeTab) return
        document = false
        shape = next
        activeTab = tab
        invalidate()
    }

    /** Takes the shape of a printed document: one sheet, without the site's navigation; the record book draws its terms. */
    fun showDocument(url: String? = null) {
        val next = PageShapes.of(url).takeIf { it == PageShape.RECORD_BOOK }
        if (document && next == documentShape) return
        document = true
        documentShape = next
        invalidate()
    }
    private var documentShape: PageShape? = null

    override fun onDraw(canvas: Canvas) {
        canvas.drawColor(ground)
        // In dp, read before the block: inside it Canvas's own width and density (an Int) would shadow the view's.
        w = this.width / density
        // The drawings are measured on phones 360 dp and wider: a narrower screen draws them at 360 and squeezes them to
        // fit, so fixed-width chips and buttons neither overlap nor run off the edge.
        val squeeze = if (w in 1f..NARROWEST) w / NARROWEST else 1f
        if (squeeze < 1f) w = NARROWEST
        // The scale is undone afterwards: the view's foreground and focus highlight are drawn on the same canvas.
        canvas.withScale(density * squeeze, density) {
            if (document) { if (documentShape == PageShape.RECORD_BOOK) recordBook() else document(); return@withScale }
            chrome()
            when (shape) {
                PageShape.NEWS -> news()
                PageShape.BACHELOR -> bachelor()
                PageShape.SERVICES -> services()
                PageShape.NEWS_LIST -> newsList()
                PageShape.FAQ -> faq()
                PageShape.CATALOG -> catalog()
                PageShape.MESSAGES -> messages()
                PageShape.CALCULATOR -> calculator()
                PageShape.APPEALS -> { primary(EDGE, 138f, 204f, 48f, 12f); empty(198f, 100f); footer(376f) }
                PageShape.SURVEYS -> surveys()
                PageShape.SURVEY -> survey()
                PageShape.QUESTIONS -> questions()
                PageShape.FORM -> form()
                PageShape.PRACTICE -> practice()
                PageShape.ADVISOR -> advisor()
                PageShape.CONTRACTS -> contracts()
                PageShape.CALENDAR -> calendar()
                PageShape.EXAMS -> exams()
                PageShape.MIDTERM -> { title(.45f); empty(187f, 122f); footer(387f) }
                PageShape.PLAN -> plan()
                PageShape.ATTESTATION -> attestation()
                PageShape.PROFILE -> profile()
                PageShape.IGPA -> igpa()
                PageShape.TESTS -> tests()
                PageShape.DEBTS -> { val end = orders(.8f, 1, total = true); empty(end + 90f, 80f); footer(1054f) }
                PageShape.RETAKES -> { orders(.8f, 1); empty(554f, 80f); footer(712f) }
                PageShape.RAISE -> orders(.4f, 3, total = true)
                PageShape.SCHEDULE -> schedule()
                PageShape.JOURNAL -> journal()
                PageShape.MATERIALS -> materials()
                PageShape.DISTANCE -> distance()
                PageShape.RECORD_BOOK -> recordBook()
                PageShape.LIST -> list()
            }
        }
    }

    /** The site's three tabs in one group and the "All sections" bar, on every page. */
    private fun Canvas.chrome() {
        card(EDGE, 8f, full, 48f, 14f)
        val tab = (full - 16f) / 3
        repeat(3) { index ->
            val x = EDGE + 4f + index * (tab + 4f)
            val active = index == activeTab
            if (active) block(x, 12f, tab, 40f, 10f, accent)
            block(x + tab / 2 - 36f, 24f, 16f, 16f, 4f, if (active) onAccent else bar)
            block(x + tab / 2 - 12f, 27f, 50f, 10f, 5f, if (active) onAccent else bar)
        }
        card(EDGE, 64f, full, 50f)
        block(EDGE + 14f, 80f, 18f, 18f, 4f, bar)
        block(EDGE + 44f, 83f, 96f, 12f, 6f, bar)
        chevron(w - EDGE - 16f, 89f)
    }

    /** The home tiles in two columns from [top] and the dashed «Новый раздел» after them; returns where they end. */
    private fun Canvas.tiles(top: Float = 138f): Float {
        val half = (full - 10f) / 2
        var index = 0
        while (true) {
            val x = EDGE + (index % 2) * (half + 10f)
            val y = top + (index / 2) * 70f
            if (index >= tiles) {
                val tall = if (index % 2 == 0) 54f else 60f
                rect.set(x + .5f, y + .5f, x + half - .5f, y + tall - .5f)
                drawRoundRect(rect, 10f, 10f, dashed)
                block(x + 12f, y + tall / 2 - 9f, 18f, 18f, 4f, bar)
                block(x + 40f, y + tall / 2 - 6f, half * .42f, 12f, 6f, bar)
                return y + tall
            }
            card(x, y, half, 60f)
            block(x + 12f, y + 14f, 32f, 32f, 8f, tint)
            block(x + 52f, y + 24f, half * .42f, 12f, 6f, bar)
            index++
        }
    }

    private fun Canvas.news() {
        val search = tiles() + 16f
        card(EDGE, search, full, 44f, 10f)
        block(EDGE + 14f, search + 15f, 14f, 14f, 7f, bar)
        val period = (full - 8f) * .47f
        button(EDGE, search + 52f, period)
        button(EDGE + period + 8f, search + 52f, full - period - 8f)
        // Each article as the page draws it folded: the date and «Важное» chips, a two-line headline, the first line of
        // its text and «Показать полностью» (measured on the live list, 11 Dec 2026).
        var y = search + 106f
        while (y < bottom) {
            card(EDGE, y, full, 214f)
            block(EDGE + 15f, y + 14f, 83f, 24f, 8f, tint)
            block(EDGE + 104f, y + 14f, 64f, 24f, 8f, bar)
            text(EDGE + 15f, y + 62f, full - 30f, .92f, .58f, height = 16f, pitch = 26f)
            text(EDGE + 15f, y + 130f, full - 30f, .86f, height = 12f)
            block(EDGE + 15f, y + 174f, 150f, 14f, 7f, tint)
            y += 230f
        }
    }

    /** Бакалавр: the student's card (name, programme, the day's count), the home tiles, the two GPA figures and the day's overview. */
    private fun Canvas.bachelor() {
        card(EDGE, 134f, full, 104f, 14f)
        block(EDGE + 15f, 151f, full * .62f, 16f, 8f, bar)
        block(EDGE + 15f, 177f, full * .8f, 11f, 5.5f, bar)
        block(EDGE + 15f, 206f, 104f, 12f, 6f, bar)
        block(EDGE + 135f, 206f, 124f, 12f, 6f, bar)
        val top = tiles(250f) + 16f
        if (top >= bottom) return
        val half = (full - 10f) / 2
        repeat(2) { index ->
            val x = EDGE + index * (half + 10f)
            card(x, top, half, 78f)
            block(x + 15f, top + 15f, 40f, 26f, 8f, bar)
            block(x + 15f, top + 52f, half * .5f, 11f, 5.5f, bar)
        }
        overview(top + 90f, 455f)
        overview(top + 557f, 453f)
    }

    /** Е-услуги: its two desks, the requests and the services list. */
    private fun Canvas.services() {
        val half = (full - 8f) / 2
        repeat(2) { card(EDGE + it * (half + 8f), 126f, half, 48f, 14f); block(EDGE + it * (half + 8f) + 16f, 144f, half * .5f, 12f, 6f, bar) }
        overview(186f, 394f)
        card(EDGE, 604f, full, 301f)
        text(EDGE + 15f, 620f, full - 30f, .3f, height = 11f)
        text(EDGE + 15f, 675f, full - 30f, .86f, .5f, height = 14f, pitch = 24f)
    }

    private fun Canvas.overview(y: Float, tall: Float) {
        card(EDGE, y, full, tall, 14f)
        block(EDGE + 15f, y + 20f, full * .34f, 14f, 7f, bar)
        block(w - EDGE - 15f - 96f, y + 21f, 96f, 11f, 5.5f, bar)
        var row = y + 62f
        while (row + 48f < y + tall && row < bottom) {
            block(EDGE + 15f, row, 44f, 14f, 7f, bar)
            text(EDGE + 71f, row, full - 86f, .7f, .42f, height = 12f, pitch = 22f)
            row += 72f
        }
    }

    /** Новости МОН РК: the date and the source, the headline and the start of each article. */
    private fun Canvas.newsList() {
        var y = 144f
        while (y < bottom) {
            card(EDGE, y, full, 312f, 14f)
            block(29f, y + 22f, full * .45f, 11f, 5.5f, bar)
            text(29f, y + 58f, full - 34f, .96f, .9f, .5f, height = 14f, pitch = 24f)
            text(29f, y + 152f, full - 34f, .9f, .94f, .86f, .7f, height = 11f, pitch = 24f)
            button(29f, y + 251f, 189f)
            y += 324f
        }
    }

    private fun Canvas.faq() {
        var y = 134f
        var index = 0
        while (y < bottom) {
            val tall = if (index == 0) 55f else 80f
            fold(y, tall, if (index == 0) 1 else 2)
            y += tall + 8f
            index++
        }
    }

    /** Документы: the search and the folded catalogue. */
    private fun Canvas.catalog() {
        block(EDGE, 143f, 115f, 16f, 8f, bar)
        card(EDGE, 170f, full, 44f, 10f)
        block(EDGE + 14f, 185f, 14f, 14f, 7f, bar)
        var y = 230f
        while (y < bottom) {
            fold(y, 55f)
            block(EDGE + 14f + full * .56f + 10f, y + 18f, 28f, 18f, 9f, tint)
            y += 63f
        }
    }

    /** Сообщения: the two boxes, an empty inbox, whom to write to and the message itself. */
    private fun Canvas.messages() {
        primary(EDGE, 144f, 102f, 44f, 22f)
        card(EDGE + 110f, 144f, 110f, 44f, 22f)
        block(EDGE + 130f, 160f, 70f, 12f, 6f, bar)
        card(EDGE, 210f, full, 74f, 14f)
        block(EDGE + 17f, 227f, 40f, 40f, 12f, tint)
        block(EDGE + 71f, 241f, full * .48f, 13f, 6.5f, bar)
        heading(289f, .3f)
        formCard(334f, 135f)
        heading(476f, .42f)
        formCard(523f, 280f)
    }

    /** A form card: a label over its field. */
    private fun Canvas.formCard(y: Float, tall: Float) {
        card(EDGE, y, full, tall)
        block(EDGE + 33f, y + 36f, 80f, 13f, 6.5f, bar)
        card(EDGE + 33f, y + 62f, full - 66f, 44f, 10f)
    }

    /** Калькулятор GPA: where the grades came from, one card per subject and the running total at the bottom edge. */
    private fun Canvas.calculator() {
        val width = full - 16f
        text(20f, 151f, width, .94f, .5f, height = 11f, pitch = 20f)
        button(20f, 195f, 195f)
        var y = 251f
        while (y < bottom) {
            card(20f, y, width, 155f)
            block(33f, y + 25f, width * .4f, 13f, 6.5f, bar)
            card(33f, y + 74f, 84f, 44f, 10f)
            card(125f, y + 74f, width * .405f, 44f, 10f)
            card(133f + width * .405f, y + 74f, width - 126f - width * .405f, 44f, 10f)
            block(33f, y + 128f, 123f, 10f, 5f, bar)
            y += 163f
        }
        if (bottom > 400f) {
            card(20f, bottom - 80f, width, 80f, 0f)
            block(34f, bottom - 48f, 85f, 14f, 7f, bar)
        }
    }

    /** Анкеты: usually nothing to answer, then the folded memo. */
    private fun Canvas.surveys() {
        title(.24f)
        empty(178f, 99f)
        val inner = full - 74f
        note(301f, 240f)
        block(EDGE + 17f, 319f, 16f, 16f, 8f, bar)
        block(59f, 321f, inner * .5f, 13f, 6.5f, bar)
        text(59f, 349f, inner, .94f, .88f, .92f, .9f, .6f, height = 12f, pitch = 24f)
        button(59f, 481f, 191f)
        footer(610f)
    }

    /** A survey: its progress and one card for each subject to rate. */
    private fun Canvas.survey() {
        text(EDGE, 148f, full, .9f, .6f, height = 16f, pitch = 26f)
        card(EDGE, 206f, full, 115f, 14f)
        block(29f, 234f, 50f, 12f, 6f, bar)
        block(w - EDGE - 17f - 40f, 224f, 40f, 30f, 8f, bar)
        block(29f, 268f, full - 34f, 8f, 4f, tint)
        block(29f, 286f, full * .6f, 11f, 5.5f, bar)
        var y = 346f
        while (y < bottom) {
            card(EDGE, y, full, 195f)
            block(25f, y + 28f, full * .6f, 14f, 7f, bar)
            text(25f, y + 76f, 182f, .9f, .6f, height = 12f, pitch = 22f)
            block(w - EDGE - 143f, y + 90f, 77f, 24f, 12f, tint)
            block(25f, y + 158f, 80f, 12f, 6f, bar)
            y += 203f
        }
    }

    /** A survey's questions, each with the answer scale. */
    private fun Canvas.questions() {
        text(EDGE, 148f, full, .9f, .6f, height = 16f, pitch = 26f)
        val box = minOf((full - 34f - 32f) / 5, 56f)
        var y = 206f
        while (y < bottom) {
            card(EDGE, y, full, 168f)
            text(EDGE + 17f, y + 18f, full - 34f, .9f, .6f, height = 14f, pitch = 24f)
            repeat(5) { block(EDGE + 17f + it * (box + 8f), y + 96f, box, 40f, 8f, tint) }
            y += 180f
        }
    }

    /** Редактирование личных данных: the help note, the e-mail, the photos and the upload. */
    private fun Canvas.form() {
        title(.55f)
        note(187f, 54f)
        block(29f, 206f, 16f, 16f, 8f, bar)
        block(52f, 208f, 60f, 12f, 6f, bar)
        card(EDGE + 8f, 265f, full - 16f, 677f)
        val field = full * .78f
        block(41f, 289f, 50f, 11f, 5.5f, bar)
        card(41f, 307f, field, 44f, 10f)
        card(41f, 404f, field, 256f)
        block(60f, 425f, 80f, 12f, 6f, bar)
        block(161f, 425f, 70f, 12f, 6f, bar)
        block(60f, 452f, 84f, 112f, 4f, bar)
        rect.set(161.5f, 452.5f, 244.5f, 563.5f)
        drawRoundRect(rect, 8f, 8f, dashed)
        block(41f, 683f, 150f, 12f, 6f, bar)
        card(41f, 703f, field, 44f, 10f)
        card(49f, 709f, 72f, 32f, 8f)
        var y = 780f
        while (y < minOf(bottom, 900f)) {
            block(41f, y, 70f, 11f, 5.5f, bar)
            card(41f, y + 18f, field, 44f, 10f)
            y += 80f
        }
    }

    /** Практика: the semesters, what is planned and the instruction. */
    private fun Canvas.practice() {
        title(.22f)
        terms(169f)
        empty(233f, 79f)
        heading(337f, .26f)
        card(EDGE, 388f, full, 66f)
        block(EDGE + 14f, 405f, 32f, 32f, 8f, tint)
        block(EDGE + 59f, 415f, full * .42f, 13f, 6.5f, bar)
        button(w - EDGE - 13f - 94f, 399f, 94f)
        footer(540f)
    }

    /** Мой эдвайзер: the advisor's card, then the notice. */
    private fun Canvas.advisor() {
        title(.28f)
        card(EDGE, 188f, full, 127f, 16f)
        block(29f, 205f, 56f, 56f, 28f, tint)
        block(99f, 215f, 90f, 10f, 5f, bar)
        block(99f, 238f, full * .66f, 14f, 7f, bar)
        drawLine(EDGE + 17f, 272f, w - EDGE - 17f, 272f, line)
        block(29f, 280f, 14f, 14f, 4f, bar)
        block(57f, 281f, 150f, 11f, 5.5f, bar)
        note(340f, 198f)
        block(29f, 358f, 16f, 16f, 8f, bar)
        text(59f, 360f, full - 74f, .8f, .92f, .88f, .94f, .9f, .84f, .4f, height = 12f, pitch = 24f)
        footer(608f)
    }

    private fun Canvas.contracts() {
        title(.25f)
        terms(175f)
        empty(239f, 101f)
        footer(394f)
    }

    /** Академический календарь: what is going on now, then the semester as a line of dates. */
    private fun Canvas.calendar() {
        title(.62f)
        card(EDGE, 203f, full, 192f, 16f, tint)
        block(29f, 223f, 47f, 11f, 5.5f, bar)
        text(29f, 253f, full - 34f, .66f, .4f, height = 15f, pitch = 23f)
        block(29f, 303f, full * .44f, 11f, 5.5f, bar)
        block(29f, 328f, full - 34f, 6f, 3f, onAccent)
        block(29f, 328f, (full - 34f) * .5f, 6f, 3f, accent)
        block(29f, 362f, full * .72f, 11f, 5.5f, bar)
        card(EDGE, 407f, full, 494f, 14f)
        block(29f, 428f, 76f, 14f, 7f, bar)
        block(w - 56f - 93f, 429f, 93f, 11f, 5.5f, bar)
        chevron(w - EDGE - 16f, 434f)
        var y = 473f
        var index = 0
        while (y < 880f && y < bottom) {
            block(30f, y + 5f, 10f, 10f, 5f, if (index == 3) accent else bar)
            block(53f, y + 3f, full * (if (index % 2 == 0) .43f else .36f), 13f, 6.5f, bar)
            block(53f, y + 24f, 50f, 9f, 4.5f, bar)
            block(w - 28f - 72f, y + 5f, 72f, 11f, 5.5f, bar)
            y += 53f
            index++
        }
        fold(914f, 54f)
    }

    /** Расписание экзаменов: the semesters, the next exam with the days left, then the days. */
    private fun Canvas.exams() {
        title(.54f)
        terms(191f)
        card(EDGE, 263f, full, 185f, 16f, tint)
        block(29f, 283f, 139f, 11f, 5.5f, bar)
        block(29f, 306f, full * .45f, 15f, 7.5f, bar)
        block(29f, 333f, full * .42f, 11f, 5.5f, bar)
        block(29f, 356f, 96f, 11f, 5.5f, bar)
        card(w - EDGE - 16f - 76f, 280f, 76f, 76f)
        button(29f, 387f, 135f)
        var y = 468f
        while (y < bottom) {
            card(EDGE, y, 48f, 48f)
            block(72f, y + 17f, 63f, 14f, 7f, bar)
            block(w - EDGE - 60f, y + 19f, 60f, 11f, 5.5f, bar)
            slot(y + 56f)
            y += 180f
        }
    }

    private fun Canvas.slot(y: Float) {
        card(EDGE, y, full, 103f, 14f)
        block(EDGE + 17f, y + 18f, 44f, 13f, 6.5f, bar)
        block(78f, y + 15f, 84f, 24f, 6f, tint)
        block(78f, y + 46f, full * .5f, 15f, 7.5f, bar)
        block(78f, y + 73f, full * .62f, 11f, 5.5f, bar)
    }

    /** Учебный план: the programme, its folded facts and the current semester course by course. */
    private fun Canvas.plan() {
        title(.33f)
        block(16f, 194f, full * .8f, 15f, 7.5f, bar)
        block(16f, 220f, 181f, 11f, 5.5f, bar)
        fold(248f, 54f)
        var y = 310f
        // The first semester's fold is open: a module heading, then its courses.
        card(EDGE, y, full, 774f, 14f)
        block(29f, y + 20f, 76f, 14f, 7f, bar)
        block(w - 56f - 160f, y + 21f, 160f, 11f, 5.5f, bar)
        chevron(w - EDGE - 16f, y + 26f)
        y += 53f
        for (courses in intArrayOf(4, 1, 2, 2)) {
            if (y > bottom) return
            drawLine(EDGE, y, w - EDGE, y, line)
            block(29f, y + 14f, full * .4f, 11f, 5.5f, bar)
            repeat(courses) { index ->
                block(29f, y + 50f + index * 58f, full * (if (index % 2 == 0) .52f else .38f), 13f, 6.5f, bar)
                block(29f, y + 73f + index * 58f, full * .6f, 10f, 5f, bar)
            }
            y += 39f + courses * 58.5f
        }
    }

    /** Личные данные: the student with the photo, then the study record. */
    private fun Canvas.profile() {
        card(EDGE, 150f, full, 308f, 14f)
        block(29f, 167f, 72f, 96f, 12f, tint)
        block(117f, 173f, full * .62f, 15f, 7.5f, bar)
        text(117f, 200f, full * .6f, 1f, .7f, .2f, height = 11f, pitch = 20f)
        repeat(3) { rowOf(286f + it * 37f, .12f + it * .03f, .13f) }
        button(29f, 397f, full - 34f)
        card(EDGE, 470f, full, 968f, 14f)
        block(29f, 490f, 72f, 14f, 7f, bar)
        chevron(w - EDGE - 16f, 497f)
        var y = 538f
        var index = 0
        while (y < bottom) {
            rowOf(y, if (index % 2 == 0) .28f else .2f, if (index % 3 == 1) .48f else .16f)
            y += 37f
            index++
        }
    }

    /** A caption and its value on one line, with the hairline above it. */
    private fun Canvas.rowOf(y: Float, caption: Float, value: Float) {
        drawLine(29f, y - 11f, w - 28f, y - 11f, line)
        block(29f, y + 2f, full * caption, 11f, 5.5f, bar)
        block(29f + (full - 34f) * .42f, y + 2f, full * value, 11f, 5.5f, bar)
    }

    /** Текущая аттестация: the semester's figures with the line about ungraded exams, then a card for each course. */
    private fun Canvas.attestation() {
        card(EDGE, 142f, full, 274f)
        text(EDGE + 17f, 161f, full - 34f, .78f, .32f, height = 14f, pitch = 23f)
        val stat = (full - 34f - 16f) / 3
        repeat(3) { block(EDGE + 17f + it * (stat + 8f), 213f, stat, 89f, 10f, tint) }
        drawLine(EDGE + 17f, 313f, w - EDGE - 17f, 313f, line)
        text(EDGE + 17f, 329f, full - 34f, .96f, .8f, height = 11f, pitch = 20f)
        block(EDGE + 17f, 381f, 100f, 12f, 6f, tint)
        terms(428f)
        var y = 496f
        while (y < bottom) {
            card(EDGE, y, full, 167f)
            block(EDGE + 14f, y + 16f, full * .46f, 14f, 7f, bar)
            val column = (full - 28f - 12f) / 4
            repeat(4) { index ->
                val x = EDGE + 14f + index * (column + 4f)
                block(x, y + 55f, column, 61f, 8f, tint)
                block(x + 8f, y + 65f, 24f, 10f, 5f, bar)
                block(x + 8f, y + 83f, 32f, 16f, 8f, bar)
            }
            block(EDGE + 14f, y + 135f, full * .4f, 11f, 5.5f, bar)
            block(w - EDGE - 14f - 110f, y + 135f, 110f, 11f, 5.5f, tint)
            y += 175f
        }
    }

    /** Мой IGPA: the year switch, its sections, the period and the figures. */
    private fun Canvas.igpa() {
        block(EDGE, 166f, 107f, 22f, 8f, bar)
        card(w - EDGE - 178f, 162f, 178f, 46f, 10f)
        block(w - EDGE - 168f, 177f, 16f, 16f, 4f, bar)
        block(w - EDGE - 122f, 179f, 66f, 12f, 6f, bar)
        block(w - EDGE - 26f, 177f, 16f, 16f, 4f, bar)
        block(EDGE, 250f, 150f, 12f, 6f, bar)
        block(w - EDGE - 207f, 241f, 207f, 30f, 8f, tint)
        card(EDGE, 289f, full, 52f)
        primary(EDGE + 4f, 293f, 86f, 44f, 10f)
        block(EDGE + 110f, 309f, 104f, 12f, 6f, bar)
        block(EDGE + 236f, 309f, 64f, 12f, 6f, bar)
        block(EDGE, 369f, 84f, 16f, 8f, bar)
        card(EDGE, 396f, full, 48f)
        block(EDGE + full / 2, 400f, full / 2 - 4f, 40f, 10f, tint)
        block(EDGE + full / 4 - 50f, 414f, 100f, 12f, 6f, bar)
        block(EDGE + full * .75f - 50f, 414f, 100f, 12f, 6f, bar)
        // The total with what it is made of, then each part with its bar.
        listOf(462f to 126f, 596f to 66f, 670f to 90f, 767f to 90f).forEachIndexed { index, (y, tall) ->
            if (index == 0) card(EDGE, y, full, tall, 12f, tint) else card(EDGE, y, full, tall)
            block(29f, y + 20f, full * (if (index % 2 == 0) .27f else .4f), 13f, 6.5f, bar)
            block(w - 28f - 61f, y + 17f, 61f, if (index == 0) 24f else 18f, 8f, bar)
            if (index == 0) text(29f, y + 61f, full - 34f, .76f, .3f, height = 11f, pitch = 20f)
            block(29f, y + tall - 21f, full - 34f, 4f, 2f, onAccent)
            block(29f, y + tall - 21f, (full - 34f) * .5f, 4f, 2f, accent)
        }
    }

    /** Тестирование: the semesters, the tests ahead and the folded finished ones; the instructions come last. */
    private fun Canvas.tests() {
        title(.9f)
        terms(187f)
        var y = 257f
        repeat(2) {
            card(EDGE, y, full, 206f, 14f)
            block(25f, y + 15f, 48f, 48f, 12f, tint)
            block(85f, y + 15f, 90f, 24f, 6f, tint)
            block(85f, y + 46f, full * .28f, 14f, 7f, bar)
            text(85f, y + 72f, full * .64f, .66f, 1f, .42f, height = 11f, pitch = 24f)
            button(85f, y + 148f, 128f)
            y += 215f
        }
        fold(690f, 54f)
        heading(766f, .1f)
        button(w - EDGE - 182f, 776f, 182f, 40f)
        footer(876f)
    }

    /** Задолженности, FX and повышение GPA: how to choose, a card for each course and the button that sends the choice. */
    private fun Canvas.orders(name: Float, courses: Int, total: Boolean = false): Float {
        title(name)
        text(16f, 195f, full - 34f, .98f, .5f, height = 11f, pitch = 20f)
        var y = 244f
        repeat(courses) {
            card(EDGE, y, full, 189f, 14f)
            block(29f, y + 16f, 20f, 20f, 10f, bar)
            block(65f, y + 19f, full * .4f, 14f, 7f, bar)
            val column = (full - 34f) / 5
            repeat(5) { index -> block(29f + index * column, y + 48f, 28f, 9f, 4.5f, bar); block(29f + index * column, y + 69f, 18f, 13f, 6.5f, bar) }
            drawLine(29f, y + 99f, w - 28f, y + 99f, line)
            card(29f, y + 130f, 72f, 44f, 10f)
            block(172f, y + 144f, 44f, 13f, 6.5f, bar)
            block(247f, y + 144f, full * .24f, 13f, 6.5f, bar)
            y += 197f
        }
        if (total) { block(EDGE + 5f, y + 4f, full * .62f, 12f, 6f, bar); y += 28f }
        primary(EDGE, y + 3f, full, 48f, 12f)
        return y + 24f
    }

    /** Расписание: the semester, the week, the class under way or the next one, then the days. */
    private fun Canvas.schedule() {
        block(EDGE, 156f, full * .82f, 16f, 8f, bar)
        card(w - EDGE - 44f, 142f, 44f, 44f, 10f)
        card(EDGE, 198f, 48f, 48f, 10f)
        card(EDGE + 56f, 200f, full - 112f, 44f, 10f)
        card(w - EDGE - 48f, 198f, 48f, 48f, 10f)
        card(EDGE, 258f, full, 209f)
        block(EDGE + 15f, 276f, full * .3f, 12f, 6f, bar)
        block(EDGE + 15f, 311f, 173f, 26f, 10f, bar)
        block(EDGE + 15f, 350f, full * .8f, 16f, 8f, bar)
        block(EDGE + 15f, 379f, full * .6f, 11f, 5.5f, bar)
        card(EDGE + 15f, 409f, 128f, 44f, 10f)
        card(EDGE, 479f, full, 44f, 10f, tint)
        val half = full / 2
        card(EDGE + 2f, 481f, half - 20f, 40f, 8f)
        block(EDGE + half / 2 - 38f, 495f, 56f, 12f, 6f, bar)
        block(EDGE + half * 1.5f - 50f, 495f, 90f, 12f, 6f, bar)
        val cell = (full - 24f) / 7.4f
        var x = EDGE
        repeat(7) { index ->
            val cellWidth = if (index == 0) cell * 1.4f else cell
            card(x, 547f, cellWidth, 56f, 8f)
            block(x + cellWidth / 2 - 11f, 561f, 22f, 12f, 6f, bar)
            x += cellWidth + 4f
        }
        // A day: its name, then a row for each class.
        var y = 615f
        while (y < bottom) {
            card(EDGE, y, full, 306f)
            block(EDGE + 1f, y + 1f, full - 2f, 42f, 11f, tint)
            block(EDGE + 15f, y + 16f, 96f, 13f, 6.5f, bar)
            repeat(3) { index ->
                val row = y + 43f + index * 88f
                if (index > 0) drawLine(EDGE, row, w - EDGE, row, line)
                block(27f, row + 14f, 44f, 14f, 7f, bar)
                block(27f, row + 38f, 35f, 11f, 5.5f, bar)
                text(91f, row + 14f, full - 100f, .6f, .7f, .4f, height = 12f, pitch = 24f)
            }
            y += 318f
        }
    }

    /** Журнал: the semesters and the summary, a row for each course. */
    private fun Canvas.journal() {
        title(.84f)
        terms(179f)
        card(EDGE, 243f, full, 751f)
        block(EDGE + 1f, 244f, full - 2f, 50f, 11f, tint)
        block(EDGE + 15f, 263f, full * .45f, 14f, 7f, bar)
        var y = 312f
        while (y < bottom) {
            block(EDGE + 15f, y + 23f, full * .28f, 12f, 6f, bar)
            block(w - EDGE - 35f - 142f, y + 14f, 68f, 34f, 8f, tint)
            block(w - EDGE - 35f - 68f, y + 14f, 68f, 34f, 8f, tint)
            chevron(w - EDGE - 14f, y + 31f)
            y += 61f
            drawLine(EDGE, y, w - EDGE, y, line)
        }
    }

    /** УМКД: the semesters and one row for each course. */
    private fun Canvas.materials() {
        block(EDGE, 148f, 58f, 16f, 8f, bar)
        terms(179f)
        heading(239f, .35f)
        var y = 291f
        while (y < bottom) {
            card(EDGE, y, full, 60f, 14f)
            block(EDGE + 13f, y + 12f, 36f, 36f, 8f, tint)
            block(EDGE + 61f, y + 23f, full * .4f, 14f, 7f, bar)
            chevron(w - EDGE - 18f, y + 30f)
            y += 68f
        }
    }

    /** Дистанционное обучение: the instructions, the open tasks and the courses. */
    private fun Canvas.distance() {
        fold(134f, 50f)
        block(EDGE, 222f, full * .7f, 14f, 7f, bar)
        val half = (full - 8f) / 2
        card(EDGE, 262f, half, 52f)
        text(EDGE + 40f, 274f, half * .5f, .6f, 1f, height = 11f, pitch = 18f)
        card(EDGE, 330f, full, 70f, 14f)
        block(EDGE + 15f, 348f, 130f, 14f, 7f, bar)
        block(EDGE + 15f, 372f, 180f, 11f, 5.5f, bar)
        var y = 413f
        while (y < bottom) {
            card(EDGE, y, full, 66f, 14f)
            block(EDGE + 15f, y + 16f, full * .45f, 14f, 7f, bar)
            block(EDGE + 15f, y + 40f, 110f, 11f, 5.5f, bar)
            chevron(w - EDGE - 18f, y + 33f)
            y += 74f
        }
    }

    /** Any other page: a heading and cards. */
    private fun Canvas.list() {
        title(.48f)
        var y = 191f
        while (y < bottom) {
            card(EDGE, y, full, 72f)
            block(EDGE + 14f, y + 18f, 36f, 36f, 8f, tint)
            text(EDGE + 64f, y + 20f, full - 110f, .68f, .36f, height = 12f, pitch = 22f)
            y += 80f
        }
    }

    private fun Canvas.document() {
        card(EDGE, EDGE, full, bottom)
        block(w / 2 - full * .3f, 40f, full * .6f, 16f, 8f, bar)
        block(w / 2 - full * .2f, 68f, full * .4f, 12f, 6f, bar)
        var y = 116f
        var row = 0
        while (y < bottom) {
            text(EDGE + 16f, y, full - 32f, if (row % 5 == 4) .56f else .92f)
            y += if (row % 5 == 4) 44f else 24f
            row++
        }
    }

    /**
     * Record book: the site's language links, the sheet's centred heading and the student's facts as label and value
     * (as the reading layout shows them), then a term heading and its course cards (univer-screens.js recordBook).
     */
    private fun Canvas.recordBook() {
        repeat(4) { block(w / 2 - 122f + it * 66f, 32f, 46f, 12f, 6f, bar) }
        card(EDGE, 64f, full, bottom)
        val inner = full - 32f
        block(w / 2 - inner * .42f, 92f, inner * .84f, 12f, 6f, bar)
        block(w / 2 - inner * .3f, 114f, inner * .6f, 12f, 6f, bar)
        block(w / 2 - inner * .4f, 162f, inner * .8f, 14f, 7f, bar)
        block(w / 2 - inner * .3f, 222f, inner * .6f, 14f, 7f, bar)
        var y = 280f
        repeat(4) {
            block(EDGE + 20f, y, inner * .3f, 12f, 6f, bar)
            block(EDGE + 20f, y + 24f, inner * .62f, 14f, 7f, bar)
            y += 70f
        }
        while (y < bottom) {
            block(EDGE + 16f, y, inner * .3f, 16f, 8f, bar)
            block(w - EDGE - 16f - inner * .4f, y + 3f, inner * .4f, 10f, 5f, bar)
            y += 34f
            repeat(4) {
                card(EDGE + 16f, y, inner, 104f, 12f)
                block(EDGE + 32f, y + 16f, inner * .5f, 14f, 7f, bar)
                block(w - EDGE - 32f - 60f, y + 14f, 60f, 22f, 8f, tint)
                block(EDGE + 32f, y + 48f, inner * .66f, 11f, 5.5f, bar)
                block(EDGE + 32f, y + 74f, inner * .56f, 11f, 5.5f, bar)
                y += 112f
            }
            y += 16f
        }
    }

    /** The page title, a 20px line under the menu. */
    private fun Canvas.title(part: Float) = block(EDGE, 150f, full * part, 16f, 8f, bar)

    /** A 17px heading in its 42px row. */
    private fun Canvas.heading(y: Float, part: Float) = block(EDGE, y + 14f, full * part, 14f, 7f, bar)

    private fun Canvas.chevron(right: Float, centerY: Float) = block(right - 12f, centerY - 4f, 12f, 8f, 4f, bar)

    /** A folded section: one or two lines of its name and the arrow. */
    private fun Canvas.fold(y: Float, tall: Float = 55f, lines: Int = 1) {
        card(EDGE, y, full, tall)
        if (lines == 1) block(EDGE + 14f, y + tall / 2 - 6f, full * .56f, 12f, 6f, bar)
        else text(EDGE + 14f, y + tall / 2 - 17f, full - 70f, .82f, .5f, height = 12f, pitch = 22f)
        chevron(w - EDGE - 16f, y + tall / 2)
    }

    /** The site's empty state: an icon, what is missing and a hint. */
    private fun Canvas.empty(y: Float, tall: Float) {
        card(EDGE, y, full, tall, 14f)
        block(EDGE + 17f, y + 17f, 40f, 40f, 12f, tint)
        block(EDGE + 71f, y + 20f, full * .55f, 14f, 7f, bar)
        if (tall >= 100f) text(EDGE + 71f, y + 46f, full - 88f, .9f, .6f, height = 10f, pitch = 18f)
        else block(EDGE + 71f, y + 46f, full * .3f, 10f, 5f, bar)
    }

    /** A tinted notice card. */
    private fun Canvas.note(y: Float, tall: Float) = card(EDGE, y, full, tall, 12f, tint)

    /** Label and value rows; a row with 2 has a value on two lines. */
    private fun Canvas.facts(x: Float, y: Float, width: Float, vararg rows: Int) {
        card(x, y, width, rows.sumOf { 68 + 22 * (it - 1) }.toFloat())
        var top = y
        rows.forEachIndexed { index, lines ->
            if (top > bottom) return
            block(x + 14f, top + 16f, width * .3f, 10f, 5f, bar)
            repeat(lines) { block(x + 14f, top + 36f + it * 22f, width * (if (it == 0) .5f else .3f), 12f, 6f, bar) }
            top += 68f + 22f * (lines - 1)
            if (index < rows.lastIndex) drawLine(x, top, x + width, top, line)
        }
    }

    /** The «Контакты и информация КазНУ» and «Полезные ссылки» folds and the copyright under short pages. */
    private fun Canvas.footer(y: Float) {
        fold(y)
        fold(y + 64f)
        block(w / 2 - full * .32f, y + 150f, full * .64f, 10f, 5f, bar)
    }

    /** The previous and next semester. */
    private fun Canvas.terms(y: Float) {
        val half = (full - 8f) / 2
        repeat(2) { index ->
            val x = EDGE + index * (half + 8f)
            card(x, y, half, 52f)
            block(if (index == 0) x + 14f else x + half - 28f, y + 20f, 14f, 12f, 6f, bar)
            val start = if (index == 0) x + 40f else x + half - 40f - half * .5f
            text(start, y + 12f, half * .5f, .6f, 1f, height = 11f, pitch = 18f)
        }
    }

    private fun Canvas.button(x: Float, y: Float, width: Float, tall: Float = 44f) {
        card(x, y, width, tall, 10f)
        block(x + 14f, y + tall / 2 - 5f, (width - 28f) * .7f, 10f, 5f, bar)
    }

    private fun Canvas.primary(x: Float, y: Float, width: Float, tall: Float, radius: Float) {
        block(x, y, width, tall, radius, accent)
        block(x + 16f, y + tall / 2 - 5f, (width - 32f) * .7f, 10f, 5f, onAccent)
    }

    /** Lines of text, as fractions of [width]. */
    private fun Canvas.text(x: Float, top: Float, width: Float, vararg lines: Float, height: Float = 12f, pitch: Float = 24f) {
        lines.forEachIndexed { index, part -> block(x, top + index * pitch, width * part, height, height / 2, bar) }
    }

    private fun Canvas.block(x: Float, y: Float, width: Float, height: Float, radius: Float, paint: Paint) {
        rect.set(x, y, x + width, y + height)
        drawRoundRect(rect, radius, radius, paint)
    }

    private fun Canvas.card(x: Float, y: Float, width: Float, height: Float, radius: Float = 12f, fill: Paint = surface) {
        block(x, y, width, height, radius, fill)
        rect.inset(.5f, .5f)
        drawRoundRect(rect, radius, radius, line)
    }

    private companion object {
        /** The page's side margin. */
        const val EDGE = 12f
        /** The narrowest width the drawings are laid out for, in dp. */
        const val NARROWEST = 360f
    }
}
