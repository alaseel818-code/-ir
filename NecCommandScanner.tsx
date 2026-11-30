import {Check, ChevronLeft, ChevronRight, Pause, Play, Radio} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {FanProfile, RemoteButtonConfig} from '../types/remote';

interface NecCommandScannerProps {
  profile: FanProfile;
  onTransmitTestCode: (hexCode: string, label: string, freqKhz: number) => void;
  onAssignCodeToButton: (buttonId: string, hexCode: string, freqKhz: number) => void;
}

const COMMON_NEC_ADDRESSES = [
  {addr: '00FF', note: 'الأكثر شيوعاً (Jumbo / AUX / صيني)'},
  {addr: '40BF', note: 'شريحة Midea / AUX البديلة'},
  {addr: '807F', note: 'شريحة HT6221 الصينية'},
  {addr: '01FE', note: 'شريحة 01FE للمراوح الباكستانية'},
  {addr: '10EF', note: 'شريحة 10EF'},
  {addr: '20DF', note: 'شريحة 20DF'},
];

function buildNec32Hex(addr4: string, cmdByte: number): string {
  const cleanAddr = addr4.replace(/^0x/i, '').replace(/[^0-9a-fA-F]/g, '').toUpperCase().padStart(4, '0').slice(0, 4);
  const cmd = cmdByte & 0xff;
  const inv = (~cmd) & 0xff;
  const cmdHex = cmd.toString(16).toUpperCase().padStart(2, '0');
  const invHex = inv.toString(16).toUpperCase().padStart(2, '0');
  return `0x${cleanAddr}${cmdHex}${invHex}`;
}

