package com.univerflow.kaznu.data

import android.util.JsonReader
import android.util.JsonWriter
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.InputStreamReader
import java.io.OutputStreamWriter

/**
 * The sealed `{"login":…,"password":…}` of [CredentialVault], read and written as a stream: no String of the whole
 * JSON (password included) is made, and the app's own byte buffers are zeroed. Best effort: the reader's and encoder's
 * internal buffers belong to the platform, and the two Strings of [Credentials] are unavoidable (the WebView and the
 * form take nothing else).
 */
internal object CredentialJson {
    fun read(plaintext: ByteArray): Credentials {
        var login: String? = null
        var password: String? = null
        JsonReader(InputStreamReader(ByteArrayInputStream(plaintext), Charsets.UTF_8)).use { reader ->
            reader.beginObject()
            while (reader.hasNext()) when (reader.nextName()) {
                "login" -> login = reader.nextString()
                "password" -> password = reader.nextString()
                else -> reader.skipValue()
            }
            reader.endObject()
        }
        return Credentials(login ?: error("No login"), password ?: error("No password"))
    }

    fun write(credentials: Credentials): ByteArray {
        val out = ZeroingOutput()
        try {
            JsonWriter(OutputStreamWriter(out, Charsets.UTF_8)).use { writer ->
                writer.beginObject().name("login").value(credentials.login).name("password").value(credentials.password).endObject()
            }
            return out.toByteArray()
        } finally { out.zero() }
    }

    /** A byte stream whose growing buffers can be wiped once the copy is taken. */
    // Far more than a login and password need, so the buffer does not grow and leave copies behind.
    private class ZeroingOutput : ByteArrayOutputStream(32 * 1024) {
        fun zero() { buf.fill(0); count = 0 }
    }
}
