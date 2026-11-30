import {Check, Play, RotateCcw, Trash2, X} from 'lucide-react';
import {useMemo, useState} from 'react';
import {
  ButtonActionRole,
  ButtonIconKey,
  IRProtocol,
  RemoteButtonConfig,
} from '../types/remote';
import {
  computeTotalDurationMs,
  generatePulses,
  normalizeHexString,
  toProntoHex,
} from '../utils/irEngine';
import {ButtonIcon} from './ButtonIcon';

interface ButtonCommandEditorProps {
  button: RemoteButtonConfig;
  profileFreqKhz: number;
  onSave: (updated: RemoteButtonConfig) => void;
  onTest: (candidate: RemoteButtonConfig) => void;
  onDelete?: (buttonId: string) => void;
  onClose: () => void;
}

const ICONS: {key: ButtonIconKey; label: string}[] = [
  {key: 'power', label: 'طاقة'},
  {key: 'wind', label: 'هواء'},
  {key: 'rotate', label: 'تأرجح'},
  {key: 'timer', label: 'مؤقت'},
  {key: 'gauge', label: 'سرعة'},
  {key: 'plus', label: 'رفع'},
  {key: 'minus', label: 'خفض'},
  {key: 'sun', label: 'إضاءة'},
  {key: 'sparkles', label: 'أيونات'},
  {key: 'moon', label: 'نوم'},
  {key: 'zap', label: 'تيربو'},
];

const ROLES: {key: ButtonActionRole; label: string}[] = [
  {key: 'power', label: 'تشغيل / إيقاف'},
  {key: 'smart', label: 'الوضع الذكي (SMART)'},
  {key: 'turbo', label: 'أقصى سرعة (TURBO)'},
  {key: 'speed_up', label: 'رفع السرعة'},
  {key: 'speed_down', label: 'خفض السرعة'},
  {key: 'speed_1', label: 'سرعة 1'},
  {key: 'speed_2', label: 'سرعة 2'},
  {key: 'speed_3', label: 'سرعة 3'},
  {key: 'speed_4', label: 'سرعة 4'},
  {key: 'speed_5', label: 'سرعة 5'},
  {key: 'speed_6', label: 'سرعة 6'},
  {key: 'timer_1h', label: 'مؤقت 1 ساعة'},
  {key: 'timer_4h', label: 'مؤقت 4 ساعات'},
  {key: 'timer_8h', label: 'مؤقت 8 ساعات'},
  {key: 'sleep', label: 'وضع النوم'},
  {key: 'eco_30w', label: 'توفير الطاقة 30W'},
  {key: 'breeze', label: 'نسيم طبيعي'},
  {key: 'oscillate', label: 'تأرجح المروحة'},
  {key: 'mode', label: 'تغيير الوضع'},
  {key: 'timer', label: 'مؤقت متغير'},
  {key: 'light', label: 'إضاءة المروحة'},
  {key: 'ionizer', label: 'منقي الأيونات'},
  {key: 'custom', label: 'أمر مخصص حر'},
];

const PROTOCOLS: IRProtocol[] = ['NEC', 'RC5', 'RC6', 'SIRC', 'RAW'];

