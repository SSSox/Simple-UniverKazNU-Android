package com.univerflow.kaznu.ui

import android.content.Context
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.view.LayoutInflater
import android.view.ViewGroup
import androidx.annotation.ColorRes
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.isVisible
import androidx.core.view.updateLayoutParams
import com.univerflow.kaznu.R
import com.univerflow.kaznu.databinding.ItemOfflineExamBinding
import com.univerflow.kaznu.databinding.ItemOfflineExamDayBinding
import com.univerflow.kaznu.domain.ExamItem
import com.univerflow.kaznu.domain.ExamKind
import com.univerflow.kaznu.domain.OfflineDigest
import kotlin.math.roundToInt

/**
 * The exams ahead by day, like the site's exam timetable: a date tile, the weekday and how far, then each exam. Shared by the
 * offline screen and «Расписание без сети»; [context] carries the app's day or night.
 */
internal class ExamDays(private val context: Context) {
    private val inflater = LayoutInflater.from(context)
    private val density = context.resources.displayMetrics.density

    fun show(list: ViewGroup, days: List<OfflineDigest.ExamDay>, words: Context, dates: OfflinePanel.Dates) {
        list.removeAllViews()
        val months = words.resources.getStringArray(R.array.offline_months_short)
        days.forEachIndexed { index, day ->
            val item = ItemOfflineExamDayBinding.inflate(inflater, list, false)
            item.examDateNumber.text = dates.dayOfMonth(day.date)
            item.examDateMonth.text = months[dates.month(day.date)]
            item.examWeekday.text = dates.weekdayName(day.date)
            item.examWeekday.contentDescription = "${item.examWeekday.text}, ${dates.day(day.date)}"
            ViewCompat.setAccessibilityHeading(item.examWeekday, true)
            item.examRelative.text = when (day.inDays) {
                0L -> words.getString(R.string.widget_today)
                1L -> words.getString(R.string.widget_tomorrow)
                else -> words.resources.getQuantityString(R.plurals.offline_in_days, day.inDays.toInt(), day.inDays.toInt())
            }
            if (day.inDays == 0L) {
                // Today's tile is filled, as on the site; the rest stay quiet.
                item.examDate.fill = colour(R.color.brand_fill)
                item.examDate.stroke = null
                item.examDateNumber.setTextColor(Color.WHITE)
                item.examDateMonth.setTextColor(Color.WHITE)
                item.examRelative.setTextColor(colour(R.color.brand_strong))
            }
            day.exams.forEachIndexed { slot, exam -> item.examSlots.addView(exam(item.examSlots, exam, words, dates, slot > 0)) }
            if (index > 0) item.root.updateLayoutParams<ViewGroup.MarginLayoutParams> { topMargin = dp(20) }
            list.addView(item.root)
        }
    }

    private fun exam(list: ViewGroup, exam: ExamItem, words: Context, dates: OfflinePanel.Dates, below: Boolean) =
        ItemOfflineExamBinding.inflate(inflater, list, false).apply {
            val main = exam.kind == ExamKind.EXAM && !exam.consult
            examTime.text = dates.time(exam.startAt(dates.zone))
            examKind.text = words.getString(OfflinePanel.kindName(exam)).replaceFirstChar { it.titlecase(dates.locale) }
            examKind.background = plate(if (main) R.color.brand_soft else R.color.card_header, 6)
            examKind.setTextColor(colour(if (main) R.color.brand_strong else R.color.md_on_surface_variant))
            examSubject.text = exam.subject
            // A room keeps its number: «ГУК 210» does not break before 210; a long place still wraps between words.
            examPlace.text = exam.place.replace(ROOM_NUMBER, Typography.nbsp.toString())
            examPlace.isVisible = exam.place.isNotEmpty()
            val pin = ContextCompat.getDrawable(context, R.drawable.ic_place)?.mutate()?.apply {
                setTint(colour(R.color.md_on_surface_variant))
                setBounds(0, 0, dp(16), dp(16))
            }
            examPlace.setCompoundDrawables(pin, null, null, null)
            if (main) {
                root.stroke = colour(R.color.brand_line)
                root.edge = colour(R.color.md_primary)
            }
            if (below) root.updateLayoutParams<ViewGroup.MarginLayoutParams> { topMargin = dp(8) }
        }.root

    private fun colour(@ColorRes id: Int) = ContextCompat.getColor(context, id)
    private fun dp(value: Int) = (value * density).roundToInt()
    private fun plate(@ColorRes id: Int, radiusDp: Int) = GradientDrawable().apply {
        setColor(colour(id))
        cornerRadius = radiusDp * density
    }

    private companion object {
        val ROOM_NUMBER = Regex(" (?=[0-9])")
    }
}
