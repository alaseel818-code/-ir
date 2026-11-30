import {IRProtocol} from '../types/remote';

export interface SerialPortLike {
  writable: WritableStream<Uint8Array> | null;
  open: (options: {baudRate: number}) => Promise<void>;
  close: () => Promise<void>;
}

/**
 * Parses a hex string like "0x00FF02FD" or "00FF02FD" into a 32-bit unsigned integer.
 */
export function parseHexValue(hex: string): number {
  const cleaned = hex.trim().replace(/^0x/i, '').replace(/[^0-9a-fA-F]/g, '');
  if (!cleaned) return 0x00ff00ff;
  const parsed = Number.parseInt(cleaned.slice(0, 8), 16);
  return Number.isNaN(parsed) ? 0x00ff00ff : parsed >>> 0;
}

export function normalizeHexString(hex: string): string {
  const cleaned = hex.trim().replace(/^0x/i, '').replace(/[^0-9a-fA-F]/g, '').toUpperCase();
  if (!cleaned) return '0x00FF00FF';
  return '0x' + cleaned.slice(0, 8).padStart(8, '0');
}

export function parseRawTimings(raw: string): number[] {
  const parts = raw
    .split(/[\s,;]+/)
    .map((p) => Number.parseInt(p.trim(), 10))
    .filter((n) => !Number.isNaN(n) && n > 50 && n < 200000);
  if (parts.length < 4) {
    return [9000, 4500, 560, 560, 560, 1690, 560, 560];
  }
  return parts;
}

/**
 * Generates realistic microsecond mark/space IR pulse intervals for a given protocol and command.
 */
export function generatePulses(
  protocol: IRProtocol,
  hexCode: string,
  rawTimings: string
): number[] {
  if (protocol === 'RAW') {
    return parseRawTimings(rawTimings);
  }

  const value = parseHexValue(hexCode);

  if (protocol === 'NEC') {
    // 9ms leading pulse, 4.5ms space, 32 bits LSB-first or MSB-first, 560us stop bit
    const pulses: number[] = [9000, 4500];
    for (let bit = 31; bit >= 0; bit--) {
      pulses.push(560);
      const isOne = ((value >>> bit) & 1) === 1;
      pulses.push(isOne ? 1690 : 560);
    }
    pulses.push(560);
    return pulses;
  }

  if (protocol === 'RC5') {
    // Manchester-encoded 14-bit frame (889us half-bit)
    const pulses: number[] = [];
    const frame = value & 0x3fff;
    for (let bit = 13; bit >= 0; bit--) {
      const isOne = ((frame >>> bit) & 1) === 1;
      pulses.push(889, isOne ? 889 : 1778);
    }
    return pulses;
  }

  if (protocol === 'RC6') {
    // 2666us leader mark, 889us space, 20-bit payload
    const pulses: number[] = [2666, 889];
    const frame = value & 0xfffff;
    for (let bit = 19; bit >= 0; bit--) {
      const isOne = ((frame >>> bit) & 1) === 1;
      pulses.push(444, isOne ? 889 : 444);
    }
    return pulses;
  }

  // Sony SIRC (12-bit default)
  const pulses: number[] = [2400, 600];
  const frame = value & 0xfff;
  for (let bit = 0; bit < 12; bit++) {
    const isOne = ((frame >>> bit) & 1) === 1;
    pulses.push(isOne ? 1200 : 600);
    pulses.push(600);
  }
  return pulses;
}

/**
 * Converts microsecond mark/space pulses + carrier frequency (kHz) into Pronto Hex format.
 */
export function toProntoHex(pulses: number[], freqKhz: number): string {
  const safeFreqKhz = Math.max(20, Math.min(80, freqKhz));
  const prontoClock = 1000000 / (safeFreqKhz * 1000 * 0.241246);
  const freqWord = Math.round(prontoClock);
  const periodUs = 1000 / safeFreqKhz;

  const pairs: number[] = [];
  for (let i = 0; i < pulses.length; i += 2) {
    const mark = Math.max(1, Math.round(pulses[i] / periodUs));
    const space = Math.max(1, Math.round((pulses[i + 1] ?? 560) / periodUs));
    pairs.push(mark, space);
  }

  const pairCount = Math.floor(pairs.length / 2);
  const words = [0x0000, freqWord, pairCount, 0x0000, ...pairs];
  return words.map((w) => w.toString(16).toUpperCase().padStart(4, '0')).join(' ');
}

