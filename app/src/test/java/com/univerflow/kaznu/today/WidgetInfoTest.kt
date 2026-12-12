package com.univerflow.kaznu.today

import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

class WidgetInfoTest {
    /**
     * The widget's own alarms (each class's start and end) are rationed for an app in the rare or restricted standby
     * bucket: one a day. On 13 Dec 2026 a phone showed Saturday's 21:00 class as «Идёт сейчас» at 2 a.m. on Sunday.
     * The system's periodic update is not rationed, so it is the widget's floor: every 30 minutes, the shortest allowed.
     */
    @Test fun theSystemRedrawsTheWidgetEveryHalfHour() {
        val info = File("src/main/res/xml/widget_today_info.xml").readText()
        val period = Regex("android:updatePeriodMillis=\"(\\d+)\"").find(info)?.groupValues?.get(1)?.toLong()
        assertEquals(30 * 60_000L, period)
    }
}
