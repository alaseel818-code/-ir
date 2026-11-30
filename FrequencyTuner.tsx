import {Check, Copy, Minus, Plus, Radio, Smartphone, Usb, Volume2} from 'lucide-react';
import {useState} from 'react';
import {STANDARD_CARRIER_FREQUENCIES} from '../data/presets';
import {FanProfile, IRProtocol, OutputChannel} from '../types/remote';
import {
  ANDROID_KOTLIN_BRIDGE_SNIPPET,
  ANDROID_MANIFEST_SNIPPET,
  getAndroidEmitterStatus,
  isWebSerialSupported,
} from '../utils/irEngine';

interface FrequencyTunerProps {
  profile: FanProfile;
  outputChannel: OutputChannel;
  audibleFeedback: boolean;
  serialConnected: boolean;
  serialError: string | null;
  onChangeFrequency: (khz: number) => void;
  onChangeProtocol: (protocol: IRProtocol) => void;
  onChangeDutyCycle: (dutyPct: number) => void;
  onTestCompatibility: () => void;
  onConfirmCalibration: () => void;
  onChangeOutputChannel: (channel: OutputChannel) => void;
  onToggleAudibleFeedback: () => void;
  onConnectSerial: () => void;
  onDisconnectSerial: () => void;
}

const PROTOCOLS: {id: IRProtocol; label: string; desc: string}[] = [
  {id: 'NEC', label: 'NEC', desc: 'الأكثر شيوعاً في المراوح المنزلية'},
  {id: 'RC5', label: 'RC5', desc: 'تشفير فيليبس / مراوح السقف'},
  {id: 'RC6', label: 'RC6', desc: 'إطارات موسعة 20-بت'},
  {id: 'SIRC', label: 'Sony SIRC', desc: 'مراوح البرج وبعض الأجهزة اليابانية'},
  {id: 'RAW', label: 'RAW', desc: 'نبضات ميكروثانية مخصصة بالكامل'},
];

const DUTY_CYCLES = [25, 33, 50];

