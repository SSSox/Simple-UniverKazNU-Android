package com.univerflow.kaznu

import com.univerflow.kaznu.data.DownloadTextIndex
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DownloadTextIdTest {
    @Test
    fun onlyPlainIdsNameACacheFile() {
        assertTrue(DownloadTextIndex.safeId("0f8fad5b-d9cb-469f-a165-70867728950e"))
        for (bad in listOf("", "../grades", "a/b", "a\\b", "..", "x".repeat(65), "имя", "a b")) assertFalse(bad, DownloadTextIndex.safeId(bad))
    }
}
