package com.divinegigas.hellfire.ui

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PointF
import android.graphics.PorterDuff
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import android.view.WindowInsets
import com.divinegigas.hellfire.game.Card
import com.divinegigas.hellfire.game.Dealer
import com.divinegigas.hellfire.game.Difficulty
import com.divinegigas.hellfire.game.DrawResult
import com.divinegigas.hellfire.game.Klondike
import com.divinegigas.hellfire.game.MoveResult
import com.divinegigas.hellfire.game.PileRef
import com.divinegigas.hellfire.game.PileType
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.random.Random

@SuppressLint("ViewConstructor")
class GameView(context: Context) : View(context) {

    private enum class Screen { TITLE, DEALING, PLAYING }

    private val prefs = Prefs(context)
    val synth = Synth().apply { enabled = prefs.sound }

    // ------------------------------------------------------------------ state
    private var screen = Screen.TITLE
    private var difficulty = Difficulty.values()[prefs.difficulty]
    private var backIndex = prefs.cardBack
    private var game: Klondike? = null
    private var gameDifficulty = difficulty
    private var gameVerified = true
    private var elapsed = 0f
    private var timerRunning = false
    private val style = StyleMeter()
    private var autoCompleting = false
    private var autoTimer = 0f
    private var stuck = false
    private var win: WinShow? = null
    @Volatile private var dealCancelled = false
    private var dealGen = 0
    private var dealingSince = 0f
    private var pendingDeal: Dealer.Deal? = null

    // ------------------------------------------------------------------ layout
    private var W = 1f
    private var H = 1f
    private var u = 1f
    private var safeTop = 0f
    private var safeBottom = 0f
    private var cw = 1f
    private var ch = 1f
    private var gap = 1f
    private val colX = FloatArray(7)
    private var hudTop = 0f
    private var topY = 0f
    private var tabY = 0f
    private var bottomLimit = 0f
    private val downStep = FloatArray(7)
    private val upStep = FloatArray(7)
    private var art: CardArt? = null
    private var background: Bitmap? = null

    // ------------------------------------------------------------------ animation
    private var now = 0f
    private var lastNanos = 0L
    private var running = false
    private val pos = HashMap<Card, PointF>()
    private val faceUpLast = BooleanArray(52)
    private val flipStart = FloatArray(52) { -10f }
    private val flipToUp = BooleanArray(52)
    private var dealStart = -10f
    private val dealSeq = IntArray(52) { -1 }
    private var dealTicks = 0
    private var dealEnd = 0f
    private val wiggle = HashMap<Card, Float>()
    private val fx = Fx { u }
    private val embers = Embers(46)

    // ------------------------------------------------------------------ input
    private var dragFrom: PileRef? = null
    private var dragIndex = 0
    private var dragCards: List<Card> = emptyList()
    private var dragging = false
    private var downX = 0f
    private var downY = 0f
    private var touchX = 0f
    private var touchY = 0f
    private var grabDX = 0f
    private var grabDY = 0f
    private var stockDown = false

    private class Button(val id: String, val rect: RectF, val action: () -> Unit)
    private val buttons = ArrayList<Button>()
    private var pressedId: String? = null

    // ------------------------------------------------------------------ paints
    private val bmpPaint = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val text = Paint(Paint.ANTI_ALIAS_FLAG)
    private val glow = Paint(Paint.ANTI_ALIAS_FLAG)
    private val tmpRect = RectF()
    private val tmpPath = Path()

    init {
        isFocusable = true
    }

    // ================================================================== lifecycle

    fun resume() {
        running = true
        lastNanos = 0L
        synth.start()
        postInvalidateOnAnimation()
    }

    fun pause() {
        running = false
        synth.stop()
    }

    /** Back press: returns true if handled. */
    fun onBack(): Boolean {
        if (screen == Screen.PLAYING) {
            if (win != null) finishWinShow()
            screen = Screen.TITLE
            return true
        }
        if (screen == Screen.DEALING) {
            dealCancelled = true
            screen = Screen.TITLE
            return true
        }
        return false
    }

