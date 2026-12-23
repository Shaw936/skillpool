import {
  Check,
  Eye,
  Flame,
  Ghost,
  Globe,
  Layers,
  Monitor,
  Play,
  Settings,
  Shield,
  Sparkles,
  Wifi,
  Zap,
} from 'lucide-react';
import { DEFAULT_PLAYER_NAMES, TRANSLATIONS, type Locale } from '../i18n/translations';
import type { GameMode } from '../network/types';
import { formatCharacterName } from '../skills/skillManager';
import type { CharacterId, PlayerId } from '../types/game';
import {
  OnlineLobbyPanel,
  type OnlineMatchStartConfig,
} from './OnlineLobbyPanel';

interface CharacterSelectScreenProps {
  locale: Locale;
  mode: GameMode;
  initialRoomCode: string | null;
  onChangeMode: (next: GameMode) => void;
  onChangeLocale: (next: Locale) => void;
  onOpenSettings: () => void;
  characters: Record<PlayerId, CharacterId>;
  playerNames: Record<PlayerId, string>;
  onSelectCharacter: (player: PlayerId, character: CharacterId) => void;
  onChangeName: (player: PlayerId, name: string) => void;
  onStartMatch: () => void;
  onStartOnlineMatch: (config: OnlineMatchStartConfig) => void;
}

