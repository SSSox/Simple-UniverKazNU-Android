package com.univerflow.kaznu.ui

import android.content.Context
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.isNotEmpty
import androidx.core.view.isVisible
import androidx.core.view.updateLayoutParams
import com.univerflow.kaznu.R
import com.univerflow.kaznu.databinding.ItemOfflineScoreBinding
import com.univerflow.kaznu.domain.AppLanguage
import com.univerflow.kaznu.domain.SavedSections
import com.univerflow.kaznu.domain.ScoreBand
import java.util.Locale
import java.util.TimeZone
import kotlin.math.roundToInt

/**
 * Draws saved copies ([SavedSections]) as cards like the offline screen's: a header with the section's name and when it
 * was saved, then its rows. The record book shows its terms newest first, each course with its total and letter in the
 * band's colours; the УМКД list its courses, which open their materials when [open] is given; the teachers the advisor's
 * contacts and the term's teachers with their courses. Words come from [words]; colours from the container's context.
 */
class SectionCards(private val container: LinearLayout) {
    enum class Status { SAVED, REFRESHING, FAILED }

    private val context = container.context
    private val inflater = LayoutInflater.from(context)
    private val density = context.resources.displayMetrics.density

    /** Replaces the container's cards with [kinds] of [sections], in that order; a kind without a copy is left out. */
    fun show(sections: SavedSections, kinds: List<SavedSections.Kind>, words: Context, language: AppLanguage, status: Status,
             open: ((String) -> Unit)? = null, now: Long = System.currentTimeMillis(), zone: TimeZone = TimeZone.getDefault()) {
        container.removeAllViews()
        val dates = OfflinePanel.Dates(Locale.forLanguageTag(language.localeCode), zone, now)
        kinds.forEach { kind ->
            val card = when (kind) {
                SavedSections.Kind.RECORD_BOOK -> sections.recordBook?.let { recordBook(it, words, language, dates, status) }
                SavedSections.Kind.MATERIALS -> sections.materials?.let { materials(it, words, dates, status, open) }
                SavedSections.Kind.TEACHERS -> sections.teachers?.let { teachers(it, words, dates, status) }
            } ?: return@forEach
            if (container.isNotEmpty()) card.updateLayoutParams<ViewGroup.MarginLayoutParams> { topMargin = dp(24) }
            container.addView(card)
        }
        container.isVisible = container.isNotEmpty()
    }

    fun clear() {
        container.removeAllViews()
        container.isVisible = false
    }

    private fun recordBook(saved: SavedSections.Saved<SavedSections.RecordBook>, words: Context, language: AppLanguage, dates: OfflinePanel.Dates,
                           status: Status): View = card(words.getString(R.string.nav_recbook), note(saved.saved, words, dates, status)) { body ->
        saved.data.terms.asReversed().forEachIndexed { index, term ->
            val credits = term.courses.mapNotNull { number(it.credits) }.sum()
            body.addView(subhead(listOf(term.title, words.resources.getQuantityString(R.plurals.section_courses, term.courses.size, term.courses.size),
                credits(credits, words)).filter { it.isNotEmpty() }.joinToString(" · "), first = index == 0))
            term.courses.forEachIndexed { at, course ->
                val meta = listOf(number(course.credits)?.let { credits(it, words) } ?: course.credits, course.teacher).filter { it.isNotEmpty() }
                body.addView(row(course.name, meta.joinToString(" · "), divided = at > 0, trailing = grade(course, language)))
            }
        }
    }

    private fun materials(saved: SavedSections.Saved<SavedSections.Materials>, words: Context, dates: OfflinePanel.Dates, status: Status,
                          open: ((String) -> Unit)?): View {
        val list = saved.data
        val title = listOf(words.getString(R.string.section_materials), list.title).filter { it.isNotEmpty() }.joinToString(" · ")
        return card(title, note(saved.saved, words, dates, status)) { body ->
            list.courses.forEachIndexed { index, course ->
                val item = row(course.name, course.type, divided = index > 0, chevron = open != null)
                if (open != null) {
                    item.setBackgroundResource(ripple())
                    if (index > 0) item.foreground = ContextCompat.getDrawable(context, R.drawable.timetable_divider)
                    item.contentDescription = words.getString(R.string.section_open_course, course.name)
                    item.setOnClickListener { open(list.path(course)) }
                }
                body.addView(item)
            }
        }
    }

    private fun teachers(saved: SavedSections.Saved<SavedSections.Teachers>, words: Context, dates: OfflinePanel.Dates, status: Status): View {
        val data = saved.data
        // The card is named like the menu item; the advisor and the term's teachers are its two groups.
        return card(words.getString(R.string.nav_advisor), note(saved.saved, words, dates, status)) { body ->
            data.advisor?.let { a ->
                body.addView(subhead(words.getString(R.string.section_advisor), first = true))
                body.addView(row(a.name, listOf(a.email, a.phone).filter { it.isNotEmpty() }.joinToString(" · "), divided = false))
            }
            if (data.list.isNotEmpty()) body.addView(subhead(listOf(words.getString(R.string.section_teachers), data.term).filter { it.isNotEmpty() }
                .joinToString(" · "), first = data.advisor == null))
            data.list.forEachIndexed { index, t -> body.addView(row(t.name, t.courses.joinToString(", "), divided = index > 0)) }
        }
    }

