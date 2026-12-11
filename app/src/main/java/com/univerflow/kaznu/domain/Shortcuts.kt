package com.univerflow.kaznu.domain

import java.net.URI

/** A section or useful link the student pinned to the home screen. */
data class PinnedLink(val title: String, val url: String)

/**
 * Home tiles state: pinned links, the order of all tiles, and the built-in tiles (Расписание, УМКД, Moodle…)
 * the student removed, as canonical addresses. Survives logout. [classic] keeps the six tiles of versions before
 * 11 Dec 2026 for a student who had already changed them; everyone else gets the eleven study tiles.
 */
data class HomeShortcuts(
    val pins: List<PinnedLink> = emptyList(),
    val order: List<String> = emptyList(),
    val hidden: List<String> = emptyList(),
    val classic: Boolean = false) {
    /** A student who pinned, removed or moved anything set the tiles up herself. */
    val customized get() = pins.isNotEmpty() || order.isNotEmpty() || hidden.isNotEmpty()
}

/** A request from a trusted page tap, already parsed; every value is validated again here. */
sealed interface ShortcutRequest {
    data class Pin(val pin: Boolean, val title: String?, val url: String) : ShortcutRequest
    data class Order(val urls: List<String>) : ShortcutRequest
}

/** Port of the Windows Shortcuts rules, so both apps accept and keep the same links. */
object Shortcuts {
    const val LIMIT = 24
    const val MESSAGE_PREFIX = "univer-pin:"
    private const val TITLE_LIMIT = 120
    private const val ORIGIN_HOST = "univer.kaznu.kz"
    private val control = Regex("\\p{Cc}")
    private val ACCOUNT = Regex("^/user/(logout|login)/?$", RegexOption.IGNORE_CASE)
    private val BREAKS = Regex("[\\p{Cc}\\p{Zl}\\p{Zp}\\s]+")
    /** Расписание, Успеваемость, Транскрипт, УМКД, СДО Moodle and Е-услуги (the set before 11 Dec 2026). */
    private val classicPaths = Regex("^/(student/(myschedule|attendance/full|transcript|umkd)|user/loginMoodle|ssc(/UserServiceList|/StatementList)?)$", RegexOption.IGNORE_CASE)
    /** The owner's default set, in this order (same list as STUDY in univer-shortcuts.js). */
    val STUDY_TILES = listOf("/student/myschedule", "/student/myexam/schedule", "/student/umkd", "/user/loginMoodle",
        "/student/attendance/full", "/student/attestation", "/student/stud/rating/anket", "/my/calculatorgpa",
        "/student/educplan", "/student/discussion/index", "/student/testlist")
    private const val CLASSIC_TILES = 6
    private fun fixedPaths(classic: Boolean) = if (classic) classicPaths else null

    private fun uri(url: String?): URI? = runCatching { URI(url ?: return null) }.getOrNull()?.takeIf { it.isAbsolute }

    private fun trusted(uri: URI) = uri.scheme.equals("https", true) && uri.host.equals(ORIGIN_HOST, true) &&
        uri.userInfo == null && (uri.port == -1 || uri.port == 443)

    /** The built-in home tiles of the student's set are never pins. */
    fun fixedHomeLink(url: String?, classic: Boolean = false): Boolean {
        val uri = uri(url) ?: return false
        if (!trusted(uri) || uri.rawQuery != null || uri.rawFragment != null) return false
        val path = uri.path.orEmpty().trimEnd('/')
        return fixedPaths(classic)?.matches(path) ?: STUDY_TILES.any { it.equals(path, ignoreCase = true) }
    }

    fun allowed(url: String?): Boolean {
        if (url.isNullOrEmpty() || url.length > 2048 || control.containsMatchIn(url)) return false
        val uri = uri(url) ?: return false
        if (trusted(uri)) return !ACCOUNT.matches(uri.path.orEmpty())
        // Off-site useful links open in the user's browser; only plain web addresses qualify.
        return (uri.scheme == "https" || uri.scheme == "http") && uri.userInfo == null && !uri.host.isNullOrEmpty() &&
            !uri.host.equals(ORIGIN_HOST, true)
    }

