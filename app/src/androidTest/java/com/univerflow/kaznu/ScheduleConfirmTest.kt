package com.univerflow.kaznu

import android.app.Dialog
import android.content.DialogInterface
import androidx.appcompat.app.AlertDialog
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.univerflow.kaznu.data.AppPreferences
import com.univerflow.kaznu.data.CredentialVault
import com.univerflow.kaznu.data.LocalSessionRepository
import com.univerflow.kaznu.main.ScheduleFlow
import com.univerflow.kaznu.ui.DownloadsActivity
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith

/**
 * The «В календарь» question about an unread week: a no in any form (Cancel, Back, the lock closing the dialog) runs
 * `declined` once, so the waiting file is removed; a yes never does. The host owns the dialog's one dismiss listener,
 * as MainActivity does.
 */
@RunWith(AndroidJUnit4::class)
class ScheduleConfirmTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val context = instrumentation.targetContext

    private class Host : ScheduleFlow.Host {
        val dialogs = mutableListOf<Dialog>()
        override val sessionEpoch = 0
        override fun text(id: Int) = ""
        override fun message(id: Int) {}
        override fun track(dialog: Dialog, dismissed: () -> Unit) {
            dialogs += dialog
            dialog.setOnDismissListener { dismissed() }
        }
    }

    private fun ask(answer: (AlertDialog) -> Unit): Pair<Int, Int> {
        val prefsName = "univer.test.schedule-confirm.preferences"
        context.deleteSharedPreferences(prefsName)
        val model = UniverViewModel(LocalSessionRepository(CredentialVault(context, "univer.test.schedule-confirm"), AppPreferences(context, prefsName)))
        var yes = 0
        var no = 0
        ActivityScenario.launch(DownloadsActivity::class.java).use { scenario ->
            scenario.onActivity { activity ->
                val host = Host()
                ScheduleFlow(activity, model, host).confirm("Неделя не прочитана", then = { yes++ }, declined = { no++ })
                val dialog = host.dialogs.single() as AlertDialog
                answer(dialog)
                // Whatever closes it afterwards (the lock, a logout) is no second answer.
                dialog.dismiss()
            }
            instrumentation.waitForIdleSync()
        }
        context.deleteSharedPreferences(prefsName)
        return yes to no
    }

    @Test
    fun cancelIsOneNo() = assertEquals(0 to 1, ask { it.getButton(DialogInterface.BUTTON_NEGATIVE).performClick() })

    @Test
    fun backIsOneNo() = assertEquals(0 to 1, ask { it.cancel() })

    @Test
    fun theLockClosingItIsOneNo() = assertEquals(0 to 1, ask { it.dismiss() })

    @Test
    fun openIsAYesAndNeverANo() = assertEquals(1 to 0, ask { it.getButton(DialogInterface.BUTTON_POSITIVE).performClick() })
}
