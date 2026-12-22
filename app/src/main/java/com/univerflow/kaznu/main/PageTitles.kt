package com.univerflow.kaznu.main

import com.univerflow.kaznu.R
import com.univerflow.kaznu.web.SitePolicy
import java.net.URI

/**
 * Short names for the app bar of pages without a section of their own: the site's headings («Редактирование личных
 * данных», «Список проводимых в данный момент анкет») are cut there, and the page repeats them in full below. A page
 * that is not listed keeps the site's heading.
 */
internal object PageTitles {
    private fun page(path: String) = Regex("^/$path/?$", RegexOption.IGNORE_CASE)

    private val TITLES = listOf(
        page("student/bachelor") to R.string.cabinet,
        page("student/profile") to R.string.title_profile,
        page("student/mydata(/edit)?") to R.string.title_personal,
        page("user/pass") to R.string.title_password,
        page("ssc/userservicelist") to R.string.title_services,
        page("ssc/statementlist") to R.string.title_requests,
        page("ssc/statementpage") to R.string.title_request,
        page("student/practik/indexlist") to R.string.title_practice,
        page("student/contract/list") to R.string.title_contracts,
        page("student/advfiles") to R.string.title_adviser_files,
        page("student/rating") to R.string.title_surveys,
        page("my/messages(/index)?") to R.string.title_messages,
        page("my/appeals(/index)?") to R.string.title_appeals,
        page("my/docs") to R.string.title_documents,
        page("my/faq") to R.string.title_faq,
        page("student/testlist") to R.string.title_testing,
        page("student/academcalendar") to R.string.title_calendar,
        page("student/gpaincrease") to R.string.title_raise_gpa,
    )

    /** The name's string resource, or null for a page known only by its own heading and for any other site. */
    fun of(url: String?): Int? = if (!SitePolicy.trusted(url)) null else runCatching {
        val path = URI(url!!).path.orEmpty()
        TITLES.firstOrNull { (pattern, _) -> pattern.matches(path) }?.second
    }.getOrNull()
}
