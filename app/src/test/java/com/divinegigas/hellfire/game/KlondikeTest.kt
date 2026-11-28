package com.divinegigas.hellfire.game

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Random

class KlondikeTest {

    private fun deck(seed: Long) = Dealer.shuffled(Random(seed))

    @Test
    fun dealLayout() {
        val g = Klondike(Rules(1, 0))
        g.deal(deck(1))
        for (c in 0 until 7) {
            assertEquals(c + 1, g.tableau[c].size)
            assertEquals(c, g.faceDown[c])
        }
        assertEquals(24, g.stock.size)
        assertEquals(52, g.allCards().toSet().size)
    }

    @Test
    fun drawAndRecycleRespectPassLimit() {
        val g = Klondike(Rules(3, 2))
        g.deal(deck(2))
        repeat(8) { assertEquals(DrawResult.DREW, g.drawFromStock()) }
        assertEquals(DrawResult.RECYCLED, g.drawFromStock())
        repeat(8) { assertEquals(DrawResult.DREW, g.drawFromStock()) }
        assertEquals(DrawResult.NOTHING, g.drawFromStock())
        assertEquals(24, g.waste.size)
    }

    @Test
    fun undoRestoresState() {
        val g = Klondike(Rules(1, 0))
        g.deal(deck(3))
        val before = g.allCards()
        g.drawFromStock(); g.drawFromStock()
        assertTrue(g.undo()); assertTrue(g.undo())
        assertFalse(g.undo())
        assertEquals(before, g.allCards())
        assertEquals(0, g.moves)
    }

    @Test
    fun movingRevealsCard() {
        // Construct a deck where column 1's top card can go onto column 0's.
        val order = (0 until 52).map { Card.fromId(it) }.toMutableList()
        fun put(pos: Int, c: Card) { val i = order.indexOf(c); val t = order[pos]; order[pos] = c; order[i] = t }
        put(0, Card(0, 9))  // column 0: 9 of spades
        put(7, Card(1, 8))  // column 1 top (second row first card): 8 of hearts
        val g = Klondike(Rules(1, 0))
        g.deal(order)
        assertEquals(Card(1, 8), g.tableau[1].last())
        val r = g.move(PileRef.tableau(1), 1, PileRef.tableau(0))
        assertNotNull(r)
        assertTrue(r!!.revealedCard)
        assertEquals(0, g.faceDown[1])
        assertEquals(2, g.tableau[0].size)
    }

    /** Every deal the solver calls SOLVED must actually be winnable by replaying its line in the real engine. */
    @Test
    fun solverSolutionsReplayToAWin() {
        val rng = Random(7)
        var verified = 0
        for (d in Difficulty.values().filter { it.verified }) {
            repeat(15) {
                val order = Dealer.shuffled(rng)
                val solver = Solver(d.rules.drawCount, d.rules.maxPasses, 60_000)
                if (solver.solve(order) != Solver.Outcome.SOLVED) return@repeat
                val g = Klondike(d.rules)
                g.deal(order)
                for (st in solver.solution) {
                    val ok = when (st.kind) {
                        0 -> g.move(PileRef.tableau(st.a), g.tableau[st.a].size - 1, PileRef.foundation(g.tableau[st.a].last().suit)) != null
                        1 -> g.move(PileRef.WASTE, g.waste.size - 1, PileRef.foundation(g.waste.last().suit)) != null
                        2 -> g.move(PileRef.tableau(st.a), st.b, PileRef.tableau(st.c)) != null
                        3 -> g.move(PileRef.WASTE, g.waste.size - 1, PileRef.tableau(st.a)) != null
                        4 -> g.drawFromStock() == DrawResult.DREW
                        5 -> g.drawFromStock() == DrawResult.RECYCLED
                        else -> false
                    }
                    assertTrue("illegal solver step $st in $d", ok)
                }
                if (!g.isWon) {
                    assertTrue("solver end state not auto-completable in $d", g.canAutoComplete())
                    while (!g.isWon) {
                        val (src, idx) = g.nextFoundationMove()!!
                        val card = g.pile(src)[idx]
                        assertNotNull(g.move(src, idx, PileRef.foundation(card.suit)))
                    }
                }
                assertTrue(g.isWon)
                verified++
            }
        }
        assertTrue("expected some solved deals, got $verified", verified > 20)
    }

    @Test
    fun dealerProducesVerifiedDeals() {
        for (d in listOf(Difficulty.ROOKIE, Difficulty.INFERNO)) {
            val deal = Dealer.deal(d, timeBudgetMs = 20_000)
            assertTrue(deal.verified)
            assertEquals(52, deal.order.toSet().size)
        }
        assertFalse(Dealer.deal(Difficulty.CHAOS).verified)
    }
}
