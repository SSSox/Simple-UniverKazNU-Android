package com.univerflow.kaznu.ui

import android.content.Context
import android.view.View
import android.webkit.URLUtil
import com.google.android.material.snackbar.Snackbar
import com.univerflow.kaznu.R
import com.univerflow.kaznu.web.DownloadOffer
import com.univerflow.kaznu.web.LinkFileLabel
import java.net.URI

/** The download callback has no user gesture. The named source must be confirmed before handing it to Android. */
class ExternalDownloadPrompt(
    private val anchor: View,
    private val labels: () -> Context,
    allowHttp: Boolean = false,
    private val launch: (String) -> Unit,
) {
    private val offers = DownloadOffer(allowHttp)
    private var bar: Snackbar? = null

    fun show(url: String?, disposition: String?, mime: String?, openMaterialLink: ((String) -> Unit)? = null): Boolean {
        val offer = offers.offer(url, materialLink = openMaterialLink != null) ?: return false
        val address = checkNotNull(url)
        val host = LinkFileLabel.visibleHost(URI(address).host.orEmpty())
        val name = LinkFileLabel.visibleName(runCatching { URLUtil.guessFileName(address, disposition, mime) }.getOrNull())
        val words = labels()
        val title = when {
            openMaterialLink != null -> words.getString(R.string.download_material_link, host)
            name == null -> words.getString(R.string.link_file_unnamed, host)
            else -> words.getString(R.string.link_file, host, name)
        }
        bar?.dismiss()
        bar = Snackbar.make(anchor, title, 10_000)
            .setAction(words.getString(R.string.open_file)) { offers.accept(offer)?.let(openMaterialLink ?: launch) }
            .addCallback(object : Snackbar.Callback() {
                override fun onDismissed(shown: Snackbar, event: Int) {
                    offers.dismiss(offer)
                    if (bar === shown) bar = null
                }
            })
            .also { it.setTextMaxLines(3); it.show() }
        return true
    }

    fun clear() {
        offers.clear()
        bar?.dismiss()
        bar = null
    }
}
