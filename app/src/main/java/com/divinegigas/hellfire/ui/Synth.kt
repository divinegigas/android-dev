package com.divinegigas.hellfire.ui

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.tanh
import kotlin.random.Random

/**
 * Tiny software synth: every sound effect is generated in code and mixed on a
 * background thread into one streaming AudioTrack. No audio assets needed.
 */
class Synth {
    private val rate = 44100

    private class Voice(val data: FloatArray, val gain: Float) { var pos = 0 }

    private val voices = ArrayList<Voice>()
    private val sounds = HashMap<String, FloatArray>()
    @Volatile var enabled = true
    @Volatile private var running = false
    private var thread: Thread? = null

    fun start() {
        if (running) return
        running = true
        thread = Thread({ loop() }, "synth").apply { priority = Thread.MAX_PRIORITY; start() }
    }

    fun stop() {
        running = false
        thread?.join(500)
        thread = null
        synchronized(voices) { voices.clear() }
    }

    fun play(name: String, gain: Float = 1f) {
        if (!enabled || !running) return
        val data = synchronized(sounds) { sounds[name] } ?: return
        synchronized(voices) {
            if (voices.size > 24) voices.removeAt(0)
            voices.add(Voice(data, gain))
        }
    }

    private fun loop() {
        if (sounds.isEmpty()) build()
        val minBuf = AudioTrack.getMinBufferSize(rate, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT)
        val track = try {
            AudioTrack.Builder()
                .setAudioAttributes(
                    AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
                )
                .setAudioFormat(
                    AudioFormat.Builder().setSampleRate(rate).setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build()
                )
                .setBufferSizeInBytes(maxOf(minBuf, 4096))
                .setTransferMode(AudioTrack.MODE_STREAM)
                .build()
        } catch (e: Exception) {
            running = false; return
        }
        track.play()
        val n = 512
        val mix = FloatArray(n)
        val out = ShortArray(n)
        while (running) {
            java.util.Arrays.fill(mix, 0f)
            synchronized(voices) {
                val it = voices.iterator()
                while (it.hasNext()) {
                    val v = it.next()
                    val len = minOf(n, v.data.size - v.pos)
                    for (i in 0 until len) mix[i] += v.data[v.pos + i] * v.gain
                    v.pos += len
                    if (v.pos >= v.data.size) it.remove()
                }
            }
            for (i in 0 until n) out[i] = (tanh(mix[i] * 0.9f) * 32000f).toInt().toShort()
            track.write(out, 0, n)
        }
        track.stop()
        track.release()
    }

    // ---------------------------------------------------------------- sound design

    private fun buf(seconds: Float) = FloatArray((seconds * rate).toInt())

    private fun build() {
        val map = HashMap<String, FloatArray>()
        map["flip"] = noiseHit(0.05f, 2600f, 0.35f)
        map["place"] = thump(0.09f, 150f, 0.6f)
        map["bad"] = buzz()
        map["deal"] = noiseHit(0.03f, 4000f, 0.22f)
        map["rank"] = sweep()
        map["boom"] = boom()
        map["win"] = riff()
        for (k in 0 until 16) map["found$k"] = pluck(392f * 2f.pow(MAJOR[k % 8] / 12f + (k / 8)))
        synchronized(sounds) { sounds.putAll(map) }
    }

    private val MAJOR = intArrayOf(0, 2, 4, 5, 7, 9, 11, 12)

    private fun noiseHit(len: Float, cutoff: Float, gain: Float): FloatArray {
        val b = buf(len); var lp = 0f
        val a = (2 * PI * cutoff / rate).toFloat().coerceAtMost(1f)
        for (i in b.indices) {
            val t = i.toFloat() / b.size
            lp += a * ((Random.nextFloat() * 2 - 1) - lp)
            b[i] = lp * gain * 3f * exp(-t * 6f)
        }
        return b
    }

    private fun thump(len: Float, freq: Float, gain: Float): FloatArray {
        val b = buf(len); var lp = 0f
        for (i in b.indices) {
            val t = i.toFloat() / rate
            lp += 0.2f * ((Random.nextFloat() * 2 - 1) - lp)
            val f = freq * (1f + 0.6f * exp(-t * 60f))
            b[i] = (sin(2 * PI * f * t).toFloat() * 0.8f + lp * 0.6f) * gain * exp(-t * 40f)
        }
        return b
    }

    private fun buzz(): FloatArray {
        val b = buf(0.18f)
        for (i in b.indices) {
            val t = i.toFloat() / rate
            val sq = if (sin(2 * PI * 85.0 * t) > 0) 1f else -1f
            b[i] = sq * 0.25f * exp(-t * 14f)
        }
        return b
    }

