package com.univerflow.kaznu

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.univerflow.kaznu.ui.BiometricUi
import com.univerflow.kaznu.ui.DownloadsActivity
import org.junit.Assert.assertEquals
import org.junit.Assume.assumeFalse
import org.junit.Test
import org.junit.runner.RunWith
import java.security.KeyStore
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import javax.crypto.Cipher
import javax.crypto.KeyGenerator

/**
 * The androidx.biometric prompt as the lock uses it (strong biometrics, a Keystore cipher, «PIN» as the negative
 * button), on a phone with no enrolled finger: the prompt is built and asked without throwing, and the lock hears
 * UNAVAILABLE, so it falls back to the PIN. A phone with an enrolled finger would show a real prompt: skipped there.
 */
@RunWith(AndroidJUnit4::class)
class BiometricPromptTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val alias = "univer.test.biometric-prompt"

    @Test
    fun withoutAnEnrolledFingerThePromptAnswersUnavailable() {
        val context = instrumentation.targetContext
        assumeFalse("a finger is enrolled: the prompt would wait for it", BiometricUi.available(context))
        val keys = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        try {
            val key = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
                init(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
            }.generateKey()
            val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key) }
            val answered = CountDownLatch(1)
            var failure: BiometricUi.Failure? = null
            var succeeded = false
            ActivityScenario.launch(DownloadsActivity::class.java).use { scenario ->
                scenario.onActivity { activity ->
                    BiometricUi.prompt(activity, cipher, "Univer", "Test", "PIN",
                        onSuccess = { succeeded = true; answered.countDown() },
                        onFailure = { failure = it; answered.countDown() })
                }
                assertEquals(true, answered.await(15, TimeUnit.SECONDS))
            }
            assertEquals(false, succeeded)
            assertEquals(BiometricUi.Failure.UNAVAILABLE, failure)
        } finally {
            keys.deleteEntry(alias)
        }
    }
}
