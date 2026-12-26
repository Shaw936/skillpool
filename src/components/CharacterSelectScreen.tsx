import {
  Anchor,
  Bomb,
  Check,
  ChevronsRight,
  Eye,
  Flame,
  Ghost,
  Globe,
  Layers,
  Monitor,
  Play,
  Settings,
  Shield,
  Smartphone,
  Snowflake,
  Sparkles,
  Wifi,
  Zap,
} from 'lucide-react';
import { DEFAULT_PLAYER_NAMES, TRANSLATIONS, type Locale } from '../i18n/translations';
import type { GameMode } from '../network/types';
import { formatCharacterName } from '../skills/skillManager';
import type { CharacterId, PlayerId, RuleMode } from '../types/game';
import {
  OnlineLobbyPanel,
  type OnlineMatchStartConfig,
} from './OnlineLobbyPanel';

interface CharacterSelectScreenProps {
  locale: Locale;
  isMobileUi: boolean;
  mode: GameMode;
  ruleMode: RuleMode;
  initialRoomCode: string | null;
  onChangeMode: (next: GameMode) => void;
  onChangeRuleMode: (next: RuleMode) => void;
  onChangeLocale: (next: Locale) => void;
  onOpenSettings: () => void;
  onToggleUiMode: () => void;
  characters: Record<PlayerId, CharacterId>;
  playerNames: Record<PlayerId, string>;
  onSelectCharacter: (player: PlayerId, character: CharacterId) => void;
  onChangeName: (player: PlayerId, name: string) => void;
  onStartMatch: () => void;
  onStartOnlineMatch: (config: OnlineMatchStartConfig) => void;
}

