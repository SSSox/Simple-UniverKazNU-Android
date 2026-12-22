package com.univerflow.kaznu.ui

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.text.format.DateFormat
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.isVisible
import androidx.lifecycle.lifecycleScope
import com.google.android.material.chip.Chip
import com.univerflow.kaznu.R
import com.univerflow.kaznu.data.ExamStore
import com.univerflow.kaznu.data.TimetableStore
import com.univerflow.kaznu.databinding.ActivityTimetableBinding
import com.univerflow.kaznu.databinding.ItemTimetableLessonBinding
import com.univerflow.kaznu.domain.AppLanguage
import com.univerflow.kaznu.domain.ExamPlan
import com.univerflow.kaznu.domain.TermPhase
import com.univerflow.kaznu.domain.TermPlan
import com.univerflow.kaznu.domain.Timetable
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * «Расписание без сети»: the saved week on this week's dates, a day at a time, read from the phone only; once the term's
 * classes are over, the saved consultations and exams instead ([TermPlan]). Opened from the
 * network error screen; like Downloads it closes when the app locks.
 */
class TimetableActivity : AppCompatActivity() {
    private lateinit var binding: ActivityTimetableBinding
    private lateinit var language: AppLanguage
    private val words by lazy { language.context(this) }
    private val locale by lazy { Locale.forLanguageTag(language.localeCode) }
    private val zone: TimeZone = TimeZone.getDefault()
    private var timetable: Timetable? = null
    private var exams: ExamPlan? = null
    private var selected: Long = -1

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityTimetableBinding.inflate(layoutInflater)
        setContentView(binding.root)
        AppLockSession.secondaryScreen(this, binding.root)
        if (AppLockSession.locked) { finish(); return }
        language = AppLanguage.fromCode(intent.getStringExtra(EXTRA_LANGUAGE))
        selected = savedInstanceState?.getLong("day", -1) ?: -1
        binding.timetableToolbar.title = words.getString(R.string.offline_schedule)
        binding.timetableToolbar.navigationContentDescription = words.getString(R.string.back)
        binding.timetableToolbar.setNavigationOnClickListener { finish() }
        binding.timetableNote.text = words.getString(R.string.timetable_note)
        lifecycleScope.launch {
            withContext(Dispatchers.IO) {
                timetable = TimetableStore.read(applicationContext)
                exams = ExamStore.read(applicationContext)
            }
            if (!isFinishing) show()
        }
    }

    override fun onStart() {
        super.onStart()
        if (AppLockSession.locked && !isFinishing) finish()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putLong("day", selected)
    }

    private fun show() {
        val saved = timetable
        binding.timetableEmpty.text = words.getString(R.string.timetable_none)
        binding.timetableEmpty.isVisible = saved == null
        binding.timetableCard.isVisible = saved != null
        binding.timetableDaysScroll.isVisible = saved != null
        binding.timetableNote.isVisible = saved != null
        if (saved == null) return
        binding.timetableToolbar.subtitle = words.getString(R.string.timetable_saved, format("dMMMMjjmm", saved.saved))
        val now = System.currentTimeMillis()
        val today = Timetable.epochDay(now, zone)
        val term = TermPlan.of(saved, exams, now, zone)
        if (term.phase != TermPhase.CLASSES) { showTerm(term, today); return }
        // This week from Monday; on a Sunday without classes, the coming week.
        val monday = today - Timetable.weekday(today) + if (Timetable.weekday(today) == 6 && saved.on(today).isEmpty()) 7 else 0
        val days = (0L..5L).map { monday + it } + listOf(monday + 6).filter { saved.on(it).isNotEmpty() }
        if (selected !in days) selected = days.firstOrNull { it == today } ?: days.first()
        binding.timetableDays.removeAllViews()
        days.forEach { day ->
            val chip = layoutInflater.inflate(R.layout.item_filter_chip, binding.timetableDays, false) as Chip
            chip.id = android.view.View.generateViewId()
            chip.text = format("EEEd", noon(day)).replaceFirstChar { it.titlecase(locale) }
            chip.contentDescription = format("EEEEdMMMM", noon(day))
            chip.isChecked = day == selected
            chip.setOnClickListener { selected = day; showDay(saved, day, today) }
            binding.timetableDays.addView(chip)
        }
        showDay(saved, selected, today)
    }

    private fun showDay(saved: Timetable, day: Long, today: Long) {
        binding.timetableDay.text = format("EEEEdMMMM", noon(day)).replaceFirstChar { it.titlecase(locale) }
        val lessons = saved.times(day, zone)
        val now = System.currentTimeMillis()
        binding.timetableLessons.removeAllViews()
        binding.timetableFree.text = words.getString(R.string.timetable_free_day)
        binding.timetableFree.isVisible = lessons.isEmpty()
        lessons.forEachIndexed { index, time ->
            val row = ItemTimetableLessonBinding.inflate(layoutInflater, binding.timetableLessons, false)
            row.show(time, words, current = day == today && time.startAt <= now && now < time.endAt)
            if (index > 0) row.root.setBackgroundResource(R.drawable.timetable_divider)
            binding.timetableLessons.addView(row.root)
        }
    }

    /**
     * The term's classes are over: no day chips, and either the consultations and exams ahead by day under «Семестр окончен»,
     * or «Пар нет до следующего семестра» alone.
     */
    private fun showTerm(term: TermPlan, today: Long) {
        binding.timetableDaysScroll.isVisible = false
        binding.timetableNote.isVisible = false
        val session = term.phase == TermPhase.SESSION
        binding.timetableCard.isVisible = false
        binding.timetableSession.isVisible = session
        binding.timetableEmpty.isVisible = !session
        binding.timetableEmpty.text = words.getString(R.string.term_break)
        if (!session) return
        exams?.let { binding.timetableToolbar.subtitle = words.getString(R.string.timetable_saved, format("dMMMMjjmm", it.saved)) }
        ViewCompat.setAccessibilityHeading(binding.timetableSessionTitle, true)
        binding.timetableSessionTitle.text = words.getString(R.string.term_session)
        ExamDays(this).show(binding.timetableExams, term.days(today), words, OfflinePanel.Dates(locale, zone, System.currentTimeMillis()))
    }

    private fun noon(day: Long) = Timetable.at(day, 12 * 60, zone)

    private fun format(skeleton: String, at: Long): String =
        SimpleDateFormat(DateFormat.getBestDateTimePattern(locale, skeleton), locale).apply { timeZone = zone }.format(Date(at))

    companion object {
        private const val EXTRA_LANGUAGE = "language"
        fun intent(context: Context, language: AppLanguage): Intent =
            Intent(context, TimetableActivity::class.java).putExtra(EXTRA_LANGUAGE, language.siteCode)
    }
}
