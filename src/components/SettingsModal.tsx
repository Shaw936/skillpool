import { Globe, Music2, RotateCcw, SlidersHorizontal, Volume2, VolumeX, X } from 'lucide-react';
import { TRANSLATIONS, type Locale } from '../i18n/translations';

interface SettingsModalProps {
  open: boolean;
  locale: Locale;
  isMobileUi: boolean;
  cueSensitivity: number;
  muted: boolean;
  musicEnabled: boolean;
  onChangeSensitivity: (val: number) => void;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onChangeLocale: (next: Locale) => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  locale,
  isMobileUi,
  cueSensitivity,
  muted,
  musicEnabled,
  onChangeSensitivity,
  onToggleMute,
  onToggleMusic,
  onChangeLocale,
  onClose,
}: SettingsModalProps) {
  if (!open) return null;

  const ts = TRANSLATIONS[locale].settings;
  const presets = [
    { label: ts.presetSlow, value: 0.6 },
    { label: ts.presetNormal, value: 1.0 },
    { label: ts.presetFast, value: 1.5 },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto bg-slate-900 border border-white/15 rounded-3xl p-6 shadow-[0_24px_80px_rgba(0,0,0,0.85)] flex flex-col gap-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2 text-white font-black text-base">
            <SlidersHorizontal className="w-4 h-4 text-emerald-400" />
            <span>{ts.title}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Cue Sensitivity Slider */}
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="cue-sensitivity-slider"
              className="text-sm font-bold text-slate-100"
            >
              {ts.sensitivityLabel}
            </label>
            <span className="text-sm font-mono font-black text-emerald-300 bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-0.5 rounded-lg">
              {cueSensitivity.toFixed(1)}×
            </span>
          </div>

          <input
            id="cue-sensitivity-slider"
            type="range"
            min={0.4}
            max={2.0}
            step={0.1}
            value={cueSensitivity}
            onChange={(e) => onChangeSensitivity(Number(e.target.value))}
            className="w-full accent-emerald-400 cursor-pointer"
          />

          <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
            <span>0.4×</span>
            <span>1.0×</span>
            <span>2.0×</span>
          </div>

          <div className="grid grid-cols-3 gap-2 mt-0.5">
            {presets.map((p) => {
              const active = Math.abs(cueSensitivity - p.value) < 0.05;
              return (
                <button
                  key={p.value}
                  type="button"
                  onClick={() => onChangeSensitivity(p.value)}
                  className={`py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    active
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-slate-950/60 border-white/10 text-slate-400 hover:text-slate-200 hover:border-white/25'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">
            {isMobileUi ? TRANSLATIONS[locale].mobile.settingsSensitivityDesc : ts.sensitivityDesc}
          </p>
        </div>

        {/* Sound & Language Controls */}
        <div className="flex flex-col gap-3 pt-3 border-t border-white/10">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-slate-200 flex items-center gap-1.5">
              <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
              {ts.soundLabel}
            </span>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={ts.soundLabel}
              aria-pressed={!muted}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                muted
                  ? 'bg-rose-500/15 border-rose-400/40 text-rose-300'
                  : 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
              }`}
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              {muted ? ts.soundOff : ts.soundOn}
            </button>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-slate-200 flex items-center gap-1.5">
              <Music2 className="w-3.5 h-3.5 text-emerald-400" />
              {ts.musicLabel}
            </span>
            <button
              type="button"
              onClick={onToggleMusic}
              aria-label={ts.musicLabel}
              aria-pressed={musicEnabled}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                musicEnabled
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                  : 'bg-rose-500/15 border-rose-400/40 text-rose-300'
              }`}
            >
              <Music2 className="w-3.5 h-3.5" />
              {musicEnabled ? ts.musicOn : ts.musicOff}
            </button>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-slate-200 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-emerald-400" />
              {ts.languageLabel}
            </span>
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-950 border border-white/10">
              <button
                type="button"
                onClick={() => onChangeLocale('zh')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                  locale === 'zh'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                中文
              </button>
              <button
                type="button"
                onClick={() => onChangeLocale('en')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                  locale === 'en'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                English
              </button>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={() => onChangeSensitivity(1.0)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {ts.resetDefault}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 rounded-xl text-xs font-black bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition cursor-pointer"
          >
            {ts.done}
          </button>
        </div>
      </div>
    </div>
  );
}
