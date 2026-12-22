package com.univerflow.kaznu.grades

import java.io.ByteArrayOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.Charset

/** What one background request found: the journal's HTML, a session that is over, or nothing to go on. */
sealed interface JournalPage {
    class Found(
        val html: String,
        val requestCookie: String? = null,
        val renewedCookies: List<String> = emptyList(),
    ) : JournalPage
    data object SignedOut : JournalPage
    data object Failed : JournalPage
}

/**
 * The background check's only request: a GET of the current journal with the main WebView's cookies, as opening the
 * page would send. No redirect is followed and the response is bounded. The caller decides whether to keep renewed
 * cookies, together with the session generation check. The network read runs off the main thread.
 */
object JournalFetch {
    const val ADDRESS = "https://univer.kaznu.kz/student/attendance/full/"
    const val ORIGIN_ROOT = "https://univer.kaznu.kz/"
    private const val MAX_BYTES = 4 * 1024 * 1024
    private const val READ_NANOS = 60_000_000_000L

    fun get(userAgent: String, header: String?): JournalPage {
        val cookie = header?.takeIf { it.isNotBlank() } ?: return JournalPage.SignedOut
        val connection = URL(ADDRESS).openConnection() as HttpURLConnection
        return try {
            connection.instanceFollowRedirects = false
            connection.connectTimeout = 15_000
            connection.readTimeout = 30_000
            connection.useCaches = false
            connection.requestMethod = "GET"
            connection.setRequestProperty("User-Agent", userAgent)
            connection.setRequestProperty("Accept", "text/html")
            connection.setRequestProperty("Accept-Encoding", "identity")
            connection.setRequestProperty("Cookie", cookie)
            val status = connection.responseCode
            when {
                status in 300..399 || status == 213 || status == 401 || status == 403 -> JournalPage.SignedOut
                status != 200 || connection.contentType?.startsWith("text/html", ignoreCase = true) != true -> JournalPage.Failed
                else -> {
                    val html = read(connection, encoding(connection.contentType))
                    if (html == null) JournalPage.Failed
                    else if (loginPage(html)) JournalPage.SignedOut
                    else {
                        val renewed = connection.headerFields.filterKeys { it.equals("Set-Cookie", ignoreCase = true) }.values.flatten()
                        JournalPage.Found(html, requestCookie = cookie, renewedCookies = renewed)
                    }
                }
            }
        } catch (_: IOException) {
            JournalPage.Failed
        } catch (_: SecurityException) {
            JournalPage.Failed
        } finally {
            connection.disconnect()
        }
    }

    /** The response's charset, also when quoted (`charset="windows-1251"`) or spelled in another case; UTF-8 otherwise. */
    internal fun encoding(contentType: String?): Charset = contentType?.let { CHARSET.find(it)?.groupValues?.get(1) }
        ?.let { runCatching { Charset.forName(it) }.getOrNull() } ?: Charsets.UTF_8

    /** The sign-in form, whatever quoting the server uses for its id. */
    internal fun loginPage(html: String) = LOGIN_FORM.containsMatchIn(html)

    private val CHARSET = Regex("""charset\s*=\s*["']?([A-Za-z0-9._:-]+)""", RegexOption.IGNORE_CASE)
    private val LOGIN_FORM = Regex("""(?<![\w-])id\s*=\s*["']?login_frm(?![\w-])""", RegexOption.IGNORE_CASE)

    private fun read(connection: HttpURLConnection, charset: Charset): String? {
        val out = ByteArrayOutputStream()
        val buffer = ByteArray(64 * 1024)
        // The read timeout counts per read: a page trickling in byte by byte still ends here.
        val until = System.nanoTime() + READ_NANOS
        connection.inputStream.use { input ->
            while (true) {
                val count = input.read(buffer)
                if (count < 0) break
                if (out.size() + count > MAX_BYTES || System.nanoTime() > until) return null
                out.write(buffer, 0, count)
            }
        }
        return out.toByteArray().toString(charset)
    }
}
