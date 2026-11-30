import {Copy, Check, RotateCw, Sun, Sparkles, Timer, Wind} from 'lucide-react';
import {useMemo, useState} from 'react';
import {FanMode, FanState, TransmissionRecord} from '../types/remote';
import {generatePulses} from '../utils/irEngine';

interface FanVisualizerProps {
  fanState: FanState;
  lastTransmission: TransmissionRecord | null;
  history: TransmissionRecord[];
  isTransmitting: boolean;
  onClearHistory: () => void;
}

const MODE_LABELS: Record<FanMode, string> = {
  normal: 'تدفق عادي',
  natural: 'نسيم طبيعي',
  sleep: 'وضع النوم',
  smart: 'وضع ذكي (SMART)',
  eco30w: 'توفير الطاقة 30W',
};

export function FanVisualizer({
  fanState,
  lastTransmission,
  history,
  isTransmitting,
  onClearHistory,
}: FanVisualizerProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Determine blade rotation duration based on fan speed (1 = slow, 6/turbo = fastest)
  const spinDurationSec = useMemo(() => {
    if (!fanState.powered) return 0;
    if (fanState.turbo) return 0.28;
    const baseMap: Record<number, number> = {
      1: 2.4,
      2: 1.7,
      3: 1.2,
      4: 0.85,
      5: 0.58,
      6: 0.38,
    };
    const base = baseMap[fanState.speed] ?? 1.2;
    if (fanState.mode === 'sleep' || fanState.mode === 'eco30w') return base * 1.35;
    return base;
  }, [fanState.powered, fanState.speed, fanState.mode, fanState.turbo]);

  // Build crisp SVG waveform bars from the last transmitted IR pulse array
  const waveformBars = useMemo(() => {
    if (!lastTransmission) return [];
    const pulses = generatePulses(
      lastTransmission.protocol,
      lastTransmission.hexCode,
      ''
    );
    const maxUs = Math.max(...pulses, 1000);
    return pulses.slice(0, 48).map((us, idx) => ({
      isMark: idx % 2 === 0,
      widthRatio: Math.max(1.5, (us / maxUs) * 14),
      us,
    }));
  }, [lastTransmission]);

  const handleCopyPronto = async (record: TransmissionRecord) => {
    try {
      await navigator.clipboard.writeText(record.prontoHex);
      setCopiedId(record.id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Clipboard blocked in some restricted frames
    }
  };

  return (
    <div className="space-y-4">
      {/* Live Fan Simulation & Status */}
      <section
        aria-label="حالة المروحة الحالية"
        className="bg-white rounded-2xl border border-slate-200/90 p-5"
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3 mb-4">
          <div>
            <div className="text-xs text-slate-500">محاكاة استجابة المروحة</div>
            <h2 className="text-lg font-bold text-slate-900">
              {fanState.powered ? 'المروحة قيد التشغيل' : 'المروحة متوقفة'}
            </h2>
          </div>
          <div className="text-left font-mono text-sm font-semibold text-slate-800 tabular-nums">
            {fanState.powered
              ? fanState.turbo
                ? 'TURBO'
                : `السرعة ${fanState.speed} / ${fanState.maxSpeed}`
              : 'OFF'}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-6">
          {/* Fan Rotor SVG */}
          <div
            className={`relative w-36 h-36 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
              fanState.lightOn
                ? 'bg-amber-50/70 border-amber-300 shadow-[0_0_24px_rgba(245,158,11,0.18)]'
                : 'bg-slate-50 border-slate-200'
            }`}
          >
            {/* Outer Grill Ring */}
            <svg
              viewBox="0 0 120 120"
              className="w-32 h-32"
              aria-hidden="true"
            >
              <circle
                cx="60"
                cy="60"
                r="54"
                fill="none"
                stroke="#CBD5E1"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
              <circle
                cx="60"
                cy="60"
                r="42"
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="1"
              />
              {/* Rotating Blades */}
              <g
                className="fan-rotor origin-center"
                style={{
                  transformOrigin: '60px 60px',
                  animation:
                    spinDurationSec > 0
                      ? `fan-spin ${spinDurationSec}s linear infinite`
                      : 'none',
                }}
              >
                {[0, 120, 240].map((angle) => (
                  <path
                    key={angle}
                    d="M60 60 C54 44, 48 22, 60 15 C71 19, 68 42, 60 60 Z"
                    transform={`rotate(${angle} 60 60)`}
                    fill={fanState.powered ? '#0284C7' : '#94A3B8'}
                    fillOpacity={fanState.powered ? 0.88 : 0.45}
                  />
                ))}
                <circle
                  cx="60"
                  cy="60"
                  r="9"
                  fill="#1E293B"
                  stroke="#F8FAFC"
                  strokeWidth="2"
                />
              </g>
            </svg>
          </div>

          {/* Clean Unboxed Status Specs */}
          <div className="flex-1 w-full grid grid-cols-2 gap-3 text-sm">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <Wind className="w-3.5 h-3.5" />
                <span>الوضع</span>
              </div>
              <div className="font-semibold text-slate-900 mt-1">
                {MODE_LABELS[fanState.mode]}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <RotateCw className="w-3.5 h-3.5" />
                <span>التأرجح</span>
              </div>
              <div className="font-semibold text-slate-900 mt-1">
                {fanState.powered && fanState.oscillating ? 'مفعل (دوران)' : 'ثابت'}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <Timer className="w-3.5 h-3.5" />
                <span>المؤقت</span>
              </div>
              <div className="font-semibold text-slate-900 mt-1 tabular-nums">
                {fanState.timerHours > 0 ? `${fanState.timerHours} ساعات` : 'بدون مؤقت'}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <Sun className="w-3.5 h-3.5" />
                <span>الإضاءة والأيونات</span>
              </div>
              <div className="font-semibold text-slate-900 mt-1 flex items-center gap-2 text-xs">
                <span>{fanState.lightOn ? 'إضاءة: مضاءة' : 'إضاءة: مطفأة'}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-0.5">
                  <Sparkles className="w-3 h-3" />
                  {fanState.ionizerOn ? 'أيونات' : 'عادي'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* IR Signal Oscilloscope & Recent Transmitted Commands */}
      <section
        aria-label="مراقب إشارة الأشعة تحت الحمراء"
        className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              نبضة الأشعة تحت الحمراء المرسلة
            </h3>
            {lastTransmission ? (
              <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 mt-0.5 font-mono tabular-nums">
                <span className="font-sans font-medium text-slate-700">
                  {lastTransmission.buttonLabel}
                </span>
                <span aria-hidden="true">·</span>
                <span>{lastTransmission.freqKhz.toFixed(1)} kHz</span>
                <span aria-hidden="true">·</span>
                <span>{lastTransmission.protocol}</span>
                <span aria-hidden="true">·</span>
                <span>{lastTransmission.hexCode}</span>
              </div>
            ) : (
              <p className="text-xs text-slate-500 mt-0.5">
                اضغط على أي زر في الريموت لعرض شكل الموجة والكود المرسل.
              </p>
            )}
          </div>

          {lastTransmission && (
            <button
              type="button"
              onClick={() => handleCopyPronto(lastTransmission)}
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 hover:bg-slate-100 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {copiedId === lastTransmission.id ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>تم نسخ Pronto Hex</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>نسخ Pronto Hex</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Pulse Train Visualization */}
        <div
          dir="ltr"
          className={`h-16 rounded-xl border px-3 flex items-end gap-0.5 overflow-hidden transition-colors ${
            isTransmitting
              ? 'bg-slate-950 border-orange-500/60'
              : 'bg-slate-900 border-slate-800'
          }`}
        >
          {waveformBars.length > 0 ? (
            waveformBars.map((bar, idx) => (
              <div
                key={idx}
                style={{width: `${bar.widthRatio}%`}}
                title={`${bar.isMark ? 'MARK' : 'SPACE'}: ${bar.us}µs`}
                className={
                  bar.isMark
                    ? `h-10 rounded-t-xs ${
                        isTransmitting ? 'bg-orange-400' : 'bg-orange-500/85'
                      }`
                    : 'h-2 bg-slate-700/80'
                }
              />
            ))
          ) : (
            <div className="w-full h-full flex items-center justify-center text-xs text-slate-500 font-sans">
              بانتظار إرسال أول أمر IR...
            </div>
          )}
        </div>

        {/* History List */}
        {history.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600">
                آخر الأوامر المرسلة ({history.length})
              </span>
              <button
                type="button"
                onClick={onClearHistory}
                className="text-xs text-slate-500 hover:text-slate-900 underline-offset-2 hover:underline"
              >
                مسح السجل
              </button>
            </div>

            <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto">
              {history.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className="py-2 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-800 truncate">
                      {item.buttonLabel}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                      {item.freqKhz.toFixed(1)} kHz · {item.protocol} ·{' '}
                      {item.hexCode}
                    </div>
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                    {item.totalDurationMs} ms
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
