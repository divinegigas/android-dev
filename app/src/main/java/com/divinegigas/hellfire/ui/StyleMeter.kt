package com.divinegigas.hellfire.ui

/**
 * Combo-driven style rank. Good moves in quick succession pump the meter, idling
 * and undoing drain it.
 */
class StyleMeter {
    companion object {
        val LETTERS = arrayOf("D", "C", "B", "A", "S", "SS", "SSS")
        val NAMES = arrayOf("DREARY", "CLASSY", "BRASH", "AWESOME", "STYLISH", "SHOWSTOPPER", "SINFUL STYLE")
        val COLORS = intArrayOf(
            0xFF8A8A96.toInt(), 0xFF6FB3FF.toInt(), 0xFF6BFF9A.toInt(), 0xFFFFD84A.toInt(),
            0xFFFF8A1A.toInt(), 0xFFFF3A3A.toInt(), 0xFFFF2BD6.toInt()
        )
        private val THRESH = floatArrayOf(0f, 60f, 140f, 240f, 360f, 500f, 660f, 840f)
    }

    var points = 0f; private set
    var total = 0; private set
    var peak = 0; private set
    var combo = 0; private set
    private var sinceLast = 99f

    val rank: Int get() { var r = 0; while (r < 6 && points >= THRESH[r + 1]) r++; return r }
    val progress: Float get() { val r = rank; return ((points - THRESH[r]) / (THRESH[r + 1] - THRESH[r])).coerceIn(0f, 1f) }

    fun reset() { points = 0f; total = 0; peak = 0; combo = 0; sinceLast = 99f }

    /** Returns the new rank if this move ranked you up, otherwise null. */
    fun add(base: Float): Int? {
        val before = rank
        combo = if (sinceLast < 3f) combo + 1 else 1
        sinceLast = 0f
        val gained = base * (1f + 0.15f * (combo - 1).coerceAtMost(10))
        points = (points + gained).coerceAtMost(THRESH[7])
        total += (gained * (1 + rank)).toInt()
        val after = rank
        if (after > peak) peak = after
        return if (after > before) after else null
    }

    fun penalty(p: Float) { points = (points - p).coerceAtLeast(0f); combo = 0 }

    fun update(dt: Float) {
        sinceLast += dt
        if (sinceLast > 1.5f) points = (points - (5f + rank * 4f) * dt).coerceAtLeast(0f)
    }
}
