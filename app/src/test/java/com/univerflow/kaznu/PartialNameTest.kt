package com.univerflow.kaznu

import com.univerflow.kaznu.download.PublicDownloadStore
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PartialNameTest {
    @Test
    fun leftoverPartsAreRecognisedWhateverNumberTheyGot() {
        for (name in listOf(".univer-123.part", ".univer--2147483648.part", ".univer-9223372036854775807.part"))
            assertTrue(name, PublicDownloadStore.PARTIAL_NAME.matches(name))
        for (name in listOf("univer-1.part", ".univer-1.pdf", ".univer-.part", ".univer-12a.part"))
            assertFalse(name, PublicDownloadStore.PARTIAL_NAME.matches(name))
    }
}