    override fun onApplyWindowInsets(insets: WindowInsets): WindowInsets {
        var top = 0; var bottom = 0
        if (Build.VERSION.SDK_INT >= 28) {
            insets.displayCutout?.let { top = it.safeInsetTop; bottom = it.safeInsetBottom }
        }
        if (Build.VERSION.SDK_INT >= 30) {
            val sys = insets.getInsetsIgnoringVisibility(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
            top = max(top, sys.top); bottom = max(bottom, sys.bottom)
        } else {
            @Suppress("DEPRECATION")
            run { top = max(top, insets.systemWindowInsetTop); bottom = max(bottom, insets.systemWindowInsetBottom) }
        }
        if (top.toFloat() != safeTop || bottom.toFloat() != safeBottom) {
            safeTop = top.toFloat(); safeBottom = bottom.toFloat()
            if (width > 0) relayout(width, height)
        }
        return super.onApplyWindowInsets(insets)
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        relayout(w, h)
    }

    private fun relayout(w: Int, h: Int) {
        W = w.toFloat(); H = h.toFloat()
        u = min(W / 360f, (H - safeTop - safeBottom) / 740f)
        gap = W * 0.014f
        cw = (W - gap * 8) / 7f
        ch = cw * 1.42f
        for (i in 0 until 7) colX[i] = gap + i * (cw + gap)
        hudTop = safeTop + 6 * u
        topY = hudTop + 52 * u
        tabY = topY + ch + 20 * u
        bottomLimit = H - safeBottom - 10 * u
        art?.recycle()
        art = CardArt(cw.toInt().coerceAtLeast(8), ch.toInt().coerceAtLeast(12))
        buildBackground()
        win?.resize()
        snapAllCards()
    }

    private fun buildBackground() {
        background?.recycle()
        val bmp = Bitmap.createBitmap(W.toInt().coerceAtLeast(1), H.toInt().coerceAtLeast(1), Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        p.shader = RadialGradient(W / 2, H * 0.3f, H * 0.85f, intArrayOf(0xFF3E0812.toInt(), 0xFF1A0408.toInt(), Pal.NIGHT), floatArrayOf(0f, 0.5f, 1f), Shader.TileMode.CLAMP)
        c.drawRect(0f, 0f, W, H, p)
        p.shader = null
        // faint sigil
        p.style = Paint.Style.STROKE
        p.color = 0x14FF3040
        p.strokeWidth = 2.5f * u
        val cx = W / 2; val cy = H * 0.58f; val r = W * 0.42f
        c.drawCircle(cx, cy, r, p)
        c.drawCircle(cx, cy, r * 0.9f, p)
        val star = Path()
        for (k in 0 until 5) {
            val a = -PI / 2 + k * 4 * PI / 5
            val x = cx + (r * 0.9f * cos(a)).toFloat(); val y = cy + (r * 0.9f * sin(a)).toFloat()
            if (k == 0) star.moveTo(x, y) else star.lineTo(x, y)
        }
        star.close(); c.drawPath(star, p)
        // diagonal slashes
        p.color = 0x0AFFFFFF; p.strokeWidth = 18 * u
        c.drawLine(-W * 0.2f, H * 0.35f, W * 1.2f, H * 0.12f, p)
        c.drawLine(-W * 0.2f, H * 0.95f, W * 1.2f, H * 0.62f, p)
        // vignette
        p.style = Paint.Style.FILL
        p.shader = RadialGradient(W / 2, H / 2, max(W, H) * 0.75f, intArrayOf(0x00000000, 0x00000000, 0xC0000000.toInt()), floatArrayOf(0f, 0.6f, 1f), Shader.TileMode.CLAMP)
        c.drawRect(0f, 0f, W, H, p)
        background = bmp
    }

    // ================================================================== game flow

    private fun startDealing() {
        if (game != null && win == null && !(game!!.isWon) && game!!.moves > 0) prefs.recordLoss(gameDifficulty)
        screen = Screen.DEALING
        dealingSince = now
        dealCancelled = false
        pendingDeal = null
        val d = difficulty
        val gen = ++dealGen
        synth.play("rank", 0.8f)
        // Big stack: the solver is recursive.
        Thread(null, {
            val deal = Dealer.deal(d, cancelled = { dealCancelled || gen != dealGen })
            post { if (gen == dealGen && screen == Screen.DEALING) pendingDeal = deal }
        }, "dealer", 64L shl 20).start()
    }

    private fun beginGame(deal: Dealer.Deal) {
        val g = Klondike(difficulty.rules)
        g.deal(deal.order)
        game = g
        gameDifficulty = difficulty
        gameVerified = deal.verified
        prefs.recordPlayed(difficulty)
        elapsed = 0f; timerRunning = false
        style.reset()
        autoCompleting = false
        stuck = false
        win = null
        embers.intensity = 1f
        screen = Screen.PLAYING
        // deal animation: tableau cards fly from the stock one by one
        dealStart = now + 0.15f
        java.util.Arrays.fill(dealSeq, -1)
        var k = 0
        for (row in 0 until 7) for (col in row until 7) dealSeq[g.tableau[col][row].id] = k++
        dealEnd = dealStart + k * 0.045f + 0.35f
        dealTicks = 0
        for (col in 0 until 7) {
            val top = g.tableau[col].last()
            flipStart[top.id] = dealStart + dealSeq[top.id] * 0.045f + 0.2f
            flipToUp[top.id] = true
        }
        pos.clear()
        val sp = stockPos()
        for (card in g.allCards()) pos[card] = PointF(sp.x, sp.y)
        syncFaceUp(false)
        if (difficulty.verified && !deal.verified) {
            fx.popup("UNVERIFIED DEAL", W / 2, H * 0.5f, 0xFFFFB040.toInt(), 22 * u, 2.2f, "the solver ran out of time")
        }
    }

    private val busy: Boolean get() = now < dealEnd || autoCompleting || win != null

    private fun afterMove(from: PileRef, to: PileRef, r: MoveResult) {
        val g = game ?: return
        if (!timerRunning) timerRunning = true
        var base = when {
            r.toFoundation -> 34f
            from.type == PileType.FOUNDATION -> 0f
            else -> 12f
        }
        if (r.revealedCard) base += 24f
        val rankUp = if (base > 0) style.add(base) else { style.penalty(30f); null }
        val combo = style.combo
        if (r.toFoundation) {
            val f = foundationPos(to.index)
            fx.burst(f.x + cw / 2, f.y + ch / 2, 26, intArrayOf(Pal.GOLD, Pal.GOLD_LIGHT, 0xFFFF7A1A.toInt()), 260f, 1.8f)
            synth.play("found${min(combo - 1, 15)}", 0.9f)
        } else {
            synth.play("place", 0.8f)
        }
        if (r.revealedCard) {
            val col = from.index
            val idx = g.tableau[col].size - 1
            if (idx >= 0) {
                val p = tableauPos(col, idx)
                fx.burst(p.x + cw / 2, p.y + ch / 2, 16, intArrayOf(Pal.CRIMSON, 0xFFFF4A4A.toInt(), 0xFFFFFFFF.toInt()), 200f, 1.5f)
            }
            synth.play("flip", 0.7f)
        }
        if (combo >= 3 && combo % 3 == 0) {
            fx.popup("x$combo COMBO", W * 0.5f, tabY + ch * 0.4f, 0xFFFFD84A.toInt(), 22 * u, 0.9f)
        }
        if (rankUp != null) {
            fx.popup(StyleMeter.LETTERS[rankUp], W * 0.5f, H * 0.42f, StyleMeter.COLORS[rankUp], 72 * u, 1.2f, StyleMeter.NAMES[rankUp])
            fx.shake = max(fx.shake, 4f + rankUp * 2f)
            synth.play("rank", 0.9f)
            haptic(HapticFeedbackConstants.LONG_PRESS)
        } else haptic(HapticFeedbackConstants.VIRTUAL_KEY)

        if (g.isWon) { startWin(); return }
        if (!autoCompleting && g.canAutoComplete()) {
            autoCompleting = true
            autoTimer = 0.35f
            fx.popup("CURTAIN CALL!", W / 2, H * 0.45f, 0xFFFF5A3A.toInt(), 40 * u, 1.4f)
            synth.play("rank", 1f)
        }
        stuck = !hasAnyMove(g)
    }

    private fun hasAnyMove(g: Klondike): Boolean {
        if (g.stock.isNotEmpty() || g.canRecycle()) return true
        if (g.waste.isNotEmpty() && g.bestTarget(PileRef.WASTE, g.waste.size - 1) != null) return true
        for (c in 0 until 7) {
            val col = g.tableau[c]
            for (i in g.faceDown[c] until col.size) {
                val t = g.bestTarget(PileRef.tableau(c), i) ?: continue
                // shuffling a whole column between columns isn't real progress
                if (t.type == PileType.FOUNDATION || i > 0) return true
            }
        }
        return false
    }

    private fun tapStock() {
        val g = game ?: return
        when (g.drawFromStock()) {
            DrawResult.DREW -> { synth.play("flip", 0.8f); if (!timerRunning) timerRunning = true }
            DrawResult.RECYCLED -> {
                synth.play("rank", 0.5f)
                val sp = stockPos()
                fx.burst(sp.x + cw / 2, sp.y + ch / 2, 14, intArrayOf(Pal.CRIMSON, Pal.GOLD), 160f, 1.4f, 0f)
            }
            DrawResult.NOTHING -> { synth.play("bad", 0.6f); return }
        }
        haptic(HapticFeedbackConstants.VIRTUAL_KEY)
        stuck = !hasAnyMove(g)
    }

    private fun undo() {
        val g = game ?: return
        if (busy) return
        if (g.undo()) {
            style.penalty(60f)
            synth.play("flip", 0.6f)
            fx.popup("LAME", W * 0.3f, hudTop + 80 * u, 0xFF8A8A96.toInt(), 22 * u, 0.7f)
            stuck = false
        } else synth.play("bad", 0.5f)
    }

    private fun haptic(type: Int) {
        performHapticFeedback(type)
    }

    // ================================================================== positions

    private fun stockPos() = PointF(colX[0], topY)
    private fun foundationPos(i: Int) = PointF(colX[3 + i], topY)

    private fun computeSteps() {
        val g = game ?: return
        for (c in 0 until 7) {
            val down = g.faceDown[c]
            val up = max(0, g.tableau[c].size - down - 1)
            var ds = ch * 0.13f
            var us = ch * 0.28f
            val need = down * ds + up * us
            val avail = bottomLimit - tabY - ch
            if (need > avail && need > 0) {
                val k = avail / need
                ds *= k; us *= k
            }
            downStep[c] = ds; upStep[c] = us
        }
    }

    private fun tableauPos(col: Int, idx: Int): PointF {
        val g = game!!
        val down = g.faceDown[col]
        val y = if (idx < down) tabY + idx * downStep[col]
        else tabY + down * downStep[col] + (idx - down) * upStep[col]
        return PointF(colX[col], y)
    }

    private fun targetFor(ref: PileRef, idx: Int): PointF {
        val g = game!!
        return when (ref.type) {
            PileType.STOCK -> {
                val depth = min(idx / 8, 2)
                PointF(colX[0] - depth * u, topY - depth * u)
            }
            PileType.WASTE -> {
                val n = g.waste.size
                val fan = min(n, if (g.rules.drawCount == 3) 3 else 2)
                val k = idx - (n - fan)
                PointF(colX[1] + max(0, k) * cw * 0.3f, topY)
            }
            PileType.FOUNDATION -> foundationPos(ref.index)
            PileType.TABLEAU -> tableauPos(ref.index, idx)
        }
    }

    private fun snapAllCards() {
        val g = game ?: return
        computeSteps()
        forEachCard(g) { ref, idx, card -> pos[card] = targetFor(ref, idx) }
    }

    private inline fun forEachCard(g: Klondike, f: (PileRef, Int, Card) -> Unit) {
        for (i in g.stock.indices) f(PileRef.STOCK, i, g.stock[i])
        for (i in g.waste.indices) f(PileRef.WASTE, i, g.waste[i])
        for (s in 0 until 4) { val p = g.foundations[s]; for (i in p.indices) f(PileRef.foundation(s), i, p[i]) }
        for (c in 0 until 7) { val p = g.tableau[c]; for (i in p.indices) f(PileRef.tableau(c), i, p[i]) }
    }

    private fun syncFaceUp(animate: Boolean) {
        val g = game ?: return
        forEachCard(g) { ref, idx, card ->
            val up = g.isFaceUp(ref, idx)
            if (up != faceUpLast[card.id]) {
                if (animate) { flipStart[card.id] = now; flipToUp[card.id] = up }
                faceUpLast[card.id] = up
            }
        }
    }

    // ================================================================== frame loop

    override fun onDraw(canvas: Canvas) {
        val t = System.nanoTime()
        val dt = if (lastNanos == 0L) 0.016f else ((t - lastNanos) / 1e9f).coerceIn(0f, 0.05f)
        lastNanos = t
        now += dt
        update(dt)

        buttons.clear()
        background?.let { canvas.drawBitmap(it, 0f, 0f, null) }
        embers.draw(canvas, W, H, u)

        when (screen) {
            Screen.TITLE -> drawTitle(canvas)
            Screen.DEALING -> drawDealing(canvas)
            Screen.PLAYING -> drawGame(canvas)
        }

        if (fx.flash > 0f) {
            fill.color = withAlpha(fx.flashColor, fx.flash.coerceAtMost(1f))
            canvas.drawRect(0f, 0f, W, H, fill)
        }
        if (running) postInvalidateOnAnimation()
    }

    private fun update(dt: Float) {
        fx.update(dt)
        embers.update(dt)
        style.update(if (screen == Screen.PLAYING && win == null) dt else 0f)
        if (screen == Screen.DEALING) {
            val d = pendingDeal
            if (d != null && now - dealingSince > 0.9f) { pendingDeal = null; beginGame(d) }
        }
        if (screen != Screen.PLAYING) return
        val g = game ?: return
        if (timerRunning && win == null) elapsed += dt

        if (autoCompleting) {
            autoTimer -= dt
            if (autoTimer <= 0f) {
                autoTimer = 0.075f
                val m = g.nextFoundationMove()
                if (m == null) autoCompleting = false
                else {
                    val (src, idx) = m
                    val to = PileRef.foundation(g.pile(src)[idx].suit)
                    val r = g.move(src, idx, to)
                    if (r != null) {
                        autoCompleting = !g.isWon
                        afterMove(src, to, r)
                    } else autoCompleting = false
                }
            }
        }

        // deal sounds
        if (now >= dealStart && now < dealEnd) {
            val k = ((now - dealStart) / 0.045f).toInt()
            while (dealTicks <= k && dealTicks < 28) { if (dealTicks % 2 == 0) synth.play("deal", 0.6f); dealTicks++ }
        }

        syncFaceUp(now >= dealEnd)
        computeSteps()
        val k = 1f - exp(-dt * 18f)
        val sp = stockPos()
        val dragSet = if (dragging) dragCards.toHashSet() else emptySet()
        forEachCard(g) { ref, idx, card ->
            var tx: Float; var ty: Float
            if (card in dragSet) {
                val off = dragCards.indexOf(card)
                tx = touchX - grabDX
                ty = touchY - grabDY + off * ch * 0.28f
            } else if (now < dealStart + max(0, dealSeq[card.id]) * 0.045f && dealSeq[card.id] >= 0) {
                tx = sp.x; ty = sp.y
            } else {
                val tp = targetFor(ref, idx); tx = tp.x; ty = tp.y
            }
            val w = wiggle[card]
            if (w != null) tx += sin((now - w) * 40f) * 6f * u * max(0f, 1f - (now - w) / 0.35f)
            val p = pos.getOrPut(card) { PointF(tx, ty) }
            if (card in dragSet) { p.x = tx; p.y = ty }
            else { p.x += (tx - p.x) * k; p.y += (ty - p.y) * k }
        }
        wiggle.entries.removeAll { now - it.value > 0.4f }
        win?.update(dt)
    }

    // ================================================================== drawing: game

    private fun drawGame(c: Canvas) {
        val g = game ?: return
        val a = art ?: return
        c.save()
        if (fx.shake > 0.05f) c.translate((Random.nextFloat() - 0.5f) * fx.shake * 2 * u, (Random.nextFloat() - 0.5f) * fx.shake * 2 * u)

        drawSlots(c, g)

        val dragSet = if (dragging) dragCards.toHashSet() else emptySet()
        val flying = ArrayList<Card>()
        val winHidden = win?.hidden
        forEachCard(g) { ref, idx, card ->
            if (card in dragSet) return@forEachCard
            if (winHidden != null && card in winHidden) return@forEachCard
            if (ref.type == PileType.STOCK && idx < g.stock.size - 3) return@forEachCard
            if (ref.type == PileType.FOUNDATION && idx < g.foundations[ref.index].size - 2 && win == null) return@forEachCard
            val p = pos[card] ?: return@forEachCard
            val tp = targetFor(ref, idx)
            if (abs(p.x - tp.x) + abs(p.y - tp.y) > ch * 0.3f) { flying.add(card); return@forEachCard }
            drawCard(c, a, card, p.x, p.y)
        }
        for (card in flying) { val p = pos[card]!!; drawCard(c, a, card, p.x, p.y, lifted = true) }
        for (card in dragCards.takeIf { dragging } ?: emptyList()) {
            val p = pos[card] ?: continue
            drawCard(c, a, card, p.x, p.y, lifted = true)
        }
        win?.drawBehindHud(c)
        fx.drawParticles(c)
        c.restore()

        drawHud(c, g)
        fx.drawPopups(c)
        if (stuck && win == null) drawStuck(c)
        win?.drawOverlay(c)
    }

    private fun drawSlots(c: Canvas, g: Klondike) {
        val r = art!!.radius
        stroke.strokeWidth = 1.5f * u
        fun slot(x: Float, y: Float, color: Int) {
            tmpRect.set(x, y, x + cw, y + ch)
            fill.color = 0x40000000; c.drawRoundRect(tmpRect, r, r, fill)
            stroke.color = color; c.drawRoundRect(tmpRect, r, r, stroke)
        }
        // stock
        slot(colX[0], topY, 0x60E8B850)
        if (g.stock.isEmpty()) {
            val cx = colX[0] + cw / 2; val cy = topY + ch / 2
            stroke.strokeWidth = 3 * u
            if (g.canRecycle()) {
                stroke.color = Pal.GOLD
                tmpRect.set(cx - cw * 0.25f, cy - cw * 0.25f, cx + cw * 0.25f, cy + cw * 0.25f)
                c.drawArc(tmpRect, -60f, 300f, false, stroke)
                fill.color = Pal.GOLD
                tmpPath.reset()
                val ax = cx + cw * 0.25f * cos(-PI / 3).toFloat(); val ay = cy + cw * 0.25f * sin(-PI / 3).toFloat()
                tmpPath.moveTo(ax + 6 * u, ay - 2 * u); tmpPath.lineTo(ax - 2 * u, ay - 7 * u); tmpPath.lineTo(ax - 3 * u, ay + 4 * u); tmpPath.close()
                c.drawPath(tmpPath, fill)
            } else {
                stroke.color = 0x80C8102E.toInt()
                c.drawLine(cx - cw * 0.2f, cy - cw * 0.2f, cx + cw * 0.2f, cy + cw * 0.2f, stroke)
                c.drawLine(cx + cw * 0.2f, cy - cw * 0.2f, cx - cw * 0.2f, cy + cw * 0.2f, stroke)
            }
            stroke.strokeWidth = 1.5f * u
        }
        // passes label under the stock
        text.typeface = Fonts.ui; text.textSize = 10 * u; text.textAlign = Paint.Align.CENTER; text.shader = null
        text.color = 0xB0E8B850.toInt()
        val label = if (g.rules.maxPasses == 0) "∞ PASSES" else "PASS ${g.pass}/${g.rules.maxPasses}"
        c.drawText(label, colX[0] + cw / 2, topY + ch + 13 * u, text)
        text.color = 0x90FFFFFF.toInt()
        c.drawText("DRAW ${g.rules.drawCount}", colX[1] + cw / 2, topY + ch + 13 * u, text)
        // foundations
        for (i in 0 until 4) {
            val p = foundationPos(i)
            slot(p.x, p.y, 0x60E8B850)
            fill.color = 0x30E8B850
            Suits.draw(c, i, p.x + cw / 2, p.y + ch / 2, cw * 0.55f, fill)
        }
        // tableau
        for (col in 0 until 7) {
            if (g.tableau[col].isEmpty()) {
                slot(colX[col], tabY, 0x40C8102E)
                text.textSize = cw * 0.5f; text.typeface = Fonts.display; text.color = 0x30E8B850
                c.drawText("K", colX[col] + cw / 2, tabY + ch * 0.62f, text)
            }
        }
    }

    private fun drawCard(c: Canvas, a: CardArt, card: Card, x: Float, y: Float, lifted: Boolean = false) {
        val id = card.id
        val up = faceUpLast[id]
        val fs = flipStart[id]
        var showUp = up
        var sx = 1f
        val ft = (now - fs) / 0.22f
        if (now < fs) showUp = !flipToUp[id]
        else if (ft in 0f..1f) {
            sx = abs(cos(ft * PI.toFloat()))
            showUp = if (ft < 0.5f) !flipToUp[id] else flipToUp[id]
            sx = max(sx, 0.04f)
        }
        if (lifted) {
            glow.color = 0x00000000
            glow.setShadowLayer(10 * u, 0f, 4 * u, 0xB0FF2030.toInt())
            tmpRect.set(x + 2, y + 2, x + cw - 2, y + ch - 2)
            glow.color = 0xFF000000.toInt()
            c.drawRoundRect(tmpRect, a.radius, a.radius, glow)
            glow.clearShadowLayer()
        }
        val bmp = if (showUp) a.face(card) else a.back(backIndex)
        if (sx < 0.999f) {
            c.save()
            c.scale(sx, 1.08f - 0.08f * sx, x + cw / 2, y + ch / 2)
            c.drawBitmap(bmp, x, y, bmpPaint)
            c.restore()
        } else c.drawBitmap(bmp, x, y, bmpPaint)
    }

    private fun drawHud(c: Canvas, g: Klondike) {
        val y = hudTop
        button(c, "menu", RectF(8 * u, y + 4 * u, 78 * u, y + 38 * u), "MENU", 14 * u) {
            if (win != null) finishWinShow()
            autoCompleting = false
            screen = Screen.TITLE
        }
        button(c, "undo", RectF(82 * u, y + 4 * u, 152 * u, y + 38 * u), "UNDO", 14 * u, enabled = g.canUndo && !busy) { undo() }

        // time + moves
        text.shader = null; text.textAlign = Paint.Align.CENTER; text.typeface = Fonts.ui
        text.textSize = 20 * u; text.color = 0xFFFFFFFF.toInt()
        val cx = 196 * u
        c.drawText(fmtTime(elapsed), cx, y + 21 * u, text)
        text.textSize = 11 * u; text.color = 0xB0E8B850.toInt()
        c.drawText("${g.moves} MOVES", cx, y + 36 * u, text)

        // style rank badge
        val rank = style.rank
        val rx = W - 8 * u
        val pulse = 1f + 0.06f * sin(now * (4f + rank * 2f)) * (rank / 6f + 0.2f)
        text.textAlign = Paint.Align.RIGHT
        text.typeface = Fonts.display
        val letterSize = (30 + rank * 2) * u * pulse
        text.textSize = letterSize
        val lw = text.measureText(StyleMeter.LETTERS[rank])
        text.style = Paint.Style.STROKE; text.strokeWidth = 4 * u; text.color = 0xFF200006.toInt()
        c.drawText(StyleMeter.LETTERS[rank], rx, y + 32 * u, text)
        text.style = Paint.Style.FILL
        text.setShadowLayer(8 * u, 0f, 0f, StyleMeter.COLORS[rank])
        text.color = StyleMeter.COLORS[rank]
        c.drawText(StyleMeter.LETTERS[rank], rx, y + 32 * u, text)
        text.clearShadowLayer()
        // meter bar
        val barR = rx - lw - 6 * u
        val barL = barR - 78 * u
        tmpRect.set(barL, y + 26 * u, barR, y + 32 * u)
        fill.color = 0x60000000; c.drawRect(tmpRect, fill)
        tmpRect.right = barL + (barR - barL) * style.progress
        fill.shader = LinearGradient(barL, 0f, barR, 0f, 0xFFB0001E.toInt(), StyleMeter.COLORS[rank], Shader.TileMode.CLAMP)
        c.drawRect(tmpRect, fill); fill.shader = null
        text.typeface = Fonts.ui; text.textSize = 10 * u; text.color = 0xFFFFFFFF.toInt()
        c.drawText(StyleMeter.NAMES[rank], barR, y + 21 * u, text)
        text.color = 0xB0E8B850.toInt()
        c.drawText("STYLE ${style.total}", barR, y + 44 * u, text)
    }

    private fun drawStuck(c: Canvas) {
        val top = H * 0.4f
        tmpRect.set(20 * u, top, W - 20 * u, top + 130 * u)
        fill.color = 0xE0100006.toInt(); c.drawRoundRect(tmpRect, 8 * u, 8 * u, fill)
        stroke.color = Pal.CRIMSON; stroke.strokeWidth = 2 * u; c.drawRoundRect(tmpRect, 8 * u, 8 * u, stroke)
        fancyText(c, "NO MOVES LEFT", W / 2, top + 40 * u, 28 * u, Pal.CRIMSON)
        button(c, "stuck_undo", RectF(40 * u, top + 66 * u, W / 2 - 8 * u, top + 110 * u), "UNDO", 16 * u) { undo() }
        button(c, "stuck_new", RectF(W / 2 + 8 * u, top + 66 * u, W - 40 * u, top + 110 * u), "NEW DEAL", 16 * u, hot = true) {
            stuck = false; startDealing()
        }
    }

    // ================================================================== drawing: title & dealing

    private fun drawTitle(c: Canvas) {
        val oy = max(0f, (H - safeTop - safeBottom - 740 * u) / 2f) + safeTop
        fun Y(v: Float) = oy + v * u

        // sound toggle
        button(c, "sound", RectF(W - 92 * u, Y(8f), W - 10 * u, Y(36f)), if (synth.enabled) "SOUND ON" else "SOUND OFF", 11 * u) {
            synth.enabled = !synth.enabled; prefs.sound = synth.enabled
            if (synth.enabled) synth.play("rank")
        }

        // title
        val flicker = 0.85f + 0.15f * sin(now * 7f) * sin(now * 13f)
        text.typeface = Fonts.display; text.textAlign = Paint.Align.CENTER
        text.textSize = 66 * u
        text.style = Paint.Style.STROKE; text.strokeWidth = 6 * u; text.color = 0xFF2A0006.toInt(); text.shader = null
        c.drawText("HELLFIRE", W / 2, Y(96f), text)
        text.style = Paint.Style.FILL
        text.setShadowLayer(18 * u * flicker, 0f, 0f, 0xFFFF2A10.toInt())
        text.shader = fireShader(Y(46f), Y(100f))
        c.drawText("HELLFIRE", W / 2, Y(96f), text)
        text.shader = null; text.clearShadowLayer()
        text.typeface = Fonts.ui; text.textSize = 17 * u; text.letterSpacing = 0.7f
        text.shader = goldShader(Y(110f), Y(126f))
        c.drawText("KLONDIKE", W / 2 + 6 * u, Y(124f), text)
        text.shader = null; text.letterSpacing = 0f
        // slash under title
        fill.color = Pal.CRIMSON
        tmpPath.reset()
        tmpPath.moveTo(W * 0.18f, Y(134f)); tmpPath.lineTo(W * 0.84f, Y(131f)); tmpPath.lineTo(W * 0.82f, Y(135f)); tmpPath.close()
        c.drawPath(tmpPath, fill)

        // difficulty
        label(c, "DIFFICULTY", Y(160f))
        val diffs = Difficulty.values()
        for ((i, d) in diffs.withIndex()) {
            val top = Y(168f + i * 54f)
            val r = RectF(18 * u, top, W - 18 * u, top + 48 * u)
            val sel = d == difficulty
            plate(c, r, sel, pressedId == "diff$i")
            buttons.add(Button("diff$i", r) { difficulty = d; prefs.difficulty = i; synth.play("place") })
            text.textAlign = Paint.Align.LEFT; text.typeface = Fonts.display; text.textSize = 20 * u
            text.color = if (sel) 0xFFFFFFFF.toInt() else 0xFFE8B850.toInt()
            if (sel) text.setShadowLayer(8 * u, 0f, 0f, Pal.CRIMSON)
            c.drawText(d.title, r.left + 26 * u, top + 22 * u, text)
            text.clearShadowLayer()
            text.typeface = Fonts.ui; text.textSize = 11 * u; text.color = if (sel) 0xFFFFD0D0.toInt() else 0x99FFFFFF.toInt()
            c.drawText(d.blurb, r.left + 26 * u, top + 38 * u, text)
            // skulls of difficulty
            text.textAlign = Paint.Align.RIGHT; text.typeface = Fonts.display; text.textSize = 15 * u
            text.color = if (sel) Pal.GOLD else 0x80E8B850.toInt()
            val pips = if (d == Difficulty.CHAOS) "?" else "✦".repeat(i + 1)
            c.drawText(pips, r.right - 22 * u, top + 30 * u, text)
        }

        // card back picker
        label(c, "CARD BACK", Y(456f))
        val a = art
        val pw = 66 * u; val ph = pw * 1.42f
        val px = W / 2 - pw / 2; val py = Y(466f)
        if (a != null) {
            glow.setShadowLayer(16 * u, 0f, 0f, 0xA0FF2030.toInt()); glow.color = 0xFF000000.toInt()
            tmpRect.set(px, py, px + pw, py + ph)
            c.drawRoundRect(tmpRect, a.radius, a.radius, glow); glow.clearShadowLayer()
            c.drawBitmap(a.back(backIndex), null, tmpRect, bmpPaint)
            // side previews
            bmpPaint.alpha = 90
            val sw = pw * 0.7f; val sh = ph * 0.7f
            tmpRect.set(px - sw - 22 * u, py + (ph - sh) / 2, px - 22 * u, py + (ph + sh) / 2)
            c.drawBitmap(a.back((backIndex + CardBacks.names.size - 1) % CardBacks.names.size), null, tmpRect, bmpPaint)
            tmpRect.set(px + pw + 22 * u, py + (ph - sh) / 2, px + pw + 22 * u + sw, py + (ph + sh) / 2)
            c.drawBitmap(a.back((backIndex + 1) % CardBacks.names.size), null, tmpRect, bmpPaint)
            bmpPaint.alpha = 255
        }
        val n = CardBacks.names.size
        button(c, "backL", RectF(14 * u, py + ph / 2 - 22 * u, 58 * u, py + ph / 2 + 22 * u), "◀", 16 * u) {
            backIndex = (backIndex + n - 1) % n; prefs.cardBack = backIndex; synth.play("flip")
        }
        button(c, "backR", RectF(W - 58 * u, py + ph / 2 - 22 * u, W - 14 * u, py + ph / 2 + 22 * u), "▶", 16 * u) {
            backIndex = (backIndex + 1) % n; prefs.cardBack = backIndex; synth.play("flip")
        }
        buttons.add(Button("backTap", RectF(px, py, px + pw, py + ph)) { backIndex = (backIndex + 1) % n; prefs.cardBack = backIndex; synth.play("flip") })
        text.textAlign = Paint.Align.CENTER; text.typeface = Fonts.ui; text.textSize = 13 * u; text.color = Pal.GOLD
        text.letterSpacing = 0.25f
        c.drawText(CardBacks.names[backIndex], W / 2, py + ph + 18 * u, text)
        text.letterSpacing = 0f

        // start / resume
        val g = game
        val canResume = g != null && !g.isWon && win == null
        val by = Y(604f)
        if (canResume) {
            button(c, "resume", RectF(18 * u, by, W / 2 - 6 * u, by + 58 * u), "RESUME", 20 * u) { screen = Screen.PLAYING; lastNanos = 0 }
            button(c, "start", RectF(W / 2 + 6 * u, by, W - 18 * u, by + 58 * u), "NEW DEAL", 20 * u, hot = true) { startDealing() }
        } else {
            button(c, "start", RectF(36 * u, by, W - 36 * u, by + 58 * u), "DEAL ME IN", 26 * u, hot = true) { startDealing() }
        }

        // stats
        val won = prefs.won(difficulty); val played = prefs.played(difficulty)
        val best = prefs.bestSeconds(difficulty)
        val stats = "WINS $won / $played   •   BEST ${if (best > 0) fmtTime(best.toFloat()) else "--:--"}   •   STREAK ${prefs.streak(difficulty)}"
        text.textAlign = Paint.Align.CENTER; text.typeface = Fonts.ui; text.textSize = 12 * u; text.color = 0xB0FFFFFF.toInt()
        c.drawText(stats, W / 2, by + 84 * u, text)
        fx.drawPopups(c)
    }

    private fun drawDealing(c: Canvas) {
        val cx = W / 2; val cy = H * 0.45f
        val t = now - dealingSince
        val r = 80 * u
        stroke.strokeWidth = 3 * u
        for (k in 0 until 3) {
            stroke.color = withAlpha(if (k == 1) Pal.GOLD else Pal.CRIMSON, 0.4f + 0.3f * sin(t * 4 + k))
            c.save(); c.rotate(t * (60f + k * 40f) * (if (k % 2 == 0) 1 else -1), cx, cy)
            val rr = r * (1f - k * 0.22f)
            tmpRect.set(cx - rr, cy - rr, cx + rr, cy + rr)
            c.drawArc(tmpRect, 0f, 250f, false, stroke)
            c.restore()
        }
        // spinning star
        c.save(); c.rotate(t * 90f, cx, cy)
        tmpPath.reset()
        for (k in 0 until 5) {
            val a = -PI / 2 + k * 4 * PI / 5
            val x = cx + (r * 0.55f * cos(a)).toFloat(); val y = cy + (r * 0.55f * sin(a)).toFloat()
            if (k == 0) tmpPath.moveTo(x, y) else tmpPath.lineTo(x, y)
        }
        tmpPath.close()
        stroke.color = Pal.GOLD; c.drawPath(tmpPath, stroke)
        c.restore()
        // fanning card backs
        val a = art
        if (a != null) {
            for (k in 0 until 5) {
                c.save()
                c.rotate((k - 2) * 12f + sin(t * 6 + k) * 6f, cx, cy + r * 2.6f)
                c.drawBitmap(a.back(backIndex), cx - cw / 2, cy + r * 1.4f, bmpPaint)
                c.restore()
            }
        }
        val msg = if (difficulty.verified) "SUMMONING A WINNABLE DEAL" else "SHUFFLING PURE CHAOS"
        fancyText(c, msg, cx, cy - r - 30 * u, 20 * u, Pal.CRIMSON)
        text.typeface = Fonts.ui; text.textSize = 12 * u; text.color = 0x99FFFFFF.toInt(); text.textAlign = Paint.Align.CENTER
        c.drawText(difficulty.title + "  •  " + difficulty.blurb, cx, cy - r - 10 * u, text)
    }

    // ================================================================== UI helpers

    private fun label(c: Canvas, s: String, y: Float) {
        text.textAlign = Paint.Align.LEFT; text.typeface = Fonts.ui; text.textSize = 12 * u
        text.color = 0xB0E8B850.toInt(); text.letterSpacing = 0.3f; text.shader = null
        c.drawText(s, 22 * u, y, text)
        text.letterSpacing = 0f
        stroke.color = 0x50E8B850; stroke.strokeWidth = 1f * u
        c.drawLine(22 * u + text.measureText(s) * 1.3f + 10 * u, y - 4 * u, W - 22 * u, y - 4 * u, stroke)
    }

    private fun slant(r: RectF): Path {
        val s = r.height() * 0.32f
        return Path().apply {
            moveTo(r.left + s, r.top); lineTo(r.right, r.top); lineTo(r.right - s, r.bottom); lineTo(r.left, r.bottom); close()
        }
    }

    private fun plate(c: Canvas, r: RectF, selected: Boolean, pressed: Boolean) {
        val p = slant(r)
        fill.shader = if (selected)
            LinearGradient(r.left, 0f, r.right, 0f, 0xFF8A0016.toInt(), 0xFF2A0006.toInt(), Shader.TileMode.CLAMP)
        else LinearGradient(r.left, 0f, r.right, 0f, 0xE0201418.toInt(), 0xB0100A0C.toInt(), Shader.TileMode.CLAMP)
        if (pressed) { fill.shader = null; fill.color = 0xFF4A0010.toInt() }
        c.drawPath(p, fill); fill.shader = null
        stroke.strokeWidth = (if (selected) 2.2f else 1.2f) * u
        stroke.color = if (selected) Pal.GOLD else 0x80C8102E.toInt()
        c.drawPath(p, stroke)
        if (selected) {
            fill.color = Pal.GOLD
            val s = r.height() * 0.32f
            tmpPath.reset()
            tmpPath.moveTo(r.left + s + 2 * u, r.top + 2 * u); tmpPath.lineTo(r.left + s + 10 * u, r.top + 2 * u)
            tmpPath.lineTo(r.left + 10 * u, r.bottom - 2 * u); tmpPath.lineTo(r.left + 2 * u, r.bottom - 2 * u); tmpPath.close()
            c.drawPath(tmpPath, fill)
        }
    }

    private fun button(
        c: Canvas, id: String, r: RectF, label: String, size: Float,
        enabled: Boolean = true, hot: Boolean = false, action: () -> Unit
    ) {
        val pressed = pressedId == id && enabled
        val p = slant(r)
        if (hot) {
            val pulse = 0.5f + 0.5f * sin(now * 5f)
            glow.setShadowLayer((10 + 8 * pulse) * u, 0f, 0f, 0xFFFF2A10.toInt())
            glow.color = 0xFF000000.toInt()
            c.drawPath(p, glow); glow.clearShadowLayer()
            fill.shader = LinearGradient(0f, r.top, 0f, r.bottom, if (pressed) 0xFF600010.toInt() else 0xFFD01030.toInt(), 0xFF500008.toInt(), Shader.TileMode.CLAMP)
        } else {
            fill.shader = LinearGradient(0f, r.top, 0f, r.bottom, if (pressed) 0xFF500010.toInt() else 0xFF2A1A1E.toInt(), 0xFF0E080A.toInt(), Shader.TileMode.CLAMP)
        }
        c.drawPath(p, fill); fill.shader = null
        stroke.strokeWidth = 1.6f * u
        stroke.color = if (!enabled) 0x40E8B850 else if (hot) Pal.GOLD_LIGHT else 0xC0E8B850.toInt()
        c.drawPath(p, stroke)
        text.textAlign = Paint.Align.CENTER; text.typeface = if (hot) Fonts.display else Fonts.ui
        text.textSize = size; text.shader = null
        text.color = if (!enabled) 0x50FFFFFF else if (hot) 0xFFFFFFFF.toInt() else Pal.GOLD
        if (hot) text.setShadowLayer(4 * u, 0f, 2 * u, 0xFF000000.toInt())
        val fm = text.fontMetrics
        c.drawText(label, r.centerX(), r.centerY() - (fm.ascent + fm.descent) / 2, text)
        text.clearShadowLayer()
        if (enabled) buttons.add(Button(id, r, action))
    }

    private fun fancyText(c: Canvas, s: String, x: Float, y: Float, size: Float, glowColor: Int) {
        text.typeface = Fonts.display; text.textAlign = Paint.Align.CENTER; text.textSize = size
        text.style = Paint.Style.STROKE; text.strokeWidth = size * 0.12f; text.color = 0xFF1A0004.toInt(); text.shader = null
        c.drawText(s, x, y, text)
        text.style = Paint.Style.FILL
        text.setShadowLayer(size * 0.35f, 0f, 0f, glowColor)
        text.shader = goldShader(y - size, y)
        c.drawText(s, x, y, text)
        text.shader = null; text.clearShadowLayer()
    }

    private fun fmtTime(sec: Float): String {
        val s = sec.toInt()
        return "%d:%02d".format(s / 60, s % 60)
    }

    // ================================================================== input

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(e: MotionEvent): Boolean {
        val x = e.x; val y = e.y
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                downX = x; downY = y; touchX = x; touchY = y
                dragging = false; dragFrom = null; stockDown = false
                pressedId = buttons.lastOrNull { it.rect.contains(x, y) }?.id
                if (pressedId == null && screen == Screen.PLAYING && !busy) pickUp(x, y)
            }
            MotionEvent.ACTION_MOVE -> {
                touchX = x; touchY = y
                if (pressedId != null) {
                    val b = buttons.firstOrNull { it.id == pressedId }
                    if (b != null && !b.rect.contains(x, y) && hypot(x - downX, y - downY) > 24 * u) pressedId = null
                }
                if (dragFrom != null && !dragging && hypot(x - downX, y - downY) > 7 * u) {
                    dragging = true
                    synth.play("deal", 0.5f)
                }
            }
            MotionEvent.ACTION_UP -> {
                touchX = x; touchY = y
                val pid = pressedId
                pressedId = null
                if (pid != null) {
                    buttons.firstOrNull { it.id == pid && it.rect.contains(x, y) }?.action?.invoke()
                    return true
                }
                if (screen != Screen.PLAYING || busy) { dragFrom = null; dragging = false; return true }
                if (stockDown && hypot(x - downX, y - downY) < 20 * u) { tapStock(); return true }
                val from = dragFrom
                if (from != null) {
                    if (dragging) drop(from) else tapMove(from)
                }
                dragFrom = null; dragging = false; dragCards = emptyList()
            }
            MotionEvent.ACTION_CANCEL -> {
                pressedId = null; dragFrom = null; dragging = false; dragCards = emptyList()
            }
        }
        return true
    }

