package com.univerflow.kaznu.data

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.File

class BoundedFilesTest {
    @Test fun aStreamLongerThanTheLimitGivesNothing() {
        assertNull(ByteArrayInputStream(ByteArray(20_000)).readAtMost(19_999))
        assertArrayEquals(ByteArray(20_000), ByteArrayInputStream(ByteArray(20_000)).readAtMost(20_000))
    }

    @Test fun aDurableWriteReadsBack() {
        val file = File.createTempFile("bounded", ".json")
        try {
            file.writeDurably("{\"v\":1}".toByteArray())
            assertArrayEquals("{\"v\":1}".toByteArray(), file.readAtMost(64))
            assertNull(file.readAtMost(3))
            assertNull(File(file.path + ".missing").readAtMost(64))
        } finally {
            file.delete()
        }
    }
}
