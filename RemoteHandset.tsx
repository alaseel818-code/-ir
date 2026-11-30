import {Edit3, Plus, SlidersHorizontal} from 'lucide-react';
import {FanProfile, FanState, RemoteButtonConfig} from '../types/remote';
import {ButtonIcon} from './ButtonIcon';

interface RemoteHandsetProps {
  profile: FanProfile;
  fanState: FanState;
  isProgramMode: boolean;
  isTransmitting: boolean;
  activeButtonId: string | null;
  selectedEditButtonId: string | null;
  onToggleProgramMode: (programMode: boolean) => void;
  onPressButton: (button: RemoteButtonConfig) => void;
  onEditButton: (button: RemoteButtonConfig) => void;
  onAddCustomButton: () => void;
  onOpenFrequencyTab?: () => void;
}

const DIAL_RING_ANGLES: Record<string, number> = {
  speed_1: 30,
  speed_2: 90,
  speed_3: 150,
  speed_4: 210,
  speed_5: 270,
  speed_6: 330,
};

export function RemoteHandset({
  profile,
  fanState,
  isProgramMode,
  isTransmitting,
  activeButtonId,
  selectedEditButtonId,
  onToggleProgramMode,
  onPressButton,
  onEditButton,
  onAddCustomButton,
  onOpenFrequencyTab,
}: RemoteHandsetProps) {
  const byRole = (role: RemoteButtonConfig['role']) =>
    profile.buttons.find((b) => b.role === role);

  const isJumboDialLayout = Boolean(
    byRole('speed_5') && byRole('speed_6') && byRole('turbo')
  );

  const handleTap = (btn: RemoteButtonConfig) => {
    if (isProgramMode) {
      onEditButton(btn);
    } else {
      onPressButton(btn);
    }
  };

  const renderButtonMeta = (btn: RemoteButtonConfig) => {
    const effectiveFreq = btn.customFreqKhz ?? profile.carrierFreqKhz;
    return (
      <span className="block text-[9px] font-mono text-slate-400 tabular-nums truncate max-w-full">
        {btn.protocol === 'RAW' ? 'RAW' : btn.hexCode.replace('0x', '')} ·{' '}
        {effectiveFreq.toFixed(1)}k
      </span>
    );
  };

  const isSelectedForEdit = (id: string) =>
    isProgramMode && selectedEditButtonId === id;

  // Layout A: Authentic Jumbo 15-button circular dial layout
  const powerBtn = byRole('power');
  const smartBtn = byRole('smart');
  const turboBtn = byRole('turbo');
  const dialSpeeds = [
    byRole('speed_1'),
    byRole('speed_2'),
    byRole('speed_3'),
    byRole('speed_4'),
    byRole('speed_5'),
    byRole('speed_6'),
  ].filter((b): b is RemoteButtonConfig => Boolean(b));

  const timerRow = [byRole('timer_1h'), byRole('timer_4h'), byRole('timer_8h')].filter(
    (b): b is RemoteButtonConfig => Boolean(b)
  );
  const featureRow = [byRole('sleep'), byRole('eco_30w'), byRole('breeze')].filter(
    (b): b is RemoteButtonConfig => Boolean(b)
  );

  const jumboAssignedIds = new Set(
    [
      powerBtn?.id,
      smartBtn?.id,
      turboBtn?.id,
      ...dialSpeeds.map((b) => b.id),
      ...timerRow.map((b) => b.id),
      ...featureRow.map((b) => b.id),
    ].filter(Boolean)
  );

  const jumboExtraButtons = profile.buttons.filter(
    (b) => !jumboAssignedIds.has(b.id)
  );

  // Layout B: Generic Fan Remote layout
  const speedDownBtn = byRole('speed_down');
  const speedUpBtn = byRole('speed_up');
  const coreControls = profile.buttons.filter((b) =>
    ['oscillate', 'mode', 'timer'].includes(b.role)
  );
  const directSpeeds = profile.buttons.filter((b) =>
    ['speed_1', 'speed_2', 'speed_3', 'speed_4'].includes(b.role)
  );
  const extraButtons = profile.buttons.filter(
    (b) =>
      ![
        'power',
        'speed_up',
        'speed_down',
        'oscillate',
        'mode',
        'timer',
        'speed_1',
        'speed_2',
        'speed_3',
        'speed_4',
      ].includes(b.role)
  );

  return (
    <div className="flex flex-col items-center">
      {/* Mode Switcher above handset */}
      <div className="w-full max-w-[380px] mb-3 flex items-center gap-1 p-1 bg-slate-200/80 rounded-xl">
        <button
          type="button"
          onClick={() => onToggleProgramMode(false)}
          className={`flex-1 min-h-[44px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
            !isProgramMode
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          وضع التحكم
        </button>
        <button
          type="button"
          onClick={() => onToggleProgramMode(true)}
          className={`flex-1 min-h-[44px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
            isProgramMode
              ? 'bg-orange-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Edit3 className="w-3.5 h-3.5" />
          <span>تخصيص وحفظ الأزرار</span>
        </button>
      </div>

      {isProgramMode && (
        <p className="w-full max-w-[380px] text-xs text-orange-900 bg-orange-50 border border-orange-200 rounded-xl px-3.5 py-2.5 mb-3 text-center">
          اضغط على أي زر في الريموت لتعديل أمره المخصص أو تردده وحفظه.
        </p>
      )}

      {/* Physical Remote Handset Shell */}
      <div className="w-full max-w-[380px] bg-[#181B20] text-slate-100 rounded-[30px] border border-slate-700/80 shadow-xl p-5 space-y-5">
        {/* Top IR Emitter Window */}
        <div className="flex items-center justify-between px-2">
          <span className="text-[11px] font-mono text-slate-400 tabular-nums">
            IR-TX
          </span>

          <div
            aria-label="عدسة إرسال الأشعة تحت الحمراء"
            className={`w-8 h-3.5 rounded-full border transition-all duration-150 ${
              isTransmitting
                ? 'bg-red-500 border-red-300 shadow-[0_0_18px_rgba(239,68,68,0.95)]'
                : 'bg-[#2A1012] border-slate-700'
            }`}
          />

          {onOpenFrequencyTab ? (
            <button
              type="button"
              onClick={onOpenFrequencyTab}
              className="text-[11px] font-mono text-orange-400 hover:text-orange-300 inline-flex items-center gap-1 tabular-nums"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>{profile.carrierFreqKhz.toFixed(1)} kHz</span>
            </button>
          ) : (
            <span className="text-[11px] font-mono text-slate-400 tabular-nums">
              {profile.carrierFreqKhz.toFixed(1)} kHz
            </span>
          )}
        </div>

        {/* Recessed LCD Status Screen */}
        <div className="bg-[#0F1318] border border-slate-700/80 rounded-2xl p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-200 truncate">
              {profile.name}
            </span>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
              {profile.defaultProtocol} · {profile.dutyCyclePct}%
            </span>
          </div>

          <div className="flex items-baseline justify-between gap-2 pt-1 border-t border-slate-800/80">
            <div className="text-sm font-semibold text-sky-400">
              {fanState.powered
                ? fanState.turbo
                  ? 'تعمل · TURBO'
                  : `تعمل · السرعة ${fanState.speed}`
                : 'في وضع الاستعداد'}
            </div>
            <div className="font-mono text-xs text-slate-400 tabular-nums">
              {fanState.timerHours > 0 ? `مؤقت ${fanState.timerHours}H` : 'مستمر'}
            </div>
          </div>
        </div>

        {isJumboDialLayout ? (
          <>
            {/* Jumbo Top Row: Power (Left) & SMART (Right) */}
            <div className="flex items-center justify-between gap-4 px-2" dir="ltr">
              {powerBtn && (
                <button
                  type="button"
                  onClick={() => handleTap(powerBtn)}
                  className={`min-h-[56px] min-w-[72px] rounded-full border px-4 py-2 flex flex-col items-center justify-center gap-0.5 transition-all active:scale-95 ${
                    isSelectedForEdit(powerBtn.id)
                      ? 'ring-2 ring-orange-400 border-orange-500 bg-orange-950/60'
                      : activeButtonId === powerBtn.id
                        ? 'bg-red-600 border-red-400 text-white'
                        : fanState.powered
                          ? 'bg-red-600/90 border-red-500 text-white hover:bg-red-600'
                          : 'bg-[#262B34] border-slate-600 text-red-400 hover:bg-[#2F3540]'
                  }`}
                >
                  <ButtonIcon icon="power" className="w-5 h-5" />
                  {isProgramMode && renderButtonMeta(powerBtn)}
                </button>
              )}

              {smartBtn && (
                <button
                  type="button"
                  onClick={() => handleTap(smartBtn)}
                  className={`min-h-[56px] min-w-[84px] rounded-full border px-4 py-2 flex flex-col items-center justify-center gap-0.5 transition-all active:scale-95 ${
                    isSelectedForEdit(smartBtn.id)
                      ? 'ring-2 ring-orange-400 border-orange-500 bg-orange-950/60'
                      : activeButtonId === smartBtn.id
                        ? 'bg-orange-600 border-orange-400 text-white'
                        : fanState.powered && fanState.mode === 'smart'
                          ? 'bg-sky-600/25 border-sky-400 text-sky-200'
                          : 'bg-[#262B34] border-slate-600 text-slate-200 hover:bg-[#2F3540]'
                  }`}
                >
                  <span className="font-mono text-xs font-semibold tracking-wide">
                    {smartBtn.label}
                  </span>
                  {isProgramMode && renderButtonMeta(smartBtn)}
                </button>
              )}
            </div>

            {/* Jumbo Circular 6-Speed Dial + Center TURBO */}
            <div className="flex justify-center py-1" dir="ltr">
              <div className="relative w-64 h-64 rounded-full bg-[#22262E] border border-slate-700 shadow-inner flex items-center justify-center">
                {/* Outer Speed Ring Buttons (1–6 clockwise from top-right) */}
                {dialSpeeds.map((btn) => {
                  const angleDeg = DIAL_RING_ANGLES[btn.role] ?? 0;
                  const rad = ((angleDeg - 90) * Math.PI) / 180;
                  const radius = 88;
                  const x = Math.round(Math.cos(rad) * radius);
                  const y = Math.round(Math.sin(rad) * radius);
                  const speedNum = Number.parseInt(
                    btn.role.replace('speed_', ''),
                    10
                  );
                  const isActiveSpeed =
                    fanState.powered &&
                    !fanState.turbo &&
                    fanState.speed === speedNum;

                  return (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => handleTap(btn)}
                      style={{
                        transform: `translate(${x}px, ${y}px)`,
                      }}
                      className={`absolute w-14 h-14 rounded-full border flex flex-col items-center justify-center transition-all active:scale-95 ${
                        isSelectedForEdit(btn.id)
                          ? 'ring-2 ring-orange-400 border-orange-500 bg-orange-950/80 text-white'
                          : activeButtonId === btn.id
                            ? 'bg-orange-600 border-orange-300 text-white'
                            : isActiveSpeed
                              ? 'bg-sky-600 border-sky-300 text-white'
                              : 'bg-[#2B303A] border-slate-600/80 text-slate-100 hover:bg-[#353C48]'
                      }`}
                    >
                      <span className="font-mono text-lg font-bold leading-none tabular-nums">
                        {btn.label}
                      </span>
                      {isProgramMode && (
                        <span className="text-[8px] font-mono text-slate-300 mt-0.5 tabular-nums">
                          {btn.hexCode.slice(-4)}
                        </span>
                      )}
                    </button>
                  );
                })}

                {/* Center TURBO Button */}
                {turboBtn && (
                  <button
                    type="button"
                    onClick={() => handleTap(turboBtn)}
                    className={`w-24 h-24 rounded-full border-2 flex flex-col items-center justify-center transition-all active:scale-95 z-10 ${
                      isSelectedForEdit(turboBtn.id)
                        ? 'ring-2 ring-orange-400 border-orange-500 bg-orange-950/80 text-white'
                        : activeButtonId === turboBtn.id
                          ? 'bg-orange-600 border-orange-300 text-white'
                          : fanState.powered && fanState.turbo
                            ? 'bg-orange-600 border-orange-400 text-white'
                            : 'bg-[#1A1E24] border-slate-600 text-slate-100 hover:bg-[#252A33]'
                    }`}
                  >
                    <span className="font-mono text-sm font-bold tracking-wider">
                      {turboBtn.label}
                    </span>
                    {isProgramMode && renderButtonMeta(turboBtn)}
                  </button>
                )}
              </div>
            </div>

            {/* Jumbo Timer Row: 1H, 4H, 8H */}
            {timerRow.length > 0 && (
              <div className="grid grid-cols-3 gap-2.5" dir="ltr">
                {timerRow.map((btn) => {
                  const hours = Number.parseInt(
                    btn.role.replace(/\D/g, ''),
                    10
                  );
                  const isActive = fanState.timerHours === hours;
                  return (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => handleTap(btn)}
                      className={`min-h-[48px] rounded-full border px-3 py-2 flex flex-col items-center justify-center transition-all active:scale-95 ${
                        isSelectedForEdit(btn.id)
                          ? 'ring-2 ring-orange-400 border-orange-500 bg-orange-950/60'
                          : activeButtonId === btn.id
                            ? 'bg-orange-600 border-orange-400 text-white'
                            : isActive
                              ? 'bg-sky-600/25 border-sky-400 text-sky-200'
                              : 'bg-[#252A33] border-slate-700 text-slate-100 hover:bg-[#2E3440]'
                      }`}
                    >
                      <span className="font-mono text-sm font-semibold tabular-nums">
                        {btn.label}
                      </span>
                      {isProgramMode && renderButtonMeta(btn)}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Jumbo Bottom Feature Row: Sleep (Moon), 30W, Natural Breeze */}
            {featureRow.length > 0 && (
              <div className="grid grid-cols-3 gap-2.5" dir="ltr">
                {featureRow.map((btn) => {
                  const isActive =
                    fanState.powered &&
                    ((btn.role === 'sleep' && fanState.mode === 'sleep') ||
                      (btn.role === 'eco_30w' && fanState.mode === 'eco30w') ||
                      (btn.role === 'breeze' && fanState.mode === 'natural'));
                  return (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => handleTap(btn)}
                      className={`min-h-[54px] rounded-2xl border px-2 py-2 flex flex-col items-center justify-center gap-1 transition-all active:scale-95 ${
                        isSelectedForEdit(btn.id)
                          ? 'ring-2 ring-orange-400 border-orange-500 bg-orange-950/60'
                          : activeButtonId === btn.id
                            ? 'bg-orange-600 border-orange-400 text-white'
                            : isActive
                              ? 'bg-sky-600/25 border-sky-400 text-sky-200'
                              : 'bg-[#252A33] border-slate-700 text-slate-100 hover:bg-[#2E3440]'
                      }`}
                    >
                      {btn.role === 'eco_30w' ? (
                        <span className="font-mono text-sm font-bold">
                          30W
                        </span>
                      ) : (
                        <ButtonIcon icon={btn.icon} className="w-5 h-5" />
                      )}
                      {btn.role !== 'eco_30w' && (
                        <span className="text-[10px] text-slate-300 truncate max-w-full">
                          {btn.label}
                        </span>
                      )}
                      {isProgramMode && renderButtonMeta(btn)}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Extra user-added custom buttons */}
            {jumboExtraButtons.length > 0 && (
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800">
                {jumboExtraButtons.map((btn) => (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => handleTap(btn)}
                    className={`min-h-[50px] rounded-xl border px-3 py-2 flex items-center gap-2 transition-all active:scale-95 ${
                      isSelectedForEdit(btn.id)
                        ? 'ring-2 ring-orange-400 border-orange-500 bg-orange-950/60'
                        : 'bg-[#232730] border-slate-700 text-slate-200 hover:bg-[#2B303B]'
                    }`}
                  >
                    <ButtonIcon icon={btn.icon} className="w-4 h-4 shrink-0" />
                    <div className="text-right min-w-0">
                      <div className="text-xs font-medium truncate">
                        {btn.label}
                      </div>
                      {isProgramMode && renderButtonMeta(btn)}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* Brand Stamp + Add Custom Button */}
            <div className="pt-2 border-t border-slate-800 space-y-3">
              <button
                type="button"
                onClick={onAddCustomButton}
                className="w-full min-h-[44px] rounded-xl border border-dashed border-slate-600 text-slate-300 hover:text-white hover:border-slate-400 hover:bg-[#22262E] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة زر مخصص جديد</span>
              </button>

              <div className="text-center font-display text-lg font-bold tracking-wide text-slate-300 select-none">
                Jumbo
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Standard Fan Remote Layout */}
            <div className="grid grid-cols-3 gap-2.5">
              {powerBtn && (
                <button
                  type="button"
                  onClick={() => handleTap(powerBtn)}
                  className={`min-h-[64px] rounded-2xl border px-2 py-2 flex flex-col items-center justify-center gap-1 transition-all active:scale-95 ${
                    isSelectedForEdit(powerBtn.id)
                      ? 'ring-2 ring-orange-400 border-orange-500 bg-orange-950/60'
                      : activeButtonId === powerBtn.id
                        ? 'bg-red-600 border-red-400 text-white'
                        : fanState.powered
                          ? 'bg-red-600/90 border-red-500/80 text-white hover:bg-red-600'
                          : 'bg-[#262B34] border-slate-600/70 text-red-400 hover:bg-[#2F3540]'
                  }`}
                >
                  <ButtonIcon icon={powerBtn.icon} className="w-5 h-5" />
                  <span className="text-xs font-semibold whitespace-nowrap">
                    {powerBtn.label}
                  </span>
                  {isProgramMode && renderButtonMeta(powerBtn)}
                </button>
              )}

              {speedDownBtn && (
                <button
                  type="button"
                  onClick={() => handleTap(speedDownBtn)}
                  className={`min-h-[64px] rounded-2xl border px-2 py-2 flex flex-col items-center justify-center gap-1 transition-all active:scale-95 ${
                    isSelectedForEdit(speedDownBtn.id)
                      ? 'ring-2 ring-orange-400 border-orange-500 bg-orange-950/60'
                      : activeButtonId === speedDownBtn.id
                        ? 'bg-sky-600 border-sky-400 text-white'
                        : 'bg-[#252A33] border-slate-700 text-slate-100 hover:bg-[#2E3440]'
                  }`}
                >
                  <ButtonIcon icon={speedDownBtn.icon} className="w-5 h-5" />
                  <span className="text-xs font-semibold whitespace-nowrap">
                    {speedDownBtn.label}
                  </span>
                  {isProgramMode && renderButtonMeta(speedDownBtn)}
                </button>
              )}

              {speedUpBtn && (
                <button
                  type="button"
                  onClick={() => handleTap(speedUpBtn)}
                  className={`min-h-[64px] rounded-2xl border px-2 py-2 flex flex-col items-center justify-center gap-1 transition-all active:scale-95 ${
                    isSelectedForEdit(speedUpBtn.id)
                      ? 'ring-2 ring-orange-400 border-orange-500 bg-orange-950/60'
                      : activeButtonId === speedUpBtn.id
                        ? 'bg-sky-600 border-sky-400 text-white'
                        : 'bg-[#252A33] border-slate-700 text-slate-100 hover:bg-[#2E3440]'
                  }`}
                >
                  <ButtonIcon icon={speedUpBtn.icon} className="w-5 h-5" />
                  <span className="text-xs font-semibold whitespace-nowrap">
                    {speedUpBtn.label}
                  </span>
                  {isProgramMode && renderButtonMeta(speedUpBtn)}
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {coreControls.map((btn) => {
                const isActiveState =
                  (btn.role === 'oscillate' &&
                    fanState.powered &&
                    fanState.oscillating) ||
                  (btn.role === 'timer' && fanState.timerHours > 0);
                return (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => handleTap(btn)}
                    className={`relative min-h-[64px] rounded-2xl border px-2 py-2 flex flex-col items-center justify-center gap-1 transition-all active:scale-95 ${
                      isSelectedForEdit(btn.id)
                        ? 'ring-2 ring-orange-400 border-orange-500 bg-orange-950/60'
                        : activeButtonId === btn.id
                          ? 'bg-orange-600 border-orange-400 text-white'
                          : isActiveState
                            ? 'bg-[#273242] border-sky-500/60 text-sky-200 hover:bg-[#2E3B4E]'
                            : 'bg-[#232730] border-slate-700/90 text-slate-200 hover:bg-[#2B303B]'
                    }`}
                  >
                    <ButtonIcon icon={btn.icon} className="w-4 h-4" />
                    <span className="text-xs font-medium truncate max-w-full">
                      {btn.label}
                    </span>
                    {btn.isCustomized && !isProgramMode && (
                      <span className="text-[9px] font-mono text-orange-400">
                        مخصص
                      </span>
                    )}
                    {isProgramMode && renderButtonMeta(btn)}
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] text-slate-400 px-1">
                السرعات المباشرة
              </div>
              <div className="grid grid-cols-4 gap-2">
                {directSpeeds.map((btn, idx) => {
                  const speedNum = idx + 1;
                  const isCurrent =
                    fanState.powered && fanState.speed === speedNum;
                  return (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => handleTap(btn)}
                      className={`min-h-[54px] rounded-xl border px-1.5 py-2 flex flex-col items-center justify-center gap-0.5 transition-all active:scale-95 ${
                        isSelectedForEdit(btn.id)
                          ? 'ring-2 ring-orange-400 border-orange-500 bg-orange-950/60'
                          : activeButtonId === btn.id
                            ? 'bg-orange-600 border-orange-400 text-white'
                            : isCurrent
                              ? 'bg-sky-600/25 border-sky-400 text-sky-200'
                              : 'bg-[#232730] border-slate-700/90 text-slate-200 hover:bg-[#2B303B]'
                      }`}
                    >
                      <span className="font-mono text-sm font-semibold tabular-nums">
                        {speedNum}
                      </span>
                      <span className="text-[10px] text-slate-400 truncate max-w-full">
                        {btn.label
                          .replace(/سرعة \d\s*/, '')
                          .replace(/[()]/g, '') || `S${speedNum}`}
                      </span>
                      {btn.isCustomized && (
                        <span className="text-[9px] font-mono text-orange-400">
                          مخصص
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 pt-1 border-t border-slate-800">
              <div className="grid grid-cols-2 gap-2.5">
                {extraButtons.map((btn) => (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => handleTap(btn)}
                    className={`min-h-[56px] rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition-all active:scale-95 ${
                      isSelectedForEdit(btn.id)
                        ? 'ring-2 ring-orange-400 border-orange-500 bg-orange-950/60'
                        : activeButtonId === btn.id
                          ? 'bg-orange-600 border-orange-400 text-white'
                          : 'bg-[#232730] border-slate-700/90 text-slate-200 hover:bg-[#2B303B]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <ButtonIcon
                        icon={btn.icon}
                        className="w-4 h-4 shrink-0 text-slate-300"
                      />
                      <div className="text-right min-w-0">
                        <div className="text-xs font-medium truncate">
                          {btn.label}
                        </div>
                        {isProgramMode ? (
                          renderButtonMeta(btn)
                        ) : btn.isCustomized ? (
                          <span className="block text-[10px] font-mono text-orange-400">
                            أمر محفوظ
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={onAddCustomButton}
                className="w-full min-h-[44px] rounded-xl border border-dashed border-slate-600 text-slate-300 hover:text-white hover:border-slate-400 hover:bg-[#22262E] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة زر مخصص جديد</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
