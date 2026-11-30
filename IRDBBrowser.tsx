import {Check, FileUp, Play, Search, Upload} from 'lucide-react';
import {useMemo, useRef, useState} from 'react';
import {IRDB_CATALOG, IRDBCategory, IRDBEntry} from '../data/irdb';
import {FanProfile, RemoteButtonConfig} from '../types/remote';
import {parseFlipperIrFile} from '../utils/irFileParser';

interface IRDBBrowserProps {
  onTestPresetButton: (button: RemoteButtonConfig, freqKhz: number) => void;
  onApplyToCurrentProfile: (entry: IRDBEntry) => void;
  onCreateProfileFromEntry: (entry: IRDBEntry) => void;
  onImportIrFileProfile: (profile: FanProfile) => void;
}

const CATEGORY_TABS: {id: 'all' | IRDBCategory; label: string}[] = [
  {id: 'all', label: 'الكل'},
  {id: 'ceiling_chinese', label: 'مراوح السقف والشرائح الصينية'},
  {id: 'tower_standing', label: 'برجية وعمودية'},
  {id: 'global_brands', label: 'ماركات عالمية'},
];

export function IRDBBrowser({
  onTestPresetButton,
  onApplyToCurrentProfile,
  onCreateProfileFromEntry,
  onImportIrFileProfile,
}: IRDBBrowserProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | IRDBCategory>('all');
  const [appliedId, setAppliedId] = useState<string | null>(null);
  const [testedId, setTestedId] = useState<string | null>(null);

  const [showIrImporter, setShowIrImporter] = useState(false);
  const [irText, setIrText] = useState('');
  const [irError, setIrError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return IRDB_CATALOG.filter((entry) => {
      if (category !== 'all' && entry.category !== category) return false;
      if (!q) return true;
      return (
        entry.brand.toLowerCase().includes(q) ||
        entry.model.toLowerCase().includes(q) ||
        entry.regionOrChip.toLowerCase().includes(q) ||
        entry.addressHex.toLowerCase().includes(q) ||
        entry.protocol.toLowerCase().includes(q) ||
        entry.carrierFreqKhz.toFixed(1).includes(q)
      );
    });
  }, [query, category]);

  const handleTest = (entry: IRDBEntry) => {
    const powerBtn =
      entry.buttons.find((b) => b.role === 'power') ?? entry.buttons[0];
    if (!powerBtn) return;
    onTestPresetButton(powerBtn, entry.carrierFreqKhz);
    setTestedId(entry.id);
    window.setTimeout(() => setTestedId(null), 1400);
  };

  const handleApply = (entry: IRDBEntry) => {
    onApplyToCurrentProfile(entry);
    setAppliedId(entry.id);
    window.setTimeout(() => setAppliedId(null), 1800);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setIrError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      const parsed = parseFlipperIrFile(content, file.name);
      onImportIrFileProfile(parsed);
      setShowIrImporter(false);
      setIrText('');
    } catch (err) {
      setIrError(
        err instanceof Error ? err.message : 'تعذر قراءة ملف .ir المحدد.'
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleParseText = () => {
    setIrError(null);
    try {
      const parsed = parseFlipperIrFile(irText, 'مروحة IRDB مخصصة');
      onImportIrFileProfile(parsed);
      setShowIrImporter(false);
      setIrText('');
    } catch (err) {
      setIrError(
        err instanceof Error
          ? err.message
          : 'تأكد من لصق محتوى ملف .ir بصيغة Flipper-IRDB الصحيحة.'
      );
    }
  };

  return (
    <section
      aria-labelledby="irdb-heading"
      className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="space-y-1">
          <div className="text-xs text-slate-500">
            قاعدة بيانات أكواد الأشعة تحت الحمراء الجاهزة
          </div>
          <h2 id="irdb-heading" className="text-xl font-bold text-slate-900">
            مكتبة IRDB للمراوح والشرائح
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setShowIrImporter((prev) => !prev)}
          className="min-h-[42px] px-3.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-800 hover:bg-slate-100 flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <FileUp className="w-4 h-4 text-orange-600" />
          <span>استيراد ملف .ir (Flipper-IRDB)</span>
        </button>
      </div>

      {/* Collapsible .ir File Importer */}
      {showIrImporter && (
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800">
              استيراد ملف أو نص بصيغة Flipper-IRDB (.ir)
            </span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[38px] px-3 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>اختيار ملف .ir من الجهاز</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".ir,text/plain"
              onChange={handleFileUpload}
              className="hidden"
            />
          </div>

          <textarea
            dir="ltr"
            rows={4}
            value={irText}
            onChange={(e) => setIrText(e.target.value)}
            placeholder={`Filetype: IR signals file\nVersion: 1\n#\nname: Power\ntype: parsed\nprotocol: NEC\naddress: 00 00 00 00\ncommand: 02 00 00 00`}
            className="w-full p-3 rounded-xl border border-slate-300 bg-white font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-600"
          />

          {irError && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {irError}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowIrImporter(false)}
              className="min-h-[40px] px-3.5 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-200/70"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleParseText}
              disabled={!irText.trim()}
              className="min-h-[40px] px-4 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 disabled:opacity-50"
            >
              تحليل واستيراد الأزرار
            </button>
          </div>
        </div>
      )}

      {/* Search & Category Filter Tabs */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث بالماركة أو الشريحة أو العنوان (مثل: باكستانية، صينية، 0x00FF، Dyson، 37.9)..."
            className="w-full min-h-[44px] pr-10 pl-3 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
          {CATEGORY_TABS.map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* IRDB Entries List */}
      {filteredEntries.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
          لا توجد نتائج مطابقة لبحثك في مكتبة IRDB.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
          {filteredEntries.map((entry) => {
            const isApplied = appliedId === entry.id;
            const isTested = testedId === entry.id;
            return (
              <div
                key={entry.id}
                className="p-4 bg-white hover:bg-slate-50/70 transition-colors space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900">
                      {entry.brand}
                    </h3>
                    <div className="text-xs text-slate-600">{entry.model}</div>
                    {/* Unboxed Metadata (Zero-Pill Rule) */}
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums pt-0.5">
                      <span>{entry.carrierFreqKhz.toFixed(1)} kHz</span>
                      <span aria-hidden="true">·</span>
                      <span>{entry.protocol}</span>
                      <span aria-hidden="true">·</span>
                      <span>Addr {entry.addressHex}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-sans">
                        {entry.buttons.length} زر
                      </span>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">
                  {entry.notes}
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleTest(entry)}
                    className="min-h-[42px] px-3.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-100 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Play className="w-3.5 h-3.5 text-orange-600" />
                    <span>
                      {isTested ? 'تم إرسال نبضة التشغيل' : 'تجربة زر التشغيل'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleApply(entry)}
                    className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      isApplied
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      {isApplied
                        ? 'تم التحميل إلى الريموت'
                        : 'تحميل على الريموت الحالي'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onCreateProfileFromEntry(entry)}
                    className="min-h-[42px] px-3.5 rounded-xl text-xs font-medium text-orange-700 hover:bg-orange-50 whitespace-nowrap shrink-0"
                  >
                    إضافة كجهاز مستقل
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
