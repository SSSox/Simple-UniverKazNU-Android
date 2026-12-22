package com.univerflow.kaznu.report

import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.print.PrintAttributes
import android.print.PrintManager
import androidx.core.content.FileProvider
import com.univerflow.kaznu.ui.FileActions
import java.io.File
import java.util.UUID

/**
 * The made report files: kept in the app's cache (never in public storage), shared through the FileProvider with a
 * read grant for the chosen app. Removed on logout, and an hour old at the next app start or report.
 */
object GradeReportFiles {
    private const val FOLDER = "reports"
    private const val KEEP_MS = 60 * 60 * 1000L
    private val UNSAFE = Regex("[\\\\/:*?\"<>|\\p{Cntrl}]+")
    private val SPACES = Regex("\\s+")

    fun folder(context: Context) = File(context.cacheDir, FOLDER)

    /** The kinds of file a report is made as. */
    private val EXTENSIONS = setOf("pdf", "png", "ics")

    /**
     * A new file named "[title].[extension]" in its own folder, so two reports never overwrite each other: the folder
     * carries a random part too, since two made within one millisecond would share the time alone.
     */
    fun create(context: Context, title: String, extension: String, now: Long = System.currentTimeMillis()): File {
        require(extension in EXTENSIONS) { "Unexpected report type" }
        prune(context, now)
        val name = safeName(title).ifEmpty { "report" } + "." + extension
        val folder = File(folder(context), now.toString(36) + "-" + UUID.randomUUID().toString().take(8)).apply { mkdirs() }
        return File(folder, name)
    }

    /** At most 80 characters, never cut inside a character made of two UTF-16 units. */
    fun safeName(title: String) = title.replace(UNSAFE, " ").replace(SPACES, " ").trim().take(80)
        .let { if (it.isNotEmpty() && it.last().isHighSurrogate()) it.dropLast(1) else it }.trim()

    /** Older reports: a pending share needs its file, an hour is ample for that. */
    fun prune(context: Context, now: Long = System.currentTimeMillis()) {
        folder(context).listFiles()?.forEach { if (now - it.lastModified() > KEEP_MS) it.deleteRecursively() }
    }

    fun clear(context: Context) { folder(context).deleteRecursively() }

    fun uri(context: Context, file: File): Uri = FileProvider.getUriForFile(context, context.packageName + ".downloads", file)

    /** Opens [file] in an app that handles [type] (a calendar file in the calendar app), with a read grant for that file only. */
    fun view(context: Context, file: File, type: String): Intent =
        Intent(Intent.ACTION_VIEW).setDataAndType(uri(context, file), type).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)

    /**
     * The system share sheet for one report's [files] (a PDF, or its page images in order); the receiving app may read
     * only these files. Which of several pages to send is chosen there, as for any set of pictures.
     */
    fun share(context: Context, files: List<File>, type: String, title: String): Intent {
        val uris = files.map { uri(context, it) }
        val send = if (uris.size == 1) Intent(Intent.ACTION_SEND).putExtra(Intent.EXTRA_STREAM, uris[0])
            else Intent(Intent.ACTION_SEND_MULTIPLE).putParcelableArrayListExtra(Intent.EXTRA_STREAM, ArrayList(uris))
        send.setType(type).putExtra(Intent.EXTRA_TITLE, title).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        // The read grant goes with the clip: every file of the report is in it.
        send.clipData = ClipData.newRawUri(title, uris[0]).apply { uris.drop(1).forEach { addItem(ClipData.Item(it)) } }
        return Intent.createChooser(send, title).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }

    fun print(context: Context, file: File, title: String) {
        val manager = context.getSystemService(Context.PRINT_SERVICE) as PrintManager
        manager.print(title, FileActions.PdfPrintAdapter(context, uri(context, file), file.name),
            PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build())
    }
}