export function ButtonCommandEditor({
  button,
  profileFreqKhz,
  onSave,
  onTest,
  onDelete,
  onClose,
}: ButtonCommandEditorProps) {
  const [label, setLabel] = useState(button.label);
  const [icon, setIcon] = useState<ButtonIconKey>(button.icon);
  const [role, setRole] = useState<ButtonActionRole>(button.role);
  const [protocol, setProtocol] = useState<IRProtocol>(button.protocol);
  const [hexCode, setHexCode] = useState(button.hexCode);
  const [rawTimings, setRawTimings] = useState(button.rawTimings);
  const [useCustomFreq, setUseCustomFreq] = useState(
    button.customFreqKhz !== null
  );
  const [customFreqKhz, setCustomFreqKhz] = useState<string>(
    (button.customFreqKhz ?? profileFreqKhz).toFixed(1)
  );
  const [repeatCount, setRepeatCount] = useState(button.repeatCount);
  const [savedNotice, setSavedNotice] = useState(false);

  const effectiveFreq = useMemo(() => {
    if (!useCustomFreq) return profileFreqKhz;
    const parsed = Number.parseFloat(customFreqKhz);
    if (Number.isNaN(parsed)) return profileFreqKhz;
    return Math.max(20, Math.min(60, Math.round(parsed * 10) / 10));
  }, [useCustomFreq, customFreqKhz, profileFreqKhz]);

  const previewPulses = useMemo(
    () => generatePulses(protocol, hexCode, rawTimings),
    [protocol, hexCode, rawTimings]
  );

  const previewPronto = useMemo(
    () => toProntoHex(previewPulses, effectiveFreq),
    [previewPulses, effectiveFreq]
  );

  const previewDurationMs = useMemo(
    () => computeTotalDurationMs(previewPulses, repeatCount),
    [previewPulses, repeatCount]
  );

  const buildCandidate = (): RemoteButtonConfig => ({
    ...button,
    label: label.trim() || button.label,
    icon,
    role,
    protocol,
    hexCode: protocol === 'RAW' ? button.hexCode : normalizeHexString(hexCode),
    rawTimings: rawTimings.trim() || previewPulses.join(', '),
    customFreqKhz: useCustomFreq ? effectiveFreq : null,
    repeatCount,
    isCustomized: true,
    updatedAt: Date.now(),
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(buildCandidate());
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1600);
  };

  const handleGenerateRandomHex = () => {
    const randomCmd = Math.floor(Math.random() * 0xffff)
      .toString(16)
      .toUpperCase()
      .padStart(4, '0');
    setHexCode(`0x00FF${randomCmd}`);
  };

  const handleLoadCurrentPulsesAsRaw = () => {
    setRawTimings(previewPulses.join(', '));
    setProtocol('RAW');
  };

  return (
    <section
      aria-labelledby="button-editor-title"
      className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-5"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
            <ButtonIcon icon={icon} className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs text-slate-500">
              محرر الأوامر المخصصة للزر
            </div>
            <h3
              id="button-editor-title"
              className="text-lg font-bold text-slate-900 truncate"
            >
              {label || button.label}
            </h3>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق محرر الزر"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        {/* Label & Role */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label
              htmlFor="btn-label-input"
              className="text-xs font-semibold text-slate-700 block"
            >
              اسم الزر الظاهر
            </label>
            <input
              id="btn-label-input"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              maxLength={24}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-600"
              placeholder="مثال: تشغيل المروحة"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="btn-role-select"
              className="text-xs font-semibold text-slate-700 block"
            >
              وظيفة المحاكاة
            </label>
            <select
              id="btn-role-select"
              value={role}
              onChange={(e) => setRole(e.target.value as ButtonActionRole)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-600"
            >
              {ROLES.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Icon Picker */}
        <div className="space-y-1.5">
          <span className="text-xs font-semibold text-slate-700 block">
            أيقونة الزر
          </span>
          <div className="flex flex-wrap gap-1.5">
            {ICONS.map((item) => {
              const active = icon === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setIcon(item.key)}
                  title={item.label}
                  className={`min-h-[44px] min-w-[44px] px-2.5 rounded-xl border flex items-center justify-center transition-colors ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <ButtonIcon icon={item.key} className="w-4 h-4" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Protocol Selection */}
        <div className="space-y-1.5">
          <span className="text-xs font-semibold text-slate-700 block">
            صيغة الأمر (IR Protocol)
          </span>
          <div className="flex flex-wrap gap-1.5">
            {PROTOCOLS.map((proto) => (
              <button
                key={proto}
                type="button"
                onClick={() => setProtocol(proto)}
                className={`min-h-[44px] px-3.5 rounded-xl border font-mono text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  protocol === proto
                    ? 'bg-orange-600 text-white border-orange-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {proto}
              </button>
            ))}
          </div>
        </div>

        {/* Hex Code OR Raw Timings */}
        {protocol !== 'RAW' ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="btn-hex-input"
                className="text-xs font-semibold text-slate-700"
              >
                كود الأمر الست عشري (Hex Command)
              </label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleGenerateRandomHex}
                  className="text-xs text-orange-700 hover:underline font-medium"
                >
                  توليد كود تجريبي
                </button>
                <button
                  type="button"
                  onClick={handleLoadCurrentPulsesAsRaw}
                  className="text-xs text-slate-600 hover:underline"
                >
                  تحويل إلى نبضات RAW
                </button>
              </div>
            </div>
            <input
              id="btn-hex-input"
              type="text"
              dir="ltr"
              value={hexCode}
              onChange={(e) => setHexCode(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-600"
              placeholder="0x00FF02FD"
            />
          </div>
        ) : (
          <div className="space-y-1.5">
            <label
              htmlFor="btn-raw-input"
              className="text-xs font-semibold text-slate-700 block"
            >
              مصفوفة النبضات الخام بالميكروثانية (Mark, Space, ...)
            </label>
            <textarea
              id="btn-raw-input"
              dir="ltr"
              rows={3}
              value={rawTimings}
              onChange={(e) => setRawTimings(e.target.value)}
              className="w-full p-3 rounded-xl border border-slate-300 font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-600"
              placeholder="9000, 4500, 560, 560, 560, 1690..."
            />
          </div>
        )}

        {/* Per-Button Carrier Frequency Override & Repeat Count */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={useCustomFreq}
                onChange={(e) => setUseCustomFreq(e.target.checked)}
                className="w-4 h-4 accent-orange-600 rounded"
              />
              <span>تردد خاص لهذا الزر فقط</span>
            </label>

            {useCustomFreq ? (
              <div className="flex items-center gap-2" dir="ltr">
                <input
                  type="number"
                  step="0.5"
                  min="20"
                  max="60"
                  value={customFreqKhz}
                  onChange={(e) => setCustomFreqKhz(e.target.value)}
                  className="w-24 min-h-[40px] px-2.5 rounded-lg border border-slate-300 bg-white font-mono text-sm text-center tabular-nums"
                />
                <span className="text-xs font-mono text-slate-500">kHz</span>
              </div>
            ) : (
              <p className="text-xs text-slate-500 font-mono tabular-nums">
                يرث التردد اليدوي للريموت ({profileFreqKhz.toFixed(1)} kHz)
              </p>
            )}
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <span className="text-xs font-semibold text-slate-800 block">
              عدد تكرار النبضة عند الضغط
            </span>
            <div className="flex gap-1.5">
              {[1, 2, 3].map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => setRepeatCount(count)}
                  className={`flex-1 min-h-[40px] rounded-lg border font-mono text-xs font-medium transition-colors ${
                    repeatCount === count
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {count}x
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Generated Pronto Hex Preview */}
        <div className="bg-slate-900 text-slate-200 rounded-xl p-3 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums">
            <span>Pronto Hex Output</span>
            <span>
              {effectiveFreq.toFixed(1)} kHz · {previewPulses.length} pulses ·{' '}
              {previewDurationMs} ms
            </span>
          </div>
          <div
            dir="ltr"
            className="font-mono text-[11px] text-orange-300 break-all max-h-14 overflow-y-auto leading-relaxed"
          >
            {previewPronto}
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onTest(buildCandidate())}
              className="min-h-[46px] px-4 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-medium hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4 text-orange-600" />
              <span>تجربة الإرسال</span>
            </button>

            {button.isCustomAdded && onDelete ? (
              <button
                type="button"
                onClick={() => onDelete(button.id)}
                className="min-h-[46px] px-3 rounded-xl border border-red-200 text-red-700 hover:bg-red-50 text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-4 h-4" />
                <span>حذف</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setCustomFreqKhz(profileFreqKhz.toFixed(1));
                  setUseCustomFreq(false);
                  setRepeatCount(1);
                }}
                className="min-h-[46px] px-3 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>استعادة التردد</span>
              </button>
            )}
          </div>

          <button
            type="submit"
            className="min-h-[46px] px-5 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 active:scale-[0.99] transition-all flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Check className="w-4 h-4" />
            <span>{savedNotice ? 'تم حفظ الأمر للزر' : 'حفظ الأمر المخصص'}</span>
          </button>
        </div>
      </form>
    </section>
  );
}