    private fun pickUp(x: Float, y: Float) {
        val g = game ?: return
        // stock
        if (x in colX[0]..colX[0] + cw && y in topY..topY + ch) { stockDown = true; return }
        // waste top
        if (g.waste.isNotEmpty()) {
            val i = g.waste.size - 1
            val p = targetFor(PileRef.WASTE, i)
            if (x in p.x..p.x + cw && y in p.y..p.y + ch) { grab(PileRef.WASTE, i, p, x, y); return }
        }
        // foundations
        for (s in 0 until 4) {
            val f = g.foundations[s]
            if (f.isEmpty()) continue
            val p = foundationPos(s)
            if (x in p.x..p.x + cw && y in p.y..p.y + ch) { grab(PileRef.foundation(s), f.size - 1, p, x, y); return }
        }
        // tableau
        for (c in 0 until 7) {
            if (x < colX[c] || x > colX[c] + cw) continue
            val col = g.tableau[c]
            for (i in col.indices.reversed()) {
                val p = tableauPos(c, i)
                if (y in p.y..p.y + ch) {
                    if (i >= g.faceDown[c]) grab(PileRef.tableau(c), i, p, x, y)
                    return
                }
            }
        }
    }

    private fun grab(ref: PileRef, idx: Int, p: PointF, x: Float, y: Float) {
        val g = game ?: return
        dragFrom = ref; dragIndex = idx
        val pile = g.pile(ref)
        dragCards = pile.subList(idx, pile.size).toList()
        grabDX = x - p.x; grabDY = y - p.y
    }

