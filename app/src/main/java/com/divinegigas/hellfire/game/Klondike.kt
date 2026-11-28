package com.divinegigas.hellfire.game

/** suit: 0 = spades, 1 = hearts, 2 = diamonds, 3 = clubs. rank: 1 (ace) .. 13 (king). */
data class Card(val suit: Int, val rank: Int) {
    val isRed: Boolean get() = suit == 1 || suit == 2
    val id: Int get() = suit * 13 + rank - 1

    companion object {
        fun fromId(id: Int) = Card(id / 13, id % 13 + 1)
        val SUIT_GLYPHS = arrayOf("♠", "♥", "♦", "♣")
        val RANK_LABELS = arrayOf("", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K")
    }
}

enum class PileType { STOCK, WASTE, FOUNDATION, TABLEAU }

data class PileRef(val type: PileType, val index: Int = 0) {
    companion object {
        val STOCK = PileRef(PileType.STOCK)
        val WASTE = PileRef(PileType.WASTE)
        fun foundation(i: Int) = PileRef(PileType.FOUNDATION, i)
        fun tableau(i: Int) = PileRef(PileType.TABLEAU, i)
    }
}

/** maxPasses = 0 means unlimited trips through the stock. */
data class Rules(val drawCount: Int, val maxPasses: Int)

enum class DrawResult { DREW, RECYCLED, NOTHING }

data class MoveResult(val toFoundation: Boolean, val revealedCard: Boolean, val cards: Int)

/**
 * Plain Klondike solitaire rules engine. Foundation index == suit, so the 4 foundation
 * piles always build up A..K of a single suit.
 */
class Klondike(val rules: Rules) {
    val stock = ArrayList<Card>()      // top = last
    val waste = ArrayList<Card>()      // top = last
    val foundations = List(4) { ArrayList<Card>() }
    val tableau = List(7) { ArrayList<Card>() }
    val faceDown = IntArray(7)         // number of face-down cards at the bottom of each column
    var pass = 1                       // which trip through the stock we are on
        private set
    var moves = 0
        private set

    private class Snapshot(
        val stock: List<Card>, val waste: List<Card>, val foundations: List<List<Card>>,
        val tableau: List<List<Card>>, val faceDown: IntArray, val pass: Int, val moves: Int
    )

    private val history = ArrayDeque<Snapshot>()
    val canUndo: Boolean get() = history.isNotEmpty()

    /** Deals a 52-card order. order[0] goes to column 0 first, row by row, the rest is the stock. */
    fun deal(order: List<Card>) {
        require(order.size == 52)
        stock.clear(); waste.clear(); foundations.forEach { it.clear() }; tableau.forEach { it.clear() }
        history.clear(); pass = 1; moves = 0
        var k = 0
        for (row in 0 until 7) for (col in row until 7) tableau[col].add(order[k++])
        for (c in 0 until 7) faceDown[c] = c
        // the remaining cards: first remaining card ends on top of the stock
        for (i in 51 downTo k) stock.add(order[i])
    }

    fun pile(ref: PileRef): List<Card> = when (ref.type) {
        PileType.STOCK -> stock
        PileType.WASTE -> waste
        PileType.FOUNDATION -> foundations[ref.index]
        PileType.TABLEAU -> tableau[ref.index]
    }

    fun isFaceUp(ref: PileRef, index: Int): Boolean = when (ref.type) {
        PileType.STOCK -> false
        PileType.TABLEAU -> index >= faceDown[ref.index]
        else -> true
    }

    val isWon: Boolean get() = foundations.all { it.size == 13 }

    val passesLeft: Int get() = if (rules.maxPasses == 0) Int.MAX_VALUE else rules.maxPasses - pass

    fun canRecycle(): Boolean = stock.isEmpty() && waste.isNotEmpty() &&
        (rules.maxPasses == 0 || pass < rules.maxPasses)

    fun drawFromStock(): DrawResult {
        if (stock.isNotEmpty()) {
            save()
            repeat(minOf(rules.drawCount, stock.size)) { waste.add(stock.removeAt(stock.size - 1)) }
            moves++
            return DrawResult.DREW
        }
        if (canRecycle()) {
            save()
            for (i in waste.indices.reversed()) stock.add(waste[i])
            waste.clear()
            pass++
            moves++
            return DrawResult.RECYCLED
        }
        return DrawResult.NOTHING
    }

