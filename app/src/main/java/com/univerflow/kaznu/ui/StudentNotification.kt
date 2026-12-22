package com.univerflow.kaznu.ui

import android.annotation.SuppressLint
import android.app.Notification
import android.content.Context
import androidx.core.app.NotificationManagerCompat
import com.univerflow.kaznu.data.LockVault

internal enum class StudentNotification(private val id: Int) {
    CLASS(7301),
    EXAM(7302),
    GRADE(7402);

    @SuppressLint("MissingPermission") // Callers check permission, and Android may revoke it between check and post.
    fun post(context: Context, build: (hidden: Boolean) -> Notification) = synchronized(lock) {
        val hidden = pinProtected(context)
        try { NotificationManagerCompat.from(context).notify(id, build(hidden)) }
        catch (_: SecurityException) { }
    }

    fun withdraw(context: Context) = synchronized(lock) { NotificationManagerCompat.from(context).cancel(id) }

    companion object {
        private val lock = Any()
        fun withdrawPrevious(context: Context) = synchronized(lock) {
            // Any earlier post that still used the old PIN state is already ahead of these cancellations.
            val manager = NotificationManagerCompat.from(context)
            entries.forEach { manager.cancel(it.id) }
        }

        /** Whether a PIN is set; an unreadable answer counts as set, so details stay hidden. */
        fun pinProtected(context: Context): Boolean =
            runCatching { LockVault(context).exists() }.getOrDefault(true)
    }
}
