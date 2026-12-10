package com.univerflow.kaznu.web

import android.webkit.WebView
import androidx.webkit.Profile
import androidx.webkit.ProfileStore
import androidx.webkit.WebStorageCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.univerflow.kaznu.ui.withDeadline
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlin.coroutines.resume

/**
 * The link window's own WebView profile ([LinkPolicy.PROFILE]); every call runs on the main thread. Lint cannot see the
 * MULTI_PROFILE check across calls: [clear] checks [available] itself, and LinkViewerActivity, the only caller of
 * [attach] and [cookies], closes before its WebView exists when the profile is not [available].
 */
@android.annotation.SuppressLint("RequiresFeature")
object LinkProfile {
    private val clearing = Mutex()

    /** Separate profiles need a recent WebView; without them links open in the browser, never in the shared profile. */
    fun available(): Boolean = runCatching { WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE) }.getOrDefault(false)

    /** Puts a new [view] in the link profile; it must be the first call on the view, before settings and clients. */
    fun attach(view: WebView) {
        ProfileStore.getInstance().getOrCreateProfile(LinkPolicy.PROFILE)
        WebViewCompat.setProfile(view, LinkPolicy.PROFILE)
    }

    fun cookies(): android.webkit.CookieManager = ProfileStore.getInstance().getOrCreateProfile(LinkPolicy.PROFILE).cookieManager

    /**
     * A missing callback fails the operation so sign-out can keep its pending marker and retry. The standalone
     * Settings action reports the same failure.
     */
    suspend fun clear() = clearing.withLock {
        if (!available()) return@withLock
        val profile = ProfileStore.getInstance().getProfile(LinkPolicy.PROFILE) ?: return@withLock
        clearProfile(profile)
    }

    internal suspend fun clearProfile(profile: Profile) {
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DELETE_BROWSING_DATA)) {
            withDeadline(15_000) {
                suspendCancellableCoroutine<Unit> { done ->
                    WebStorageCompat.deleteBrowsingData(profile.webStorage) { if (done.isActive) done.resume(Unit) }
                }
            }
        } else {
            profile.webStorage.deleteAllData()
        }
        val cookies = profile.cookieManager
        withDeadline(10_000) {
            suspendCancellableCoroutine<Unit> { done ->
                cookies.removeAllCookies { if (done.isActive) done.resume(Unit) }
            }
        }
        cookies.flush()
    }
}