export function NecCommandScanner({
  profile,
  onTransmitTestCode,
  onAssignCodeToButton,
}: NecCommandScannerProps) {
  const [addressHex, setAddressHex] = useState('00FF');
  const [cmdByte, setCmdByte] = useState(0);
  const [isAutoSweeping, setIsAutoSweeping] = useState(false);
  const [sweepIntervalMs, setSweepIntervalMs] = useState(900);
  const [targetButtonId, setTargetButtonId] = useState<string>(
    profile.buttons[0]?.id ?? ''
  );
  const [assignedFeedback, setAssignedFeedback] = useState<string | null>(null);
  const sweepTimerRef = useRef<number | null>(null);

  // Keep targetButtonId synced if profile buttons change
  useEffect(() => {
    if (!profile.buttons.some((b) => b.id === targetButtonId)) {
      setTargetButtonId(profile.buttons[0]?.id ?? '');
    }
  }, [profile.buttons, targetButtonId]);

  const currentHex = useMemo(
    () => buildNec32Hex(addressHex, cmdByte),
    [addressHex, cmdByte]
  );

  // Auto-sweep loop
  useEffect(() => {
    if (!isAutoSweeping) {
      if (sweepTimerRef.current) window.clearInterval(sweepTimerRef.current);
      return;
    }

    sweepTimerRef.current = window.setInterval(() => {
      setCmdByte((prev) => {
        const next = (prev + 1) & 0xff;
        const hex = buildNec32Hex(addressHex, next);
        onTransmitTestCode(
          hex,
          `فحص NEC (0x${next.toString(16).toUpperCase().padStart(2, '0')})`,
          profile.carrierFreqKhz
        );
        return next;
      });
    }, sweepIntervalMs);

    return () => {
      if (sweepTimerRef.current) window.clearInterval(sweepTimerRef.current);
    };
  }, [
    isAutoSweeping,
    sweepIntervalMs,
    addressHex,
    profile.carrierFreqKhz,
    onTransmitTestCode,
  ]);

  const fireByte = (byteVal: number) => {
    const clamped = ((byteVal % 256) + 256) % 256;
    setCmdByte(clamped);
    const hex = buildNec32Hex(addressHex, clamped);
    onTransmitTestCode(
      hex,
      `اختبار بايت 0x${clamped.toString(16).toUpperCase().padStart(2, '0')}`,
      profile.carrierFreqKhz
    );
  };

  const handleAssign = () => {
    if (!targetButtonId) return;
    setIsAutoSweeping(false);
    onAssignCodeToButton(targetButtonId, currentHex, profile.carrierFreqKhz);
    const targetBtn = profile.buttons.find((b) => b.id === targetButtonId);
    setAssignedFeedback(
      `تم حفظ ${currentHex} للزر «${targetBtn?.label ?? ''}»`
    );
    window.setTimeout(() => setAssignedFeedback(null), 2200);
  };

  // Common command bytes found in Chinese 15-button fan chips (0x00..0x1F + 0x40..0x5F + 0xA2, 0x62, 0xE2...)
  const commonCandidateBytes = [
    0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b,
    0x0c, 0x0d, 0x0e, 0x0f, 0x10, 0x11, 0x12, 0x14, 0x18, 0x1c, 0x22, 0x30,
    0x38, 0x40, 0x42, 0x48, 0x4a, 0x50, 0x52, 0x5a, 0x62, 0x68, 0x7a, 0x80,
    0x90, 0x98, 0xa2, 0xa8, 0xb0, 0xc2, 0xe0, 0xe2,
  ];

  return (
    <section
      aria-labelledby="nec-scanner-heading"
      className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="space-y-1">
          <div className="text-xs text-slate-500">
            لاكتشاف بقية أزرار Jumbo عند تطابق زر التشغيل فقط
          </div>
          <h2
            id="nec-scanner-heading"
            className="text-xl font-bold text-slate-900"
          >
            مكتشف أكواد الأزرار (NEC Byte Scanner)
          </h2>
        </div>

        <div className="text-left font-mono">
          <div className="text-lg font-bold text-slate-900 tabular-nums">
            {currentHex}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            بايت {cmdByte} من 255 · {profile.carrierFreqKhz.toFixed(1)} kHz
          </div>
        </div>
      </div>

      <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 border border-slate-200/80 rounded-xl p-3.5">
        بما أن زر التشغيل تطابق مع AUX FL-120R، فإن الشريحة الصينية تستخدم بروتوكول{' '}
        <span className="font-mono font-semibold text-slate-800">NEC</span>{' '}
        بنفس التردد والعنوان، وتختلف فقط أرقام الأوامر (من{' '}
        <span className="font-mono">0x00</span> إلى{' '}
        <span className="font-mono">0xFF</span>). جرّب البايتات بالأسفل وعندما
        تستجيب المروحة لأي وظيفة (مثل السرعة 1-6 أو 30W أو المؤقت) احفظها فوراً
        للزر المطابق.
      </p>

      {/* Step 1: Select Address */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="scanner-addr-input"
            className="text-xs font-semibold text-slate-700"
          >
            1. عنوان الشريحة (Address Hex)
          </label>
          <input
            id="scanner-addr-input"
            type="text"
            dir="ltr"
            maxLength={6}
            value={addressHex}
            onChange={(e) =>
              setAddressHex(e.target.value.replace(/[^0-9a-fA-F]/g, '').toUpperCase())
            }
            className="w-24 min-h-[38px] px-2.5 rounded-lg border border-slate-300 font-mono text-sm text-center font-semibold text-slate-900"
          />
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {COMMON_NEC_ADDRESSES.map((item) => {
            const active = addressHex.padStart(4, '0') === item.addr;
            return (
              <button
                key={item.addr}
                type="button"
                title={item.note}
                onClick={() => setAddressHex(item.addr)}
                className={`min-h-[42px] px-2 rounded-xl border font-mono text-xs font-medium transition-colors ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                0x{item.addr}
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2: Stepper & Auto-Sweep */}
      <div className="space-y-3 pt-2 border-t border-slate-100">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700">
            2. فحص أوامر البايت (0x00 – 0xFF)
          </span>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>سرعة المسح التلقائي:</span>
            <select
              value={sweepIntervalMs}
              onChange={(e) => setSweepIntervalMs(Number(e.target.value))}
              className="min-h-[36px] px-2 rounded-lg border border-slate-200 bg-white text-slate-800 font-mono text-xs"
            >
              <option value={1400}>بطيء (1.4ث)</option>
              <option value={900}>متوسط (0.9ث)</option>
              <option value={550}>سريع (0.55ث)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setIsAutoSweeping(false);
              fireByte(cmdByte - 1);
            }}
            className="min-h-[46px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-xs font-semibold hover:bg-slate-100 flex items-center gap-1"
          >
            <ChevronRight className="w-4 h-4" />
            <span>السابق</span>
          </button>

          <button
            type="button"
            onClick={() => fireByte(cmdByte)}
            className="flex-1 min-h-[46px] px-4 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-semibold hover:bg-slate-800 flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Radio className="w-4 h-4 text-orange-400" />
            <span className="font-mono tabular-nums">
              إرسال {currentHex}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsAutoSweeping(false);
              fireByte(cmdByte + 1);
            }}
            className="min-h-[46px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-xs font-semibold hover:bg-slate-100 flex items-center gap-1"
          >
            <span>التالي</span>
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setIsAutoSweeping((prev) => !prev)}
            className={`min-h-[46px] px-4 rounded-xl text-xs font-semibold border transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              isAutoSweeping
                ? 'bg-red-600 text-white border-red-600 hover:bg-red-700'
                : 'bg-orange-50 text-orange-900 border-orange-200 hover:bg-orange-100'
            }`}
          >
            {isAutoSweeping ? (
              <>
                <Pause className="w-4 h-4" />
                <span>إيقاف المسح</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                <span>مسح تلقائي</span>
              </>
            )}
          </button>
        </div>

        {/* Common Byte Grid */}
        <div className="space-y-1.5">
          <span className="text-[11px] text-slate-500 block">
            اختبار سريع لأشهر البايتات في الشرائح الصينية (اضغط لإرسالها فوراً)
          </span>
          <div
            dir="ltr"
            className="grid grid-cols-6 sm:grid-cols-11 gap-1.5 max-h-40 overflow-y-auto p-1"
          >
            {commonCandidateBytes.map((b) => {
              const active = cmdByte === b;
              const hexLabel = b.toString(16).toUpperCase().padStart(2, '0');
              return (
                <button
                  key={b}
                  type="button"
                  onClick={() => {
                    setIsAutoSweeping(false);
                    fireByte(b);
                  }}
                  className={`min-h-[38px] rounded-lg border font-mono text-xs font-medium transition-colors tabular-nums ${
                    active
                      ? 'bg-orange-600 text-white border-orange-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {hexLabel}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Step 3: Assign & Save Working Code to Any Button */}
      <div className="pt-3 border-t border-slate-100 space-y-3">
        <span className="text-xs font-semibold text-slate-700 block">
          3. عند استجابة المروحة: احفظ الكود الحالي ({currentHex}) للزر المطابق
        </span>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <select
            value={targetButtonId}
            onChange={(e) => setTargetButtonId(e.target.value)}
            aria-label="اختيار الزر لحفظ الكود"
            className="flex-1 min-h-[46px] px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-600"
          >
            {profile.buttons.map((btn: RemoteButtonConfig) => (
              <option key={btn.id} value={btn.id}>
                {btn.label} ({btn.hexCode})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleAssign}
            className="min-h-[46px] px-5 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 active:scale-[0.99] transition-all flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <Check className="w-4 h-4" />
            <span>حفظ الكود لهذا الزر</span>
          </button>
        </div>

        {assignedFeedback && (
          <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5 font-medium">
            {assignedFeedback}
          </p>
        )}
      </div>
    </section>
  );
}
