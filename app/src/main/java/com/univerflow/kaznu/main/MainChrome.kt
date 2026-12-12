package com.univerflow.kaznu.main

import android.content.res.ColorStateList
import android.view.View
import android.widget.PopupMenu
import android.widget.TextView
import androidx.annotation.OptIn
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.GravityCompat
import androidx.core.view.MenuItemCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.children
import androidx.core.view.isVisible
import androidx.core.view.updatePadding
import androidx.core.widget.TextViewCompat
import androidx.drawerlayout.widget.DrawerLayout
import com.univerflow.kaznu.AppState
import com.univerflow.kaznu.R
import com.univerflow.kaznu.domain.AppLanguage
import com.univerflow.kaznu.ui.LanguageResources
import com.univerflow.kaznu.ui.Motion
import com.univerflow.kaznu.databinding.ActivityMainBinding
import com.univerflow.kaznu.web.AppSection
import com.google.android.material.badge.BadgeDrawable
import com.google.android.material.badge.BadgeUtils
import com.google.android.material.badge.ExperimentalBadgeUtils

/**
 * The top app bar and navigation drawer: labels in the app language, the page heading, the current section and the
 * downloads badge. What a tap does stays with the screen ([onToolbar], [onNavigation]).
 */
class MainChrome(private val activity: AppCompatActivity, private val binding: ActivityMainBinding) {
    private var badge: BadgeDrawable? = null
    private var noticeBadge: BadgeDrawable? = null
    private val languages = LanguageResources(activity)
    /**
     * What the menus last showed. A menu title set to the same text still rebuilds the app bar's actions and rebinds the
     * whole drawer list, and the page's automation reports its status every probe (600 ms, later 2 s): without these the
     * idle screen would redraw itself all the time.
     */
    private var localized: Triple<AppLanguage, Boolean, Boolean>? = null
    private var shownDownloads: Pair<Int, AppLanguage>? = null
    private var shownNotices: Pair<Int, AppLanguage>? = null
    private var scrolledAway = false
    private var keyboardUp = false
    private var readingLayout = true
    private var barShown = true
    private var lastLanguage = AppLanguage.RUSSIAN

    /** [onNavigation] returns whether the tapped item becomes the checked one. */
    fun configure(canOpenDrawer: () -> Boolean, onToolbar: (Int) -> Boolean, onNavigation: (Int) -> Boolean,
                  onTab: (Int) -> Unit = {}, onMore: (Int) -> Unit = {}) {
        // NavigationView passes system insets to its header; the header keeps its own spacing below the status bar.
        val header = binding.navigation.getHeaderView(0)
        val headerTop = header.paddingTop
        ViewCompat.setOnApplyWindowInsetsListener(header) { view, insets ->
            view.updatePadding(top = headerTop + insets.getInsets(WindowInsetsCompat.Type.systemBars()).top)
            insets
        }
        // The list just fits a tall phone: its scrollbar would flash along the whole drawer each time it opens.
        binding.navigation.getChildAt(0).isVerticalScrollBarEnabled = false
        binding.toolbar.setNavigationOnClickListener { if (canOpenDrawer()) binding.drawer.openDrawer(GravityCompat.START) }
        binding.toolbar.setOnMenuItemClickListener { item -> onToolbar(item.itemId) }
        // The window already pads the content column for the gesture area; the bar must not add it again.
        ViewCompat.setOnApplyWindowInsetsListener(binding.bottomNav) { view, insets ->
            view.updatePadding(bottom = 0)
            insets
        }
        binding.bottomNav.setOnItemSelectedListener { item ->
            if (item.itemId == R.id.tab_more) showMore(onMore) else onTab(item.itemId)
            false
        }
        // A tap on the open page's tab loads it again, as the drawer's section does.
        binding.bottomNav.setOnItemReselectedListener { item -> if (item.itemId != R.id.tab_more) onTab(item.itemId) }
        binding.navigation.setNavigationItemSelectedListener { item ->
            binding.drawer.closeDrawer(GravityCompat.START)
            onNavigation(item.itemId)
        }
    }

    private fun showMore(onMore: (Int) -> Unit) {
        val labels = languages.of(lastLanguage)
        val menu = PopupMenu(activity, binding.bottomNav.findViewById<View>(R.id.tab_more))
        menu.inflate(R.menu.more_menu)
        menu.menu.apply {
            findItem(R.id.more_settings).title = labels.getString(R.string.settings)
            findItem(R.id.more_all_sections).title = labels.getString(R.string.nav_all_sections)
            findItem(R.id.more_downloads).title = labels.getString(R.string.downloads)
            findItem(R.id.more_notices).title = labels.getString(R.string.notices)
        }
        menu.setOnMenuItemClickListener { onMore(it.itemId); true }
        menu.show()
    }