    private fun tapMove(from: PileRef) {
        val g = game ?: return
        val to = g.bestTarget(from, dragIndex)
        if (to == null) { nope(); return }
        val r = g.move(from, dragIndex, to) ?: run { nope(); return }
        afterMove(from, to, r)
    }

    private fun drop(from: PileRef) {
        val g = game ?: return
        val dx = touchX - grabDX; val dy = touchY - grabDY
        val card = RectF(dx, dy, dx + cw, dy + ch)
        var best: PileRef? = null
        var bestArea = 0f
        fun consider(ref: PileRef, zone: RectF) {
            if (!g.canMove(from, dragIndex, ref)) return
            val l = max(card.left, zone.left); val r = min(card.right, zone.right)
            val t = max(card.top, zone.top); val b = min(card.bottom, zone.bottom)
            if (r <= l || b <= t) return
            val area = (r - l) * (b - t)
            if (area > bestArea) { bestArea = area; best = ref }
        }
        for (s in 0 until 4) {
            val p = foundationPos(s)
            consider(PileRef.foundation(s), RectF(p.x - gap, p.y - gap, p.x + cw + gap, p.y + ch + gap))
        }
        for (c in 0 until 7) {
            val n = g.tableau[c].size
            val bottom = if (n == 0) tabY + ch else tableauPos(c, n - 1).y + ch
            consider(PileRef.tableau(c), RectF(colX[c] - gap, tabY - gap * 2, colX[c] + cw + gap, bottom + ch * 0.5f))
        }
        val to = best
        if (to == null) {
            if (hypot(touchX - downX, touchY - downY) > ch * 0.5f) nope(quiet = false) else tapMove(from)
            return
        }
        val r = g.move(from, dragIndex, to) ?: run { nope(); return }
        afterMove(from, to, r)
    }

