package com.univerflow.kaznu.today

import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import android.widget.RemoteViewsService
import androidx.core.net.toUri
import com.univerflow.kaznu.data.AppPreferences
import com.univerflow.kaznu.data.ExamStore
import com.univerflow.kaznu.data.LockVault
import com.univerflow.kaznu.data.TimetableStore
import com.univerflow.kaznu.domain.ExamPlan
import com.univerflow.kaznu.domain.Timetable
import java.util.TimeZone

/**
 * The rows of [TodayWidget]'s scrolling list, from the saved week and, once its classes are over, the saved exams. Bound by the launcher (BIND_REMOTEVIEWS, not
 * exported); [RemoteViewsFactory.onDataSetChanged] runs off the main thread, so the file is read there.
 */
class TodayWidgetService : RemoteViewsService() {
    override fun onGetViewFactory(intent: Intent): RemoteViewsFactory =
        Rows(applicationContext, intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID))

    /** [read], [clock], [zoneOf], [pickedOf] and [publish]: the saved week, time, zone, the arrows' day and the launcher; tests pass their own. */
    internal class Rows(
        private val context: Context,
        private val id: Int,
        private val read: () -> Timetable? = { TimetableStore.read(context) },
        private val readExams: () -> ExamPlan? = { ExamStore.read(context) },
        private val clock: () -> Long = System::currentTimeMillis,
        private val zoneOf: () -> TimeZone = TimeZone::getDefault,
        private val pickedOf: (Long, TimeZone) -> Long? = { now, zone -> WidgetDays.picked(context, id, now, zone) },
        private val publish: (Int, RemoteViews) -> Unit = { widget, views -> AppWidgetManager.getInstance(context).updateAppWidget(widget, views) },
    ) : RemoteViewsFactory {
        private var rows: List<RemoteViews> = emptyList()

        override fun onCreate() {}

        override fun onDataSetChanged() {
            val now = clock()
            val zone = zoneOf()
            val timetable = read()
            val exams = readExams()
            val picked = pickedOf(now, zone)
            val hidden = runCatching { LockVault(context).exists() }.getOrDefault(true)
            val language = AppPreferences(context).language
            rows = TodayWidget.rows(context, TodayWidget.content(timetable, exams, now, zone, picked), hidden, language, zone, now)
            // The launcher asks for rows whenever it binds the list again (after the app's process ended, on waking), at
            // a time of its own, while a heading drawn earlier may never have reached the screen (an update sent with the
            // screen off is deferred). So the heading is drawn for the same moment as the rows: «Сегодня» never stands
            // over tomorrow's classes. The same adapter intent does not make the launcher ask for rows again.
            if (id != AppWidgetManager.INVALID_APPWIDGET_ID) runCatching {
                publish(id, TodayWidget.draw(context, timetable, exams, now, zone, language, id, picked))
            }
        }

        override fun onDestroy() { rows = emptyList() }

        override fun getCount() = rows.size

        override fun getViewAt(position: Int): RemoteViews? = rows.getOrNull(position)

        override fun getLoadingView(): RemoteViews? = null

        /** widget_lesson and widget_day. */
        override fun getViewTypeCount() = 2

        override fun getItemId(position: Int) = position.toLong()

        override fun hasStableIds() = false
    }

    companion object {
        /** One adapter per widget: the data URI keeps the launcher from sharing a factory between two placed widgets. */
        fun intent(context: Context, id: Int): Intent = Intent(context, TodayWidgetService::class.java)
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
            .setData("univer-widget://today/$id".toUri())
    }
}
