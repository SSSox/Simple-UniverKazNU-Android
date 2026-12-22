package com.univerflow.kaznu.today

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.text.format.DateFormat
import android.view.View
import android.widget.RemoteViews
import androidx.core.net.toUri
import com.univerflow.kaznu.R
import com.univerflow.kaznu.data.AppPreferences
import com.univerflow.kaznu.data.ExamStore
import com.univerflow.kaznu.data.TimetableStore
import com.univerflow.kaznu.domain.AppLanguage
import com.univerflow.kaznu.domain.ExamItem
import com.univerflow.kaznu.domain.ExamPlan
import com.univerflow.kaznu.domain.LessonTime
import com.univerflow.kaznu.domain.TermPhase
import com.univerflow.kaznu.domain.TermPlan
import com.univerflow.kaznu.domain.Timetable
import com.univerflow.kaznu.domain.TodayPlan
import com.univerflow.kaznu.domain.WidgetRow
import com.univerflow.kaznu.launch.LaunchTarget
import com.univerflow.kaznu.ui.OfflinePanel
import com.univerflow.kaznu.ui.context
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * «Пары на сегодня» on the home screen, drawn from the saved week only: the widget never reaches the network. It shows one
 * day at a time, named in its heading (today, or a day of the week ahead picked with its ‹ › arrows, see [WidgetDays]);
 * the day's classes scroll ([TodayWidgetService] makes the rows), and once the saved week
 * has run out it keeps showing that week's classes, marked as the last saved schedule. With a PIN set, the classes show
 * their times alone, as the student chose. A tap opens the schedule (behind the PIN as usual).
 */
class TodayWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = Background.run(this) { refresh(context) }

    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) =
        Background.run(this) { refresh(context) }

    override fun onReceive(context: Context, intent: Intent) {
        val step = when (intent.action) { ACTION_PREVIOUS -> -1; ACTION_NEXT -> 1; ACTION_TODAY -> WidgetDays.TODAY; else -> 0 }
        when {
            intent.action == ACTION_TICK -> Background.run(this) { refresh(context) }
            step != 0 -> {
                val id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
                Background.run(this) {
                    if (id in placed(context)) WidgetDays.move(context, id, step, System.currentTimeMillis(), TimeZone.getDefault())
                    refresh(context)
                }
            }
            else -> super.onReceive(context, intent)
        }
    }

    override fun onDeleted(context: Context, ids: IntArray) = WidgetDays.forget(context, ids)

    override fun onDisabled(context: Context) = cancelTick(context)

    companion object {
        private const val ACTION_TICK = "com.univerflow.kaznu.action.WIDGET_TICK"
        private const val ACTION_PREVIOUS = "com.univerflow.kaznu.action.WIDGET_PREVIOUS"
        private const val ACTION_NEXT = "com.univerflow.kaznu.action.WIDGET_NEXT"
        private const val ACTION_TODAY = "com.univerflow.kaznu.action.WIDGET_TODAY"

        private fun placed(context: Context): IntArray = runCatching {
            AppWidgetManager.getInstance(context).getAppWidgetIds(ComponentName(context.applicationContext, TodayWidget::class.java))
        }.getOrNull() ?: IntArray(0)

        /** Draws every placed widget again, refills its list and sets the next redraw. Reads a file: off the main thread. */
        @Suppress("DEPRECATION") // notifyAppWidgetViewDataChanged: the list's adapter is a RemoteViewsService (see draw).
        fun refresh(context: Context) {
            val app = context.applicationContext
            val manager = AppWidgetManager.getInstance(app)
            val ids = placed(app)
            if (ids.isEmpty()) { cancelTick(app); return }
            val timetable = TimetableStore.read(app)
            val exams = ExamStore.read(app)
            val now = System.currentTimeMillis()
            val zone = TimeZone.getDefault()
            val language = AppPreferences(app).language
            ids.forEach { id ->
                runCatching { manager.updateAppWidget(id, draw(app, timetable, exams, now, zone, language, id, WidgetDays.picked(app, id, now, zone))) }
            }
            runCatching { manager.notifyAppWidgetViewDataChanged(ids, R.id.widget_list) }
            val change = nextChange(timetable, exams, now, zone)
            scheduleTick(app, minOf(change, WidgetDays.expiry(app, ids, now, zone) ?: change))
        }

        /** Within the term the next class edge or midnight; once its classes are over the next session item's edge or midnight. */
        internal fun nextChange(timetable: Timetable?, exams: ExamPlan?, now: Long, zone: TimeZone): Long {
            val term = TermPlan.of(timetable, exams, now, zone)
            val days = TodayPlan.nextChange(timetable?.takeIf { term.phase == TermPhase.CLASSES }?.let { TodayPlan.source(it, now, zone) }, now, zone)
            return term.nextChange(now, zone)?.coerceAtMost(days) ?: days
        }

        /**
         * The rows the list shows: in a session its consultations and exams by day, after the term's classes nothing, otherwise
         * the classes of today or of the picked day.
         */
        internal fun content(timetable: Timetable?, exams: ExamPlan?, now: Long, zone: TimeZone, picked: Long?): List<WidgetRow> {
            val term = TermPlan.of(timetable, exams, now, zone)
            return when (term.phase) {
                TermPhase.SESSION -> term.widgetRows(Timetable.epochDay(now, zone))
                TermPhase.BREAK -> emptyList()
                TermPhase.CLASSES -> timetable?.let { TodayPlan.list(it, now, zone, picked) }?.rows.orEmpty()
            }
        }

        /** The widget's frame: heading, note, the list (filled by [TodayWidgetService] for widget [id]) and the footer. */
        @Suppress("DEPRECATION") // setRemoteAdapter(Int, Intent): RemoteCollectionItems needs API 31, this widget runs from 24.
        internal fun draw(context: Context, timetable: Timetable?, exams: ExamPlan?, now: Long, zone: TimeZone, language: AppLanguage, id: Int,
                          picked: Long? = null): RemoteViews {
            val words = language.context(context)
            val locale = Locale.forLanguageTag(language.localeCode)
            val views = RemoteViews(context.packageName, R.layout.widget_today)
            val term = TermPlan.of(timetable, exams, now, zone)
            // In a session a tap opens the exam timetable; otherwise the schedule.
            val target = if (term.phase == TermPhase.SESSION) LaunchTarget.EXAMS else LaunchTarget.SCHEDULE
            val open = PendingIntent.getActivity(context, if (term.phase == TermPhase.SESSION) 1 else 0, target.intent(context),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            views.setOnClickPendingIntent(R.id.widget_root, open)
            // The rows add nothing to the intent: an immutable template opens the schedule as it is.
            views.setPendingIntentTemplate(R.id.widget_list, open)
            views.setRemoteAdapter(R.id.widget_list, TodayWidgetService.intent(context, id))
            val today = Timetable.epochDay(now, zone)
            if (term.phase != TermPhase.CLASSES) return drawTerm(views, context, term, timetable, exams, today, zone, words, locale, open)
            val list = timetable?.let { TodayPlan.list(it, now, zone, picked) }
            // Without a list (no saved week, or none since a sign-out) there is no day to pick: the heading says today.
            val shown = list?.shown ?: today
            val plan = list?.plan
            val note = when {
                timetable == null -> words.getString(R.string.widget_empty)
                list == null || plan == null -> words.getString(R.string.widget_none_week)
                shown != today && list.rows.isEmpty() -> words.getString(R.string.widget_day_free)
                list.lastKnown -> words.getString(R.string.widget_last_known)
                shown != today -> null
                plan.free -> words.getString(R.string.widget_free)
                plan.finished -> words.getString(R.string.widget_finished)
                else -> null
            }
            // The day on screen: «Сегодня · чт, 10 декабря», «Завтра · пт, 11 декабря», «Понедельник · 14 декабря». When
            // today has nothing left, the next day with classes is a heading row under the note («Пары на сегодня закончились»).
            val (title, date) = heading(shown, today, zone, words, locale)
            views.setTextViewText(R.id.widget_title, title)
            views.setTextViewText(R.id.widget_date, date)
            // ‹ › move through today and the six days after it; an arrow with nowhere to go is hidden, keeping its place.
            val arrows = timetable != null
            views.setViewVisibility(R.id.widget_previous, if (arrows && shown > today) View.VISIBLE else View.INVISIBLE)
            views.setViewVisibility(R.id.widget_next, if (arrows && shown < today + TodayPlan.DAYS - 1) View.VISIBLE else View.INVISIBLE)
            views.setOnClickPendingIntent(R.id.widget_previous, step(context, id, ACTION_PREVIOUS))
            views.setOnClickPendingIntent(R.id.widget_next, step(context, id, ACTION_NEXT))
            // Another day's heading is a way back: a tap on «Завтра · пт, 11 декабря» shows today again. Today's heading
            // opens the schedule like the rest of the widget.
            views.setOnClickPendingIntent(R.id.widget_heading, if (shown == today) open else step(context, id, ACTION_TODAY))
            views.setContentDescription(R.id.widget_heading, if (shown == today) null else "$title, $date. ${words.getString(R.string.widget_back_today)}")
            views.setContentDescription(R.id.widget_previous, words.getString(R.string.widget_previous))
            views.setContentDescription(R.id.widget_next, words.getString(R.string.widget_next))
            views.setTextViewText(R.id.widget_note, note.orEmpty())
            views.setViewVisibility(R.id.widget_note, if (note == null) View.GONE else View.VISIBLE)
            // An empty day keeps the list's place, so the footer stays at the bottom as on every other day.
            views.setViewVisibility(R.id.widget_list, if (list?.rows.isNullOrEmpty()) View.INVISIBLE else View.VISIBLE)
            views.setTextViewText(R.id.widget_footer, timetable?.let { words.getString(R.string.widget_from, shortDate(it.saved, zone, locale)) }.orEmpty())
            return views
        }

        /**
         * The term's classes are over: «Сессия» over the consultations and exams ahead by day, or today's date over «Пар нет до
         * следующего семестра». No arrows: there are no class days to pick. The footer dates the copy the rows come from.
         */
        private fun drawTerm(views: RemoteViews, context: Context, term: TermPlan, timetable: Timetable?, exams: ExamPlan?, today: Long,
                             zone: TimeZone, words: Context, locale: Locale, open: PendingIntent): RemoteViews {
            val session = term.phase == TermPhase.SESSION
            views.setTextViewText(R.id.widget_title, words.getString(if (session) R.string.widget_session else R.string.widget_today))
            // In the session every day of the list has its own heading, today's too, so «Сессия» stands alone.
            val noon = Timetable.at(today, 12 * 60, zone)
            views.setTextViewText(R.id.widget_date, if (session) "" else format(pattern(locale, "EEEdMMMM"), noon, zone, locale))
            // Gone rather than invisible: the heading takes their room (RelativeLayout follows a gone anchor to the parent).
            views.setViewVisibility(R.id.widget_previous, View.GONE)
            views.setViewVisibility(R.id.widget_next, View.GONE)
            views.setOnClickPendingIntent(R.id.widget_heading, open)
            views.setContentDescription(R.id.widget_heading, null)
            val note = if (session) null else words.getString(R.string.term_break)
            views.setTextViewText(R.id.widget_note, note.orEmpty())
            views.setViewVisibility(R.id.widget_note, if (note == null) View.GONE else View.VISIBLE)
            views.setViewVisibility(R.id.widget_list, if (session) View.VISIBLE else View.INVISIBLE)
            val saved = if (session) exams?.saved else timetable?.saved
            views.setTextViewText(R.id.widget_footer, saved?.let { words.getString(R.string.widget_from, shortDate(it, zone, locale)) }.orEmpty())
            return views
        }

        /** The list's rows, as [TodayWidgetService] hands them to the launcher. */
        internal fun rows(context: Context, rows: List<WidgetRow>, hidden: Boolean, language: AppLanguage, zone: TimeZone, now: Long): List<RemoteViews> {
            val words = language.context(context)
            val locale = Locale.forLanguageTag(language.localeCode)
            val tomorrow = Timetable.epochDay(now, zone) + 1
            return rows.map { row ->
                when (row) {
                    // Drawn like the widget's heading: «Завтра  пт, 11 декабря», «Понедельник  14 декабря».
                    is WidgetRow.Day -> RemoteViews(context.packageName, R.layout.widget_day).apply {
                        val (title, date) = heading(row.date, tomorrow - 1, zone, words, locale)
                        setTextViewText(R.id.widget_day, title)
                        setTextViewText(R.id.widget_day_date, date)
                        setOnClickFillInIntent(R.id.widget_day_row, Intent())
                    }
                    is WidgetRow.Lesson -> lesson(context, row.time, row.current, hidden, words)
                    is WidgetRow.Exam -> exam(context, row.item, hidden, words, locale, zone, now)
                }
            }
        }

        private fun lesson(context: Context, time: LessonTime, current: Boolean, hidden: Boolean, words: Context) =
            RemoteViews(context.packageName, R.layout.widget_lesson).apply {
                setTextViewText(R.id.widget_start, Timetable.clock(time.lesson.start))
                setTextViewText(R.id.widget_end, Timetable.clock(time.lesson.end))
                setTextViewText(R.id.widget_subject, if (hidden) words.getString(R.string.widget_class) else time.lesson.subject)
                // The room first: in a narrow widget the type is what may be cut.
                val detail = if (hidden) "" else listOf(time.lesson.room.takeIf { it.isNotEmpty() }?.let { words.getString(R.string.widget_room, it) }, time.lesson.type)
                    .filter { !it.isNullOrEmpty() }.joinToString(" · ")
                setTextViewText(R.id.widget_detail, detail)
                setViewVisibility(R.id.widget_detail, if (detail.isEmpty()) View.GONE else View.VISIBLE)
                setInt(R.id.widget_lesson_box, "setBackgroundResource", if (current) R.drawable.widget_row_now else R.drawable.widget_row)
                // «Идёт сейчас» over the subject of the class under way; the times stay where they are in every row.
                setTextViewText(R.id.widget_now, if (current) words.getString(R.string.widget_now) else "")
                setViewVisibility(R.id.widget_now, if (current) View.VISIBLE else View.GONE)
                setContentDescription(R.id.widget_lesson, if (current) "${words.getString(R.string.widget_now)}, ${Timetable.clock(time.lesson.start)}" else null)
                setOnClickFillInIntent(R.id.widget_lesson, Intent())
            }

        /**
         * A consultation or exam, drawn like a class: its time, the subject, then the place and the kind («ФИТ · 116 а ·
         * экзамен»); only the one under way is filled, with «Идёт сейчас». With a PIN only the time and the kind.
         */
        private fun exam(context: Context, item: ExamItem, hidden: Boolean, words: Context, locale: Locale, zone: TimeZone, now: Long) =
            RemoteViews(context.packageName, R.layout.widget_lesson).apply {
                val kind = words.getString(OfflinePanel.kindName(item))
                val start = item.startAt(zone)
                val current = now >= start && now < start + TermPlan.UNDER_WAY
                setTextViewText(R.id.widget_start, Timetable.clock(item.minute))
                setTextViewText(R.id.widget_end, "")
                setViewVisibility(R.id.widget_end, View.GONE)
                setTextViewText(R.id.widget_subject, if (hidden) kind.replaceFirstChar { it.titlecase(locale) } else item.subject)
                val detail = if (hidden) "" else listOf(item.place, kind.lowercase(locale)).filter { it.isNotEmpty() }.joinToString(" · ")
                setTextViewText(R.id.widget_detail, detail)
                setViewVisibility(R.id.widget_detail, if (detail.isEmpty()) View.GONE else View.VISIBLE)
                setInt(R.id.widget_lesson_box, "setBackgroundResource", if (current) R.drawable.widget_row_now else R.drawable.widget_row)
                setTextViewText(R.id.widget_now, if (current) words.getString(R.string.widget_now) else "")
                setViewVisibility(R.id.widget_now, if (current) View.VISIBLE else View.GONE)
                setContentDescription(R.id.widget_lesson, if (current) "${words.getString(R.string.widget_now)}, ${Timetable.clock(item.minute)}" else null)
                setOnClickFillInIntent(R.id.widget_lesson, Intent())
            }

        /** «Сегодня» / «Завтра» with the weekday and date, or a later day's name with its date. */
        private fun heading(date: Long, today: Long, zone: TimeZone, words: Context, locale: Locale): Pair<String, String> {
            val noon = Timetable.at(date, 12 * 60, zone)
            return when (date) {
                today -> words.getString(R.string.widget_today) to format(pattern(locale, "EEEdMMMM"), noon, zone, locale)
                today + 1 -> words.getString(R.string.widget_tomorrow) to format(pattern(locale, "EEEdMMMM"), noon, zone, locale)
                else -> dayName(date, zone, locale) to shortDate(noon, zone, locale)
            }
        }

        /** An arrow's press: one broadcast per widget and direction, to this app's own non-exported receiver. */
        private fun step(context: Context, id: Int, action: String) = PendingIntent.getBroadcast(context,
            100 + id * 3 + when (action) { ACTION_NEXT -> 1; ACTION_TODAY -> 2; else -> 0 },
            Intent(context, TodayWidget::class.java).setAction(action).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
                .setData("univer-widget://step/$id/$action".toUri()),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

        private fun pattern(locale: Locale, skeleton: String) = DateFormat.getBestDateTimePattern(locale, skeleton)

        private fun format(pattern: String, at: Long, zone: TimeZone, locale: Locale) =
            java.text.SimpleDateFormat(pattern, locale).apply { timeZone = zone }.format(Date(at))

        private fun shortDate(at: Long, zone: TimeZone, locale: Locale) = format(pattern(locale, "dMMMM"), at, zone, locale)

        private fun dayName(date: Long, zone: TimeZone, locale: Locale) =
            format("EEEE", Timetable.at(date, 12 * 60, zone), zone, locale).replaceFirstChar { it.titlecase(locale) }

        private fun tick(context: Context) = PendingIntent.getBroadcast(context, 1, Intent(context, TodayWidget::class.java).setAction(ACTION_TICK),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

        /**
         * Within ten minutes after [at], Android's shortest window without exact alarms (a plain set() may wait an hour);
         * not waking the phone: a sleeping screen shows nothing, and the redraw comes when it wakes.
         */
        private fun scheduleTick(context: Context, at: Long) {
            runCatching { context.getSystemService(AlarmManager::class.java)?.setWindow(AlarmManager.RTC, at + 1000, 10 * 60_000L, tick(context)) }
        }

        private fun cancelTick(context: Context) {
            runCatching { context.getSystemService(AlarmManager::class.java)?.cancel(tick(context)) }
        }
    }
}