    fun cleanTitle(title: String?): String {
        // U+2028/U+2029 are line breaks, not \\s, and they terminate a string in older JavaScript.
        val value = (title ?: "").replace(BREAKS, " ").trim()
        return if (value.length > TITLE_LIMIT) value.take(TITLE_LIMIT).trimEnd() else value
    }

    /** JSON placed inside evaluateJavascript. Line separators must stay inside the string. */
    fun scriptLiteral(json: String) = json.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")

    fun normalize(pins: List<PinnedLink>, classic: Boolean = false): List<PinnedLink> {
        val result = ArrayList<PinnedLink>()
        for (pin in pins) {
            if (!allowed(pin.url) || fixedHomeLink(pin.url, classic)) continue
            val title = cleanTitle(pin.title)
            if (title.isEmpty() || result.any { it.url == pin.url }) continue
            result += PinnedLink(title, pin.url)
            if (result.size == LIMIT) break
        }
        return result
    }

    fun normalizeOrder(order: List<String>): List<String> = order.filter(::allowed).distinct().take(LIMIT + STUDY_TILES.size)

    /** One address per built-in tile: no trailing slash, lower case, so every spelling of a link names the same tile. */
    fun canonicalFixed(url: String?, classic: Boolean = false): String? {
        if (!fixedHomeLink(url, classic)) return null
        val uri = uri(url) ?: return null
        return "https://$ORIGIN_HOST${uri.path.orEmpty().trimEnd('/').lowercase()}"
    }

    /** How many tiles the home screen shows: the built-in ones left and the pins (which never repeat them). */
    fun tiles(state: HomeShortcuts) = ((if (state.classic) CLASSIC_TILES else STUDY_TILES.size) -
        normalizeHidden(state.hidden, state.classic).size).coerceAtLeast(0) + normalize(state.pins, state.classic).size

    /** Removed built-in tiles; anything that is not one is dropped. */
    fun normalizeHidden(hidden: List<String>, classic: Boolean = false): List<String> =
        hidden.mapNotNull { canonicalFixed(it, classic) }.distinct()

    /** The state with every list cleaned for its own set. */
    fun normalized(state: HomeShortcuts) = HomeShortcuts(normalize(state.pins, state.classic), normalizeOrder(state.order),
        normalizeHidden(state.hidden, state.classic), state.classic)

    /** The next state, or null when the request is malformed or over the limit (the page then shows the stored list). */
    fun apply(current: HomeShortcuts, request: ShortcutRequest): HomeShortcuts? = when (request) {
        is ShortcutRequest.Order -> {
            val order = normalizeOrder(request.urls)
            if (request.urls.size > LIMIT + STUDY_TILES.size || order.size != request.urls.size) null else current.copy(order = order)
        }
        is ShortcutRequest.Pin -> {
            if (!allowed(request.url)) null else {
                val list = normalize(current.pins, current.classic).toMutableList()
                val hidden = normalizeHidden(current.hidden, current.classic)
                val fixed = canonicalFixed(request.url, current.classic)
                when {
                    // A built-in tile is removed by hiding it and comes back when it is pinned again.
                    fixed != null -> current.copy(pins = list, hidden = if (request.pin) hidden - fixed else (hidden + fixed).distinct())
                    !request.pin -> { list.removeAll { it.url == request.url }; current.copy(pins = list, hidden = hidden) }
                    cleanTitle(request.title).isEmpty() || list.any { it.url == request.url } -> current.copy(pins = list)
                    list.size >= LIMIT -> null
                    else -> current.copy(pins = list + PinnedLink(cleanTitle(request.title), request.url))
                }
            }
        }
    }
}