    private fun nope(quiet: Boolean = false) {
        for (card in dragCards) wiggle[card] = now
        if (!quiet) synth.play("bad", 0.6f)
        style.penalty(8f)
    }

    // ================================================================== winning

    private fun startWin() {
        val g = game ?: return
        timerRunning = false
        autoCompleting = false
        val secs = elapsed.toInt()
        val isBest = prefs.recordWin(gameDifficulty, secs)
        win = WinShow(secs, g.moves, isBest)
        embers.intensity = 5f
        synth.play("win", 1f)
        vibrateWin()
    }

    private fun finishWinShow() {
        win?.dispose()
        win = null
        embers.intensity = 1f
        game = null
    }

    private fun vibrateWin() {
        try {
            @Suppress("DEPRECATION")
            val v = context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator ?: return
            if (!v.hasVibrator()) return
            val timings = longArrayOf(0, 60, 50, 60, 50, 60, 120, 260, 90, 120, 60, 420)
            val amps = intArrayOf(0, 255, 0, 200, 0, 255, 0, 255, 0, 180, 0, 255)
            v.vibrate(VibrationEffect.createWaveform(timings, amps, -1))
        } catch (_: Exception) {
        }
    }

    private fun grade(secs: Int, peak: Int): Int {
        var s = peak
        if (secs < 150) s += 2 else if (secs < 300) s += 1 else if (secs > 720) s -= 1
        if (gameDifficulty == Difficulty.LEGEND || gameDifficulty == Difficulty.INFERNO) s += 1
        return s.coerceIn(0, 6)
    }