export function CharacterSelectScreen({
  locale,
  isMobileUi,
  mode,
  ruleMode,
  initialRoomCode,
  onChangeMode,
  onChangeRuleMode,
  onChangeLocale,
  onOpenSettings,
  onToggleUiMode,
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
    shortTag: string;
    skillName: string;
    summary: string;
    bullets: string[];
    stats: Array<{ label: string; value: number }>;
  }> = (
    ['lawrence', 'jebson', 'yun', 'rudeus', 'esdeath', 'reze', 'mikasa', 'celeste'] as CharacterId[]
  ).map((id) => {
    const copy = t[id];
    const touchCopy = isMobileUi ? t.touchCharacterText?.[id] : undefined;
    return {
      id,
      name: formatCharacterName(id, locale),
      ...copy,
      summary: touchCopy?.summary ?? copy.summary,
      bullets: copy.bullets.map((line, index) => touchCopy?.bulletOverrides?.[index] ?? line),
    };
  });

  const getCharTheme = (id: CharacterId) => {
    switch (id) {
      case 'lawrence':
        return {
          picked: 'border-orange-400 shadow-[0_0_24px_rgba(249,115,22,0.42)]',
          flowBg: 'linear-gradient(125deg, rgba(124,45,18,0.88), rgba(234,88,12,0.52), rgba(220,38,38,0.45), rgba(154,52,18,0.88))',
          shimmer: 'linear-gradient(90deg, transparent, rgba(254,215,170,0.45), transparent)',
          card: 'bg-orange-950/35 border-orange-400/50',
          iconBox: 'bg-orange-500/20 border-orange-400/50 text-orange-300',
          tag: 'bg-orange-500/20 text-orange-200 border-orange-400/35',
          check: 'bg-orange-500 border-orange-300 text-slate-950',
          dot: 'bg-orange-400',
          bar: 'bg-orange-400',
        };
      case 'yun':
        return {
          picked: 'border-violet-400 shadow-[0_0_24px_rgba(167,139,250,0.42)]',
          flowBg: 'linear-gradient(125deg, rgba(59,7,100,0.88), rgba(124,58,237,0.52), rgba(192,132,252,0.38), rgba(76,29,149,0.88))',
          shimmer: 'linear-gradient(90deg, transparent, rgba(233,213,255,0.48), transparent)',
          card: 'bg-violet-950/35 border-violet-400/50',
          iconBox: 'bg-violet-500/20 border-violet-400/50 text-violet-300',
          tag: 'bg-violet-500/20 text-violet-200 border-violet-400/35',
          check: 'bg-violet-400 border-violet-200 text-slate-950',
          dot: 'bg-violet-400',
          bar: 'bg-violet-400',
        };
      case 'rudeus':
        return {
          picked: 'border-teal-400 shadow-[0_0_24px_rgba(45,212,191,0.42)]',
          flowBg: 'linear-gradient(125deg, rgba(19,78,74,0.88), rgba(13,148,136,0.54), rgba(45,212,191,0.38), rgba(17,94,89,0.88))',
          shimmer: 'linear-gradient(90deg, transparent, rgba(204,251,241,0.48), transparent)',
          card: 'bg-teal-950/35 border-teal-400/50',
          iconBox: 'bg-teal-500/20 border-teal-400/50 text-teal-300',
          tag: 'bg-teal-500/20 text-teal-200 border-teal-400/35',
          check: 'bg-teal-400 border-teal-200 text-slate-950',
          dot: 'bg-teal-400',
          bar: 'bg-teal-400',
        };
      case 'esdeath':
        return {
          picked: 'border-[#38bdf8] shadow-[0_0_26px_rgba(56,189,248,0.48)]',
          flowBg: 'linear-gradient(125deg, rgba(8,47,73,0.9), rgba(2,132,199,0.56), rgba(186,230,253,0.4), rgba(12,74,110,0.9))',
          shimmer: 'linear-gradient(90deg, transparent, rgba(224,242,254,0.6), transparent)',
          card: 'bg-[#0c4a6e]/45 border-[#38bdf8]/55',
          iconBox: 'bg-[#38bdf8]/20 border-[#e0f2fe]/60 text-[#e0f2fe]',
          tag: 'bg-[#38bdf8]/20 text-[#e0f2fe] border-[#38bdf8]/45',
          check: 'bg-[#38bdf8] border-[#e0f2fe] text-slate-950',
          dot: 'bg-[#7dd3fc]',
          bar: 'bg-[#38bdf8]',
        };
      case 'reze':
        return {
          picked: 'border-rose-400 shadow-[0_0_26px_rgba(244,63,94,0.52)]',
          flowBg: 'linear-gradient(125deg, rgba(76,5,25,0.92), rgba(225,29,72,0.56), rgba(251,113,133,0.42), rgba(136,19,55,0.92))',
          shimmer: 'linear-gradient(90deg, transparent, rgba(254,205,211,0.56), transparent)',
          card: 'bg-rose-950/40 border-rose-400/55',
          iconBox: 'bg-rose-500/20 border-rose-400/55 text-rose-300',
          tag: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
          check: 'bg-rose-500 border-rose-200 text-slate-950',
          dot: 'bg-rose-400',
          bar: 'bg-rose-400',
        };
      case 'mikasa':
        return {
          picked: 'border-emerald-400 shadow-[0_0_26px_rgba(34,197,94,0.5)]',
          flowBg: 'linear-gradient(125deg, rgba(5,46,22,0.92), rgba(22,163,74,0.54), rgba(239,68,68,0.28), rgba(20,83,45,0.92))',
          shimmer: 'linear-gradient(90deg, transparent, rgba(187,247,208,0.55), transparent)',
          card: 'bg-emerald-950/40 border-emerald-400/55',
          iconBox: 'bg-emerald-500/20 border-emerald-400/55 text-emerald-300',
          tag: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
          check: 'bg-emerald-400 border-emerald-200 text-slate-950',
          dot: 'bg-emerald-400',
          bar: 'bg-emerald-400',
        };
      case 'celeste':
        return {
          picked: 'border-fuchsia-400 shadow-[0_0_26px_rgba(232,121,249,0.5)]',
          flowBg: 'linear-gradient(125deg, rgba(59,7,100,0.9), rgba(162,28,175,0.58), rgba(244,114,182,0.38), rgba(88,28,135,0.9))',
          shimmer: 'linear-gradient(90deg, transparent, rgba(250,232,255,0.56), transparent)',
          card: 'bg-fuchsia-950/40 border-fuchsia-400/55',
          iconBox: 'bg-fuchsia-500/20 border-fuchsia-400/55 text-fuchsia-200',
          tag: 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/40',
          check: 'bg-fuchsia-400 border-fuchsia-100 text-slate-950',
          dot: 'bg-fuchsia-300',
          bar: 'bg-fuchsia-400',
        };
      default:
        return {
          picked: 'border-sky-400 shadow-[0_0_24px_rgba(56,189,248,0.4)]',
          flowBg: 'linear-gradient(125deg, rgba(12,74,110,0.88), rgba(2,132,199,0.52), rgba(56,189,248,0.38), rgba(7,89,133,0.88))',
          shimmer: 'linear-gradient(90deg, transparent, rgba(186,230,253,0.45), transparent)',
          card: 'bg-sky-950/35 border-sky-400/50',
          iconBox: 'bg-sky-500/20 border-sky-400/50 text-sky-300',
          tag: 'bg-sky-500/20 text-sky-200 border-sky-400/35',
          check: 'bg-sky-400 border-sky-200 text-slate-950',
          dot: 'bg-sky-400',
          bar: 'bg-sky-400',
        };
    }
  };

  const renderCharIcon = (id: CharacterId, sizeClass = 'w-5 h-5') => {
    switch (id) {
      case 'lawrence':
        return <Flame className={sizeClass} />;
      case 'yun':
        return <Ghost className={sizeClass} />;
      case 'rudeus':
        return <Layers className={sizeClass} />;
      case 'esdeath':
        return <Snowflake className={sizeClass} />;
      case 'reze':
        return <Bomb className={sizeClass} />;
      case 'mikasa':
        return <Anchor className={sizeClass} />;
      case 'celeste':
        return <ChevronsRight className={sizeClass} />;
      default:
        return <Eye className={sizeClass} />;
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[radial-gradient(ellipse_at_top,_#103329_0%,_#060e16_60%,_#02060a_100%)] text-slate-100 flex flex-col items-center justify-center px-4 py-5">
      <div className="w-full max-w-[1120px] flex flex-col gap-4">
        {/* Top Utility Row: Mode Switcher + Settings + Language Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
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

            {/* 8-Ball / Snooker Rule Switcher */}
            {mode === 'local' && (
              <div
                role="tablist"
                aria-label="Rule Mode"
                className="inline-flex items-center gap-1 p-1 rounded-full bg-slate-900/85 border border-white/10 backdrop-blur-md shadow-md"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={ruleMode === 'eight_ball'}
                  onClick={() => onChangeRuleMode('eight_ball')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                    ruleMode === 'eight_ball'
                      ? 'bg-amber-400 text-slate-950 shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {t.ruleEightBall}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={ruleMode === 'snooker'}
                  onClick={() => onChangeRuleMode('snooker')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                    ruleMode === 'snooker'
                      ? 'bg-rose-500 text-white shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {t.ruleSnooker}
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleUiMode}
              title={ts.switchUiTitle}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-900/80 border border-white/10 hover:border-sky-400/50 text-slate-200 hover:text-white text-xs font-bold backdrop-blur-md shadow-md transition cursor-pointer"
            >
              {isMobileUi ? (
                <Monitor className="w-3.5 h-3.5 text-sky-400" />
              ) : (
                <Smartphone className="w-3.5 h-3.5 text-sky-400" />
              )}
              {isMobileUi ? ts.switchToDesktop : ts.switchToMobile}
            </button>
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

        {/* Compact Hero Header */}
        <div className="text-center flex flex-col items-center gap-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[11px] font-bold tracking-wider uppercase">
            <Sparkles className="w-3 h-3" />
            {t.badge}
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full bg-slate-950 border-2 border-emerald-400 flex items-center justify-center text-base font-black shadow-[0_0_20px_rgba(16,185,129,0.35)]">
              8
            </span>
            {t.title}
          </h1>
          <p className="text-xs text-slate-400 max-w-2xl">{t.subtitle}</p>
        </div>

        {/* Mode Content: Local 2P vs Online Room Lobby */}
        {mode === 'online' ? (
          <OnlineLobbyPanel
            locale={locale}
            isMobileUi={isMobileUi}
            ruleMode={ruleMode}
            initialRoomCode={initialRoomCode}
            defaultNickname={DEFAULT_PLAYER_NAMES[locale][1]}
            onSwitchToLocal={() => onChangeMode('local')}
            onStartOnlineMatch={onStartOnlineMatch}
          />
        ) : (
          <>
            {/* Two Player Selection Columns — All 8 Characters Visible Above the Fold */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {([1, 2] as PlayerId[]).map((pid) => {
                const selected = characters[pid];
                const activeChar =
                  profiles.find((p) => p.id === selected) ?? profiles[0];
                const activeTheme = getCharTheme(activeChar.id);

                return (
                  <section
                    key={pid}
                    className="bg-slate-900/75 border border-white/10 backdrop-blur-md rounded-3xl p-4 flex flex-col gap-3.5 shadow-xl"
                  >
                    {/* Player Header & Editable Name */}
                    <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-white/10">
                      <div className="flex items-center gap-2.5 flex-1">
                        <span
                          className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black border shrink-0 ${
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
                          className="bg-slate-950/70 border border-white/10 focus:border-emerald-400/70 focus:outline-none rounded-xl px-3 py-1 text-sm font-bold text-white w-36"
                        />
                      </div>
                      <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 border border-white/10">
                        {pid === 1 ? t.breaksFirst : t.secondTurn}
                      </span>
                    </div>

                    {/* 8-Character Compact Roster Strip (all 8 visible at once, zero scroll!) */}
                    <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                      {profiles.map((char) => {
                        const isPicked = selected === char.id;
                        const theme = getCharTheme(char.id);
                        return (
                          <button
                            key={char.id}
                            type="button"
                            onClick={() => onSelectCharacter(pid, char.id)}
                            style={isPicked ? { backgroundImage: theme.flowBg } : undefined}
                            className={`relative overflow-hidden flex flex-col items-center justify-center gap-1.5 py-2.5 px-1 rounded-2xl border transition-all duration-150 cursor-pointer min-h-[76px] ${
                              isPicked
                                ? `${theme.picked} animate-char-flow`
                                : 'bg-slate-950/60 border-white/10 hover:border-white/25 hover:bg-slate-900/80 opacity-75 hover:opacity-100'
                            }`}
                          >
                            {isPicked && (
                              <span
                                aria-hidden="true"
                                style={{ backgroundImage: theme.shimmer }}
                                className="pointer-events-none absolute inset-y-0 left-0 w-1/2 animate-char-shimmer"
                              />
                            )}
                            {isPicked && (
                              <span
                                className={`relative z-10 absolute top-1.5 right-1.5 w-4 h-4 rounded-full flex items-center justify-center border ${theme.check}`}
                              >
                                <Check className="w-2.5 h-2.5 stroke-[3.5]" />
                              </span>
                            )}
                            <div
                              className={`relative z-10 w-9 h-9 rounded-xl flex items-center justify-center border ${theme.iconBox}`}
                            >
                              {renderCharIcon(char.id, 'w-5 h-5')}
                            </div>
                            <span className="relative z-10 text-[11px] font-black text-white leading-tight text-center truncate w-full px-0.5">
                              {char.name}
                            </span>
                            <span className="relative z-10 text-[9px] font-semibold text-slate-200/90 leading-tight text-center truncate w-full px-0.5">
                              {char.shortTag}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Selected Character Detail Spotlight Card */}
                    <div
                      className={`rounded-2xl p-4 border flex-1 flex flex-col justify-between gap-3 transition-colors duration-200 ${activeTheme.card}`}
                    >
                      <div>
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-11 h-11 rounded-2xl flex items-center justify-center border shrink-0 ${activeTheme.iconBox}`}
                          >
                            {renderCharIcon(activeChar.id, 'w-6 h-6')}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-base font-black text-white">
                                {activeChar.name}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${activeTheme.tag}`}
                              >
                                {activeChar.skillName}
                              </span>
                            </div>
                            <p className="text-xs text-slate-300/80 mt-0.5">
                              {activeChar.roleTag}
                            </p>
                          </div>
                        </div>

                        <p className="text-xs text-slate-200 mt-2.5 leading-relaxed">
                          {activeChar.summary}
                        </p>

                        <ul className="mt-2.5 space-y-1.5 text-[11px] text-slate-300">
                          {activeChar.bullets.map((line, i) => (
                            <li key={i} className="flex items-start gap-1.5">
                              <span
                                className={`mt-1 w-1.5 h-1.5 rounded-full shrink-0 ${activeTheme.dot}`}
                              />
                              <span>{line}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* Compact Stat Bars */}
                      <div className="pt-2.5 border-t border-white/10 grid grid-cols-3 gap-2.5">
                        {activeChar.stats.map((st) => (
                          <div key={st.label} className="flex flex-col gap-1">
                            <div className="flex items-center justify-between text-[10px] text-slate-300/80">
                              <span>{st.label}</span>
                              <span className="font-mono text-slate-200">{st.value}</span>
                            </div>
                            <div className="h-1.5 rounded-full bg-slate-900/80 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${activeTheme.bar}`}
                                style={{ width: `${st.value}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </section>
                );
              })}
            </div>

            {/* Bottom Start Bar & Quick Controls Legend */}
            <div className="bg-slate-900/75 border border-white/10 rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 shadow-lg">
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
                {isMobileUi ? (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      {t.touchControlsAim}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      {t.touchControlsSkill}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Smartphone className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      {t.touchControlsMenu}
                    </span>
                  </>
                ) : (
                  <>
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
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={onStartMatch}
                className="inline-flex items-center gap-2 px-7 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm tracking-wide shadow-[0_0_30px_rgba(16,185,129,0.4)] transition cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                {t.startMatch(
                  formatCharacterName(characters[1], locale),
                  formatCharacterName(characters[2], locale)
                )}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
