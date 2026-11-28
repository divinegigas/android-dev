package com.divinegigas.hellfire.game

import java.security.SecureRandom
import java.util.Random

enum class Difficulty(
    val title: String,
    val blurb: String,
    val rules: Rules,
    /** Deals are verified winnable by the solver before you see them. */
    val verified: Boolean,
) {
    ROOKIE("ROOKIE", "Draw 1 • Unlimited passes • Winnable deal", Rules(1, 0), true),
    HUNTER("HUNTER", "Draw 1 • 3 passes • Winnable deal", Rules(1, 3), true),
    LEGEND("LEGEND", "Draw 3 • Unlimited passes • Winnable deal", Rules(3, 0), true),
    INFERNO("INFERNO", "Draw 3 • 3 passes • Winnable deal", Rules(3, 3), true),
    CHAOS("TRUE CHAOS", "Draw 1 • Unlimited • Pure random shuffle, no promises", Rules(1, 0), false);
}

object Dealer {
    private val secure = SecureRandom()

    fun shuffled(rng: Random): List<Card> {
        val deck = (0 until 52).map { Card.fromId(it) }.toMutableList()
        for (i in deck.size - 1 downTo 1) {
            val j = rng.nextInt(i + 1)
            val t = deck[i]; deck[i] = deck[j]; deck[j] = t
        }
        return deck
    }

    class Deal(val order: List<Card>, val verified: Boolean, val attempts: Int)

    /**
     * Produces a deal for [difficulty]. For verified modes, random shuffles are
     * fed to the solver until one is proven winnable, or [timeBudgetMs] runs out
     * (then the last shuffle is used and reported as unverified).
     */
    fun deal(difficulty: Difficulty, timeBudgetMs: Long = 12_000, cancelled: () -> Boolean = { false }): Deal {
        if (!difficulty.verified) return Deal(shuffled(secure), false, 1)
        val rng = Random(secure.nextLong())
        val deadline = System.currentTimeMillis() + timeBudgetMs
        var attempts = 0
        var last: List<Card> = shuffled(rng)
        while (System.currentTimeMillis() < deadline && !cancelled()) {
            attempts++
            last = shuffled(rng)
            val solver = Solver(
                difficulty.rules.drawCount, difficulty.rules.maxPasses, 60_000,
                cancelled = { cancelled() || System.currentTimeMillis() > deadline }
            )
            if (solver.solve(last) == Solver.Outcome.SOLVED) return Deal(last, true, attempts)
        }
        return Deal(last, false, attempts)
    }
}
