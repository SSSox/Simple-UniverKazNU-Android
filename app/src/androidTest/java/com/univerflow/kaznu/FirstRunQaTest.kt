package com.univerflow.kaznu

import android.graphics.Bitmap
import android.graphics.Canvas
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.app.AppCompatDelegate
import androidx.lifecycle.ViewModelStore
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.google.android.material.color.MaterialColors
import com.univerflow.kaznu.data.AppPreferences
import com.univerflow.kaznu.data.CredentialVault
import com.univerflow.kaznu.data.LocalSessionRepository
import com.univerflow.kaznu.domain.AppLanguage
import com.univerflow.kaznu.main.LockFlow
import com.univerflow.kaznu.main.SettingsForms
import com.univerflow.kaznu.ui.DownloadsActivity
import com.univerflow.kaznu.ui.LockUi
import com.univerflow.kaznu.ui.context
import com.univerflow.kaznu.update.UpdateState
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import org.junit.After
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import java.lang.reflect.Proxy

/**
 * The first screen a student sees, built by the app's own code over an empty account of the test (its own vault alias
 * and preferences), so the installed account is neither read nor changed.
 */
@RunWith(AndroidJUnit4::class)
class FirstRunQaTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val context = instrumentation.targetContext
    private val store = ViewModelStore()
    private lateinit var model: UniverViewModel
    private var nightMode = AppCompatDelegate.MODE_NIGHT_UNSPECIFIED

    @Before fun prepare() {
        nightMode = AppCompatDelegate.getDefaultNightMode()
        context.deleteSharedPreferences(PREFERENCES)
        instrumentation.runOnMainSync {
            model = UniverViewModel(LocalSessionRepository(CredentialVault(context, "univer.test.first.run"), AppPreferences(context, PREFERENCES)))
            store.put("fixture", model)
        }
        runBlocking { withTimeout(20_000) { model.state.first { it.ready } } }
        assertFalse(model.state.value.canBrowse)
    }

    @After fun cleanUp() {
        instrumentation.runOnMainSync { store.clear(); AppCompatDelegate.setDefaultNightMode(nightMode) }
        context.deleteSharedPreferences(PREFERENCES)
    }

    /** The parts of MainActivity the form asks for: its texts in the app's language, and nothing that acts. */
    private fun <T> host(type: Class<T>, activity: AppCompatActivity): T = type.cast(Proxy.newProxyInstance(type.classLoader, arrayOf(type)) { _, method, args ->
        when {
            method.name == "text" -> model.state.value.language.context(activity).getString(args!![0] as Int)
            method.name == "getUpdateState" -> UpdateState("0.0.0")
            method.returnType == String::class.java -> ""
            method.returnType == Boolean::class.javaPrimitiveType -> false
            else -> null
        }
    })!!

    private fun texts(view: View): List<TextView> = when {
        view.visibility != View.VISIBLE -> emptyList()
        view is TextView -> listOf(view)
        view is ViewGroup -> (0 until view.childCount).flatMap { texts(view.getChildAt(it)) }
        else -> emptyList()
    }

    private fun capture(name: String, view: View, background: Int) {
        Thread.sleep(600)
        instrumentation.runOnMainSync {
            val image = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
            Canvas(image).apply { drawColor(background); view.draw(this) }
            val directory = File(context.getExternalFilesDir(null), "qa").apply { mkdirs() }
            File(directory, "$name.png").outputStream().use { image.compress(Bitmap.CompressFormat.PNG, 100, it) }
            image.recycle()
        }
    }

    @Test fun theFirstScreenSpeaksTheChosenLanguageAndHasNoEmptyBlocks() {
        for (dark in listOf(false, true)) {
            instrumentation.runOnMainSync {
                AppCompatDelegate.setDefaultNightMode(if (dark) AppCompatDelegate.MODE_NIGHT_YES else AppCompatDelegate.MODE_NIGHT_NO)
            }
            ActivityScenario.launch(DownloadsActivity::class.java).use { scenario ->
                lateinit var container: FrameLayout
                lateinit var forms: SettingsForms
                var surface = 0
                scenario.onActivity { activity ->
                    val density = activity.resources.displayMetrics.density
                    container = FrameLayout(activity)
                    surface = MaterialColors.getColor(activity.window.decorView, com.google.android.material.R.attr.colorSurface)
                    // The phone most students hold is no taller than this; both fields and the button must fit on it.
                    activity.setContentView(container, ViewGroup.LayoutParams((360 * density).toInt(), (640 * density).toInt()))
                    val lock = LockFlow(activity, model, LockUi(activity) { activity.getString(it) }, host(LockFlow.Host::class.java, activity))
                    forms = SettingsForms(activity, model, lock, host(SettingsForms.Host::class.java, activity))
                    forms.showFirstRun(container, storageError = false)
                }
                for (language in AppLanguage.entries) {
                    if (language != model.state.value.language) {
                        scenario.onActivity { container.findViewById<View>(when (language) {
                            AppLanguage.RUSSIAN -> R.id.russian
                            AppLanguage.KAZAKH -> R.id.kazakh
                            AppLanguage.ENGLISH -> R.id.english
                        }).performClick() }
                        runBlocking { withTimeout(10_000) { model.state.first { it.language == language } } }
                        // MainActivity does this with every state change.
                        scenario.onActivity { forms.showFirstRun(container, storageError = false) }
                    }
                    capture("first-run-${language.siteCode}-${if (dark) "dark" else "light"}", container, surface)
                    scenario.onActivity { activity ->
                        val words = language.context(activity)
                        val shown = texts(container).filter { it !is android.widget.EditText }
                        val said = shown.map { it.text.toString() }
                        shown.forEach { assertTrue("An empty block on the first screen: ${it.id}", it.text.isNotBlank()) }
                        for (id in listOf(R.string.welcome, R.string.welcome_hint, R.string.secure_hint, R.string.save_enter, R.string.manual_login,
                            R.string.more_options, R.string.nav_schedule, R.string.stage_day, R.string.stage_now, R.string.stage_subject,
                            R.string.stage_place, R.string.stage_grade, R.string.stage_file, R.string.stage_saved))
                            assertTrue("${language.siteCode}: «${words.getString(id)}» is missing among $said", words.getString(id) in said)
                        val save = container.findViewById<View>(R.id.save)
                        val place = IntArray(2).also(save::getLocationInWindow)[1] - IntArray(2).also(container::getLocationInWindow)[1]
                        assertTrue("${language.siteCode}: the sign-in button is on the first screen (${place + save.height} of ${container.height})",
                            place + save.height <= container.height)
                    }
                }
                runBlocking { model.setLanguage(AppLanguage.RUSSIAN) }
            }
        }
    }

    private companion object { const val PREFERENCES = "univer.test.first.run.preferences" }
}
