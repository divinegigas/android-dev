package com.divinegigas.hellfire.game

/**
 * Depth-first Klondike solver used to verify that a deal can be won under the
 * selected rules before it is handed to the player. It works on compact int
 * arrays (card id = suit * 13 + rank - 1) and gives up after [nodeLimit] states.
 *
 * It is deliberately conservative: it only plays moves that are almost always
 * reasonable, so "solved" means a real winning line exists.
 */
class Solver(
    private val drawCount: Int,
    private val maxPasses: Int,      // 0 = unlimited
    private val nodeLimit: Int,
    private val cancelled: () -> Boolean = { false }
) {
    private class St(
        val tab: Array<IntArray>, val down: IntArray,
        val stock: IntArray, val waste: IntArray,   // top = last element
        val found: IntArray, val pass: Int
    )

    enum class Outcome { SOLVED, UNSOLVABLE, GAVE_UP }

    /** One solver move. kind: 0 tab->found(a), 1 waste->found, 2 tab(a)[b..]->tab(c), 3 waste->tab(a), 4 draw, 5 recycle. */
    data class Step(val kind: Int, val a: Int = 0, val b: Int = 0, val c: Int = 0)

    /** The winning line found by the last successful [solve] (forced moves included). */
    val solution = ArrayList<Step>()

    private var nodes = 0
    private val seen = HashSet<String>()
    private var aborted = false

    val nodesUsed: Int get() = nodes

    fun solve(order: List<Card>): Outcome {
        val tab = Array(7) { IntArray(0) }
        val cols = Array(7) { ArrayList<Int>() }
        var k = 0
        for (row in 0 until 7) for (col in row until 7) cols[col].add(order[k++].id)
        for (c in 0 until 7) tab[c] = cols[c].toIntArray()
        val stock = IntArray(52 - k) { order[51 - it].id }
        val start = St(tab, IntArray(7) { it }, stock, IntArray(0), IntArray(4), 1)
        nodes = 0; seen.clear(); aborted = false; solution.clear()
        val ok = dfs(start)
        if (ok) solution.reverse()
        return when {
            ok -> Outcome.SOLVED
            aborted -> Outcome.GAVE_UP
            else -> Outcome.UNSOLVABLE
        }
    }

    private fun suit(c: Int) = c / 13
    private fun rank(c: Int) = c % 13 + 1
    private fun red(c: Int) = suit(c) == 1 || suit(c) == 2
    private fun fits(card: Int, onto: Int) = red(card) != red(onto) && rank(onto) == rank(card) + 1

    private fun dfs(s0: St): Boolean {
        if (aborted) return false
        if (++nodes > nodeLimit || (nodes and 1023 == 0 && cancelled())) { aborted = true; return false }
        val forced = ArrayList<Step>()
        val s = applySafe(s0, forced)
        if (won(s)) { pushForced(forced); return true }
        if (!seen.add(key(s))) return false
        for ((n, step) in successors(s)) {
            if (dfs(n)) { solution.add(step); pushForced(forced); return true }
            if (aborted) return false
        }
        return false
    }

    private fun pushForced(forced: List<Step>) { for (i in forced.indices.reversed()) solution.add(forced[i]) }

    private fun won(s: St): Boolean {
        if (s.found.all { it == 13 }) return true
        // Everything face up and no stock/waste left: always finishable.
        return s.stock.isEmpty() && s.waste.isEmpty() && s.down.all { it == 0 }
    }

    /** Moves to the foundation that can never hurt are applied without branching. */
    private fun applySafe(start: St, forced: MutableList<Step>): St {
        var s = start
        var changed = true
        while (changed) {
            changed = false
            for (c in 0 until 7) {
                val col = s.tab[c]
                if (col.isEmpty()) continue
                val card = col.last()
                if (isSafe(s, card)) { s = tabToFound(s, c); forced.add(Step(0, c)); changed = true }
            }
            if (s.waste.isNotEmpty() && isSafe(s, s.waste.last())) { s = wasteToFound(s); forced.add(Step(1)); changed = true }
        }
        return s
    }

    private fun isSafe(s: St, card: Int): Boolean {
        val r = rank(card)
        if (s.found[suit(card)] != r - 1) return false
        if (r <= 2) return true
        val opp = if (red(card)) intArrayOf(0, 3) else intArrayOf(1, 2)
        return s.found[opp[0]] >= r - 1 && s.found[opp[1]] >= r - 1
    }

    private fun canFound(s: St, card: Int) = s.found[suit(card)] == rank(card) - 1

    private fun successors(s: St): List<Pair<St, Step>> {
        val out = ArrayList<Pair<St, Step>>()
        // 1. Non-safe foundation moves.
        for (c in 0 until 7) {
            val col = s.tab[c]
            if (col.isNotEmpty() && canFound(s, col.last())) out.add(tabToFound(s, c) to Step(0, c))
        }
        if (s.waste.isNotEmpty() && canFound(s, s.waste.last())) out.add(wasteToFound(s) to Step(1))

        // 2. Tableau to tableau moves.
        for (c in 0 until 7) {
            val col = s.tab[c]
            if (col.isEmpty()) continue
            val first = s.down[c]
            for (t in 0 until 7) {
                if (t == c) continue
                val dst = s.tab[t]
                // whole face-up run
                val head = col[first]
                if (dst.isEmpty()) {
                    if (rank(head) == 13 && first > 0) out.add(tabToTab(s, c, first, t) to Step(2, c, first, t))
                } else if (fits(head, dst.last())) {
                    out.add(tabToTab(s, c, first, t) to Step(2, c, first, t))
                }
                // partial run: only to free a card that can then go to its foundation
                if (dst.isNotEmpty()) {
                    for (i in first + 1 until col.size) {
                        if (fits(col[i], dst.last()) && canFound(s, col[i - 1])) out.add(tabToTab(s, c, i, t) to Step(2, c, i, t))
                    }
                }
            }
        }

        // 3. Waste to tableau.
        if (s.waste.isNotEmpty()) {
            val w = s.waste.last()
            var emptyDone = false
            for (t in 0 until 7) {
                val dst = s.tab[t]
                if (dst.isEmpty()) {
                    if (rank(w) == 13 && !emptyDone) { out.add(wasteToTab(s, t) to Step(3, t)); emptyDone = true }
                } else if (fits(w, dst.last())) out.add(wasteToTab(s, t) to Step(3, t))
            }
        }

        // 4. Turn the stock.
        if (s.stock.isNotEmpty()) out.add(draw(s) to Step(4))
        else if (s.waste.isNotEmpty() && (maxPasses == 0 || s.pass < maxPasses)) out.add(recycle(s) to Step(5))
        return out
    }

    private fun tabToFound(s: St, c: Int): St {
        val col = s.tab[c]
        val card = col.last()
        val tab = s.tab.copyOf()
        tab[c] = col.copyOf(col.size - 1)
        val down = s.down.copyOf()
        if (down[c] > 0 && down[c] >= tab[c].size) down[c] = tab[c].size - 1
        val found = s.found.copyOf(); found[suit(card)]++
        return St(tab, down, s.stock, s.waste, found, s.pass)
    }

    private fun wasteToFound(s: St): St {
        val card = s.waste.last()
        val found = s.found.copyOf(); found[suit(card)]++
        return St(s.tab, s.down, s.stock, s.waste.copyOf(s.waste.size - 1), found, s.pass)
    }

    private fun tabToTab(s: St, c: Int, i: Int, t: Int): St {
        val src = s.tab[c]
        val tab = s.tab.copyOf()
        tab[c] = src.copyOf(i)
        tab[t] = s.tab[t] + src.copyOfRange(i, src.size)
        val down = s.down.copyOf()
        if (down[c] > 0 && down[c] >= tab[c].size) down[c] = tab[c].size - 1
        return St(tab, down, s.stock, s.waste, s.found, s.pass)
    }

    private fun wasteToTab(s: St, t: Int): St {
        val tab = s.tab.copyOf()
        tab[t] = s.tab[t] + s.waste.last()
        return St(tab, s.down, s.stock, s.waste.copyOf(s.waste.size - 1), s.found, s.pass)
    }

    private fun draw(s: St): St {
        val n = minOf(drawCount, s.stock.size)
        val stock = s.stock.copyOf(s.stock.size - n)
        val waste = s.waste.copyOf(s.waste.size + n)
        for (j in 0 until n) waste[s.waste.size + j] = s.stock[s.stock.size - 1 - j]
        return St(s.tab, s.down, stock, waste, s.found, s.pass)
    }

    private fun recycle(s: St): St {
        val stock = s.waste.reversedArray()
        return St(s.tab, s.down, stock, IntArray(0), s.found, s.pass + 1)
    }

    private fun key(s: St): String {
        val cols = Array(7) { c ->
            val sb = StringBuilder(s.tab[c].size + 2)
            sb.append(('a' + s.down[c]))
            for (x in s.tab[c]) sb.append((48 + x).toChar())
            sb.toString()
        }
        cols.sort() // column order doesn't matter
        val sb = StringBuilder(80)
        for (f in s.found) sb.append(('A' + f))
        for (col in cols) sb.append(col).append('|')
        for (x in s.stock) sb.append((48 + x).toChar())
        sb.append('/')
        for (x in s.waste) sb.append((48 + x).toChar())
        if (maxPasses != 0) sb.append('#').append(s.pass)
        return sb.toString()
    }
}
