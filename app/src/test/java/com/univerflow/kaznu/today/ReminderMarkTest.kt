package com.univerflow.kaznu.today

import android.content.SharedPreferences
import org.junit.Assert.assertEquals
import org.junit.Test
import java.util.TimeZone

class ReminderMarkTest {
    @Test
    fun aMarkKeptInAnotherZoneSkipsNothing() {
        val state = MemoryPreferences()
        val almaty = TimeZone.getTimeZone("Asia/Almaty")
        ReminderMark.keep(state, "shown", 5_000L, almaty)
        assertEquals(5_000L, ReminderMark.shown(state, "shown", almaty))
        assertEquals(Long.MIN_VALUE, ReminderMark.shown(state, "shown", TimeZone.getTimeZone("Asia/Tokyo")))
        // A mark kept by an older version, with no zone: nothing is skipped.
        state.edit().remove("shown_zone").commit()
        assertEquals(Long.MIN_VALUE, ReminderMark.shown(state, "shown", almaty))
    }
}

/** SharedPreferences in memory, enough for the marks' longs and strings. */
private class MemoryPreferences : SharedPreferences {
    private val values = HashMap<String, Any?>()
    override fun getAll(): MutableMap<String, *> = HashMap(values)
    override fun getString(key: String, defValue: String?) = values[key] as? String ?: defValue
    override fun getStringSet(key: String, defValues: MutableSet<String>?) = defValues
    override fun getInt(key: String, defValue: Int) = values[key] as? Int ?: defValue
    override fun getLong(key: String, defValue: Long) = values[key] as? Long ?: defValue
    override fun getFloat(key: String, defValue: Float) = values[key] as? Float ?: defValue
    override fun getBoolean(key: String, defValue: Boolean) = values[key] as? Boolean ?: defValue
    override fun contains(key: String) = key in values
    override fun registerOnSharedPreferenceChangeListener(listener: SharedPreferences.OnSharedPreferenceChangeListener) {}
    override fun unregisterOnSharedPreferenceChangeListener(listener: SharedPreferences.OnSharedPreferenceChangeListener) {}
    override fun edit(): SharedPreferences.Editor = object : SharedPreferences.Editor {
        private val pending = HashMap<String, Any?>()
        private val removed = HashSet<String>()
        private var clear = false
        override fun putString(key: String, value: String?) = apply { pending[key] = value }
        override fun putStringSet(key: String, values: MutableSet<String>?) = apply { pending[key] = values }
        override fun putInt(key: String, value: Int) = apply { pending[key] = value }
        override fun putLong(key: String, value: Long) = apply { pending[key] = value }
        override fun putFloat(key: String, value: Float) = apply { pending[key] = value }
        override fun putBoolean(key: String, value: Boolean) = apply { pending[key] = value }
        override fun remove(key: String) = apply { removed += key }
        override fun clear() = apply { clear = true }
        override fun commit(): Boolean {
            if (clear) values.clear()
            removed.forEach { values.remove(it) }
            values.putAll(pending)
            return true
        }
        override fun apply() { commit() }
    }
}
