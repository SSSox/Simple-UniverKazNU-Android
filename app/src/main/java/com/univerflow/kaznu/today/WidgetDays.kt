package com.univerflow.kaznu.today

import android.content.Context
import androidx.core.content.edit
import com.univerflow.kaznu.domain.Timetable
import com.univerflow.kaznu.domain.TodayPlan
import java.util.TimeZone

/**
 * The day each placed widget shows, moved with its ‹ › arrows: today and the six days after it. A picked day goes back to
 * today [HOLD] after the last press, and at midnight once it is no longer ahead: a glance at the home screen later shows
 * today again. Kept per widget id in its own preferences file (a date and the press time, nothing personal).
 */
object WidgetDays {
    private const val FILE = "widget_days"
    const val HOLD = 15 * 60_000L
    /** A [move] step that goes straight back to today. */
    const val TODAY = Int.MIN_VALUE

    private fun prefs(context: Context) = context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    /** The picked day of widget [id], or null for today. */
    fun picked(context: Context, id: Int, now: Long, zone: TimeZone): Long? {
        val saved = prefs(context).getString(id.toString(), null) ?: return null
        val date = saved.substringBefore(':').toLongOrNull() ?: return null
        val at = saved.substringAfter(':').toLongOrNull() ?: return null
        return date.takeIf { it > Timetable.epochDay(now, zone) && now - at in 0 until HOLD }
    }

    /** Moves widget [id] one day ([step] -1 or 1) within the week, or to today ([TODAY]); today is not stored. */
    fun move(context: Context, id: Int, step: Int, now: Long, zone: TimeZone) {
        val today = Timetable.epochDay(now, zone)
        val date = if (step == TODAY) today else ((picked(context, id, now, zone) ?: today) + step).coerceIn(today, today + TodayPlan.DAYS - 1)
        prefs(context).edit { if (date == today) remove(id.toString()) else putString(id.toString(), "$date:$now") }
    }

    /** When the first picked day goes back to today on its own, or null when every widget shows today. */
    fun expiry(context: Context, ids: IntArray, now: Long, zone: TimeZone): Long? = ids.toList().mapNotNull { id ->
        if (picked(context, id, now, zone) == null) null
        else prefs(context).getString(id.toString(), null)?.substringAfter(':')?.toLongOrNull()?.plus(HOLD)
    }.minOrNull()

    /** Sign-out: no widget keeps a day picked by the account that left. */
    fun clear(context: Context) = prefs(context).edit { clear() }

    fun forget(context: Context, ids: IntArray) = prefs(context).edit { ids.forEach { remove(it.toString()) } }
}