    private inner class Bouncer(val card: Card, var x: Float, var y: Float, var vx: Float, var vy: Float)

    /** The victory show: shockwave, slam text, bouncing card cascade with trails, fireworks, results. */
    private inner class WinShow(val secs: Int, val moves: Int, val isBest: Boolean) {
        val start = now
        val hidden = HashSet<Card>()
        private val queue = ArrayDeque<Card>()
        private val bouncers = ArrayList<Bouncer>()
        private var trail: Bitmap? = null
        private var trailCanvas: Canvas? = null
        private var launchTimer = 0.7f
        private var fireworkTimer = 0.25f
        private val fadePaint = Paint().apply { color = Color.argb(14, 0, 0, 0); xfermode = android.graphics.PorterDuffXfermode(PorterDuff.Mode.DST_OUT) }
        val gradeIdx = grade(secs, style.peak)
        val headline = listOf("SINFULLY STYLISH!", "UNSTOPPABLE!", "PURE HELLFIRE!", "ABSOLUTE LEGEND!", "DEVILISHLY SMOOTH!").random()
        val styleTotal = style.total

        init {
            val g = game!!
            for (rank in 13 downTo 1) for (s in 0 until 4) queue.add(g.foundations[s][rank - 1])
            resize()
            fx.flash = 1.1f; fx.flashColor = 0xFFFFF4E0.toInt()
            fx.shake = 22f
            for (k in 0 until 4) {
                val p = foundationPos(k)
                fx.burst(p.x + cw / 2, p.y + ch / 2, 50, intArrayOf(Pal.GOLD, Pal.GOLD_LIGHT, Pal.CRIMSON, 0xFFFFFFFF.toInt()), 520f, 2.4f, 600f, 1.3f)
            }
        }

        /** Trails are painted into a half-resolution buffer so the per-frame fade stays cheap. */
        fun resize() {
            trail?.recycle()
            val b = Bitmap.createBitmap((W / 2).toInt().coerceAtLeast(1), (H / 2).toInt().coerceAtLeast(1), Bitmap.Config.ARGB_8888)
            trail = b
            trailCanvas = Canvas(b).apply { scale(0.5f, 0.5f) }
        }

        fun dispose() { trail?.recycle(); trail = null; trailCanvas = null }

        val t: Float get() = now - start

        fun update(dt: Float) {
            // launch cards
            launchTimer -= dt
            if (launchTimer <= 0f && queue.isNotEmpty()) {
                launchTimer = 0.085f
                val card = queue.removeFirst()
                hidden.add(card)
                val p = foundationPos(card.suit)
                val dir = if (Random.nextBoolean()) 1f else -1f
                bouncers.add(Bouncer(card, p.x, p.y, dir * (110f + Random.nextFloat() * 260f) * u, -(Random.nextFloat() * 520f) * u))
                if (Random.nextInt(3) == 0) synth.play("found${Random.nextInt(16)}", 0.35f)
            }
            // physics
            val floor = H - safeBottom - ch
            val grav = 1500f * u
            val tc = trailCanvas
            val a = art
            if (tc != null) tc.drawPaint(fadePaint)
            val it = bouncers.iterator()
            while (it.hasNext()) {
                val b = it.next()
                val steps = 3
                for (s in 0 until steps) {
                    val h = dt / steps
                    b.vy += grav * h
                    b.x += b.vx * h; b.y += b.vy * h
                    if (b.y > floor) {
                        b.y = floor; b.vy = -abs(b.vy) * 0.78f
                        if (abs(b.vy) < 120f * u) b.vy = -(380f + Random.nextFloat() * 260f) * u
                    }
                    if (tc != null && a != null) tc.drawBitmap(a.face(b.card), b.x, b.y, bmpPaint)
                }
                if (b.x < -cw * 1.2f || b.x > W + cw * 0.2f) it.remove()
            }
            // fireworks
            fireworkTimer -= dt
            if (fireworkTimer <= 0f) {
                fireworkTimer = if (t < 6f) 0.32f else 0.8f
                val palettes = arrayOf(
                    intArrayOf(Pal.GOLD, Pal.GOLD_LIGHT, 0xFFFFFFFF.toInt()),
                    intArrayOf(Pal.CRIMSON, 0xFFFF4A4A.toInt(), 0xFFFFC0C0.toInt()),
                    intArrayOf(0xFFFF2BD6.toInt(), 0xFF00E5FF.toInt(), 0xFFFFFFFF.toInt()),
                    intArrayOf(0xFFFF6A1A.toInt(), 0xFFFFD84A.toInt(), Pal.CRIMSON)
                )
                val fxX = W * (0.12f + Random.nextFloat() * 0.76f)
                val fxY = H * (0.1f + Random.nextFloat() * 0.38f)
                fx.burst(fxX, fxY, 70, palettes.random(), 340f, 2.0f, 260f, 1.6f)
                fx.burst(fxX, fxY, 18, intArrayOf(0xFFFFFFFF.toInt()), 120f, 1.2f, 100f, 0.6f)
                synth.play("boom", 0.45f + Random.nextFloat() * 0.3f)
                if (t < 6f && Random.nextInt(3) == 0) fx.shake = max(fx.shake, 5f)
            }
        }

        fun drawBehindHud(c: Canvas) {
            trail?.let { tmpRect.set(0f, 0f, W, H); c.drawBitmap(it, null, tmpRect, bmpPaint) }
            val a = art ?: return
            for (b in bouncers) c.drawBitmap(a.face(b.card), b.x, b.y, bmpPaint)
        }

        fun drawOverlay(c: Canvas) {
            val t = t
            // shockwave rings
            if (t < 1.2f) {
                for (k in 0 until 3) {
                    val tt = t - k * 0.12f
                    if (tt <= 0) continue
                    stroke.strokeWidth = (14f - tt * 10f).coerceAtLeast(1f) * u
                    stroke.color = withAlpha(if (k == 1) Pal.GOLD else Pal.CRIMSON, 1f - tt / 1.2f)
                    c.drawCircle(W / 2, H * 0.4f, tt * max(W, H) * 1.1f, stroke)
                }
            }
            // slam headline
            val slamT = (t / 0.35f).coerceAtMost(1f)
            val scale = if (slamT < 1f) 3.5f - 2.5f * slamT else 1f + 0.12f * exp(-(t - 0.35f) * 6f) * sin((t - 0.35f) * 30f)
            val alpha = if (t < 3.2f) 1f else (1f - (t - 3.2f) / 0.5f).coerceIn(0f, 1f)
            if (alpha > 0f) {
                c.save()
                c.translate(W / 2, H * 0.4f)
                c.rotate(-6f)
                c.scale(scale, scale)
                text.alpha = 255
                // red slash band
                fill.color = withAlpha(0xFFB0001E.toInt(), alpha * 0.9f)
                tmpPath.reset()
                tmpPath.moveTo(-W * 0.7f, -40 * u); tmpPath.lineTo(W * 0.7f, -52 * u); tmpPath.lineTo(W * 0.7f, 20 * u); tmpPath.lineTo(-W * 0.7f, 30 * u); tmpPath.close()
                c.drawPath(tmpPath, fill)
                text.typeface = Fonts.display; text.textAlign = Paint.Align.CENTER
                text.textSize = 50 * u
                text.style = Paint.Style.STROKE; text.strokeWidth = 6 * u; text.color = withAlpha(0xFF000000.toInt(), alpha)
                c.drawText("VICTORY", 0f, 0f, text)
                text.style = Paint.Style.FILL; text.shader = goldShader(-44 * u, 0f)
                text.alpha = (alpha * 255).toInt()
                text.setShadowLayer(14 * u, 0f, 0f, 0xFFFF2A10.toInt())
                c.drawText("VICTORY", 0f, 0f, text)
                text.shader = null; text.clearShadowLayer()
                text.textSize = 22 * u; text.color = withAlpha(0xFFFFFFFF.toInt(), alpha)
                c.drawText(headline, 0f, 26 * u, text)
                c.restore()
            }
            // results panel
            if (t > 3.0f) {
                val pt = ((t - 3.0f) / 0.45f).coerceAtMost(1f)
                val ease = 1f - (1f - pt) * (1f - pt) * (1f - pt)
                val ph = 360 * u
                val top = H - safeBottom - (ph + 20 * u) * ease
                tmpRect.set(14 * u, top, W - 14 * u, top + ph)
                fill.shader = LinearGradient(0f, top, 0f, top + ph, 0xF0200008.toInt(), 0xF8080204.toInt(), Shader.TileMode.CLAMP)
                c.drawRoundRect(tmpRect, 12 * u, 12 * u, fill); fill.shader = null
                stroke.color = Pal.GOLD; stroke.strokeWidth = 2 * u
                c.drawRoundRect(tmpRect, 12 * u, 12 * u, stroke)

                text.textAlign = Paint.Align.CENTER; text.typeface = Fonts.ui; text.textSize = 13 * u
                text.color = 0xB0E8B850.toInt(); text.letterSpacing = 0.3f
                c.drawText("${gameDifficulty.title} CLEARED", W / 2, top + 28 * u, text)
                text.letterSpacing = 0f
                // grade letter
                val gl = StyleMeter.LETTERS[gradeIdx]
                val gp = 1f + 0.05f * sin(now * 6f)
                text.typeface = Fonts.display; text.textSize = 110 * u * gp
                text.style = Paint.Style.STROKE; text.strokeWidth = 8 * u; text.color = 0xFF1A0004.toInt()
                c.drawText(gl, W / 2, top + 136 * u, text)
                text.style = Paint.Style.FILL
                text.setShadowLayer(26 * u, 0f, 0f, StyleMeter.COLORS[gradeIdx])
                text.shader = fireShader(top + 50 * u, top + 136 * u)
                c.drawText(gl, W / 2, top + 136 * u, text)
                text.shader = null; text.clearShadowLayer()
                text.typeface = Fonts.ui; text.textSize = 14 * u; text.color = StyleMeter.COLORS[gradeIdx]
                text.letterSpacing = 0.4f
                c.drawText(StyleMeter.NAMES[gradeIdx], W / 2, top + 160 * u, text)
                text.letterSpacing = 0f

                // stats row
                val cols = listOf("TIME" to fmtTime(secs.toFloat()), "MOVES" to "$moves", "STYLE" to "$styleTotal")
                for ((k, sv) in cols.withIndex()) {
                    val x = W * (0.22f + k * 0.28f)
                    text.textSize = 11 * u; text.color = 0x99FFFFFF.toInt()
                    c.drawText(sv.first, x, top + 192 * u, text)
                    text.textSize = 22 * u; text.color = 0xFFFFFFFF.toInt()
                    c.drawText(sv.second, x, top + 216 * u, text)
                }
                if (isBest) {
                    val blink = 0.6f + 0.4f * sin(now * 10f)
                    text.typeface = Fonts.display; text.textSize = 20 * u; text.color = withAlpha(Pal.GOLD_LIGHT, blink)
                    text.setShadowLayer(10 * u, 0f, 0f, Pal.CRIMSON)
                    c.drawText("NEW BEST TIME!", W / 2, top + 250 * u, text)
                    text.clearShadowLayer()
                } else {
                    text.textSize = 12 * u; text.color = 0x99FFFFFF.toInt(); text.typeface = Fonts.ui
                    c.drawText("BEST ${fmtTime(prefs.bestSeconds(gameDifficulty).toFloat())}   •   STREAK ${prefs.streak(gameDifficulty)}", W / 2, top + 248 * u, text)
                }
                if (pt >= 1f) {
                    button(c, "again", RectF(30 * u, top + 270 * u, W / 2 - 6 * u, top + 326 * u), "DEAL AGAIN", 20 * u, hot = true) {
                        finishWinShow(); startDealing()
                    }
                    button(c, "wmenu", RectF(W / 2 + 6 * u, top + 270 * u, W - 30 * u, top + 326 * u), "MENU", 18 * u) {
                        finishWinShow(); screen = Screen.TITLE
                    }
                }
            }
        }
    }

}
