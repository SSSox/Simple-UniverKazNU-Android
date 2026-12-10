package com.univerflow.kaznu.web

import android.webkit.WebView
import androidx.webkit.ScriptHandler
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.univerflow.kaznu.domain.AppLanguage

/**
 * The site's AI assistant is a frame of the Univer page served by the university's own host. Its labels are Kazakh and Russian side
 * by side; this shows them in the app language and sets the window in the app's type. Only that one origin gets the script, which reads
 * nothing the student types and talks to no native code.
 */
class AssistantFrame(private val web: WebView) {
    private val source = web.context.assets.open("univer-assistant.js").bufferedReader().use { it.readText() }
    private var startScript: ScriptHandler? = null
    private var language: AppLanguage? = null
    private var closed = false

    fun setLanguage(value: AppLanguage) {
        if (closed || language == value) return
        language = value
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return
        startScript?.remove()
        startScript = runCatching {
            WebViewCompat.addDocumentStartJavaScript(web, source.replace("var LANG = 'ru';", "var LANG = '${value.localeCode}';"), setOf(ORIGIN))
        }.getOrNull()
    }

    fun close() {
        closed = true
        startScript?.remove()
        startScript = null
    }

    companion object { const val ORIGIN = "https://aichatbot.kaznu.kz" }
}