export function computeTotalDurationMs(pulses: number[], repeatCount: number): number {
  const singleUs = pulses.reduce((acc, v) => acc + v, 0);
  return Number(((singleUs * Math.max(1, repeatCount)) / 1000).toFixed(1));
}

let sharedAudioCtx: AudioContext | null = null;

/**
 * Synthesizes either:
 * 1) A tactile acoustic confirmation pulse scaled cleanly to audible range, OR
 * 2) Differential 3.5mm audio-jack IR blaster modulation (half-carrier L/R inverted sine).
 */
export async function emitAudioIrBurst(
  pulses: number[],
  freqKhz: number,
  mode: 'ir_dongle' | 'audible_feedback'
): Promise<void> {
  if (typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
  if (!AudioCtx) return;

  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    await sharedAudioCtx.resume();
  }

  const ctx = sharedAudioCtx;
  const now = ctx.currentTime + 0.01;

  if (mode === 'audible_feedback') {
    // Crisp hardware click scaled from the tuned kHz frequency (e.g. 38kHz -> 760Hz subtle ping)
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(Math.round(freqKhz * 22), now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
    return;
  }

  // Audio-jack dual-LED IR differential carrier: Left = +halfFreq, Right = -halfFreq
  const halfCarrierHz = Math.min(22000, Math.max(10000, (freqKhz * 1000) / 2));
  const totalUs = pulses.reduce((sum, u) => sum + u, 0);
  const sampleRate = ctx.sampleRate;
  const totalSamples = Math.max(128, Math.ceil((totalUs / 1_000_000) * sampleRate));
  const buffer = ctx.createBuffer(2, totalSamples, sampleRate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);

  let sampleIdx = 0;
  for (let i = 0; i < pulses.length && sampleIdx < totalSamples; i++) {
    const isMark = i % 2 === 0;
    const durSamples = Math.max(1, Math.round((pulses[i] / 1_000_000) * sampleRate));
    for (let s = 0; s < durSamples && sampleIdx < totalSamples; s++) {
      if (isMark) {
        const phase = (2 * Math.PI * halfCarrierHz * sampleIdx) / sampleRate;
        const val = Math.sin(phase);
        left[sampleIdx] = val;
        right[sampleIdx] = -val;
      } else {
        left[sampleIdx] = 0;
        right[sampleIdx] = 0;
      }
      sampleIdx++;
    }
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  source.start(now);
}

export function isWebSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

export async function requestIrSerialPort(): Promise<SerialPortLike | null> {
  if (!isWebSerialSupported()) return null;
  const nav = navigator as unknown as {
    serial: {requestPort: () => Promise<SerialPortLike>};
  };
  const port = await nav.serial.requestPort();
  await port.open({baudRate: 115200});
  return port;
}

export async function sendViaWebSerial(
  port: SerialPortLike,
  payload: {
    freqKhz: number;
    dutyCyclePct: number;
    protocol: IRProtocol;
    hexCode: string;
    pulses: number[];
    repeatCount: number;
  }
): Promise<void> {
  if (!port.writable) {
    throw new Error('المنفذ التسلسلي غير جاهز للكتابة');
  }
  const writer = port.writable.getWriter();
  try {
    const line = JSON.stringify({
      cmd: 'IR_SEND',
      freq_hz: Math.round(payload.freqKhz * 1000),
      duty: payload.dutyCyclePct,
      protocol: payload.protocol,
      code: payload.hexCode,
      repeat: payload.repeatCount,
      raw: payload.pulses,
    }) + '\n';
    const encoder = new TextEncoder();
    await writer.write(encoder.encode(line));
  } finally {
    writer.releaseLock();
  }
}

export interface AndroidIRBridge {
  hasIrEmitter?: () => boolean;
  getCarrierFrequencies?: () => string;
  transmit: (freqHz: number, pulsesJson: string) => void;
}

declare global {
  interface Window {
    AndroidIR?: AndroidIRBridge;
  }
}

export function isAndroidBridgeAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.AndroidIR?.transmit === 'function'
  );
}

