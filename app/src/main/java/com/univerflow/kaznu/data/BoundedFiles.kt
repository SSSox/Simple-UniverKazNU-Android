package com.univerflow.kaznu.data

import android.util.AtomicFile
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream

/** Reads at most [max] bytes; null when the stream holds more, so a grown or planted file never fills memory. */
internal fun InputStream.readAtMost(max: Int): ByteArray? = use { input ->
    val out = java.io.ByteArrayOutputStream(minOf(max, 8 * 1024))
    val buffer = ByteArray(8 * 1024)
    var total = 0
    while (true) {
        val read = input.read(buffer)
        if (read < 0) break
        total += read
        if (total > max) return null
        out.write(buffer, 0, read)
    }
    out.toByteArray()
}

internal fun File.readAtMost(max: Int): ByteArray? = if (!isFile || length() > max) null else inputStream().readAtMost(max)

/** AtomicFile.readFully without its unbounded buffer; also restores a backup left by an interrupted write, like openRead. */
internal fun AtomicFile.readAtMost(max: Int): ByteArray? = openRead().readAtMost(max)

/** Writes [bytes] to this file and syncs it to disk, so a rename after it cannot leave an empty file after a power loss. */
internal fun File.writeDurably(bytes: ByteArray) {
    FileOutputStream(this).use { out ->
        out.write(bytes)
        out.fd.sync()
    }
}
