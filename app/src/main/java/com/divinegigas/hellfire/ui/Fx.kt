package com.divinegigas.hellfire.ui

import android.graphics.Canvas
import android.graphics.Paint
import kotlin.math.cos
import kotlin.math.sin
import kotlin.random.Random

class Particle(
    var x: Float, var y: Float, var vx: Float, var vy: Float,
    var life: Float, val maxLife: Float, val color: Int, val size: Float,
    val gravity: Float, val drag: Float
)

class Popup(
    val text: String, val x: Float, var y: Float, val color: Int, val size: Float,
    var life: Float, val maxLife: Float, val sub: String? = null
)

/** Particles, floating text, screen shake and flashes. Units are pixels / seconds. */
class Fx(private val u: () -> Float) {
    val particles = ArrayList<Particle>()
    val popups = ArrayList<Popup>()
    var shake = 0f
    var flash = 0f
    var flashColor = 0xFFFFFFFF.toInt()
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER; typeface = Fonts.display }

    fun burst(x: Float, y: Float, n: Int, colors: IntArray, speed: Float, size: Float, gravity: Float = 900f, life: Float = 0.9f) {
        val s = u()
        repeat(n) {
            if (particles.size > 900) particles.removeAt(0)
            val a = Random.nextFloat() * 6.2832f
            val v = speed * s * (0.25f + Random.nextFloat())
            val l = life * (0.5f + Random.nextFloat() * 0.7f)
            particles.add(
                Particle(
                    x, y, cos(a) * v, sin(a) * v, l, l, colors[Random.nextInt(colors.size)],
                    size * s * (0.5f + Random.nextFloat()), gravity * s, 1.8f
                )
            )
        }
    }

    fun popup(text: String, x: Float, y: Float, color: Int, size: Float, life: Float = 1.1f, sub: String? = null) {
        popups.add(Popup(text, x, y, color, size, life, life, sub))
    }

    fun update(dt: Float) {
        val it = particles.iterator()
        while (it.hasNext()) {
            val p = it.next()
            p.life -= dt
            if (p.life <= 0) { it.remove(); continue }
            val d = 1f / (1f + p.drag * dt)
            p.vx *= d; p.vy = p.vy * d + p.gravity * dt
            p.x += p.vx * dt; p.y += p.vy * dt
        }
        val pi = popups.iterator()
        while (pi.hasNext()) {
            val p = pi.next()
            p.life -= dt
            p.y -= 40f * u() * dt
            if (p.life <= 0) pi.remove()
        }
        shake = (shake - dt * shake * 6f - dt).coerceAtLeast(0f)
        flash = (flash - dt * 2.2f).coerceAtLeast(0f)
    }

    fun drawParticles(c: Canvas) {
        for (p in particles) {
            val a = (p.life / p.maxLife).coerceIn(0f, 1f)
            paint.color = withAlpha(p.color, a * 0.35f)
            c.drawCircle(p.x, p.y, p.size * 2.2f, paint)
            paint.color = withAlpha(p.color, a)
            c.drawCircle(p.x, p.y, p.size, paint)
        }
    }

    fun drawPopups(c: Canvas) {
        for (p in popups) {
            val t = 1f - p.life / p.maxLife
            val punch = if (t < 0.15f) 1.6f - t / 0.15f * 0.6f else 1f
            val a = if (t > 0.7f) (1f - t) / 0.3f else 1f
            textPaint.textSize = p.size * punch
            textPaint.shader = null
            textPaint.style = Paint.Style.STROKE
            textPaint.strokeWidth = p.size * 0.12f
            textPaint.color = withAlpha(0xFF200006.toInt(), a)
            c.drawText(p.text, p.x, p.y, textPaint)
            textPaint.style = Paint.Style.FILL
            textPaint.color = withAlpha(p.color, a)
            c.drawText(p.text, p.x, p.y, textPaint)
            if (p.sub != null) {
                textPaint.textSize = p.size * 0.38f
                textPaint.color = withAlpha(0xFFFFFFFF.toInt(), a)
                c.drawText(p.sub, p.x, p.y + p.size * 0.5f, textPaint)
            }
        }
    }
}

/** Slow drifting embers for the background. */
class Embers(count: Int) {
    private val xs = FloatArray(count) { Random.nextFloat() }
    private val ys = FloatArray(count) { Random.nextFloat() }
    private val sp = FloatArray(count) { 0.02f + Random.nextFloat() * 0.06f }
    private val ph = FloatArray(count) { Random.nextFloat() * 6.28f }
    private val sz = FloatArray(count) { 0.6f + Random.nextFloat() * 1.6f }
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    var intensity = 1f

    fun update(dt: Float) {
        for (i in xs.indices) {
            ys[i] -= sp[i] * dt * intensity
            ph[i] += dt * 2f
            if (ys[i] < -0.02f) { ys[i] = 1.02f; xs[i] = Random.nextFloat() }
        }
    }

    fun draw(c: Canvas, w: Float, h: Float, u: Float) {
        for (i in xs.indices) {
            val flick = 0.5f + 0.5f * sin(ph[i] * 1.7f)
            val x = (xs[i] + 0.015f * sin(ph[i])) * w
            val y = ys[i] * h
            paint.color = withAlpha(0xFFFF6A1A.toInt(), 0.12f + 0.18f * flick)
            c.drawCircle(x, y, sz[i] * u * 3.2f, paint)
            paint.color = withAlpha(0xFFFFC870.toInt(), 0.5f + 0.5f * flick)
            c.drawCircle(x, y, sz[i] * u, paint)
        }
    }
}