    private fun pluck(freq: Float): FloatArray {
        val b = buf(0.45f)
        for (i in b.indices) {
            val t = i.toFloat() / rate
            val w = 2 * PI * freq * t
            val s = sin(w) + 0.5 * sin(2 * w) * exp(-t * 8.0) + 0.25 * sin(3 * w) * exp(-t * 12.0)
            b[i] = (s * 0.32 * exp(-t * 7.0) * minOf(1.0, t * 400.0)).toFloat()
        }
        return b
    }

    private fun sweep(): FloatArray {
        val b = buf(0.35f); var phase = 0.0
        for (i in b.indices) {
            val t = i.toFloat() / b.size
            val f = 300.0 + 1500.0 * t * t
            phase += 2 * PI * f / rate
            val saw = (phase / PI % 2.0) - 1.0
            b[i] = (saw * 0.18 * sin(PI * t)).toFloat()
        }
        return b
    }

    private fun boom(): FloatArray {
        val b = buf(0.9f); var lp = 0f
        for (i in b.indices) {
            val t = i.toFloat() / rate
            lp += 0.06f * ((Random.nextFloat() * 2 - 1) - lp)
            val crackle = if (Random.nextFloat() < 0.002f * exp(-t * 3f)) Random.nextFloat() else 0f
            b[i] = (lp * 3.2f * exp(-t * 5f)) + crackle * 0.5f + sin(2 * PI * 55.0 * t).toFloat() * 0.4f * exp(-t * 9f)
        }
        return b
    }

    /** Distorted power-chord victory riff with a crash cymbal. */
    private fun riff(): FloatArray {
        val bpm = 168f
        val beat = 60f / bpm
        // (root frequency, start beat, length in beats)
        val e = 82.41f; val g = 98.0f; val a = 110.0f; val b = 123.47f; val d = 146.83f; val e2 = 164.81f
        val notes = listOf(
            e to 0f, e to 0.5f, g to 1f, a to 1.5f, e to 2.5f, e to 3f, b to 3.5f, a to 4f,
            g to 5f, a to 5.5f, d to 6f, e2 to 7f
        )
        val lengths = floatArrayOf(0.4f, 0.4f, 0.45f, 0.9f, 0.4f, 0.4f, 0.45f, 0.9f, 0.45f, 0.45f, 0.9f, 4f)
        val total = (8f + 4f) * beat
        val out = buf(total)
        for ((k, n) in notes.withIndex()) {
            val (root, startBeat) = n
            val start = (startBeat * beat * rate).toInt()
            val len = (lengths[k] * beat * rate).toInt()
            var p1 = 0.0; var p2 = 0.0; var p3 = 0.0
            for (i in 0 until len) {
                val idx = start + i
                if (idx >= out.size) break
                val t = i.toFloat() / rate
                val vib = 1.0 + if (k == notes.size - 1) 0.006 * sin(2 * PI * 5.5 * t) else 0.0
                p1 += 2 * PI * root * vib / rate; p2 += 2 * PI * root * 1.5 * vib / rate; p3 += 2 * PI * root * 2 * vib / rate
                val saw = ((p1 / PI) % 2.0 - 1.0) + ((p2 / PI) % 2.0 - 1.0) * 0.8 + ((p3 / PI) % 2.0 - 1.0) * 0.6
                val env = minOf(1.0, t * 300.0) * (if (k == notes.size - 1) exp(-t * 0.6) else exp(-t * 2.0)) *
                    minOf(1.0, (len - i) / 400.0)
                out[idx] += (tanh(saw * 3.0) * 0.30 * env).toFloat()
            }
        }
        // crash on the last chord + kick on the downbeats
        var lp = 0f
        val crashStart = (7f * beat * rate).toInt()
        for (i in crashStart until out.size) {
            val t = (i - crashStart).toFloat() / rate
            val n = Random.nextFloat() * 2 - 1
            lp += 0.5f * (n - lp)
            out[i] += (n - lp) * 0.35f * exp(-t * 1.4f)
        }
        for (bt in listOf(0f, 1f, 2.5f, 3.5f, 5f, 6f, 7f)) {
            val s = (bt * beat * rate).toInt()
            for (i in 0 until (0.25f * rate).toInt()) {
                if (s + i >= out.size) break
                val t = i.toFloat() / rate
                out[s + i] += sin(2 * PI * (50.0 + 120.0 * exp(-t * 30.0)) * t).toFloat() * 0.7f * exp(-t * 12f)
            }
        }
        return out
    }
}
