package com.divinegigas.hellfire.ui

import android.graphics.Bitmap
import android.graphics.BlurMaskFilter
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import com.divinegigas.hellfire.game.Card
import kotlin.math.cos
import kotlin.math.sin

object Pal {
    const val CRIMSON = 0xFFC8102E.toInt()
    const val BLOOD = 0xFF6A0010.toInt()
    const val GOLD = 0xFFE8B850.toInt()
    const val GOLD_LIGHT = 0xFFFFF1B0.toInt()
    const val GOLD_DARK = 0xFF8C5A10.toInt()
    const val IVORY = 0xFFFBF5E6.toInt()
    const val IVORY_DARK = 0xFFE6D9BC.toInt()
    const val INK = 0xFF16121A.toInt()
    const val RED_INK = 0xFFC0102A.toInt()
    const val NIGHT = 0xFF0A0507.toInt()
}

object Fonts {
    val display: Typeface = Typeface.create(Typeface.SERIF, Typeface.BOLD_ITALIC)
    val serifBold: Typeface = Typeface.create(Typeface.SERIF, Typeface.BOLD)
    val ui: Typeface = Typeface.create("sans-serif-condensed", Typeface.BOLD)
}

/** Vector suit shapes (no font glyphs, so they look the same on every phone). */
object Suits {
    private val unit = Array(4) { Path() }

    init {
        val heart = Path().apply {
            moveTo(0.5f, 0.95f)
            cubicTo(0.1f, 0.65f, -0.05f, 0.35f, 0.2f, 0.15f)
            cubicTo(0.35f, 0.03f, 0.5f, 0.12f, 0.5f, 0.28f)
            cubicTo(0.5f, 0.12f, 0.65f, 0.03f, 0.8f, 0.15f)
            cubicTo(1.05f, 0.35f, 0.9f, 0.65f, 0.5f, 0.95f)
            close()
        }
        val stem = Path().apply {
            moveTo(0.5f, 0.55f)
            quadTo(0.48f, 0.85f, 0.28f, 1.0f)
            lineTo(0.72f, 1.0f)
            quadTo(0.52f, 0.85f, 0.5f, 0.55f)
            close()
        }
        // spade = upside-down heart squashed into the top 80% + stem
        unit[0].apply {
            moveTo(0.5f, 0.02f)
            cubicTo(0.1f, 0.3f, -0.05f, 0.5f, 0.15f, 0.68f)
            cubicTo(0.3f, 0.8f, 0.48f, 0.72f, 0.5f, 0.6f)
            cubicTo(0.52f, 0.72f, 0.7f, 0.8f, 0.85f, 0.68f)
            cubicTo(1.05f, 0.5f, 0.9f, 0.3f, 0.5f, 0.02f)
            close()
            addPath(stem)
        }
        unit[1].set(heart)
        unit[2].apply {
            moveTo(0.5f, 0.0f)
            quadTo(0.62f, 0.32f, 0.88f, 0.5f)
            quadTo(0.62f, 0.68f, 0.5f, 1.0f)
            quadTo(0.38f, 0.68f, 0.12f, 0.5f)
            quadTo(0.38f, 0.32f, 0.5f, 0.0f)
            close()
        }
        unit[3].apply {
            addCircle(0.5f, 0.26f, 0.2f, Path.Direction.CW)
            addCircle(0.27f, 0.56f, 0.2f, Path.Direction.CW)
            addCircle(0.73f, 0.56f, 0.2f, Path.Direction.CW)
            addCircle(0.5f, 0.5f, 0.12f, Path.Direction.CW)
            addPath(stem)
        }
    }

    fun draw(c: Canvas, suit: Int, cx: Float, cy: Float, size: Float, p: Paint) {
        c.save()
        c.translate(cx - size / 2, cy - size / 2)
        c.scale(size, size)
        val sw = p.strokeWidth
        if (p.style != Paint.Style.FILL) p.strokeWidth = sw / size
        c.drawPath(unit[suit], p)
        p.strokeWidth = sw
        c.restore()
    }
}

/** Pre-rendered card bitmaps at the current card size. */
class CardArt(val w: Int, val h: Int) {
    private val faces = arrayOfNulls<Bitmap>(52)
    private val backs = arrayOfNulls<Bitmap>(CardBacks.names.size)
    val radius = w * 0.09f

