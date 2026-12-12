package com.univerflow.kaznu.web

import com.univerflow.kaznu.domain.SavedSections

/** A saved copy of a section: JSON after [SavedSections.MESSAGE_PREFIX], checked by [SavedSections.copy]. */
object SectionMessage {
    fun parse(message: String?): SavedSections.Copy? =
        PageJson.map(message, SavedSections.MESSAGE_PREFIX, SavedSections.MAX_LENGTH, SavedSections.DEPTH)?.let(SavedSections::copy)

    /** The document window's answer to `__univerScreensV1.copy()`: the same message, as a JSON string. */
    fun fromScript(value: String?): SavedSections.Copy? {
        val text = runCatching { org.json.JSONTokener(value ?: return null).nextValue() as? String }.getOrNull() ?: return null
        return parse(text)
    }

    /** Asks the document's screens module for its copy; answered by [fromScript]. */
    const val READ = "(function(){try{return window.__univerScreensV1&&window.__univerScreensV1.copy?window.__univerScreensV1.copy():''}catch(e){return ''}})()"
}
