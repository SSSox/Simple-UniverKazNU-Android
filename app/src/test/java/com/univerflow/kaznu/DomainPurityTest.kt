package com.univerflow.kaznu

import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** The domain layer is plain Kotlin: no Android types and no platform crypto (biometric keys are opaque there). */
class DomainPurityTest {
    @Test fun domainNamesNoAndroidOrJdkCryptoTypes() {
        val folder = File("src/main/java/com/univerflow/kaznu/domain")
        assertTrue("run from the app module", folder.isDirectory)
        val found = folder.walk().filter { it.extension == "kt" }.flatMap { file ->
            file.readLines().mapIndexedNotNull { index, line ->
                if (Regex("""\b(android\.|javax\.crypto)""").containsMatchIn(line) && !line.trimStart().startsWith("*") && !line.trimStart().startsWith("//"))
                    "${file.name}:${index + 1}: $line" else null
            }
        }.toList()
        assertTrue(found.joinToString("\n"), found.isEmpty())
    }
}
