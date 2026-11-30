import {Download, Plus, Trash2, Upload} from 'lucide-react';
import {useRef, useState} from 'react';
import {FanProfile} from '../types/remote';

interface ProfileManagerProps {
  profiles: FanProfile[];
  activeProfileId: string;
  onSelectProfile: (id: string) => void;
  onCreateProfile: (name: string, room: string, freqKhz: number) => void;
  onDeleteProfile: (id: string) => void;
  onImportProfile: (profile: FanProfile) => void;
}

export function ProfileManager({
  profiles,
  activeProfileId,
  onSelectProfile,
  onCreateProfile,
  onDeleteProfile,
  onImportProfile,
}: ProfileManagerProps) {
  const [showNewForm, setShowNewForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRoom, setNewRoom] = useState('');
  const [newFreq, setNewFreq] = useState('38.0');
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeProfile =
    profiles.find((p) => p.id === activeProfileId) ?? profiles[0];

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedFreq = Number.parseFloat(newFreq);
    const safeFreq = Number.isNaN(parsedFreq)
      ? 38.0
      : Math.max(20, Math.min(60, parsedFreq));
    onCreateProfile(
      newName.trim() || 'مروحة إضافية',
      newRoom.trim() || 'الغرفة',
      safeFreq
    );
    setNewName('');
    setNewRoom('');
    setNewFreq('38.0');
    setShowNewForm(false);
  };

  const handleExport = () => {
    if (!activeProfile) return;
    const blob = new Blob([JSON.stringify(activeProfile, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fan-ir-${activeProfile.carrierFreqKhz}khz.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as FanProfile;
      if (
        !parsed ||
        typeof parsed.name !== 'string' ||
        typeof parsed.carrierFreqKhz !== 'number' ||
        !Array.isArray(parsed.buttons)
      ) {
        throw new Error('تنسيق ملف الريموت غير صالح');
      }
      onImportProfile({
        ...parsed,
        id: `fan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      });
    } catch {
      setImportError('تعذر استيراد الملف. تأكد من أنه ملف JSON مُصدّر من التطبيق.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <section
      aria-label="ملفات المراوح المحفوظة"
      className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            أجهزة المراوح المحفوظة
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            يُحفظ التردد والأوامر المخصصة لكل مروحة تلقائياً على جهازك.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 hover:bg-slate-100 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تصدير JSON</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 hover:bg-slate-100 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>استيراد</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
      </div>

      {importError && (
        <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
          {importError}
        </p>
      )}

      {/* Profile Switcher Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {profiles.map((p) => {
          const isActive = p.id === activeProfileId;
          const customCount = p.buttons.filter((b) => b.isCustomized).length;
          return (
            <div
              key={p.id}
              className={`rounded-xl border p-3 transition-colors flex items-center justify-between gap-2 ${
                isActive
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectProfile(p.id)}
                className="flex-1 text-right min-w-0"
              >
                <div className="font-semibold text-sm truncate">{p.name}</div>
                <div
                  className={`text-[11px] font-mono tabular-nums mt-0.5 ${
                    isActive ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {p.carrierFreqKhz.toFixed(1)} kHz · {p.defaultProtocol} ·{' '}
                  {customCount} مخصص
                </div>
              </button>

              {profiles.length > 1 && (
                <button
                  type="button"
                  onClick={() => onDeleteProfile(p.id)}
                  aria-label={`حذف ${p.name}`}
                  className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg ${
                    isActive
                      ? 'text-slate-400 hover:text-red-300 hover:bg-slate-800'
                      : 'text-slate-400 hover:text-red-600 hover:bg-red-50'
                  }`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => setShowNewForm((prev) => !prev)}
          className="min-h-[60px] rounded-xl border border-dashed border-slate-300 text-slate-600 hover:text-slate-900 hover:border-slate-400 hover:bg-slate-50 text-xs font-semibold flex items-center justify-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة ريموت مروحة جديد</span>
        </button>
      </div>

      {showNewForm && (
        <form
          onSubmit={handleCreate}
          className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="اسم المروحة (مثال: غرفة النوم)"
              className="min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm"
            />
            <input
              type="text"
              value={newRoom}
              onChange={(e) => setNewRoom(e.target.value)}
              placeholder="المكان"
              className="min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm"
            />
            <input
              type="number"
              step="0.5"
              min="20"
              max="60"
              dir="ltr"
              value={newFreq}
              onChange={(e) => setNewFreq(e.target.value)}
              placeholder="38.0"
              className="min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white font-mono text-sm text-center tabular-nums"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="min-h-[40px] px-4 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-200/70"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="min-h-[40px] px-4 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700"
            >
              إنشاء الريموت
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