    /** The bar follows the page: out of the way while reading down, with the keyboard, and in the original layout. */
    fun scrolled(away: Boolean) { if (scrolledAway != away) { scrolledAway = away; syncBar() } }
    fun keyboard(up: Boolean) { if (keyboardUp != up) { keyboardUp = up; syncBar() } }
    fun barPage() { scrolled(false) }

    private fun syncBar() {
        val show = readingLayout && !keyboardUp && !scrolledAway
        if (show == barShown) return
        barShown = show
        val bar = binding.bottomBar
        bar.animate().cancel()
        if (show) {
            bar.alpha = 0f; bar.isVisible = true
            bar.animate().alpha(1f).setDuration(if (Motion.enabled) 160 else 0).start()
        } else if (Motion.enabled && !keyboardUp) {
            bar.animate().alpha(0f).setDuration(120).withEndAction { if (!barShown) bar.isVisible = false }.start()
        } else bar.isVisible = false
    }

    /** Native labels follow the app language, which can differ from the system locale. */
    fun localize(state: AppState) {
        val shown = Triple(state.language, state.mobileLayout, state.paused)
        if (shown == localized) return
        localized = shown
        lastLanguage = state.language
        readingLayout = state.mobileLayout
        syncBar()
        val labels = languages.of(state.language)
        binding.bottomNav.menu.apply {
            findItem(R.id.tab_home).title = labels.getString(R.string.nav_home)
            findItem(R.id.tab_schedule).title = labels.getString(R.string.tab_schedule)
            findItem(R.id.tab_journal).title = labels.getString(R.string.tab_grades)
            findItem(R.id.tab_materials).title = labels.getString(R.string.tab_materials)
            findItem(R.id.tab_more).title = labels.getString(R.string.tab_more)
        }
        binding.toolbar.navigationContentDescription = labels.getString(R.string.navigation_menu)
        binding.toolbar.menu.apply {
            findItem(R.id.action_downloads).title = labels.getString(R.string.downloads)
            findItem(R.id.action_notifications).title = labels.getString(R.string.notices)
            findItem(R.id.action_refresh).title = labels.getString(R.string.refresh)
            findItem(R.id.action_reading).apply { title = labels.getString(R.string.mobile_layout); isChecked = state.mobileLayout }
            findItem(R.id.action_text_size).title = labels.getString(R.string.text_size)
            findItem(R.id.action_print).title = labels.getString(R.string.print)
            findItem(R.id.action_browser).title = labels.getString(R.string.browser)
            findItem(R.id.action_settings).title = labels.getString(R.string.settings)
        }
        binding.navigation.menu.apply {
            NAVIGATION_LABELS.forEach { (item, label) -> findItem(item).title = labels.getString(label) }
            findItem(R.id.nav_all_sections).isVisible = state.mobileLayout
        }
        val header = binding.navigation.getHeaderView(0)
        header.findViewById<TextView>(R.id.drawer_university).text = labels.getString(R.string.university)
        header.findViewById<TextView>(R.id.drawer_account).apply {
            text = labels.getString(if (state.paused) R.string.account_paused else R.string.account_saved)
            TextViewCompat.setCompoundDrawableTintList(this, ColorStateList.valueOf(activity.getColor(
                if (state.paused) R.color.on_warning_container else R.color.md_tertiary)))
        }
        // The downloads count is read out in the app language too; it otherwise changes only with the list.
        shownDownloads?.let { (active, _) -> downloads(active, state) }
    }

    /**
     * The section's short name in the app bar: the page repeats its full heading below it, and site headings are too
     * long for the bar. Other pages use their heading; while one loads, the bar keeps its title and the progress line
     * under the bar shows the wait, so nothing in the bar jumps on a navigation.
     */
    fun heading(section: AppSection?, pageTitle: String?, loading: Boolean, text: (Int) -> String) {
        val name = when (section) {
            AppSection.NEWS -> R.string.nav_news
            AppSection.GPA -> R.string.nav_gpa
            AppSection.PLAN -> R.string.nav_plan
            AppSection.SCHEDULE -> R.string.nav_schedule
            AppSection.JOURNAL -> R.string.nav_journal
            AppSection.MATERIALS -> R.string.nav_materials
            AppSection.ATTESTATION -> R.string.nav_attestation
            AppSection.DISTANCE -> R.string.nav_distance
            AppSection.DEBTS -> R.string.nav_debts
            AppSection.RETAKES -> R.string.nav_retakes
            AppSection.ADVISOR -> R.string.title_advisor
            else -> null
        }
        showTitle(name?.let(text) ?: pageTitle?.takeIf { it.isNotBlank() }
            ?: binding.toolbar.title?.takeIf { loading && it.isNotBlank() } ?: text(R.string.app_name))
        val item = when (section) {
            AppSection.HOME -> R.id.nav_home
            AppSection.NEWS -> R.id.nav_news
            AppSection.GPA -> R.id.nav_gpa
            AppSection.PLAN -> R.id.nav_plan
            AppSection.SCHEDULE -> R.id.nav_schedule
            AppSection.JOURNAL -> R.id.nav_journal
            AppSection.MATERIALS -> R.id.nav_materials
            AppSection.ATTESTATION -> R.id.nav_attestation
            AppSection.DISTANCE -> R.id.nav_distance
            AppSection.DEBTS -> R.id.nav_debts
            AppSection.RETAKES -> R.id.nav_retakes
            AppSection.ADVISOR -> R.id.nav_advisor
            null -> null
        }
        val tab = when (section) {
            AppSection.HOME -> R.id.tab_home
            AppSection.SCHEDULE -> R.id.tab_schedule
            AppSection.JOURNAL -> R.id.tab_journal
            AppSection.MATERIALS -> R.id.tab_materials
            else -> null
        }
        binding.bottomNav.menu.apply {
            for (id in TABS) findItem(id).isChecked = id == tab
        }
        if (item != null) binding.navigation.setCheckedItem(item)
        else binding.navigation.checkedItem?.isChecked = false
    }

