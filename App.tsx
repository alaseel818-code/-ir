import {Database, Radio, SlidersHorizontal, Smartphone, Wrench} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {ButtonCommandEditor} from './components/ButtonCommandEditor';
import {FanVisualizer} from './components/FanVisualizer';
import {FrequencyTuner} from './components/FrequencyTuner';
import {IRDBBrowser} from './components/IRDBBrowser';
import {NecCommandScanner} from './components/NecCommandScanner';
import {ProfileManager} from './components/ProfileManager';
import {RemoteHandset} from './components/RemoteHandset';
import {IRDB_CATALOG, IRDBEntry} from './data/irdb';
import {createInitialFanProfile} from './data/presets';
import {
  FanMode,
  FanProfile,
  FanState,
  IRProtocol,
  OutputChannel,
  RemoteButtonConfig,
  TransmissionRecord,
} from './types/remote';
import {
  computeTotalDurationMs,
  emitAudioIrBurst,
  generatePulses,
  isAndroidBridgeAvailable,
  requestIrSerialPort,
  sendViaWebSerial,
  SerialPortLike,
  toProntoHex,
  transmitViaAndroidBridge,
} from './utils/irEngine';

const STORAGE_PROFILES_KEY = 'ir_fan_profiles_v1';
const STORAGE_ACTIVE_ID_KEY = 'ir_fan_active_id_v1';

type WorkspaceTab = 'remote' | 'frequency' | 'irdb' | 'commands';

