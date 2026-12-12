package com.univerflow.kaznu.data

import android.content.Context
import com.univerflow.kaznu.domain.SavedSections
import com.univerflow.kaznu.web.PageJson
import org.json.JSONObject
import java.io.File

/**
 * The saved copies of the record book, the УМКД list and the teachers (noBackupFilesDir/sections.json): parsed text with
 * its date, for the copy shown while those pages load and for the offline screen. One account at a time: a copy of
 * another account replaces the file, and [read] with a known [owner] drops a file that belongs to someone else. Sign-out
 * erases it; a write that began before the erase is dropped by [generation].
 */
class SectionStore(private val path: File) {
    @Volatile var generation = 0
        private set

    private val temp = File(path.path + ".tmp")

    /** The copies of [owner] (any, when it is unknown); another account's file is deleted. Null when none is kept. */
    @Synchronized fun read(owner: String? = null): SavedSections? {
        val kept = runCatching {
            if (!path.exists() || path.length() > MAX_SIZE) return@runCatching null
            PageJson.map(path.readBytes().toString(Charsets.UTF_8), "", MAX_SIZE, maxDepth = SavedSections.DEPTH + 1)?.let(SavedSections::restore)
        }.getOrNull()
        if (kept != null && owner != null && kept.owner != owner) { delete(); return null }
        return kept?.takeUnless { it.empty }
    }

    /** Saves [copy] beside the account's other copies; false when it came before a later [erase] or could not be written. */
    @Synchronized fun keep(copy: SavedSections.Copy, since: Int, now: Long = System.currentTimeMillis()): SavedSections? {
        if (since != generation) return null
        val next = (read() ?: SavedSections(copy.owner)).with(copy, now)
        val bytes = JSONObject(next.toMap()).toString().toByteArray(Charsets.UTF_8)
        if (bytes.size > MAX_SIZE) return null
        return try {
            temp.writeBytes(bytes)
            // rename(2) replaces the old file in one step.
            if (temp.renameTo(path)) next else null
        } catch (_: Exception) {
            runCatching { temp.delete() }
            null
        }
    }

    @Synchronized fun erase() {
        generation++
        delete()
    }

    private fun delete() {
        runCatching { path.delete() }
        runCatching { temp.delete() }
    }

    companion object {
        private const val NAME = "sections.json"
        const val MAX_SIZE = 256 * 1024

        @Volatile private var shared: SectionStore? = null

        /** One store for the process, so [generation] holds across screens. */
        fun of(context: Context): SectionStore = shared ?: synchronized(this) {
            shared ?: SectionStore(File(context.applicationContext.noBackupFilesDir, NAME)).also { shared = it }
        }
    }
}
