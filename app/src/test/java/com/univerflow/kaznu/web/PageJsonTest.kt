package com.univerflow.kaznu.web

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PageJsonTest {
    @Test fun oneObjectIsRead() {
        assertEquals(mapOf("a" to listOf(1)), PageJson.map("p:{\"a\":[1]}", "p:", 100, maxDepth = 1))
    }

    @Test fun textAfterTheObjectRefusesTheMessage() {
        assertNull(PageJson.map("p:{\"a\":1}{\"b\":2}", "p:", 100))
        assertNull(PageJson.map("p:{\"a\":1} trailing", "p:", 100))
        assertEquals(mapOf("a" to 1), PageJson.map("p:{\"a\":1}  \n", "p:", 100))
    }

    @Test fun depthCountsLevelsBelowTheTopObject() {
        assertNull(PageJson.map("p:{\"a\":[[1]]}", "p:", 100, maxDepth = 1))
    }
}