    private fun showTitle(title: CharSequence) {
        if (binding.toolbar.title?.toString() == title.toString()) return
        binding.toolbar.title = title
        binding.toolbar.children.firstOrNull { (it as? TextView)?.text == title }?.let(Motion::arrive)
    }

    fun drawerUsable(usable: Boolean) {
        binding.drawer.setDrawerLockMode(if (usable) DrawerLayout.LOCK_MODE_UNLOCKED else DrawerLayout.LOCK_MODE_LOCKED_CLOSED)
    }

    /** The number of running downloads on the app bar's Downloads action, also read out by screen readers. */
    @OptIn(markerClass = [ExperimentalBadgeUtils::class])
    fun downloads(active: Int, state: AppState) {
        val badge = badge ?: BadgeDrawable.create(activity).also {
            badge = it
            BadgeUtils.attachBadgeDrawable(it, binding.toolbar, R.id.action_downloads)
        }
        if (shownDownloads == active to state.language) return
        shownDownloads = active to state.language
        badge.isVisible = active > 0
        badge.number = active
        val labels = languages.of(state.language)
        binding.toolbar.menu.findItem(R.id.action_downloads)?.let { item ->
            MenuItemCompat.setContentDescription(item, if (active > 0) labels.getString(R.string.downloads_active, active) else labels.getString(R.string.downloads))
        }
    }

    /** Unread notifications on the app bar's bell and in the drawer, also read out by screen readers. */
    @OptIn(markerClass = [ExperimentalBadgeUtils::class])
    fun notices(unread: Int, state: AppState) {
        val badge = noticeBadge ?: BadgeDrawable.create(activity).also {
            noticeBadge = it
            BadgeUtils.attachBadgeDrawable(it, binding.toolbar, R.id.action_notifications)
        }
        if (shownNotices == unread to state.language) return
        shownNotices = unread to state.language
        badge.isVisible = unread > 0
        badge.number = unread
        val labels = languages.of(state.language)
        val label = if (unread > 0) labels.getString(R.string.notices_badge, unread) else labels.getString(R.string.notices)
        binding.toolbar.menu.findItem(R.id.action_notifications)?.let { MenuItemCompat.setContentDescription(it, label) }
        binding.navigation.menu.findItem(R.id.nav_notices)?.let { item ->
            item.title = if (unread > 0) "${labels.getString(R.string.notices)} ($unread)" else labels.getString(R.string.notices)
            MenuItemCompat.setContentDescription(item, label)
        }
    }

    private companion object {
        val TABS = listOf(R.id.tab_home, R.id.tab_schedule, R.id.tab_journal, R.id.tab_materials)
        val NAVIGATION_LABELS = listOf(
            R.id.nav_home to R.string.nav_home, R.id.nav_schedule to R.string.nav_schedule, R.id.nav_journal to R.string.nav_journal,
            R.id.nav_materials to R.string.nav_materials, R.id.nav_attestation to R.string.nav_attestation, R.id.nav_distance to R.string.nav_distance,
            R.id.nav_news to R.string.nav_news, R.id.nav_gpa to R.string.nav_gpa, R.id.nav_plan to R.string.nav_plan, R.id.nav_recbook to R.string.nav_recbook, R.id.nav_grade_dates to R.string.nav_grade_dates, R.id.nav_debts to R.string.nav_debts, R.id.nav_retakes to R.string.nav_retakes, R.id.nav_advisor to R.string.nav_advisor,
            R.id.nav_moodle to R.string.nav_moodle, R.id.nav_group_main to R.string.nav_group_main, R.id.nav_group_study to R.string.nav_group_study,
            R.id.nav_group_materials to R.string.nav_group_materials, R.id.nav_group_app to R.string.nav_group_app,
            R.id.nav_downloads to R.string.downloads, R.id.nav_all_sections to R.string.nav_all_sections, R.id.nav_settings to R.string.settings,
            R.id.nav_browser to R.string.browser,
        )
    }
}