    /** Can the card(s) at [from][index..] be picked up as a unit? */
    fun canPickUp(from: PileRef, index: Int): Boolean {
        val p = pile(from)
        if (index !in p.indices) return false
        return when (from.type) {
            PileType.STOCK -> false
            PileType.WASTE, PileType.FOUNDATION -> index == p.size - 1
            PileType.TABLEAU -> index >= faceDown[from.index] // face-up runs are always valid sequences
        }
    }

    fun canMove(from: PileRef, index: Int, to: PileRef): Boolean {
        if (from == to || !canPickUp(from, index)) return false
        val src = pile(from)
        val moving = src[index]
        val count = src.size - index
        return when (to.type) {
            PileType.FOUNDATION -> count == 1 && moving.suit == to.index &&
                moving.rank == foundations[to.index].size + 1
            PileType.TABLEAU -> {
                val dst = tableau[to.index]
                if (dst.isEmpty()) moving.rank == 13
                else {
                    val top = dst.last()
                    top.isRed != moving.isRed && top.rank == moving.rank + 1
                }
            }
            else -> false
        }
    }

    fun move(from: PileRef, index: Int, to: PileRef): MoveResult? {
        if (!canMove(from, index, to)) return null
        save()
        val src = pile(from) as ArrayList<Card>
        val dst = pile(to) as ArrayList<Card>
        val moving = src.subList(index, src.size).toList()
        repeat(moving.size) { src.removeAt(src.size - 1) }
        dst.addAll(moving)
        var revealed = false
        if (from.type == PileType.TABLEAU) {
            val c = from.index
            if (faceDown[c] > 0 && faceDown[c] >= src.size) {
                faceDown[c] = src.size - 1
                revealed = true
            }
            if (src.isEmpty()) faceDown[c] = 0
        }
        moves++
        return MoveResult(to.type == PileType.FOUNDATION, revealed, moving.size)
    }

    /** Best destination for a tap-to-move: foundation first, then a non-empty column, then an empty one. */
    fun bestTarget(from: PileRef, index: Int): PileRef? {
        if (!canPickUp(from, index)) return null
        val card = pile(from)[index]
        if (from.type != PileType.FOUNDATION) {
            val f = PileRef.foundation(card.suit)
            if (canMove(from, index, f)) return f
        }
        var empty: PileRef? = null
        for (i in 0 until 7) {
            val t = PileRef.tableau(i)
            if (!canMove(from, index, t)) continue
            if (tableau[i].isEmpty()) {
                // don't shuffle a king between empty columns pointlessly
                if (from.type == PileType.TABLEAU && index == 0) continue
                if (empty == null) empty = t
            } else return t
        }
        return empty
    }

    /** True when every remaining card is face up and nothing is left in stock/waste. */
    fun canAutoComplete(): Boolean =
        !isWon && stock.isEmpty() && waste.isEmpty() && faceDown.all { it == 0 }

    /** Next card that can go up to a foundation (lowest rank first). */
    fun nextFoundationMove(): Pair<PileRef, Int>? {
        var best: Pair<PileRef, Int>? = null
        var bestRank = 99
        val sources = (0 until 7).map { PileRef.tableau(it) } + PileRef.WASTE
        for (s in sources) {
            val p = pile(s)
            if (p.isEmpty()) continue
            val c = p.last()
            if (c.rank < bestRank && canMove(s, p.size - 1, PileRef.foundation(c.suit))) {
                best = s to p.size - 1; bestRank = c.rank
            }
        }
        return best
    }

    fun undo(): Boolean {
        val s = history.removeLastOrNull() ?: return false
        stock.clear(); stock.addAll(s.stock)
        waste.clear(); waste.addAll(s.waste)
        for (i in 0 until 4) { foundations[i].clear(); foundations[i].addAll(s.foundations[i]) }
        for (i in 0 until 7) { tableau[i].clear(); tableau[i].addAll(s.tableau[i]) }
        s.faceDown.copyInto(faceDown)
        pass = s.pass
        moves = s.moves
        return true
    }

    private fun save() {
        history.addLast(
            Snapshot(
                stock.toList(), waste.toList(), foundations.map { it.toList() },
                tableau.map { it.toList() }, faceDown.copyOf(), pass, moves
            )
        )
        if (history.size > 500) history.removeFirst()
    }

    fun allCards(): List<Card> = stock + waste + foundations.flatten() + tableau.flatten()
}
