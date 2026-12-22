package com.univerflow.kaznu.main

import android.content.Context
import android.webkit.CookieManager
import android.webkit.WebStorage
import android.webkit.WebView
import android.webkit.WebViewClient
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import androidx.webkit.WebStorageCompat
import androidx.webkit.WebViewFeature
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.delay
import com.univerflow.kaznu.ui.withDeadline
import com.univerflow.kaznu.web.evaluate
import com.univerflow.kaznu.web.configureSecureSettings
import com.univerflow.kaznu.web.jsString
import com.univerflow.kaznu.web.SitePolicy
import com.univerflow.kaznu.web.LinkProfile
import java.io.ByteArrayInputStream
import java.io.IOException
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

/** What the website leaves in the app's WebView profile, wiped when its session ends or the account changes. */
object SiteData {
    /**
     * Replaces the page with a blank one and drops its history (Back keeps pages in memory, and a later step may fail),
     * then erases DOM storage, the cache, TLS decisions and every cookie;
     * awaits the provider's deletion callback, or verifies DOM storage at the app's origins on older providers,
     * then removes and flushes cookies. [page] can be null after renderer loss; [context] is still required.
     * A step that fails or gets no answer in its time does not stop the later ones (a page stuck on unload must not leave
     * the cookies behind); the first failure is thrown at the end (it is not a cancellation), so the caller reports it
     * and the pending clear stays for the next attempt.
     */
    suspend fun erase(page: WebView?, context: Context? = page?.context) {
        var failure: Exception? = null
        suspend fun step(block: suspend () -> Unit) {
            try { block() } catch (cancelled: CancellationException) { throw cancelled } catch (error: Exception) { if (failure == null) failure = error }
        }
        if (page != null) step {
            page.stopLoading()
            page.loadUrl("about:blank")
            // loadUrl is asynchronous. The old document's pagehide/unload handlers can still write storage until
            // the blank document commits; deleting earlier lets them restore the previous account's cache.
            withDeadline(5_000) {
                while (page.evaluate("location.href==='about:blank'&&document.readyState==='complete'") != "true") delay(40)
            }
        }
        page?.clearHistory()
        step {
            if (WebViewFeature.isFeatureSupported(WebViewFeature.DELETE_BROWSING_DATA)) {
                withDeadline(15_000) {
                    suspendCancellableCoroutine<Unit> { continuation ->
                        WebStorageCompat.deleteBrowsingData(WebStorage.getInstance()) { if (continuation.isActive) continuation.resume(Unit) }
                    }
                }
            } else {
                // The framework API has no completion callback. Older providers can leave a live renderer's DOM cache
                // readable after deleteAllData returns. Clear and verify the app's exact origins in inert local documents.
                try { clearLegacyDomStorage(checkNotNull(context)) } finally { WebStorage.getInstance().deleteAllData() }
            }
        }
        // The HTTP cache and TLS decisions belong to the app's whole WebView profile, so after renderer loss a
        // throwaway WebView clears them (it loads nothing).
        step {
            val owner = page ?: context?.let { WebView(it) }
            try {
                owner?.clearCache(true)
                owner?.clearSslPreferences()
            } finally { if (page == null) owner?.destroy() }
        }
        step {
            withDeadline(10_000) {
                suspendCancellableCoroutine { continuation ->
                    CookieManager.getInstance().removeAllCookies {
                        CookieManager.getInstance().flush()
                        if (continuation.isActive) continuation.resume(Unit)
                    }
                }
            }
        }
        step { LinkProfile.clear() }
        failure?.let { throw it }
    }

    private suspend fun clearLegacyDomStorage(context: Context) {
        val cleaner = WebView(context)
        cleaner.configureSecureSettings()
        try {
            for (origin in listOf(SitePolicy.ORIGIN, "https://dl.kaznu.kz", "https://dl.kaznu.edu.kz")) withDeadline(5_000) {
                suspendCancellableCoroutine<Unit> { continuation ->
                    val target = "$origin/"
                    cleaner.webViewClient = cleanerClient(origin) { failure ->
                        if (continuation.isActive) {
                            if (failure == null) continuation.resume(Unit) else continuation.resumeWithException(failure)
                        }
                    }
                    cleaner.loadUrl(target)
                }
            }
        } finally { cleaner.stopLoading(); cleaner.destroy() }
    }

    /**
     * The client of the throwaway page that empties one origin's DOM storage; [done] gets null once the storage is empty,
     * or the failure. Every request is answered here, so the clearing document never goes to a server. A lost renderer
     * fails the step instead of ending the app (WebView kills the process when no client takes [onRenderProcessGone]).
     */
    internal fun cleanerClient(origin: String, done: (Throwable?) -> Unit): WebViewClient = object : WebViewClient() {
        private val target = "$origin/"
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
            val expected = request.isForMainFrame && request.url.toString() == target
            return WebResourceResponse("text/html", "UTF-8", if (expected) 200 else 403, if (expected) "OK" else "Blocked",
                mapOf("Cache-Control" to "no-store"), ByteArrayInputStream("<html><body></body></html>".toByteArray()))
        }
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true
        override fun onPageFinished(view: WebView, url: String?) {
            if (url != target) return
            view.evaluateJavascript("(function(){if(location.origin!==${jsString(origin)})return false;localStorage.clear();sessionStorage.clear();return localStorage.length===0&&sessionStorage.length===0;})()") {
                done(if (it == "true") null else IOException("Site storage could not be cleared"))
            }
        }
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail?): Boolean {
            done(IOException("The storage cleaner's renderer ended"))
            return true
        }
    }
}
