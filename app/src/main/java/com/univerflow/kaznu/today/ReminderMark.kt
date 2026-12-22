package com.univerflow.kaznu.today

import android.content.SharedPreferences
import androidx.core.content.edit
import java.util.TimeZone

/**
 * The moment last reminded of, so an alarm that fires early does not repeat it. It belongs to the time zone it was
 * kept in: after a move to a zone ahead the next class can start (in absolute time) before it, and must not be skipped.
 */
internal object ReminderMark {
    fun shown(state: SharedPreferences, key: String, zone: TimeZone): Long =
        if (state.getString(key + ZONE, null) == zone.id) state.getLong(key, Long.MIN_VALUE) else Long.MIN_VALUE

    fun keep(state: SharedPreferences, key: String, at: Long, zone: TimeZone) =
        state.edit(commit = true) { putLong(key, at); putString(key + ZONE, zone.id) }

    private const val ZONE = "_zone"
}