export function getAndroidEmitterStatus(): {
  connected: boolean;
  hasEmitter: boolean;
  rangesText: string | null;
} {
  if (!isAndroidBridgeAvailable() || !window.AndroidIR) {
    return {connected: false, hasEmitter: false, rangesText: null};
  }
  let hasEmitter = true;
  if (typeof window.AndroidIR.hasIrEmitter === 'function') {
    try {
      hasEmitter = Boolean(window.AndroidIR.hasIrEmitter());
    } catch {
      hasEmitter = true;
    }
  }
  let rangesText: string | null = null;
  if (typeof window.AndroidIR.getCarrierFrequencies === 'function') {
    try {
      rangesText = window.AndroidIR.getCarrierFrequencies();
    } catch {
      rangesText = null;
    }
  }
  return {connected: true, hasEmitter, rangesText};
}

/**
 * Expands pulses for repeatCount (adding a 40ms space gap between frames) and invokes window.AndroidIR.transmit.
 */
export function transmitViaAndroidBridge(
  freqKhz: number,
  pulses: number[],
  repeatCount = 1
): boolean {
  if (!isAndroidBridgeAvailable() || !window.AndroidIR) {
    return false;
  }
  const freqHz = Math.round(freqKhz * 1000);
  const repeats = Math.max(1, Math.min(5, repeatCount));
  const expanded: number[] = [];

  for (let r = 0; r < repeats; r++) {
    if (r > 0) {
      // Ensure frame separation space if previous frame ended on a mark
      if (expanded.length % 2 === 1) {
        expanded.push(40000);
      } else {
        expanded[expanded.length - 1] += 40000;
      }
    }
    for (const p of pulses) {
      expanded.push(Math.max(50, Math.round(p)));
    }
  }

  window.AndroidIR.transmit(freqHz, JSON.stringify(expanded));
  return true;
}

export const ANDROID_MANIFEST_SNIPPET = `<uses-permission android:name="android.permission.TRANSMIT_IR" />
<uses-feature android:name="android.hardware.consumerir" android:required="false" />`;

export const ANDROID_KOTLIN_BRIDGE_SNIPPET = `package com.fanir.remote

import android.annotation.SuppressLint
import android.content.Context
import android.hardware.ConsumerIrManager
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity
import androidx.webkit.WebViewAssetLoader
import org.json.JSONArray

class AndroidIRBridge(context: Context) {
    private val irManager =
        context.getSystemService(Context.CONSUMER_IR_SERVICE) as? ConsumerIrManager

    @JavascriptInterface
    fun hasIrEmitter(): Boolean = irManager?.hasIrEmitter() == true

    @JavascriptInterface
    fun getCarrierFrequencies(): String {
        val ranges = irManager?.carrierFrequencies ?: return ""
        return ranges.joinToString(", ") {
            "\${it.minFrequency / 1000}-\${it.maxFrequency / 1000} kHz"
        }
    }

    @JavascriptInterface
    fun transmit(freqHz: Int, pulsesJson: String) {
        val manager = irManager ?: return
        if (!manager.hasIrEmitter()) return
        val arr = JSONArray(pulsesJson)
        if (arr.length() == 0) return
        val pattern = IntArray(arr.length()) { i -> arr.getInt(i) }
        manager.transmit(freqHz, pattern)
    }
}

class MainActivity : AppCompatActivity() {
    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        val webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? = assetLoader.shouldInterceptRequest(request.url)
            }
            addJavascriptInterface(AndroidIRBridge(this@MainActivity), "AndroidIR")
            loadUrl("https://appassets.androidplatform.net/assets/dist/index.html")
        }
        setContentView(webView)
    }
}`;
