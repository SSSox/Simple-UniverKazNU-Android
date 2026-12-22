package com.univerflow.kaznu.data

import com.univerflow.kaznu.domain.BiometricKey
import javax.crypto.Cipher

/** A Keystore cipher as the domain's [BiometricKey]; the biometric prompt authorises [cipher] itself. */
class CipherKey(val cipher: Cipher) : BiometricKey {
    companion object {
        fun of(key: BiometricKey): Cipher = (key as? CipherKey)?.cipher ?: throw IllegalArgumentException("Not a Keystore key")
    }
}