    private fun note(saved: Long, words: Context, dates: OfflinePanel.Dates, status: Status) = words.getString(when (status) {
        Status.SAVED -> R.string.section_saved
        Status.REFRESHING -> R.string.section_saved_refreshing
        Status.FAILED -> R.string.section_saved_failed
    }, dates.moment(saved))

    private fun card(title: String, note: String, fill: (LinearLayout) -> Unit): View = PlateLayout(context).apply {
        orientation = LinearLayout.VERTICAL
        layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        val head = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundResource(R.drawable.card_header)
            minimumHeight = dp(52)
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(16), dp(12), dp(16), dp(12))
        }
        head.addView(text(title, com.google.android.material.R.attr.textAppearanceTitleMedium, R.color.md_on_surface).also { ViewCompat.setAccessibilityHeading(it, true) })
        head.addView(text(note, com.google.android.material.R.attr.textAppearanceBodySmall, R.color.md_on_surface_variant).apply { setPadding(0, dp(2), 0, 0) })
        addView(head)
        val body = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL; setPadding(0, dp(4), 0, dp(4)) }
        fill(body)
        addView(body)
    }

    /** A group's name inside a card (a term, «Ваш эдвайзер»), with a hairline above all but the first. */
    private fun subhead(value: String, first: Boolean) = text(value, com.google.android.material.R.attr.textAppearanceLabelLarge, R.color.md_on_surface_variant).apply {
        setPadding(dp(16), dp(if (first) 8 else 16), dp(16), dp(4))
        if (!first) setBackgroundResource(R.drawable.card_rule)
        ViewCompat.setAccessibilityHeading(this, true)
    }

    private fun row(primary: String, secondary: String, divided: Boolean, trailing: View? = null, chevron: Boolean = false) = LinearLayout(context).apply {
        orientation = LinearLayout.HORIZONTAL
        gravity = Gravity.CENTER_VERTICAL
        minimumHeight = dp(52)
        setPadding(dp(16), dp(8), dp(if (chevron) 8 else 16), dp(8))
        if (divided) setBackgroundResource(R.drawable.timetable_divider)
        val words = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
        words.addView(TextView(context).apply {
            text = primary
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            setTextColor(colour(R.color.md_on_surface))
            typeface = android.graphics.Typeface.create("sans-serif-medium", android.graphics.Typeface.NORMAL)
        })
        if (secondary.isNotEmpty()) words.addView(text(secondary, com.google.android.material.R.attr.textAppearanceBodySmall, R.color.md_on_surface_variant).apply { setPadding(0, dp(2), 0, 0) })
        addView(words, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        trailing?.let { addView(it, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { marginStart = dp(12) }) }
        if (chevron) addView(ImageView(context).apply {
            setImageResource(R.drawable.ic_chevron_right)
            setColorFilter(colour(R.color.md_on_surface_variant))
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        }, LinearLayout.LayoutParams(dp(24), dp(24)).apply { marginStart = dp(8) })
        contentDescription = listOf(primary, secondary).filter { it.isNotEmpty() }.joinToString(", ") +
            ((trailing?.contentDescription)?.let { ", $it" } ?: "")
    }

    /** The total and letter as the offline screen's score chip: the band's soft ground and the score along its foot. */
    private fun grade(course: SavedSections.RecordBook.Course, language: AppLanguage): View? {
        if (course.total.isEmpty() && course.letter.isEmpty()) return null
        return ItemOfflineScoreBinding.inflate(inflater, container, false).apply {
            scoreLabel.text = course.letter
            scoreLabel.isVisible = course.letter.isNotEmpty()
            scoreValue.text = course.total.takeIf { it.isNotEmpty() }?.let { ScoreBand.display(it, language) }
            scoreValue.isVisible = course.total.isNotEmpty()
            scoreMax.isVisible = false
            ScoreBand.of(course.total, "100")?.let {
                root.fill = colour(OfflinePanel.soft(it.band))
                root.stroke = null
                root.foot = colour(OfflinePanel.fill(it.band))
                root.footShare = (it.percent / 100).toFloat()
            }
            root.contentDescription = listOf(course.total, course.letter).filter { it.isNotEmpty() }.joinToString(" ")
            root.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        }.root
    }

    private fun credits(value: Double, words: Context): String = if (value == Math.floor(value) && value < Int.MAX_VALUE)
        words.resources.getQuantityString(R.plurals.section_credits, value.toInt(), value.toInt()) else ""

    private fun number(value: String) = value.replace(',', '.').toDoubleOrNull()?.takeIf { it >= 0 && it.isFinite() }

    private fun text(value: String, appearance: Int, color: Int) = TextView(context).apply {
        val style = TypedValue()
        if (context.theme.resolveAttribute(appearance, style, true)) setTextAppearance(style.resourceId)
        text = value
        setTextColor(colour(color))
        ellipsize = TextUtils.TruncateAt.END
        maxLines = 4
    }

    private fun ripple(): Int = TypedValue().also { context.theme.resolveAttribute(android.R.attr.selectableItemBackground, it, true) }.resourceId
    private fun colour(id: Int) = ContextCompat.getColor(context, id)
    private fun dp(value: Int) = (value * density).roundToInt()
}
