package com.univerflow.kaznu.domain

/**
 * The key object a fingerprint or face prompt unlocks, opaque to everything but the data layer and the prompt itself
 * (on the phone a Keystore cipher, `data/CipherKey`): the domain stays free of platform and JDK crypto types.
 */
interface BiometricKey