export function FrequencyTuner({
  profile,
  outputChannel,
  audibleFeedback,
  serialConnected,
  serialError,
  onChangeFrequency,
  onChangeProtocol,
  onChangeDutyCycle,
  onTestCompatibility,
  onConfirmCalibration,
  onChangeOutputChannel,
  onToggleAudibleFeedback,
  onConnectSerial,
  onDisconnectSerial,
}: FrequencyTunerProps) {
  const [manualInput, setManualInput] = useState<string>(
    profile.carrierFreqKhz.toFixed(1)
  );
  const [testSent, setTestSent] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'manifest' | 'kotlin' | null>(null);

  const androidStatus = getAndroidEmitterStatus();

  const handleCopySnippet = async (
    key: 'manifest' | 'kotlin',
    content: string
  ) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const applyFrequency = (nextKhz: number) => {
    const clamped = Math.max(20, Math.min(60, Math.round(nextKhz * 10) / 10));
    setManualInput(clamped.toFixed(1));
    onChangeFrequency(clamped);
  };

  const handleManualInputBlur = () => {
    const parsed = Number.parseFloat(manualInput);
    if (!Number.isNaN(parsed)) {
      applyFrequency(parsed);
    } else {
      setManualInput(profile.carrierFreqKhz.toFixed(1));
    }
  };

  const handleTestClick = () => {
    onTestCompatibility();
    setTestSent(true);
    window.setTimeout(() => setTestSent(false), 1800);
  };

  const serialSupported = isWebSerialSupported();

  return (
    <section
      aria-labelledby="frequency-tuner-heading"
      className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>الخطوة الأولى</span>
            <span aria-hidden="true">·</span>
            <span>ضبط التردد الحامل للأشعة تحت الحمراء</span>
          </div>
          <h2
            id="frequency-tuner-heading"
            className="text-xl font-bold text-slate-900"
          >
            تحديد التردد اليدوي وتوافق الجهاز
          </h2>
        </div>

        <div className="text-left">
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {profile.carrierFreqKhz.toFixed(1)}{' '}
            <span className="text-sm font-normal text-slate-500">kHz</span>
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            {profile.isFrequencyCalibrated ? (
              <span className="text-emerald-700 font-medium inline-flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                متوافق ومحفوظ
              </span>
            ) : (
              <span className="text-orange-700 font-medium">
                بانتظار اختبار التوافق
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Precision Manual Frequency Control */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label
            htmlFor="freq-slider"
            className="text-sm font-semibold text-slate-800"
          >
            التردد اليدوي (20.0 – 60.0 kHz)
          </label>

          <div className="flex items-center gap-2" dir="ltr">
            <button
              type="button"
              onClick={() => applyFrequency(profile.carrierFreqKhz - 0.1)}
              aria-label="إنقاص التردد بمقدار 0.1 كيلوهرتز"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 active:scale-95 transition-transform"
            >
              <Minus className="w-4 h-4" />
            </button>

            <div className="relative">
              <input
                type="number"
                step="0.1"
                min="20"
                max="60"
                aria-label="إدخال التردد بالكيلوهرتز"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                onBlur={handleManualInputBlur}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleManualInputBlur();
                }}
                className="w-24 min-h-[44px] text-center font-mono text-base font-semibold bg-white border border-slate-300 rounded-xl px-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-600 tabular-nums"
              />
            </div>

            <button
              type="button"
              onClick={() => applyFrequency(profile.carrierFreqKhz + 0.1)}
              aria-label="زيادة التردد بمقدار 0.1 كيلوهرتز"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 active:scale-95 transition-transform"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div dir="ltr" className="space-y-1.5">
          <input
            id="freq-slider"
            type="range"
            min={20}
            max={60}
            step={0.1}
            value={profile.carrierFreqKhz}
            onChange={(e) => applyFrequency(Number.parseFloat(e.target.value))}
            className="w-full h-2.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-orange-600"
          />
          <div className="flex justify-between text-[11px] font-mono text-slate-400 tabular-nums">
            <span>20 kHz</span>
            <span>30 kHz</span>
            <span>38 kHz</span>
            <span>45 kHz</span>
            <span>60 kHz</span>
          </div>
        </div>

        {/* Standard Reference Frequencies */}
        <div className="space-y-2">
          <span className="text-xs font-medium text-slate-500 block">
            ترددات مرجعية سريعة للمراوح المنزلية
          </span>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {STANDARD_CARRIER_FREQUENCIES.map((item) => {
              const active = Math.abs(profile.carrierFreqKhz - item.khz) < 0.05;
              return (
                <button
                  key={item.khz}
                  type="button"
                  onClick={() => applyFrequency(item.khz)}
                  title={item.note}
                  className={`min-h-[44px] px-2 py-2 rounded-xl border text-center transition-colors whitespace-nowrap shrink-0 font-mono text-xs font-medium tabular-nums ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {item.khz.toFixed(1)} kHz
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Protocol & Duty Cycle */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
        <div className="space-y-2">
          <span className="text-xs font-semibold text-slate-700 block">
            بروتوكول الإشارة الافتراضي
          </span>
          <div className="flex flex-wrap gap-1.5">
            {PROTOCOLS.map((proto) => {
              const active = profile.defaultProtocol === proto.id;
              return (
                <button
                  key={proto.id}
                  type="button"
                  onClick={() => onChangeProtocol(proto.id)}
                  title={proto.desc}
                  className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-mono font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-orange-600 text-white border-orange-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {proto.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <span className="text-xs font-semibold text-slate-700 block">
            نسبة دورة التشغيل (Duty Cycle)
          </span>
          <div className="flex gap-2">
            {DUTY_CYCLES.map((duty) => {
              const active = profile.dutyCyclePct === duty;
              return (
                <button
                  key={duty}
                  type="button"
                  onClick={() => onChangeDutyCycle(duty)}
                  className={`flex-1 min-h-[44px] px-3 py-2 rounded-xl text-xs font-mono font-medium border transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {duty}%
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Compatibility Test & Lock Actions */}
      <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-slate-100">
        <button
          type="button"
          onClick={handleTestClick}
          className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 active:scale-[0.99] transition-all flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
        >
          <Radio className="w-4 h-4 text-orange-400" />
          <span>
            {testSent
              ? `تم إرسال نبضة اختبار (${profile.carrierFreqKhz.toFixed(1)} kHz)`
              : 'إرسال إشارة توافق تجريبية'}
          </span>
        </button>

        <button
          type="button"
          onClick={onConfirmCalibration}
          className={`min-h-[48px] px-5 py-2.5 rounded-xl text-sm font-medium border transition-all flex items-center justify-center gap-2 whitespace-nowrap shrink-0 ${
            profile.isFrequencyCalibrated
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-orange-600 text-white border-orange-600 hover:bg-orange-700'
          }`}
        >
          <Check className="w-4 h-4" />
          <span>
            {profile.isFrequencyCalibrated
              ? 'التردد معتمد للمروحة'
              : 'تأكيد التوافق وحفظ التردد'}
          </span>
        </button>
      </div>

      {/* Output Hardware Bridge Selection */}
      <div className="pt-3 border-t border-slate-100 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700">
            منفذ إرسال الأشعة تحت الحمراء
          </span>

          <button
            type="button"
            onClick={onToggleAudibleFeedback}
            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              audibleFeedback
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>{audibleFeedback ? 'صوت النبضة: مفعل' : 'صوت النبضة: صامت'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onChangeOutputChannel('android_bridge')}
            className={`min-h-[52px] px-3.5 py-2.5 rounded-xl border text-xs font-medium text-right transition-colors ${
              outputChannel === 'android_bridge'
                ? 'bg-orange-50 border-orange-300 text-orange-950'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <div className="font-semibold flex items-center justify-between gap-1">
              <span>جسر أندرويد APK (عدسة الهاتف)</span>
              <Smartphone className="w-3.5 h-3.5 text-orange-600" />
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {androidStatus.connected
                ? androidStatus.hasEmitter
                  ? 'متصل بعدسة الهاتف المدمجة'
                  : 'الجسر متصل (لا توجد عدسة IR)'
                : 'تفعيل ConsumerIrManager عند التصدير لـ APK'}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChangeOutputChannel('visual')}
            className={`min-h-[52px] px-3.5 py-2.5 rounded-xl border text-xs font-medium text-right transition-colors ${
              outputChannel === 'visual'
                ? 'bg-orange-50 border-orange-300 text-orange-950'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <div className="font-semibold">مولد الإشارة والاختبار</div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              توليد نبضات IR و Pronto Hex
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChangeOutputChannel('audio_ir')}
            className={`min-h-[52px] px-3.5 py-2.5 rounded-xl border text-xs font-medium text-right transition-colors ${
              outputChannel === 'audio_ir'
                ? 'bg-orange-50 border-orange-300 text-orange-950'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <div className="font-semibold">محول الصوت 3.5mm IR</div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              موجة تفاضلية عبر منفذ السماعة
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              onChangeOutputChannel('web_serial');
              if (!serialConnected && serialSupported) {
                onConnectSerial();
              }
            }}
            className={`min-h-[52px] px-3.5 py-2.5 rounded-xl border text-xs font-medium text-right transition-colors ${
              outputChannel === 'web_serial'
                ? 'bg-orange-50 border-orange-300 text-orange-950'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <div className="font-semibold flex items-center justify-between gap-1">
              <span>مرسل USB / Web Serial</span>
              <Usb className="w-3.5 h-3.5 text-slate-500" />
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {serialConnected
                ? 'متصل بالمرسل الخارجي'
                : serialSupported
                  ? 'ESP32 / Arduino IR Bridge'
                  : 'غير مدعوم في هذا المتصفح'}
            </div>
          </button>
        </div>

        {outputChannel === 'android_bridge' && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-800">
                {androidStatus.connected
                  ? 'تم ربط جسر AndroidIR بنجاح'
                  : 'جاهز للربط داخل APK (واجهة window.AndroidIR)'}
              </span>
              {androidStatus.rangesText && (
                <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                  {androidStatus.rangesText}
                </span>
              )}
            </div>

            <p className="text-slate-600 leading-relaxed">
              يرسل التطبيق التردد (بالهرتز) ومصفوفة النبضات مباشرة إلى{' '}
              <span className="font-mono font-semibold">window.AndroidIR.transmit(freqHz, pulsesJson)</span>.
              عند بناء الـ APK في Android Studio أضف الإذن وكود الـ Kotlin التاليين:
            </p>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] text-slate-700 font-semibold">
                  1. AndroidManifest.xml
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleCopySnippet('manifest', ANDROID_MANIFEST_SNIPPET)
                  }
                  className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-100 flex items-center gap-1"
                >
                  {copiedKey === 'manifest' ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" />
                      <span>تم النسخ</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>نسخ الإذن</span>
                    </>
                  )}
                </button>
              </div>
              <pre
                dir="ltr"
                className="bg-slate-900 text-slate-100 rounded-xl p-3 font-mono text-[11px] overflow-x-auto leading-relaxed"
              >
                {ANDROID_MANIFEST_SNIPPET}
              </pre>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] text-slate-700 font-semibold">
                  2. MainActivity.kt + AndroidIRBridge
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleCopySnippet('kotlin', ANDROID_KOTLIN_BRIDGE_SNIPPET)
                  }
                  className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-100 flex items-center gap-1"
                >
                  {copiedKey === 'kotlin' ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" />
                      <span>تم النسخ</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>نسخ كود Kotlin</span>
                    </>
                  )}
                </button>
              </div>
              <pre
                dir="ltr"
                className="bg-slate-900 text-slate-100 rounded-xl p-3 font-mono text-[11px] overflow-x-auto max-h-56 leading-relaxed"
              >
                {ANDROID_KOTLIN_BRIDGE_SNIPPET}
              </pre>
            </div>
          </div>
        )}

        {outputChannel === 'web_serial' && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs">
            <span className="text-slate-600">
              {serialConnected
                ? 'المنفذ التسلسلي متصل وجاهز لإرسال أوامر IR_SEND.'
                : 'قم بتوصيل مرسل IR عبر USB ثم اضغط لربط المنفذ.'}
            </span>
            {serialSupported && (
              <button
                type="button"
                onClick={serialConnected ? onDisconnectSerial : onConnectSerial}
                className="min-h-[36px] px-3 py-1 rounded-lg bg-slate-900 text-white font-medium hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {serialConnected ? 'قطع الاتصال' : 'ربط منفذ USB'}
              </button>
            )}
          </div>
        )}

        {serialError && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
            {serialError}
          </p>
        )}
      </div>
    </section>
  );
}
