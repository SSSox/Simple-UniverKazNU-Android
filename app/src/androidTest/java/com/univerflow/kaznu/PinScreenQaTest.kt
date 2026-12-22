package com.univerflow.kaznu

import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.ColorDrawable
import android.os.SystemClock
import android.view.ContextThemeWrapper
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatDelegate
import androidx.core.graphics.ColorUtils
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.univerflow.kaznu.ui.DownloadsActivity
import com.univerflow.kaznu.ui.Motion
import com.univerflow.kaznu.ui.PinScreen
import org.junit.After
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File

/**
 * The PIN screen used by finger: typing, erasing, a wrong PIN, the wait, the right PIN, and a small phone. It stands
 * alone in a screen without a website session: the installed account gets no PIN and its record is not opened.
 */
@RunWith(AndroidJUnit4::class)
class PinScreenQaTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private var nightMode = AppCompatDelegate.MODE_NIGHT_UNSPECIFIED

    @Before fun remember() { nightMode = AppCompatDelegate.getDefaultNightMode() }
    @After fun restore() { instrumentation.runOnMainSync { AppCompatDelegate.setDefaultNightMode(nightMode) } }

    private fun text(id: Int, vararg values: Any) = instrumentation.targetContext.getString(id, *values)
    private fun all(view: View): List<View> = listOf(view) + if (view is ViewGroup) (0 until view.childCount).flatMap { all(view.getChildAt(it)) } else emptyList()
    private fun <T> main(read: () -> T): T { var value: T? = null; instrumentation.runOnMainSync { value = read() }; @Suppress("UNCHECKED_CAST") return value as T }
    private fun key(pin: View, name: String) = main { all(pin).first { it.contentDescription == name } }
    private fun says(pin: View, words: String) = main { all(pin).any { it is TextView && it.isShown && it.text.toString() == words } }
    private fun progress(pin: View, count: Int) = main { all(pin).any { it.contentDescription == text(R.string.lock_pin_progress, count, 6) } }

    /** A real touch in the middle of the key. */
    private fun tap(view: View) {
        val at = main { IntArray(2).also(view::getLocationOnScreen).let { it[0] + view.width / 2f to it[1] + view.height / 2f } }
        val down = SystemClock.uptimeMillis()
        for (action in listOf(MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP)) {
            val event = MotionEvent.obtain(down, SystemClock.uptimeMillis(), action, at.first, at.second, 0)
            instrumentation.sendPointerSync(event); event.recycle()
        }
        instrumentation.waitForIdleSync()
    }

    private fun capture(name: String, view: View) {
        Thread.sleep(450)
        val image = main { Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888).also { view.draw(Canvas(it)) } }
        val directory = File(instrumentation.targetContext.getExternalFilesDir(null), "qa").apply { mkdirs() }
        File(directory, "$name.png").outputStream().use { image.compress(Bitmap.CompressFormat.PNG, 100, it) }
        image.recycle()
    }

    private fun show(scenario: ActivityScenario<DownloadsActivity>, width: Int = ViewGroup.LayoutParams.MATCH_PARENT, height: Int = ViewGroup.LayoutParams.MATCH_PARENT, text: Float = 1f): PinScreen {
        lateinit var pin: PinScreen
        scenario.onActivity { activity ->
            val density = activity.resources.displayMetrics.density
            val context = ContextThemeWrapper(activity, R.style.Theme_UniverKazNUSimple).apply { applyOverrideConfiguration(Configuration(activity.resources.configuration).apply { fontScale = text }) }
            pin = PinScreen(context) { activity.getString(it) }
            val size = { dp: Int -> if (dp > 0) (dp * density).toInt() else dp }
            activity.setContentView(FrameLayout(activity).apply { addView(pin, FrameLayout.LayoutParams(size(width), size(height))) })
        }
        instrumentation.waitForIdleSync()
        return pin
    }

    @Test fun aStudentTypesErasesMissesWaitsAndEnters() {
        for (dark in listOf(false, true)) {
            instrumentation.runOnMainSync { AppCompatDelegate.setDefaultNightMode(if (dark) AppCompatDelegate.MODE_NIGHT_YES else AppCompatDelegate.MODE_NIGHT_NO) }
            val theme = if (dark) "dark" else "light"
            ActivityScenario.launch(DownloadsActivity::class.java).use { scenario ->
                val pin = show(scenario)
                val entered = ArrayList<String>()
                main {
                    pin.onComplete = { entered += String(it) }
                    pin.configure(text(R.string.lock_create_title), text(R.string.lock_create_hint), closeable = true, biometric = false, forgotText = null)
                }
                val ground = main { (pin.background as ColorDrawable).color }
                assertEquals("the screen follows the theme", dark, ColorUtils.calculateLuminance(ground) < 0.5)
                capture("pin-create-$theme", pin)

                "2580".forEach { tap(key(pin, it.toString())) }
                assertTrue("four digits are counted", progress(pin, 4))
                tap(key(pin, text(R.string.lock_backspace)))
                assertTrue("one is erased", progress(pin, 3))
                capture("pin-typing-$theme", pin)
                "741".forEach { tap(key(pin, it.toString())) }
                assertEquals(listOf("258741"), entered)
                Thread.sleep(300)
                assertTrue("the dots clear by themselves", progress(pin, 0))

                // A wrong PIN: the dots shake, the words say how many tries are left.
                main {
                    pin.configure(text(R.string.lock_unlock_title), text(R.string.lock_unlock_hint), closeable = false, biometric = true, forgotText = text(R.string.lock_forgot))
                    pin.shake(); pin.showMessage(text(R.string.lock_wrong_pin, 7))
                }
                val dots = main { all(pin).first { it.contentDescription == text(R.string.lock_pin_progress, 0, 6) } }
                val moved = (1..12).any { Thread.sleep(20); main { dots.translationX != 0f } }
                if (main { Motion.active }) assertTrue("the dots shake", moved)
                assertTrue(says(pin, text(R.string.lock_wrong_pin, 7)))
                capture("pin-wrong-$theme", pin)
                assertEquals("the dots stand still again", 0f, main { dots.translationX }, 0f)

                // While the wait runs the keys do nothing.
                main { pin.setInputEnabled(false); pin.showCountdown(text(R.string.lock_wait, "0:30"), true) }
                tap(key(pin, "5"))
                assertTrue(progress(pin, 0)); assertTrue(says(pin, text(R.string.lock_wait, "0:30")))
                capture("pin-wait-$theme", pin)
                main { pin.setInputEnabled(true); pin.showMessage(null) }
                tap(key(pin, "5")); assertTrue("the keys answer again", progress(pin, 1))

                main { pin.succeed() }
                capture("pin-done-$theme", pin)
            }
        }
    }

    /** Every key and the link under them stand on the first screen of phones from 320×568 dp up, and stay easy to hit; larger text too. */
    @Test fun theWholeKeypadStandsOnTheScreenOfAnyPhone() {
        instrumentation.runOnMainSync { AppCompatDelegate.setDefaultNightMode(AppCompatDelegate.MODE_NIGHT_NO) }
        val density = instrumentation.targetContext.resources.displayMetrics.density
        val phones = listOf(Triple(320, 568, 1f), Triple(360, 640, 1f), Triple(360, 740, 1f), Triple(393, 851, 1f), Triple(360, 640, 1.3f), Triple(360, 740, 1.3f), Triple(393, 851, 1.3f), Triple(393, 851, 2f))
        for ((width, height, scale) in phones) ActivityScenario.launch(DownloadsActivity::class.java).use { scenario ->
            val pin = show(scenario, width, height, scale)
            main { pin.configure(text(R.string.lock_unlock_title), text(R.string.lock_unlock_hint), closeable = false, biometric = true, forgotText = text(R.string.lock_forgot)) }
            main { pin.showMessage(text(R.string.lock_last_attempt)) }
            capture("pin-$width-$height" + if (scale > 1f) "-text${(scale * 100).toInt()}" else "", pin)
            val floor = main { IntArray(2).also(pin::getLocationOnScreen)[1] + pin.height }
            for (view in main { all(pin).filter { it.isShown && it.isClickable && it.parent !is android.widget.ScrollView && it !== pin } }) main {
                val name = "${view.contentDescription ?: (view as? TextView)?.text} at $width×$height, text $scale"
                assertTrue("$name is large enough", view.width >= 48 * density - 1 && view.height >= 48 * density - 1)
                assertTrue("$name is under the edge", IntArray(2).also(view::getLocationOnScreen)[1] + view.height <= floor)
            }
        }
    }
}