    fun face(card: Card): Bitmap = faces[card.id] ?: renderFace(card).also { faces[card.id] = it }
    fun back(i: Int): Bitmap = backs[i] ?: Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888).also {
        CardBacks.draw(Canvas(it), i, w.toFloat(), h.toFloat(), radius)
        backs[i] = it
    }

    fun recycle() {
        faces.forEach { it?.recycle() }; backs.forEach { it?.recycle() }
    }

    private fun renderFace(card: Card): Bitmap {
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val fw = w.toFloat(); val fh = h.toFloat()
        val rect = RectF(0.5f, 0.5f, fw - 0.5f, fh - 0.5f)
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        p.shader = LinearGradient(0f, 0f, fw * 0.3f, fh, Pal.IVORY, Pal.IVORY_DARK, Shader.TileMode.CLAMP)
        c.drawRoundRect(rect, radius, radius, p)
        p.shader = null
        p.style = Paint.Style.STROKE
        p.strokeWidth = fw * 0.022f
        p.color = Pal.GOLD_DARK
        val inset = fw * 0.05f
        c.drawRoundRect(RectF(inset, inset, fw - inset, fh - inset), radius * 0.6f, radius * 0.6f, p)
        p.strokeWidth = 1.2f
        p.color = 0x99301810.toInt()
        c.drawRoundRect(rect, radius, radius, p)

        val ink = if (card.isRed) Pal.RED_INK else Pal.INK
        val label = Card.RANK_LABELS[card.rank]

        // Top-left index: big rank + suit on the same strip so it reads when fanned.
        val tp = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            typeface = Fonts.serifBold; color = ink; textSize = fh * 0.235f
            textScaleX = if (label.length > 1) 0.78f else 1f
        }
        c.drawText(label, fw * 0.1f, fh * 0.225f, tp)
        val sp = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = ink; style = Paint.Style.FILL }
        Suits.draw(c, card.suit, fw * 0.77f, fh * 0.15f, fh * 0.17f, sp)

        // Mirrored small index bottom-right.
        c.save()
        c.rotate(180f, fw / 2, fh / 2)
        tp.textSize = fh * 0.13f
        c.drawText(label, fw * 0.12f, fh * 0.16f, tp)
        c.restore()

        val cx = fw / 2; val cy = fh * 0.62f
        when {
            card.rank >= 11 -> drawCourt(c, card, fw, fh)
            card.rank == 1 -> {
                val ring = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    style = Paint.Style.STROKE; strokeWidth = fw * 0.03f; color = Pal.GOLD_DARK
                }
                c.drawCircle(cx, cy, fw * 0.34f, ring)
                ring.strokeWidth = fw * 0.012f
                c.drawCircle(cx, cy, fw * 0.39f, ring)
                for (i in 0 until 12) {
                    val a = Math.toRadians(i * 30.0)
                    c.drawLine(
                        cx + (fw * 0.39f * cos(a)).toFloat(), cy + (fw * 0.39f * sin(a)).toFloat(),
                        cx + (fw * 0.44f * cos(a)).toFloat(), cy + (fw * 0.44f * sin(a)).toFloat(), ring
                    )
                }
                Suits.draw(c, card.suit, cx, cy, fw * 0.52f, sp)
            }
            else -> {
                Suits.draw(c, card.suit, cx, cy, fh * 0.44f, sp)
                val shine = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0x30FFFFFF; style = Paint.Style.FILL }
                Suits.draw(c, card.suit, cx - fh * 0.03f, cy - fh * 0.04f, fh * 0.2f, shine)
            }
        }
        return bmp
    }

    private fun drawCourt(c: Canvas, card: Card, fw: Float, fh: Float) {
        val panel = RectF(fw * 0.14f, fh * 0.31f, fw * 0.86f, fh * 0.9f)
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        p.shader = if (card.isRed)
            LinearGradient(0f, panel.top, 0f, panel.bottom, 0xFF9E0A20.toInt(), 0xFF3A0008.toInt(), Shader.TileMode.CLAMP)
        else
            LinearGradient(0f, panel.top, 0f, panel.bottom, 0xFF34303C.toInt(), 0xFF0B090D.toInt(), Shader.TileMode.CLAMP)
        c.drawRoundRect(panel, fw * 0.05f, fw * 0.05f, p)
        p.shader = null
        // diagonal slash texture
        c.save(); c.clipRect(panel)
        p.color = 0x18FFFFFF; p.strokeWidth = fw * 0.03f
        var x = panel.left - panel.height()
        while (x < panel.right) { c.drawLine(x, panel.bottom, x + panel.height(), panel.top, p); x += fw * 0.12f }
        c.restore()
        p.style = Paint.Style.STROKE; p.strokeWidth = fw * 0.025f; p.color = Pal.GOLD
        c.drawRoundRect(panel, fw * 0.05f, fw * 0.05f, p)

        val letter = Card.RANK_LABELS[card.rank]
        val tp = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            typeface = Fonts.display; textSize = fh * 0.4f; textAlign = Paint.Align.CENTER
            shader = LinearGradient(0f, fh * 0.42f, 0f, fh * 0.78f, Pal.GOLD_LIGHT, Pal.GOLD_DARK, Shader.TileMode.CLAMP)
        }
        c.drawText(letter, fw / 2, fh * 0.75f, tp)
        // crown / horns flourish
        val fl = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Pal.GOLD; style = Paint.Style.FILL }
        val top = panel.top + fh * 0.035f
        val path = Path().apply {
            moveTo(fw * 0.32f, top + fh * 0.05f)
            lineTo(fw * 0.36f, top); lineTo(fw * 0.43f, top + fh * 0.03f)
            lineTo(fw * 0.5f, top - fh * 0.012f); lineTo(fw * 0.57f, top + fh * 0.03f)
            lineTo(fw * 0.64f, top); lineTo(fw * 0.68f, top + fh * 0.05f)
            close()
        }
        c.drawPath(path, fl)
        val sp = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = if (card.isRed) 0xFFFFD0D0.toInt() else 0xFFE0E0EA.toInt() }
        Suits.draw(c, card.suit, fw / 2, panel.bottom - fh * 0.07f, fh * 0.09f, sp)
    }
}

