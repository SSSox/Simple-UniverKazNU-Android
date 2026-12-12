package com.univerflow.kaznu.main

import android.content.Context
import android.view.View
import androidx.lifecycle.LifecycleCoroutineScope
import com.univerflow.kaznu.data.SectionStore
import com.univerflow.kaznu.domain.AppLanguage
import com.univerflow.kaznu.domain.SavedSections
import com.univerflow.kaznu.ui.Motion
import com.univerflow.kaznu.ui.SectionCards
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * The saved copies of the record book, the УМКД list and the teachers on the main screen. While one of those pages loads,
 * its copy stands in place of the placeholder ([cover], «Сохранено … · обновляется») and leaves when the page shows; when
 * the load fails, the error screen keeps it ([failed], «Обновить не удалось»). The copies are read once from
 * [SectionStore] and kept in memory, renewed by every copy a page sends ([keep]) and dropped with the session ([erase]).
 * [shownChanged] runs when a copy comes into view or leaves it: meanwhile the window stays out of screenshots.
 */
class SavedCopies(
    private val context: Context,
    private val scope: LifecycleCoroutineScope,
    private val coverView: View,
    coverList: android.widget.LinearLayout,
    errorList: android.widget.LinearLayout,
    private val shownChanged: () -> Unit,
    private val open: (String) -> Unit,
) {
    private val store get() = SectionStore.of(context)
    private val coverCards = SectionCards(coverList)
    private val errorCards = SectionCards(errorList)
    private var sections: SavedSections? = null
    private var loaded = false
    /** Moves at once on sign-out, before the file goes: a read or write that ends later is not taken in. */
    private var epoch = 0
    /** The copy prepared for the page on its way, until it shows or fails. */
    private var pending: SavedSections.Kind? = null
    /** The copy the error screen shows. */
    var failedKind: SavedSections.Kind? = null
        private set

    /** A copy is on screen, over the loading page or on the error screen. */
    var shown = false
        private set

    /** The copies kept for [owner] (any, when unknown), read once in the background. */
    fun load(owner: String?) {
        if (loaded) return
        loaded = true
        val since = store.generation
        val at = epoch
        scope.launch {
            val kept = withContext(Dispatchers.IO) { store.read(owner) }
            if (at == epoch && since == store.generation && sections == null) sections = kept
        }
    }

    /** A page's copy; one of another account than [owner] (when known) is not kept. */
    fun keep(copy: SavedSections.Copy, owner: String?) {
        if (owner != null && copy.owner != owner) return
        val since = store.generation
        val at = epoch
        scope.launch {
            val kept = withContext(Dispatchers.IO) { store.keep(copy, since) }
            if (at == epoch && kept != null && since == store.generation) sections = kept
        }
    }

    /** The page at [path] is on its way: its copy in [language], if one is kept, is drawn for the cover. */
    fun prepare(path: String?, words: Context, language: AppLanguage) {
        val kind = SavedSections.kindOf(path)
        val copy = kind?.let { sections?.inLanguage(language.siteCode) }
        pending = kind?.takeIf { copy != null && has(copy, it) }
        if (pending == null) { coverCards.clear(); return }
        coverCards.show(copy!!, listOf(kind), words, language, SectionCards.Status.REFRESHING, open)
    }

    /** The placeholder came or went; the prepared copy follows it. */
    fun cover(visible: Boolean, atOnce: Boolean) {
        when {
            !visible -> { Motion.drop(coverView); coverCards.clear(); pending = null }
            pending == null -> Motion.drop(coverView)
            atOnce -> Motion.cover(coverView)
            else -> Motion.show(coverView, true)
        }
        update()
    }

    /** The page failed: the copy prepared for it, if any, stays on the error screen. Call before the cover drops. */
    fun failed(words: Context, language: AppLanguage) {
        val kind = pending
        val copy = kind?.let { sections?.inLanguage(language.siteCode) }
        failedKind = kind?.takeIf { copy != null }
        if (failedKind == null) errorCards.clear()
        else errorCards.show(copy!!, listOf(kind), words, language, SectionCards.Status.FAILED)
        update()
    }

    /** The error screen left, the screen locked or the session ended: nothing saved stays in the view tree. */
    fun hide() {
        pending = null
        failedKind = null
        Motion.drop(coverView)
        coverCards.clear()
        errorCards.clear()
        update()
    }

    /** The error screen left: its copy goes; a copy over a page on its way stays. */
    fun hideFailed() {
        failedKind = null
        errorCards.clear()
        update()
    }

    /** Sign-out: the file and the copies in memory go. */
    suspend fun erase() {
        epoch++
        hide()
        sections = null
        loaded = false
        withContext(Dispatchers.IO) { store.erase() }
    }

    /** Every copy in [language], for the offline screen. */
    fun all(language: AppLanguage): SavedSections? = sections?.inLanguage(language.siteCode)

    private fun has(copy: SavedSections, kind: SavedSections.Kind) = when (kind) {
        SavedSections.Kind.RECORD_BOOK -> copy.recordBook != null
        SavedSections.Kind.MATERIALS -> copy.materials != null
        SavedSections.Kind.TEACHERS -> copy.teachers != null
    }

    private fun update() {
        val now = coverView.visibility == View.VISIBLE || failedKind != null
        if (now == shown) return
        shown = now
        shownChanged()
    }
}