function loadInitialProfiles(): FanProfile[] {
  try {
    const raw = localStorage.getItem(STORAGE_PROFILES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as FanProfile[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Fallback to initial preset
  }
  return [createInitialFanProfile()];
}

function loadInitialActiveId(profiles: FanProfile[]): string {
  try {
    const saved = localStorage.getItem(STORAGE_ACTIVE_ID_KEY);
    if (saved && profiles.some((p) => p.id === saved)) {
      return saved;
    }
  } catch {
    // Ignore storage error
  }
  return profiles[0].id;
}

const TIMER_CYCLE = [0, 1, 2, 4, 8];
const MODE_CYCLE: FanMode[] = ['normal', 'natural', 'sleep'];

export default function App() {
  const [profiles, setProfiles] = useState<FanProfile[]>(loadInitialProfiles);
  const [activeProfileId, setActiveProfileId] = useState<string>(() =>
    loadInitialActiveId(profiles)
  );

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) ?? profiles[0],
    [profiles, activeProfileId]
  );

  const [mobileTab, setMobileTab] = useState<WorkspaceTab>(() =>
    activeProfile.isFrequencyCalibrated ? 'remote' : 'frequency'
  );
  const [desktopRightSection, setDesktopRightSection] = useState<
    'frequency' | 'irdb' | 'scanner' | 'profiles'
  >('frequency');

  const [isProgramMode, setIsProgramMode] = useState(false);
  const [editingButtonId, setEditingButtonId] = useState<string | null>(null);

  const [fanState, setFanState] = useState<FanState>({
    powered: false,
    speed: 2,
    maxSpeed: 6,
    turbo: false,
    oscillating: false,
    mode: 'normal',
    timerHours: 0,
    lightOn: false,
    ionizerOn: false,
  });

  const [outputChannel, setOutputChannel] = useState<OutputChannel>(() =>
    isAndroidBridgeAvailable() ? 'android_bridge' : 'visual'
  );
  const [audibleFeedback, setAudibleFeedback] = useState(true);
  const [serialPort, setSerialPort] = useState<SerialPortLike | null>(null);
  const [serialError, setSerialError] = useState<string | null>(null);

  const [isTransmitting, setIsTransmitting] = useState(false);
  const [activeButtonId, setActiveButtonId] = useState<string | null>(null);
  const [history, setHistory] = useState<TransmissionRecord[]>([]);
  const txTimerRef = useRef<number | null>(null);

  // Persist profiles & active profile selection
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PROFILES_KEY, JSON.stringify(profiles));
      localStorage.setItem(STORAGE_ACTIVE_ID_KEY, activeProfile.id);
    } catch {
      // Ignore quota errors
    }
  }, [profiles, activeProfile.id]);

  const updateActiveProfile = useCallback(
    (updater: (current: FanProfile) => FanProfile) => {
      setProfiles((prev) =>
        prev.map((p) => (p.id === activeProfile.id ? updater(p) : p))
      );
    },
    [activeProfile.id]
  );

  const maxSpeedForProfile = useMemo(
    () => (activeProfile.buttons.some((b) => b.role === 'speed_6') ? 6 : 4),
    [activeProfile.buttons]
  );

  const applyFanSimulation = useCallback(
    (btn: RemoteButtonConfig) => {
      setFanState((prev) => {
        switch (btn.role) {
          case 'power':
            return {...prev, powered: !prev.powered, maxSpeed: maxSpeedForProfile};
          case 'speed_up':
            return {
              ...prev,
              powered: true,
              turbo: false,
              maxSpeed: maxSpeedForProfile,
              speed: prev.powered
                ? Math.min(maxSpeedForProfile, prev.speed + 1)
                : prev.speed,
            };
          case 'speed_down':
            return {
              ...prev,
              powered: true,
              turbo: false,
              maxSpeed: maxSpeedForProfile,
              speed: prev.powered ? Math.max(1, prev.speed - 1) : prev.speed,
            };
          case 'speed_1':
            return {...prev, powered: true, turbo: false, speed: 1, maxSpeed: maxSpeedForProfile};
          case 'speed_2':
            return {...prev, powered: true, turbo: false, speed: 2, maxSpeed: maxSpeedForProfile};
          case 'speed_3':
            return {...prev, powered: true, turbo: false, speed: 3, maxSpeed: maxSpeedForProfile};
          case 'speed_4':
            return {...prev, powered: true, turbo: false, speed: 4, maxSpeed: maxSpeedForProfile};
          case 'speed_5':
            return {...prev, powered: true, turbo: false, speed: 5, maxSpeed: 6};
          case 'speed_6':
            return {...prev, powered: true, turbo: false, speed: 6, maxSpeed: 6};
          case 'turbo':
            return {...prev, powered: true, turbo: !prev.turbo, speed: maxSpeedForProfile, maxSpeed: maxSpeedForProfile};
          case 'smart':
            return {...prev, powered: true, mode: prev.mode === 'smart' ? 'normal' : 'smart'};
          case 'sleep':
            return {...prev, powered: true, mode: prev.mode === 'sleep' ? 'normal' : 'sleep'};
          case 'eco_30w':
            return {...prev, powered: true, mode: prev.mode === 'eco30w' ? 'normal' : 'eco30w'};
          case 'breeze':
            return {...prev, powered: true, mode: prev.mode === 'natural' ? 'normal' : 'natural'};
          case 'timer_1h':
            return {...prev, timerHours: prev.timerHours === 1 ? 0 : 1};
          case 'timer_4h':
            return {...prev, timerHours: prev.timerHours === 4 ? 0 : 4};
          case 'timer_8h':
            return {...prev, timerHours: prev.timerHours === 8 ? 0 : 8};
          case 'oscillate':
            return {
              ...prev,
              powered: true,
              oscillating: !prev.oscillating,
            };
          case 'mode': {
            const nextIdx =
              (MODE_CYCLE.indexOf(prev.mode) + 1) % MODE_CYCLE.length;
            return {...prev, powered: true, mode: MODE_CYCLE[nextIdx]};
          }
          case 'timer': {
            const nextIdx =
              (TIMER_CYCLE.indexOf(prev.timerHours) + 1) % TIMER_CYCLE.length;
            return {...prev, timerHours: TIMER_CYCLE[nextIdx]};
          }
          case 'light':
            return {...prev, lightOn: !prev.lightOn};
          case 'ionizer':
            return {...prev, ionizerOn: !prev.ionizerOn};
          default:
            return prev;
        }
      });
    },
    [maxSpeedForProfile]
  );

  const transmitButton = useCallback(
    async (btn: RemoteButtonConfig, updateFan = true) => {
      const effectiveFreqKhz =
        btn.customFreqKhz ?? activeProfile.carrierFreqKhz;
      const pulses = generatePulses(btn.protocol, btn.hexCode, btn.rawTimings);
      const prontoHex = toProntoHex(pulses, effectiveFreqKhz);
      const totalDurationMs = computeTotalDurationMs(pulses, btn.repeatCount);

      if (updateFan) {
        applyFanSimulation(btn);
      }

      setIsTransmitting(true);
      setActiveButtonId(btn.id);
      if (txTimerRef.current) window.clearTimeout(txTimerRef.current);
      txTimerRef.current = window.setTimeout(() => {
        setIsTransmitting(false);
        setActiveButtonId(null);
      }, 240);

      const record: TransmissionRecord = {
        id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: Date.now(),
        buttonId: btn.id,
        buttonLabel: btn.label,
        freqKhz: effectiveFreqKhz,
        protocol: btn.protocol,
        hexCode: btn.protocol === 'RAW' ? 'RAW' : btn.hexCode,
        pulseCount: pulses.length,
        totalDurationMs,
        prontoHex,
        channel: outputChannel,
      };
      setHistory((prev) => [record, ...prev].slice(0, 30));

      try {
        if (outputChannel === 'android_bridge' || isAndroidBridgeAvailable()) {
          transmitViaAndroidBridge(effectiveFreqKhz, pulses, btn.repeatCount);
        }

        if (outputChannel === 'audio_ir') {
          await emitAudioIrBurst(pulses, effectiveFreqKhz, 'ir_dongle');
        } else if (audibleFeedback) {
          await emitAudioIrBurst(pulses, effectiveFreqKhz, 'audible_feedback');
        }

        if (outputChannel === 'web_serial' && serialPort) {
          await sendViaWebSerial(serialPort, {
            freqKhz: effectiveFreqKhz,
            dutyCyclePct: activeProfile.dutyCyclePct,
            protocol: btn.protocol,
            hexCode: btn.hexCode,
            pulses,
            repeatCount: btn.repeatCount,
          });
        }
      } catch {
        // Keep UI responsive if audio/serial/bridge fails
      }
    },
    [
      activeProfile.carrierFreqKhz,
      activeProfile.dutyCyclePct,
      applyFanSimulation,
      audibleFeedback,
      outputChannel,
      serialPort,
    ]
  );

  const handleTestCompatibility = useCallback(() => {
    const powerBtn =
      activeProfile.buttons.find((b) => b.role === 'power') ??
      activeProfile.buttons[0];
    if (powerBtn) {
      transmitButton(
        {...powerBtn, label: 'نبضة اختبار التوافق', customFreqKhz: null},
        false
      );
    }
  }, [activeProfile.buttons, transmitButton]);

  const handleConfirmCalibration = useCallback(() => {
    updateActiveProfile((p) => ({...p, isFrequencyCalibrated: true}));
    setMobileTab('remote');
  }, [updateActiveProfile]);

  const handleConnectSerial = async () => {
    setSerialError(null);
    try {
      const port = await requestIrSerialPort();
      if (port) {
        setSerialPort(port);
      } else {
        setSerialError('المتصفح الحالي لا يدعم Web Serial. استخدم Chrome أو Edge.');
      }
    } catch {
      setSerialError('لم يتم تحديد منفذ USB أو تم إلغاء الاتصال.');
    }
  };

  const handleDisconnectSerial = async () => {
    if (serialPort) {
      try {
        await serialPort.close();
      } catch {
        // Ignore close error
      }
      setSerialPort(null);
    }
  };

  const handleSaveButton = (updated: RemoteButtonConfig) => {
    updateActiveProfile((p) => ({
      ...p,
      buttons: p.buttons.map((b) => (b.id === updated.id ? updated : b)),
    }));
  };

  const handleDeleteButton = (buttonId: string) => {
    updateActiveProfile((p) => ({
      ...p,
      buttons: p.buttons.filter((b) => b.id !== buttonId),
    }));
    setEditingButtonId(null);
  };

  const handleAddCustomButton = () => {
    const newBtn: RemoteButtonConfig = {
      id: `btn-custom-${Date.now()}`,
      label: 'زر مخصص',
      role: 'custom',
      icon: 'zap',
      protocol: activeProfile.defaultProtocol,
      hexCode: '0x00FF9867',
      rawTimings: '9000, 4500, 560, 560, 560, 1690, 560, 560',
      customFreqKhz: null,
      repeatCount: 1,
      isCustomized: true,
      isCustomAdded: true,
      updatedAt: Date.now(),
    };
    updateActiveProfile((p) => ({
      ...p,
      buttons: [...p.buttons, newBtn],
    }));
    setIsProgramMode(true);
    setEditingButtonId(newBtn.id);
    setMobileTab('remote');
  };

  const handleApplyIrdbEntry = (entry: IRDBEntry) => {
    updateActiveProfile((p) => ({
      ...p,
      carrierFreqKhz: entry.carrierFreqKhz,
      defaultProtocol: entry.protocol,
      isFrequencyCalibrated: true,
      buttons: entry.buttons.map((b) => ({...b})),
    }));
    setEditingButtonId(null);
    setMobileTab('remote');
  };

  const handleCreateProfileFromIrdb = (entry: IRDBEntry) => {
    const created: FanProfile = {
      id: `fan-irdb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: entry.brand,
      room: entry.model,
      carrierFreqKhz: entry.carrierFreqKhz,
      dutyCyclePct: 33,
      defaultProtocol: entry.protocol,
      isFrequencyCalibrated: true,
      buttons: entry.buttons.map((b) => ({...b})),
    };
    setProfiles((prev) => [...prev, created]);
    setActiveProfileId(created.id);
    setEditingButtonId(null);
    setMobileTab('remote');
  };

  const editingButton = useMemo(
    () => activeProfile.buttons.find((b) => b.id === editingButtonId) ?? null,
    [activeProfile.buttons, editingButtonId]
  );

  const customizedCount = activeProfile.buttons.filter(
    (b) => b.isCustomized
  ).length;

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F5F7] text-slate-900 pb-20 lg:pb-8">
      {/* Top Bar (3-zone contract on desktop, clean compact flow header on mobile) */}
      <header className="bg-white border-b border-slate-200/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Title */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setMobileTab('remote');
            }}
            className="font-display text-lg font-bold text-slate-900 whitespace-nowrap shrink-0"
          >
            تحكم المروحة IR
          </a>

          {/* Zone 2: Concise single-line navigation links */}
          <nav
            aria-label="التنقل الرئيسي"
            className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <button
              type="button"
              onClick={() => {
                setDesktopRightSection('frequency');
                setEditingButtonId(null);
              }}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 py-1 ${
                desktopRightSection === 'frequency' && !editingButton
                  ? 'text-slate-900 underline underline-offset-8 decoration-orange-600 decoration-2'
                  : ''
              }`}
            >
              التردد والتوافق
            </button>

            <button
              type="button"
              onClick={() => {
                setDesktopRightSection('irdb');
                setEditingButtonId(null);
              }}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 py-1 ${
                desktopRightSection === 'irdb' && !editingButton
                  ? 'text-slate-900 underline underline-offset-8 decoration-orange-600 decoration-2'
                  : ''
              }`}
            >
              مكتبة IRDB
            </button>

            <button
              type="button"
              onClick={() => {
                setDesktopRightSection('scanner');
                setEditingButtonId(null);
              }}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 py-1 ${
                desktopRightSection === 'scanner' && !editingButton
                  ? 'text-orange-700 underline underline-offset-8 decoration-orange-600 decoration-2'
                  : ''
              }`}
            >
              مكتشف الأكواد
            </button>

            <button
              type="button"
              onClick={() => {
                setDesktopRightSection('profiles');
                setEditingButtonId(null);
              }}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 py-1 ${
                desktopRightSection === 'profiles' && !editingButton
                  ? 'text-slate-900 underline underline-offset-8 decoration-orange-600 decoration-2'
                  : ''
              }`}
            >
              الأجهزة المحفوظة
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleTestCompatibility}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-medium hover:bg-slate-800 active:scale-[0.98] transition-all flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Radio className="w-4 h-4 text-orange-400" />
              <span>اختبار التردد</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-5 sm:pt-7 space-y-6">
        {/* Initial Unboxed Calibration Strip when not yet calibrated */}
        {!activeProfile.isFrequencyCalibrated && (
          <div className="bg-white border border-orange-200 rounded-2xl p-4 sm:px-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-0.5">
              <div className="text-xs text-orange-700 font-semibold">
                إعداد التوافق الأولي للمروحة
              </div>
              <p className="text-sm text-slate-700">
                اضبط التردد اليدوي ({activeProfile.carrierFreqKhz.toFixed(1)} kHz)
                وأرسل نبضة اختبار للتأكد من استجابة مروحتك قبل حفظ الإعدادات.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setMobileTab('frequency');
                  setDesktopRightSection('frequency');
                  setEditingButtonId(null);
                }}
                className="min-h-[42px] px-4 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                تعديل التردد
              </button>
              <button
                type="button"
                onClick={handleConfirmCalibration}
                className="min-h-[42px] px-4 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 whitespace-nowrap shrink-0"
              >
                اعتماد التردد الحالي
              </button>
            </div>
          </div>
        )}

        {/* Quiet Metadata Summary Line (Zero-Pill Rule) */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 px-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-800">
              {activeProfile.name}
            </span>
            <span aria-hidden="true">·</span>
            <span>{activeProfile.room}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {activeProfile.carrierFreqKhz.toFixed(1)} kHz
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{activeProfile.defaultProtocol}</span>
          </div>
          <div className="flex flex-wrap items-center gap-3 tabular-nums">
            {!activeProfile.buttons.some((b) => b.role === 'turbo') &&
              IRDB_CATALOG[0] && (
                <button
                  type="button"
                  onClick={() => handleApplyIrdbEntry(IRDB_CATALOG[0])}
                  className="text-orange-700 hover:underline font-semibold"
                >
                  تطبيق تخطيط ريموت Jumbo (15 زر)
                </button>
              )}
            <span>
              أزرار بأوامر مخصصة محفوظة: {customizedCount} من{' '}
              {activeProfile.buttons.length}
            </span>
          </div>
        </div>

        {/* Responsive Workspace: Desktop 12-Col Grid / Mobile Tabbed Views */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Column 1: Handheld Remote Handset */}
          <div
            className={`lg:col-span-5 ${
              mobileTab === 'remote' ? 'block' : 'hidden lg:block'
            }`}
          >
            <RemoteHandset
              profile={activeProfile}
              fanState={fanState}
              isProgramMode={isProgramMode}
              isTransmitting={isTransmitting}
              activeButtonId={activeButtonId}
              selectedEditButtonId={editingButtonId}
              onToggleProgramMode={(next) => {
                setIsProgramMode(next);
                if (!next) setEditingButtonId(null);
              }}
              onPressButton={(btn) => transmitButton(btn, true)}
              onEditButton={(btn) => setEditingButtonId(btn.id)}
              onAddCustomButton={handleAddCustomButton}
              onOpenFrequencyTab={() => {
                setMobileTab('frequency');
                setDesktopRightSection('frequency');
                setEditingButtonId(null);
              }}
            />
          </div>

          {/* Column 2: Workbench (Button Editor / Frequency Tuner / Fan Visualizer / Profiles) */}
          <div className="lg:col-span-7 space-y-6">
            {/* Button Custom Command Editor (shown whenever a button is selected in Program Mode) */}
            {editingButton && (
              <div
                className={
                  mobileTab === 'remote' || mobileTab === 'commands'
                    ? 'block'
                    : 'hidden lg:block'
                }
              >
                <ButtonCommandEditor
                  key={editingButton.id}
                  button={editingButton}
                  profileFreqKhz={activeProfile.carrierFreqKhz}
                  onSave={handleSaveButton}
                  onTest={(candidate) => transmitButton(candidate, false)}
                  onDelete={
                    editingButton.isCustomAdded ? handleDeleteButton : undefined
                  }
                  onClose={() => setEditingButtonId(null)}
                />
              </div>
            )}

            {/* Manual Frequency Tuner */}
            <div
              className={`${
                mobileTab === 'frequency' ? 'block' : 'hidden'
              } ${
                desktopRightSection === 'frequency' && !editingButton
                  ? 'lg:block'
                  : 'lg:hidden'
              }`}
            >
              <FrequencyTuner
                key={activeProfile.id}
                profile={activeProfile}
                outputChannel={outputChannel}
                audibleFeedback={audibleFeedback}
                serialConnected={serialPort !== null}
                serialError={serialError}
                onChangeFrequency={(khz) =>
                  updateActiveProfile((p) => ({
                    ...p,
                    carrierFreqKhz: khz,
                    isFrequencyCalibrated: false,
                  }))
                }
                onChangeProtocol={(protocol: IRProtocol) =>
                  updateActiveProfile((p) => ({
                    ...p,
                    defaultProtocol: protocol,
                    buttons: p.buttons.map((b) =>
                      b.isCustomized ? b : {...b, protocol}
                    ),
                  }))
                }
                onChangeDutyCycle={(dutyCyclePct) =>
                  updateActiveProfile((p) => ({...p, dutyCyclePct}))
                }
                onTestCompatibility={handleTestCompatibility}
                onConfirmCalibration={handleConfirmCalibration}
                onChangeOutputChannel={setOutputChannel}
                onToggleAudibleFeedback={() =>
                  setAudibleFeedback((prev) => !prev)
                }
                onConnectSerial={handleConnectSerial}
                onDisconnectSerial={handleDisconnectSerial}
              />
            </div>

            {/* IRDB Fan Database & .ir Importer */}
            <div
              className={`${
                mobileTab === 'irdb' ? 'block' : 'hidden'
              } ${
                desktopRightSection === 'irdb' && !editingButton
                  ? 'lg:block'
                  : 'lg:hidden'
              }`}
            >
              <IRDBBrowser
                onTestPresetButton={(btn, freqKhz) =>
                  transmitButton({...btn, customFreqKhz: freqKhz}, false)
                }
                onApplyToCurrentProfile={handleApplyIrdbEntry}
                onCreateProfileFromEntry={handleCreateProfileFromIrdb}
                onImportIrFileProfile={(imported) => {
                  setProfiles((prev) => [...prev, imported]);
                  setActiveProfileId(imported.id);
                  setEditingButtonId(null);
                  setMobileTab('remote');
                }}
              />
            </div>

            {/* NEC Byte Scanner for discovering individual Jumbo/Chinese buttons */}
            <div
              className={`${
                mobileTab === 'irdb' ? 'block' : 'hidden'
              } ${
                desktopRightSection === 'scanner' && !editingButton
                  ? 'lg:block'
                  : 'lg:hidden'
              }`}
            >
              <NecCommandScanner
                profile={activeProfile}
                onTransmitTestCode={(hexCode, label, freqKhz) =>
                  transmitButton(
                    {
                      id: 'scanner-probe',
                      label,
                      role: 'custom',
                      icon: 'zap',
                      protocol: 'NEC',
                      hexCode,
                      rawTimings: '',
                      customFreqKhz: freqKhz,
                      repeatCount: 1,
                      isCustomized: false,
                    },
                    false
                  )
                }
                onAssignCodeToButton={(buttonId, hexCode, freqKhz) => {
                  updateActiveProfile((p) => ({
                    ...p,
                    defaultProtocol: 'NEC',
                    isFrequencyCalibrated: true,
                    buttons: p.buttons.map((b) =>
                      b.id === buttonId
                        ? {
                            ...b,
                            protocol: 'NEC',
                            hexCode,
                            customFreqKhz:
                              freqKhz === p.carrierFreqKhz ? null : freqKhz,
                            isCustomized: true,
                            updatedAt: Date.now(),
                          }
                        : b
                    ),
                  }));
                }}
              />
            </div>

            {/* Saved Fan Profiles & Custom Buttons Directory */}
            <div
              className={`${
                mobileTab === 'commands' ? 'block' : 'hidden'
              } ${
                desktopRightSection === 'profiles' && !editingButton
                  ? 'lg:block'
                  : 'lg:hidden'
              }`}
            >
              <ProfileManager
                profiles={profiles}
                activeProfileId={activeProfile.id}
                onSelectProfile={(id) => {
                  setActiveProfileId(id);
                  setEditingButtonId(null);
                }}
                onCreateProfile={(name, room, freq) => {
                  const created = createInitialFanProfile(name, room, freq);
                  setProfiles((prev) => [...prev, created]);
                  setActiveProfileId(created.id);
                  setEditingButtonId(null);
                }}
                onDeleteProfile={(id) => {
                  setProfiles((prev) => {
                    const next = prev.filter((p) => p.id !== id);
                    if (activeProfileId === id && next[0]) {
                      setActiveProfileId(next[0].id);
                    }
                    return next;
                  });
                }}
                onImportProfile={(imported) => {
                  setProfiles((prev) => [...prev, imported]);
                  setActiveProfileId(imported.id);
                }}
              />
            </div>

            {/* Fan Live Simulation & IR Waveform Oscilloscope */}
            <div
              className={
                mobileTab === 'remote' || mobileTab === 'commands'
                  ? 'block'
                  : 'hidden lg:block'
              }
            >
              <FanVisualizer
                fanState={fanState}
                lastTransmission={history[0] ?? null}
                history={history}
                isTransmitting={isTransmitting}
                onClearHistory={() => setHistory([])}
              />
            </div>
          </div>
        </div>
      </main>

      {/* Mobile Fixed Bottom Navigation Bar (single fixed element <= 10% viewport height) */}
      <nav
        aria-label="أقسام التطبيق"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 items-center"
      >
        <button
          type="button"
          onClick={() => setMobileTab('remote')}
          className={`h-full flex flex-col items-center justify-center gap-1 transition-colors ${
            mobileTab === 'remote'
              ? 'text-orange-600 font-semibold'
              : 'text-slate-500'
          }`}
        >
          <Smartphone className="w-5 h-5" />
          <span className="text-[11px] whitespace-nowrap">الريموت</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('frequency')}
          className={`h-full flex flex-col items-center justify-center gap-1 transition-colors ${
            mobileTab === 'frequency'
              ? 'text-orange-600 font-semibold'
              : 'text-slate-500'
          }`}
        >
          <SlidersHorizontal className="w-5 h-5" />
          <span className="text-[11px] whitespace-nowrap">التردد</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('irdb')}
          className={`h-full flex flex-col items-center justify-center gap-1 transition-colors ${
            mobileTab === 'irdb'
              ? 'text-orange-600 font-semibold'
              : 'text-slate-500'
          }`}
        >
          <Database className="w-5 h-5" />
          <span className="text-[11px] whitespace-nowrap">مكتبة IRDB</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('commands')}
          className={`h-full flex flex-col items-center justify-center gap-1 transition-colors ${
            mobileTab === 'commands'
              ? 'text-orange-600 font-semibold'
              : 'text-slate-500'
          }`}
        >
          <Wrench className="w-5 h-5" />
          <span className="text-[11px] whitespace-nowrap">الأجهزة</span>
        </button>
      </nav>
    </div>
  );
}