export function CharacterSelectScreen({
  locale,
  mode,
  initialRoomCode,
  onChangeMode,
  onChangeLocale,
  onOpenSettings,
  characters,
  playerNames,
  onSelectCharacter,
  onChangeName,
  onStartMatch,
  onStartOnlineMatch,
}: CharacterSelectScreenProps) {
  const t = TRANSLATIONS[locale].select;
  const ts = TRANSLATIONS[locale].settings;
  const to = TRANSLATIONS[locale].online;

  const profiles: Array<{
    id: CharacterId;
    name: string;
    roleTag: string;
    skillName: string;
    summary: string;
    bullets: string[];
    stats: Array<{ label: string; value: number }>;
  }> = [
    { id: 'lawrence', name: 'Lawrence', ...t.lawrence },
    { id: 'jebson', name: 'Jebson', ...t.jebson },
    { id: 'yun', name: 'Yun', ...t.yun },
    { id: 'rudeus', name: 'Rudeus', ...t.rudeus },
  ];

  return (
    <div className="min-h-[100dvh] bg-[radial-gradient(ellipse_at_top,_#103329_0%,_#060e16_60%,_#02060a_100%)] text-slate-100 flex flex-col items-center justify-center px-4 py-6 sm:py-8">
      <div className="w-full max-w-[1060px] flex flex-col gap-6">
        {/* Top Utility Row: Mode Switcher + Settings + Language Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Local 2P / Online Room Mode Switcher */}
          <div
            role="tablist"
            aria-label="Game Mode"
            className="inline-flex items-center gap-1 p-1 rounded-full bg-slate-900/85 border border-white/10 backdrop-blur-md shadow-md"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'local'}
              onClick={() => onChangeMode('local')}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                mode === 'local'
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              {to.modeLocal}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'online'}
              onClick={() => onChangeMode('online')}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                mode === 'online'
                  ? 'bg-sky-400 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Wifi className="w-3.5 h-3.5" />
              {to.modeOnline}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-900/80 border border-white/10 hover:border-emerald-400/50 text-slate-200 hover:text-white text-xs font-bold backdrop-blur-md shadow-md transition cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-emerald-400" />
              {ts.buttonLabel}
            </button>

            <div
              role="group"
              aria-label="Language Switcher"
              className="inline-flex items-center gap-1 p-1 rounded-full bg-slate-900/80 border border-white/10 backdrop-blur-md shadow-md"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-400 ml-2 mr-0.5" />
              <button
                type="button"
                onClick={() => onChangeLocale('zh')}
                className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                  locale === 'zh'
                    ? 'bg-emerald-500 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                中文
              </button>
              <button
                type="button"
                onClick={() => onChangeLocale('en')}
                className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                  locale === 'en'
                    ? 'bg-emerald-500 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                English
              </button>
            </div>
          </div>
        </div>

        {/* Hero Header */}
        <div className="text-center flex flex-col items-center gap-2.5 -mt-1">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-bold tracking-wider uppercase">
            <Sparkles className="w-3.5 h-3.5" />
            {t.badge}
          </div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white flex items-center gap-3">
            <span className="w-10 h-10 rounded-full bg-slate-950 border-2 border-emerald-400 flex items-center justify-center text-lg font-black shadow-[0_0_24px_rgba(16,185,129,0.35)]">
              8
            </span>
            {t.title}
          </h1>
          <p className="text-sm text-slate-400 max-w-2xl">{t.subtitle}</p>
        </div>

        {/* Mode Content: Local 2P vs Online Room Lobby */}
        {mode === 'online' ? (
          <OnlineLobbyPanel
            locale={locale}
            initialRoomCode={initialRoomCode}
            defaultNickname={DEFAULT_PLAYER_NAMES[locale][1]}
            onSwitchToLocal={() => onChangeMode('local')}
            onStartOnlineMatch={onStartOnlineMatch}
          />
        ) : (
          <>
            {/* Two Player Selection Columns */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {([1, 2] as PlayerId[]).map((pid) => {
                const selected = characters[pid];
                return (
                  <section
                    key={pid}
                    className="bg-slate-900/75 border border-white/10 backdrop-blur-md rounded-3xl p-5 flex flex-col gap-4 shadow-xl"
                  >
                    {/* Player Header & Editable Name */}
                    <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
                      <div className="flex items-center gap-2.5 flex-1">
                        <span
                          className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-black border shrink-0 ${
                            pid === 1
                              ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                              : 'bg-sky-400 text-slate-950 border-sky-200'
                          }`}
                        >
                          P{pid}
                        </span>
                        <input
                          type="text"
                          value={playerNames[pid]}
                          maxLength={14}
                          onChange={(e) => onChangeName(pid, e.target.value)}
                          aria-label={t.playerNameAria(pid)}
                          className="bg-slate-950/70 border border-white/10 focus:border-emerald-400/70 focus:outline-none rounded-xl px-3 py-1.5 text-sm font-bold text-white w-40"
                        />
                      </div>
                      <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 border border-white/10">
                        {pid === 1 ? t.breaksFirst : t.secondTurn}
                      </span>
                    </div>

                    {/* Character Cards */}
                    <div className="flex flex-col gap-3">
                      {profiles.map((char) => {
                        const isPicked = selected === char.id;
                        const theme =
                          char.id === 'lawrence'
                            ? {
                                picked: 'bg-orange-950/45 border-orange-400 shadow-[0_0_24px_rgba(249,115,22,0.22)]',
                                iconBox: 'bg-orange-500/20 border-orange-400/50 text-orange-300',
                                tag: 'bg-orange-500/20 text-orange-200 border-orange-400/35',
                                check: 'bg-orange-500 border-orange-300 text-slate-950',
                                dot: 'bg-orange-400',
                                bar: 'bg-orange-400',
                              }
                            : char.id === 'yun'
                              ? {
                                  picked: 'bg-violet-950/45 border-violet-400 shadow-[0_0_24px_rgba(167,139,250,0.25)]',
                                  iconBox: 'bg-violet-500/20 border-violet-400/50 text-violet-300',
                                  tag: 'bg-violet-500/20 text-violet-200 border-violet-400/35',
                                  check: 'bg-violet-400 border-violet-200 text-slate-950',
                                  dot: 'bg-violet-400',
                                  bar: 'bg-violet-400',
                                }
                              : char.id === 'rudeus'
                                ? {
                                    picked: 'bg-teal-950/45 border-teal-400 shadow-[0_0_24px_rgba(45,212,191,0.25)]',
                                    iconBox: 'bg-teal-500/20 border-teal-400/50 text-teal-300',
                                    tag: 'bg-teal-500/20 text-teal-200 border-teal-400/35',
                                    check: 'bg-teal-400 border-teal-200 text-slate-950',
                                    dot: 'bg-teal-400',
                                    bar: 'bg-teal-400',
                                  }
                                : {
                                  picked: 'bg-sky-950/45 border-sky-400 shadow-[0_0_24px_rgba(56,189,248,0.22)]',
                                  iconBox: 'bg-sky-500/20 border-sky-400/50 text-sky-300',
                                  tag: 'bg-sky-500/20 text-sky-200 border-sky-400/35',
                                  check: 'bg-sky-400 border-sky-200 text-slate-950',
                                  dot: 'bg-sky-400',
                                  bar: 'bg-sky-400',
                                };

                        return (
                          <button
                            key={char.id}
                            type="button"
                            onClick={() => onSelectCharacter(pid, char.id)}
                            className={`text-left rounded-2xl p-4 border transition-all duration-200 cursor-pointer relative overflow-hidden ${
                              isPicked
                                ? theme.picked
                                : 'bg-slate-950/55 border-white/10 hover:border-white/25 hover:bg-slate-900/80'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-3">
                                <div
                                  className={`w-11 h-11 rounded-2xl flex items-center justify-center border shrink-0 ${theme.iconBox}`}
                                >
                                  {char.id === 'lawrence' ? (
                                    <Flame className="w-6 h-6" />
                                  ) : char.id === 'yun' ? (
                                    <Ghost className="w-6 h-6" />
                                  ) : char.id === 'rudeus' ? (
                                    <Layers className="w-6 h-6" />
                                  ) : (
                                    <Eye className="w-6 h-6" />
                                  )}
                                </div>
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className="text-base font-black text-white">
                                      {char.name}
                                    </span>
                                    <span
                                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${theme.tag}`}
                                    >
                                      {char.skillName}
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-400 mt-0.5">
                                    {char.roleTag}
                                  </p>
                                </div>
                              </div>

                              <span
                                className={`w-6 h-6 rounded-full flex items-center justify-center border shrink-0 transition ${
                                  isPicked
                                    ? theme.check
                                    : 'bg-slate-900 border-white/15 text-transparent'
                                }`}
                              >
                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                              </span>
                            </div>

                            <p className="text-xs text-slate-300 mt-2.5 leading-relaxed">
                              {char.summary}
                            </p>

                            <ul className="mt-2.5 space-y-1 text-[11px] text-slate-300/90">
                              {char.bullets.map((line, i) => (
                                <li key={i} className="flex items-start gap-1.5">
                                  <span
                                    className={`mt-1 w-1.5 h-1.5 rounded-full shrink-0 ${theme.dot}`}
                                  />
                                  <span>{line}</span>
                                </li>
                              ))}
                            </ul>

                            {/* Compact Stat Bars */}
                            <div className="mt-3 pt-2.5 border-t border-white/10 grid grid-cols-3 gap-2">
                              {char.stats.map((st) => (
                                <div key={st.label} className="flex flex-col gap-1">
                                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                                    <span>{st.label}</span>
                                    <span className="font-mono text-slate-300">{st.value}</span>
                                  </div>
                                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${theme.bar}`}
                                      style={{ width: `${st.value}%` }}
                                    />
                                  </div>
                                </div>
                              ))}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>

            {/* Bottom Start Bar & Quick Controls Legend */}
            <div className="bg-slate-900/75 border border-white/10 rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-4 shadow-lg">
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-emerald-400" />
                  {t.controlsPower}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  {t.controlsSkill}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-sky-400" />
                  {t.controlsFine}
                </span>
              </div>

              <button
                type="button"
                onClick={onStartMatch}
                className="inline-flex items-center gap-2 px-7 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm tracking-wide shadow-[0_0_30px_rgba(16,185,129,0.4)] transition cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                {t.startMatch(
                  formatCharacterName(characters[1]),
                  formatCharacterName(characters[2])
                )}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
