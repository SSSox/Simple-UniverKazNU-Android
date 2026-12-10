package com.univerflow.kaznu.web

/**
 * A file WebView received: it treats an attachment as a download even when no one tapped (an automatic
 * redirect, a script), so the address is held until the user's tap. A newer file replaces the one on offer.
 */
class DownloadOffer(private val allowHttp: Boolean = false) {
    private var serial = 0L
    private var token = 0L
    /** The address waiting for a tap, or null. */
    var pending: String? = null
        private set

    /** Holds [url] for a tap and returns the offer's token; null when it may not be offered at all. */
    fun offer(url: String?, materialLink: Boolean = false): Long? {
        if (!LinkPolicy.download(url, allowHttp) && !(materialLink && SingleSignOnPolicy.moodleResumable(url))) return null
        pending = url
        token = ++serial
        return token
    }

    /** The user takes the address once, and only while [offer] is still current. */
    fun accept(offer: Long): String? {
        val url = pending?.takeIf { offer == token } ?: return null
        pending = null
        return url
    }

    /** Offer [offer] went away unanswered (dismissed or timed out); a newer offer stays. */
    fun dismiss(offer: Long) { if (offer == token) pending = null }

    fun clear() { pending = null }
}
