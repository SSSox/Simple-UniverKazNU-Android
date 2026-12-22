package com.univerflow.kaznu

import android.view.ViewGroup
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.univerflow.kaznu.domain.AppLanguage
import com.univerflow.kaznu.web.ChannelGuard
import com.univerflow.kaznu.web.MobilePageAdapter
import com.univerflow.kaznu.web.NoticeBridge
import com.univerflow.kaznu.web.RetiredWebViewClient
import com.univerflow.kaznu.web.ShortcutBridge
import com.univerflow.kaznu.web.SitePolicy
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.io.ByteArrayInputStream
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * A window closed while its page changes. Taking a message listener off a WebView at that moment aborts the whole process
 * inside WebView 158 (a freed object is used), so the page's helpers only stop listening and the listener goes with the
 * WebView. A failure here is a crashed run. All pages are local.
 */
@RunWith(AndroidJUnit4::class)
class CloseDuringNavigationTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()

    @Test fun closingAWindowAtAnyMomentOfAPageChangeKeepsTheAppAlive() {
        ActivityScenario.launch(MainActivity::class.java).use { scenario ->
            lateinit var host: FrameLayout
            scenario.onActivity { host = FrameLayout(it); it.setContentView(host) }
            repeat(60) { round ->
                val changing = CountDownLatch(1)
                lateinit var web: WebView
                lateinit var close: () -> Unit
                scenario.onActivity { activity ->
                    web = WebView(activity)
                    web.settings.javaScriptEnabled = true
                    web.webViewClient = object : WebViewClient() {
                        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
                            val next = request.url.query != null
                            if (next) changing.countDown()
                            val script = if (next) "" else "<script>location.href='/fixture/close?next=1'</script>"
                            return WebResourceResponse("text/html", "UTF-8", ByteArrayInputStream("<html><body><p>Fixture</p>$script</body></html>".toByteArray()))
                        }
                    }
                    val channel = ChannelGuard(web)
                    val adapter = MobilePageAdapter(web, channel = channel)
                    val notices = NoticeBridge(web, channel) { _, _ -> }
                    val shortcuts = ShortcutBridge(web, channel) {}
                    adapter.apply(true, AppLanguage.RUSSIAN)
                    close = { adapter.close(); shortcuts.close(); channel.close(); notices.close() }
                    host.addView(web)
                    web.loadUrl(SitePolicy.ORIGIN + "/fixture/close")
                }
                assertTrue("The page began to change", changing.await(15, TimeUnit.SECONDS))
                Thread.sleep(round * 7L % 120)
                scenario.onActivity {
                    close()
                    web.stopLoading()
                    web.webViewClient = RetiredWebViewClient()
                }
                // The window fades before its WebView goes, as DocumentViewer.close does.
                Thread.sleep(60)
                scenario.onActivity { (web.parent as? ViewGroup)?.removeView(web); web.destroy() }
            }
        }
        instrumentation.waitForIdleSync()
    }
}