object CardBacks {
    val names = listOf("CRIMSON COAT", "OBSIDIAN EDGE", "HELLFIRE", "GILDED SIN", "NEON DEMON")

    fun draw(c: Canvas, i: Int, w: Float, h: Float, r: Float) {
        val rect = RectF(0.5f, 0.5f, w - 0.5f, h - 0.5f)
        val clip = Path().apply { addRoundRect(rect, r, r, Path.Direction.CW) }
        c.save()
        c.clipPath(clip)
        when (i) {
            0 -> crimson(c, w, h)
            1 -> obsidian(c, w, h)
            2 -> hellfire(c, w, h)
            3 -> gilded(c, w, h)
            else -> neon(c, w, h)
        }
        c.restore()
        val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 1.5f; color = 0xCC000000.toInt() }
        c.drawRoundRect(rect, r, r, p)
    }

    private fun border(c: Canvas, w: Float, h: Float, color: Int) {
        val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; this.color = color; strokeWidth = w * 0.025f }
        val a = w * 0.06f
        c.drawRoundRect(RectF(a, a, w - a, h - a), w * 0.05f, w * 0.05f, p)
        p.strokeWidth = w * 0.01f
        val b = w * 0.1f
        c.drawRoundRect(RectF(b, b, w - b, h - b), w * 0.03f, w * 0.03f, p)
    }

    private fun crimson(c: Canvas, w: Float, h: Float) {
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        p.shader = LinearGradient(0f, 0f, w, h, 0xFF8A0016.toInt(), 0xFF2A0006.toInt(), Shader.TileMode.CLAMP)
        c.drawRect(0f, 0f, w, h, p); p.shader = null
        p.color = 0x40E8B850; p.strokeWidth = w * 0.012f
        val step = w / 5f
        var x = -h
        while (x < w + h) { c.drawLine(x, 0f, x + h, h, p); c.drawLine(x, h, x + h, 0f, p); x += step }
        border(c, w, h, Pal.GOLD)
        val cx = w / 2; val cy = h / 2
        p.color = 0xFF1A0004.toInt(); c.drawCircle(cx, cy, w * 0.26f, p)
        p.style = Paint.Style.STROKE; p.color = Pal.GOLD; p.strokeWidth = w * 0.025f
        c.drawCircle(cx, cy, w * 0.26f, p)
        p.style = Paint.Style.FILL; p.color = Pal.CRIMSON
        Suits.draw(c, 1, cx, cy + w * 0.01f, w * 0.3f, p)
        p.style = Paint.Style.STROKE; p.color = Pal.GOLD; p.strokeWidth = w * 0.012f
        Suits.draw(c, 1, cx, cy + w * 0.01f, w * 0.3f, p)
    }

    private fun obsidian(c: Canvas, w: Float, h: Float) {
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        p.shader = LinearGradient(0f, 0f, 0f, h, 0xFF26262E.toInt(), 0xFF07070A.toInt(), Shader.TileMode.CLAMP)
        c.drawRect(0f, 0f, w, h, p); p.shader = null
        p.color = 0x22C0C8D8; p.strokeWidth = w * 0.06f
        for (k in 0 until 3) c.drawLine(-w * 0.2f + k * w * 0.18f, h * 0.95f, w * 0.9f + k * w * 0.18f, h * 0.05f, p)
        border(c, w, h, 0xFFB8BEC8.toInt())
        val cx = w / 2
        // blade
        val blade = Path().apply {
            moveTo(cx - w * 0.06f, h * 0.36f); lineTo(cx + w * 0.06f, h * 0.36f)
            lineTo(cx + w * 0.045f, h * 0.78f); lineTo(cx, h * 0.87f); lineTo(cx - w * 0.045f, h * 0.78f); close()
        }
        p.shader = LinearGradient(cx - w * 0.06f, 0f, cx + w * 0.06f, 0f, 0xFFF4F6FA.toInt(), 0xFF6A7080.toInt(), Shader.TileMode.CLAMP)
        c.drawPath(blade, p); p.shader = null
        p.color = 0x80000000.toInt(); p.strokeWidth = w * 0.008f
        c.drawLine(cx, h * 0.37f, cx, h * 0.82f, p)
        // guard: swept horns
        val guard = Path().apply {
            moveTo(cx - w * 0.3f, h * 0.27f)
            quadTo(cx - w * 0.2f, h * 0.37f, cx, h * 0.355f)
            quadTo(cx + w * 0.2f, h * 0.37f, cx + w * 0.3f, h * 0.27f)
            quadTo(cx + w * 0.18f, h * 0.33f, cx, h * 0.32f)
            quadTo(cx - w * 0.18f, h * 0.33f, cx - w * 0.3f, h * 0.27f)
            close()
        }
        p.color = 0xFFC9CED8.toInt(); c.drawPath(guard, p)
        // grip + pommel
        p.color = 0xFF2B1A12.toInt(); c.drawRect(cx - w * 0.03f, h * 0.18f, cx + w * 0.03f, h * 0.33f, p)
        p.color = 0xFFC9CED8.toInt(); c.drawCircle(cx, h * 0.165f, w * 0.045f, p)
        p.color = Pal.CRIMSON; c.drawCircle(cx, h * 0.34f, w * 0.03f, p)
    }

    private fun hellfire(c: Canvas, w: Float, h: Float) {
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        p.shader = LinearGradient(
            0f, 0f, 0f, h, intArrayOf(0xFF140000.toInt(), 0xFF5A0800.toInt(), 0xFFC02000.toInt(), 0xFFFF7A00.toInt()),
            floatArrayOf(0f, 0.45f, 0.8f, 1f), Shader.TileMode.CLAMP
        )
        c.drawRect(0f, 0f, w, h, p); p.shader = null
        val heights = floatArrayOf(0.55f, 0.35f, 0.7f, 0.42f, 0.62f, 0.3f, 0.5f)
        for (layer in 0 until 2) {
            val path = Path().apply {
                moveTo(0f, h)
                val n = heights.size
                for (k in 0 until n) {
                    val x0 = w * k / n; val x1 = w * (k + 0.5f) / n; val x2 = w * (k + 1) / n
                    val peak = h * (1f - heights[(k + layer * 3) % n] * (if (layer == 0) 1f else 0.6f))
                    quadTo(x0, h * 0.9f, x1, peak)
                    quadTo(x2, h * 0.85f, x2, h * 0.95f)
                }
                lineTo(w, h); close()
            }
            p.shader = LinearGradient(
                0f, h * 0.3f, 0f, h,
                if (layer == 0) 0xC0FF5A00.toInt() else 0xE0FFD040.toInt(),
                if (layer == 0) 0xFFFFB000.toInt() else 0xFFFFF4C0.toInt(), Shader.TileMode.CLAMP
            )
            c.drawPath(path, p)
        }
        p.shader = null
        p.color = 0xFFFFC060.toInt()
        val pts = floatArrayOf(0.2f, 0.2f, 0.7f, 0.15f, 0.5f, 0.32f, 0.85f, 0.4f, 0.15f, 0.45f, 0.35f, 0.1f)
        for (k in pts.indices step 2) c.drawCircle(w * pts[k], h * pts[k + 1], w * 0.018f, p)
        border(c, w, h, 0xFFFFB040.toInt())
    }

    private fun gilded(c: Canvas, w: Float, h: Float) {
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        p.shader = RadialGradient(w / 2, h / 2, h * 0.7f, 0xFF231A0C.toInt(), 0xFF050403.toInt(), Shader.TileMode.CLAMP)
        c.drawRect(0f, 0f, w, h, p); p.shader = null
        p.style = Paint.Style.STROKE; p.color = Pal.GOLD
        val cx = w / 2; val cy = h / 2
        for (k in 1..5) {
            val dx = w * 0.08f * k; val dy = h * 0.08f * k
            p.strokeWidth = if (k % 2 == 0) w * 0.012f else w * 0.006f
            p.alpha = 255 - k * 30
            val d = Path().apply { moveTo(cx, cy - dy); lineTo(cx + dx, cy); lineTo(cx, cy + dy); lineTo(cx - dx, cy); close() }
            c.drawPath(d, p)
        }
        p.alpha = 255
        p.strokeWidth = w * 0.02f
        val star = Path()
        val rr = w * 0.2f
        for (k in 0 until 5) {
            val a = Math.toRadians(-90.0 + k * 144.0)
            val x = cx + (rr * cos(a)).toFloat(); val y = cy + (rr * sin(a)).toFloat()
            if (k == 0) star.moveTo(x, y) else star.lineTo(x, y)
        }
        star.close()
        c.drawPath(star, p)
        c.drawCircle(cx, cy, rr * 1.08f, p)
        p.style = Paint.Style.FILL
        for ((x, y) in listOf(0.18f to 0.14f, 0.82f to 0.14f, 0.18f to 0.86f, 0.82f to 0.86f)) c.drawCircle(w * x, h * y, w * 0.035f, p)
        border(c, w, h, Pal.GOLD)
    }

    private fun neon(c: Canvas, w: Float, h: Float) {
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        p.shader = LinearGradient(0f, 0f, 0f, h, 0xFF2A0040.toInt(), 0xFF07000E.toInt(), Shader.TileMode.CLAMP)
        c.drawRect(0f, 0f, w, h, p); p.shader = null
        p.color = 0x3300E5FF; p.strokeWidth = w * 0.008f
        var y = h * 0.55f; var gapY = h * 0.03f
        while (y < h) { c.drawLine(0f, y, w, y, p); y += gapY; gapY *= 1.25f }
        for (k in -6..6) c.drawLine(w / 2 + k * w * 0.06f, h * 0.55f, w / 2 + k * w * 0.3f, h, p)
        val cx = w / 2; val cy = h * 0.45f
        val glow = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE; strokeWidth = w * 0.05f; color = 0x90FF2BD6.toInt()
            maskFilter = BlurMaskFilter(w * 0.05f, BlurMaskFilter.Blur.NORMAL)
        }
        val line = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = w * 0.02f; color = 0xFFFF7AF0.toInt(); strokeCap = Paint.Cap.ROUND }
        val horns = Path().apply {
            moveTo(cx - w * 0.12f, cy + h * 0.02f); quadTo(cx - w * 0.36f, cy - h * 0.02f, cx - w * 0.3f, cy - h * 0.2f)
            moveTo(cx + w * 0.12f, cy + h * 0.02f); quadTo(cx + w * 0.36f, cy - h * 0.02f, cx + w * 0.3f, cy - h * 0.2f)
        }
        c.drawPath(horns, glow); c.drawPath(horns, line)
        glow.color = 0x9000E5FF.toInt(); line.color = 0xFF9AF6FF.toInt()
        c.drawCircle(cx, cy + h * 0.06f, w * 0.14f, glow); c.drawCircle(cx, cy + h * 0.06f, w * 0.14f, line)
        border(c, w, h, 0xFFFF4FE0.toInt())
    }
}

fun goldShader(top: Float, bottom: Float): Shader = LinearGradient(
    0f, top, 0f, bottom, intArrayOf(Pal.GOLD_LIGHT, Pal.GOLD, Pal.GOLD_DARK), floatArrayOf(0f, 0.55f, 1f),
    Shader.TileMode.CLAMP
)

fun fireShader(top: Float, bottom: Float): Shader = LinearGradient(
    0f, top, 0f, bottom, intArrayOf(0xFFFFF0C0.toInt(), 0xFFFF6A1A.toInt(), 0xFFB0001E.toInt()), floatArrayOf(0f, 0.5f, 1f),
    Shader.TileMode.CLAMP
)

fun withAlpha(color: Int, a: Float): Int = Color.argb((Color.alpha(color) * a.coerceIn(0f, 1f)).toInt(), Color.red(color), Color.green(color), Color.blue(color))
