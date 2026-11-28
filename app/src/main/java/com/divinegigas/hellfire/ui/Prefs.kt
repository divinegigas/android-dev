package com.divinegigas.hellfire.ui

import android.content.Context
import com.divinegigas.hellfire.game.Difficulty

class Prefs(context: Context) {
    private val sp = context.getSharedPreferences("hellfire", Context.MODE_PRIVATE)

    var difficulty: Int
        get() = sp.getInt("difficulty", 0).coerceIn(0, Difficulty.values().size - 1)
        set(v) = sp.edit().putInt("difficulty", v).apply()

    var cardBack: Int
        get() = sp.getInt("back", 0).coerceIn(0, CardBacks.names.size - 1)
        set(v) = sp.edit().putInt("back", v).apply()

    var sound: Boolean
        get() = sp.getBoolean("sound", true)
        set(v) = sp.edit().putBoolean("sound", v).apply()

    fun played(d: Difficulty) = sp.getInt("played_${d.name}", 0)
    fun won(d: Difficulty) = sp.getInt("won_${d.name}", 0)
    fun bestSeconds(d: Difficulty) = sp.getInt("best_${d.name}", 0)
    fun streak(d: Difficulty) = sp.getInt("streak_${d.name}", 0)

    fun recordPlayed(d: Difficulty) {
        sp.edit().putInt("played_${d.name}", played(d) + 1).apply()
    }

    /** A game that was abandoned breaks the win streak. */
    fun recordLoss(d: Difficulty) {
        sp.edit().putInt("streak_${d.name}", 0).apply()
    }

    /** Returns true when this is a new best time. */
    fun recordWin(d: Difficulty, seconds: Int): Boolean {
        val best = bestSeconds(d)
        val isBest = best == 0 || seconds < best
        val e = sp.edit()
            .putInt("won_${d.name}", won(d) + 1)
            .putInt("streak_${d.name}", streak(d) + 1)
        if (isBest) e.putInt("best_${d.name}", seconds)
        e.apply()
        return isBest
    }
}
