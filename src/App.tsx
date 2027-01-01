import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  ArrowLeft,
  Bomb,
  CheckCircle2,
  ChevronsRight,
  Crosshair,
  Eye,
  Flag,
  Flame,
  Ghost,
  Globe,
  Hand,
  Layers,
  Loader2,
  LogOut,
  Monitor,
  RotateCcw,
  Settings,
  Smartphone,
  Snowflake,
  Sparkles,
  Volume2,
  VolumeX,
  Waypoints,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { musicPlayer } from './audio/musicPlayer';
import { soundEngine } from './audio/soundEngine';
import {
  BilliardsCanvas,
  type GameHudSnapshot,
  type MobilePowerSliderApi,
  type OnlineCanvasSession,
} from './components/BilliardsCanvas';
import { CharacterSelectScreen } from './components/CharacterSelectScreen';
import {
  PlayerCardTopFlames,
  PowerBarFlames,
  StreakFireBadge,
} from './components/DynamicFlame';
import { MobilePowerSlider } from './components/MobilePowerSlider';
import type { OnlineMatchStartConfig } from './components/OnlineLobbyPanel';
import { SettingsModal } from './components/SettingsModal';
import {
  GAME_CONFIG,
  TOTAL_CANVAS_HEIGHT,
  TOTAL_CANVAS_WIDTH,
} from './config/gameConfig';
import {
  UI_MODE_STORAGE_KEY,
  detectUiMode,
  parseUiModePreference,
  type UiModePreference,
} from './config/uiMode';
import { createStandardRack } from './engine/rack';
import {
  DEFAULT_PLAYER_NAMES,
  TRANSLATIONS,
  type Locale,
} from './i18n/translations';
import { splitBannerMessage } from './i18n/bannerCallout';
import { MatchResults } from './components/MatchResults';
import { ShotCallout, useShotCallout } from './components/ShotCallout';
import { buildOnlineMatchRecord, uploadOnlineMatch } from './network/onlineStats';
import { readRoomCodeFromUrl, realtimeRoom } from './network/realtimeRoom';
import {
  ALL_TEAM_SEATS,
  MAX_SPECTATORS,
  createMatchId,
  getTeamSeats,
  type GameMode,
  type RoomSnapshot,
  type SerializedBallState,
  type TeamSeatId,
} from './network/types';
import {
  createInitialMatchState,
  formatGroupName,
} from './rules/eightBallRules';
import {
  createSnookerRack,
  formatSnookerColorName,
} from './rules/snookerRules';
import {
  canActivateSkill,
  createInitialSkillState,
  formatCharacterName,
} from './skills/skillManager';
import type {
  AssignedGroup,
  CharacterId,
  PlayerId,
  PlayerSkillState,
  RuleMode,
} from './types/game';

const LOCALE_STORAGE_KEY = 'skill-billiards-locale';
const SENSITIVITY_STORAGE_KEY = 'skill-billiards-sensitivity';
const SFX_ENABLED_STORAGE_KEY = 'skill-billiards-sfx-enabled';
const MUSIC_ENABLED_STORAGE_KEY = 'skill-billiards-music-enabled';

type CalloutTone = 'info' | 'success' | 'warning' | 'danger';

interface EventCallout {
  id: number;
  text: string;
  tone: CalloutTone;
}

function readInitialUiModePreference(): UiModePreference {
  try {
    const url = new URL(window.location.href);
    const fromUrl = parseUiModePreference(url.searchParams.get('ui'));
    if (fromUrl) {
      if (fromUrl === 'auto') {
        window.localStorage.removeItem(UI_MODE_STORAGE_KEY);
      } else {
        window.localStorage.setItem(UI_MODE_STORAGE_KEY, fromUrl);
      }
      url.searchParams.delete('ui');
      window.history.replaceState(
        window.history.state,
        '',
        `${url.pathname}${url.search}${url.hash}`
      );
      return fromUrl;
    }
    return (
      parseUiModePreference(window.localStorage.getItem(UI_MODE_STORAGE_KEY)) ??
      'auto'
    );
  } catch {
    return 'auto';
  }
}

function useMobileViewport() {
  const readState = () => {
    if (typeof window === 'undefined') {
      return {
        autoUiMode: 'desktop' as const,
        width: 1280,
        height: 720,
      };
    }
    return {
      autoUiMode: detectUiMode({
        userAgent: navigator.userAgent,
        coarsePointer: window.matchMedia('(pointer: coarse)').matches,
        fineHoverPointer: window.matchMedia('(hover: hover) and (pointer: fine)').matches,
        maxTouchPoints: navigator.maxTouchPoints || 0,
      }),
      width: window.innerWidth,
      height: window.innerHeight,
    };
  };

  const [vp, setVp] = useState(readState);
  const [preference, setPreference] = useState<UiModePreference>(
    readInitialUiModePreference
  );
  const isMobileUi =
    (preference === 'auto' ? vp.autoUiMode : preference) === 'mobile';
  const isPortrait = isMobileUi && vp.height > vp.width;

  useEffect(() => {
    const update = () => setVp(readState());
    const coarse = window.matchMedia('(pointer: coarse)');
    const fineHover = window.matchMedia('(hover: hover) and (pointer: fine)');
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    coarse.addEventListener('change', update);
    fineHover.addEventListener('change', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      coarse.removeEventListener('change', update);
      fineHover.removeEventListener('change', update);
    };
  }, []);

  const changePreference = useCallback((next: UiModePreference) => {
    setPreference(next);
    try {
      if (next === 'auto') {
        window.localStorage.removeItem(UI_MODE_STORAGE_KEY);
      } else {
        window.localStorage.setItem(UI_MODE_STORAGE_KEY, next);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  return {
    isMobileUi,
    isPortrait,
    width: vp.width,
    height: vp.height,
    onChangeUiModePreference: changePreference,
  };
}

function readInitialLocale(): Locale {
  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === 'en' || saved === 'zh') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'zh';
}

function readInitialBool(key: string, fallback: boolean): boolean {
  try {
    const saved = window.localStorage.getItem(key);
    if (saved === 'true' || saved === '1') return true;
    if (saved === 'false' || saved === '0') return false;
  } catch {
    // Ignore storage errors
  }
  return fallback;
}

function readInitialSensitivity(): number {
  try {
    const saved = Number(window.localStorage.getItem(SENSITIVITY_STORAGE_KEY));
    if (!Number.isNaN(saved) && saved >= 0.4 && saved <= 2.0) {
      return Math.round(saved * 10) / 10;
    }
  } catch {
    // Ignore storage errors
  }
  return 1.0;
}

function MiniBallIcon({ id, title }: { id: number; title: string }) {
  const color = GAME_CONFIG.visuals.ballColors[id] ?? '#ffffff';
  const isStripe = id >= 9 && id <= 15;

  return (
    <span
      title={title}
      className="relative inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-black text-slate-900 shadow-sm border border-black/40 overflow-hidden shrink-0"
      style={{
        backgroundColor: isStripe ? '#f8fafc' : color,
      }}
    >
      {isStripe && (
        <span
          className="absolute inset-x-0 h-[10px]"
          style={{ backgroundColor: color }}
        />
      )}
      <span className="relative z-10 w-3.5 h-3.5 rounded-full bg-white/95 flex items-center justify-center leading-none">
        {id}
      </span>
    </span>
  );
}

interface PlayerHudCardProps {
  locale: Locale;
  playerId: PlayerId;
  name: string;
  isMeOnline: boolean;
  group: AssignedGroup;
  tableState: 'open' | 'assigned';
  skill: PlayerSkillState;
  isActive: boolean;
  canToggleSkill: boolean;
  isBallInHand: boolean;
  remainingIds: number[];
  eightBallOnTable: boolean;
  shotsTaken: number;
  foulsCommitted: number;
  streakCount: number;
  /** Optional Snooker frame score when in Snooker mode */
  snookerScore?: number;
  /** Optional active Snooker break score */
  snookerBreak?: number;
  /** True while this player is choosing a Celeste conveyor position/direction */
  celestePlacing: boolean;
  /** Weaver's current selection step for the active shooter, or null once the pair is linked */
  weaverPickStage: 'first' | 'second' | null;
  /** Optional team members roster for 2v2 / 1v2 online team matches */
  teamMembers?: Array<{
    seatId: TeamSeatId;
    name: string;
    characterId: CharacterId;
    cooldownRemaining: number;
    isCurrentShooter: boolean;
    isMe: boolean;
  }>;
  align: 'left' | 'right';
  onToggleSkill: () => void;
}

function PlayerHudCard({
  locale,
  playerId,
  name,
  isMeOnline,
  group,
  tableState,
  skill,
  isActive,
  canToggleSkill,
  isBallInHand,
  remainingIds,
  eightBallOnTable,
  shotsTaken,
  foulsCommitted,
  streakCount,
  snookerScore,
  snookerBreak,
  celestePlacing,
  weaverPickStage,
  teamMembers,
  align,
  onToggleSkill,
}: PlayerHudCardProps) {
  const th = TRANSLATIONS[locale].hud;
  const to = TRANSLATIONS[locale].online;
  const isOnEight = group !== null && remainingIds.length === 0 && eightBallOnTable;
  const isRight = align === 'right';
  const isLawrence = skill.characterId === 'lawrence';
  const isYun = skill.characterId === 'yun';
  const isRudeus = skill.characterId === 'rudeus';
  const isEsdeath = skill.characterId === 'esdeath';
  const isReze = skill.characterId === 'reze';
  const isMikasa = skill.characterId === 'mikasa';
  const isCeleste = skill.characterId === 'celeste';
  const isWeaver = skill.characterId === 'weaver';
  const isCelesteCommitted = isCeleste && skill.isArmed && !celestePlacing;
  const isReady = canActivateSkill(skill, tableState);
  const isOnFire = streakCount >= 2;

  const activeBorder = isOnFire
    ? 'bg-gradient-to-br from-orange-950/60 via-amber-950/40 to-rose-950/50 border-orange-400/90 shadow-[0_0_32px_rgba(249,115,22,0.38)]'
    : isLawrence
      ? 'bg-orange-950/35 border-orange-400/75 shadow-[0_0_26px_rgba(249,115,22,0.22)]'
      : isYun
        ? 'bg-violet-950/40 border-violet-400/75 shadow-[0_0_26px_rgba(167,139,250,0.25)]'
        : isRudeus
          ? 'bg-teal-950/40 border-teal-400/75 shadow-[0_0_26px_rgba(45,212,191,0.25)]'
          : isEsdeath
            ? 'bg-[#0c4a6e]/55 border-[#38bdf8]/85 shadow-[0_0_28px_rgba(56,189,248,0.28)]'
            : isReze
              ? 'bg-rose-950/45 border-rose-400/80 shadow-[0_0_28px_rgba(244,63,94,0.3)]'
              : isMikasa
                ? 'bg-emerald-950/45 border-emerald-400/80 shadow-[0_0_28px_rgba(34,197,94,0.3)]'
                : isCeleste
                  ? 'bg-fuchsia-950/45 border-fuchsia-400/80 shadow-[0_0_28px_rgba(232,121,249,0.3)]'
                  : isWeaver
                    ? 'bg-amber-950/45 border-amber-300/80 shadow-[0_0_28px_rgba(245,196,81,0.3)]'
                  : 'bg-sky-950/40 border-sky-400/75 shadow-[0_0_26px_rgba(56,189,248,0.22)]';

  return (
    <div
      className={`relative rounded-2xl px-4 py-3 border transition-all duration-200 flex flex-col justify-between gap-2 overflow-visible ${
        isActive ? activeBorder : 'bg-slate-900/65 border-white/10 opacity-75'
      }`}
    >
      {/* Continuous live flame wall burning along the entire top edge of the player card */}
      {isOnFire && <PlayerCardTopFlames intense={streakCount >= 3} />}
      {/* Top Row: Avatar, Player & Character Title */}
      <div
        className={`flex items-center justify-between gap-2 ${
          isRight ? 'flex-row-reverse text-right' : ''
        }`}
      >
        <div className={`flex items-center gap-2.5 ${isRight ? 'flex-row-reverse' : ''}`}>
          <div
            className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black border shrink-0 ${
              isActive
                ? isLawrence
                  ? 'bg-orange-500 text-slate-950 border-orange-300'
                  : isYun
                    ? 'bg-violet-400 text-slate-950 border-violet-200'
                    : isRudeus
                      ? 'bg-teal-400 text-slate-950 border-teal-200'
                      : isEsdeath
                        ? 'bg-[#38bdf8] text-slate-950 border-[#e0f2fe]'
                        : isReze
                          ? 'bg-rose-500 text-white border-rose-200'
                          : isMikasa
                            ? 'bg-emerald-500 text-slate-950 border-emerald-200'
                            : isCeleste
                              ? 'bg-fuchsia-400 text-slate-950 border-fuchsia-100'
                              : isWeaver
                                ? 'bg-amber-300 text-slate-950 border-amber-100'
                              : 'bg-sky-400 text-slate-950 border-sky-200'
                : 'bg-slate-800 text-slate-300 border-white/15'
            }`}
          >
            P{playerId}
          </div>
          <div>
            <div className={`flex items-center gap-1.5 flex-wrap ${isRight ? 'flex-row-reverse' : ''}`}>
              <span className="text-sm font-bold text-white">{name}</span>
              {isMeOnline && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/35">
                  {to.youTag}
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  isLawrence
                    ? 'bg-orange-500/20 text-orange-300 border-orange-400/35'
                    : isYun
                      ? 'bg-violet-500/20 text-violet-300 border-violet-400/35'
                      : isRudeus
                        ? 'bg-teal-500/20 text-teal-300 border-teal-400/35'
                        : isEsdeath
                          ? 'bg-[#38bdf8]/20 text-[#e0f2fe] border-[#38bdf8]/45'
                          : isReze
                            ? 'bg-rose-500/20 text-rose-200 border-rose-400/45'
                            : isMikasa
                              ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45'
                              : isCeleste
                                ? 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/45'
                                : isWeaver
                                  ? 'bg-amber-500/20 text-amber-100 border-amber-300/45'
                                : 'bg-sky-500/20 text-sky-300 border-sky-400/35'
                }`}
              >
                {isLawrence ? (
                  <Flame className="w-2.5 h-2.5" />
                ) : isYun ? (
                  <Ghost className="w-2.5 h-2.5" />
                ) : isRudeus ? (
                  <Layers className="w-2.5 h-2.5" />
                ) : isEsdeath ? (
                  <Snowflake className="w-2.5 h-2.5" />
                ) : isReze ? (
                  <Bomb className="w-2.5 h-2.5" />
                ) : isMikasa ? (
                  <Anchor className="w-2.5 h-2.5" />
                ) : isCeleste ? (
                  <ChevronsRight className="w-2.5 h-2.5" />
                ) : isWeaver ? (
                  <Waypoints className="w-2.5 h-2.5" />
                ) : (
                  <Eye className="w-2.5 h-2.5" />
                )}
                {formatCharacterName(skill.characterId, locale)}
              </span>
              {isActive && (
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300 border border-emerald-400/40">
                  {isBallInHand ? th.placeCueBall : th.activeTurn}
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {snookerScore !== undefined ? (
                <span className="text-amber-300 font-bold">
                  {th.snookerScore(snookerScore)}
                  {isActive && snookerBreak && snookerBreak > 0 ? (
                    <span className="ml-1.5 text-emerald-300">
                      ({th.snookerBreak(snookerBreak)})
                    </span>
                  ) : null}
                </span>
              ) : isOnEight ? (
                <span className="text-amber-300 font-semibold">
                  {th.clearedTargetEight}
                </span>
              ) : (
                <span>
                  {th.groupPrefix}
                  <strong className="text-slate-200">
                    {formatGroupName(group, locale)}
                  </strong>
                </span>
              )}
              <span className="mx-1.5 text-slate-600">·</span>
              <span>{th.shotsLabel(shotsTaken)}</span>
              {foulsCommitted > 0 && (
                <>
                  <span className="mx-1.5 text-slate-600">·</span>
                  <span className="text-rose-400">{th.foulsLabel(foulsCommitted)}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Clean Streak Count Pill Badge when >= 2 consecutive pocketed balls */}
        {isOnFire && <StreakFireBadge label={th.streakBadge(streakCount)} />}
      </div>

      {/* Middle Row: Remaining Target Balls (hidden in Snooker mode where score is primary) */}
      {snookerScore === undefined && (
        <div
          className={`flex items-center gap-1.5 min-h-[22px] ${
            isRight ? 'justify-end' : 'justify-start'
          }`}
        >
          {group === null ? (
            <span className="text-[11px] text-slate-500 italic">
              {th.openTableHint}
            </span>
          ) : isOnEight ? (
            <div className={`flex items-center gap-1.5 ${isRight ? 'flex-row-reverse' : ''}`}>
              <MiniBallIcon id={8} title={th.ballTooltip(8)} />
              <span className="text-xs font-semibold text-amber-300">
                {th.pocketEightToWin}
              </span>
            </div>
          ) : (
            remainingIds.map((id) => (
              <MiniBallIcon key={id} id={id} title={th.ballTooltip(id)} />
            ))
          )}
        </div>
      )}

      {/* Team 2-Member Roster Strip (shown when this team has 2 players in online 1v2 / 2v2) */}
      {teamMembers && teamMembers.length > 1 && (
        <div className="grid grid-cols-2 gap-1.5">
          {teamMembers.map((m) => {
            const isShootingNow = isActive && m.isCurrentShooter;
            const seatTag = isShootingNow
              ? to.shootingNowTag
              : isActive || m.isCurrentShooter
                ? to.nextUpTag
                : null;
            return (
              <div
                key={m.seatId}
                className={`rounded-xl px-2 py-1 border text-[10px] flex items-center justify-between gap-1 ${
                  isShootingNow
                    ? 'bg-emerald-500/15 border-emerald-400/50 text-white'
                    : 'bg-slate-950/55 border-white/10 text-slate-400'
                }`}
              >
                <div className="min-w-0 truncate">
                  <span className="font-bold">{m.name}</span>
                  <span className="opacity-75"> · {formatCharacterName(m.characterId, locale)}</span>
                </div>
                {seatTag && (
                  <span
                    className={`text-[9px] font-black px-1.5 py-0.5 rounded-full shrink-0 ${
                      isShootingNow
                        ? 'bg-emerald-400/25 text-emerald-200'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {seatTag}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Bottom Row: Character Skill Status & Toggle */}
      <div
        className={`pt-2 border-t border-white/10 flex items-center justify-between gap-2 ${
          isRight ? 'flex-row-reverse' : ''
        }`}
      >
        {isLawrence ? (
          <>
            <div className={`text-[11px] ${isRight ? 'text-right' : 'text-left'}`}>
              <div className="font-semibold text-orange-200">
                {th.lawrenceSkillHeader}
              </div>
              <div className="text-slate-400">
                {skill.cooldownRemaining === 0 ? (
                  <span className="text-emerald-300">
                    {th.lawrenceReady}
                  </span>
                ) : (
                  <span className="text-amber-300">
                    {th.cooldownLeft(skill.cooldownRemaining)}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={!canToggleSkill || (!isReady && !skill.isArmed)}
              onClick={onToggleSkill}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition shrink-0 ${
                skill.isArmed
                  ? 'bg-rose-600 border-rose-300 text-white shadow-[0_0_16px_rgba(244,63,94,0.5)] cursor-pointer'
                  : canToggleSkill && isReady
                    ? 'bg-orange-500/20 border-orange-400/60 text-orange-200 hover:bg-orange-500/35 cursor-pointer'
                    : 'bg-slate-800/60 border-white/5 text-slate-500 cursor-not-allowed'
              }`}
            >
              {skill.isArmed
                ? th.armedCancel
                : isReady
                  ? th.activateSkill
                  : th.cdShort(skill.cooldownRemaining)}
            </button>
          </>
        ) : isYun ? (
          <>
            <div className={`text-[11px] ${isRight ? 'text-right' : 'text-left'}`}>
              <div className="font-semibold text-violet-200">
                {th.yunSkillHeader}
              </div>
              <div className="text-slate-400">
                {skill.cooldownRemaining === 0 ? (
                  <span className="text-emerald-300">
                    {th.yunReady(GAME_CONFIG.skills.yun.cooldownShots)}
                  </span>
                ) : (
                  <span className="text-amber-300">
                    {th.cooldownLeft(skill.cooldownRemaining)}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={!canToggleSkill || (!isReady && !skill.isArmed)}
              onClick={onToggleSkill}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition shrink-0 ${
                skill.isArmed
                  ? 'bg-violet-500 border-violet-200 text-slate-950 shadow-[0_0_16px_rgba(167,139,250,0.55)] cursor-pointer'
                  : canToggleSkill && isReady
                    ? 'bg-violet-500/20 border-violet-400/60 text-violet-200 hover:bg-violet-500/35 cursor-pointer'
                    : 'bg-slate-800/60 border-white/5 text-slate-500 cursor-not-allowed'
              }`}
            >
              {skill.isArmed
                ? th.yunActiveBtn
                : isReady
                  ? th.yunActivateBtn
                  : th.cdShort(skill.cooldownRemaining)}
            </button>
          </>
        ) : isRudeus ? (
          <>
            <div className={`text-[11px] ${isRight ? 'text-right' : 'text-left'}`}>
              <div className="font-semibold text-teal-200">
                {th.rudeusSkillHeader}
              </div>
              <div className="text-slate-400">
                {skill.cooldownRemaining === 0 ? (
                  <span className="text-emerald-300">
                    {th.rudeusReady(GAME_CONFIG.skills.rudeus.cooldownShots)}
                  </span>
                ) : (
                  <span className="text-amber-300">
                    {th.cooldownLeft(skill.cooldownRemaining)}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={!canToggleSkill || (!isReady && !skill.isArmed)}
              onClick={onToggleSkill}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition shrink-0 ${
                skill.isArmed
                  ? 'bg-teal-400 border-teal-200 text-slate-950 shadow-[0_0_16px_rgba(45,212,191,0.55)] cursor-pointer'
                  : canToggleSkill && isReady
                    ? 'bg-teal-500/20 border-teal-400/60 text-teal-200 hover:bg-teal-500/35 cursor-pointer'
                    : 'bg-slate-800/60 border-white/5 text-slate-500 cursor-not-allowed'
              }`}
            >
              {skill.isArmed
                ? th.rudeusActiveBtn
                : isReady
                  ? th.rudeusActivateBtn
                  : th.cdShort(skill.cooldownRemaining)}
            </button>
          </>
        ) : isEsdeath ? (
          <>
            <div className={`text-[11px] ${isRight ? 'text-right' : 'text-left'}`}>
              <div className="font-semibold text-[#e0f2fe]">
                {th.esdeathSkillHeader}
              </div>
              <div className="text-slate-400">
                {skill.cooldownRemaining === 0 ? (
                  <span className="text-emerald-300">
                    {th.esdeathReady(GAME_CONFIG.skills.esdeath.cooldownShots)}
                  </span>
                ) : (
                  <span className="text-amber-300">
                    {th.cooldownLeft(skill.cooldownRemaining)}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={!canToggleSkill || (!isReady && !skill.isArmed)}
              onClick={onToggleSkill}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition shrink-0 ${
                skill.isArmed
                  ? 'bg-[#38bdf8] border-[#e0f2fe] text-slate-950 shadow-[0_0_18px_rgba(56,189,248,0.6)] cursor-pointer'
                  : canToggleSkill && isReady
                    ? 'bg-[#0c4a6e]/70 border-[#38bdf8]/65 text-[#e0f2fe] hover:bg-[#0c4a6e] cursor-pointer'
                    : 'bg-slate-800/60 border-white/5 text-slate-500 cursor-not-allowed'
              }`}
            >
              {skill.isArmed
                ? th.esdeathActiveBtn
                : isReady
                  ? th.esdeathActivateBtn
                  : th.cdShort(skill.cooldownRemaining)}
            </button>
          </>
        ) : isReze ? (
          <>
            <div className={`text-[11px] ${isRight ? 'text-right' : 'text-left'}`}>
              <div className="font-semibold text-rose-200">
                {th.rezeSkillHeader}
              </div>
              <div className="text-slate-400">
                {skill.cooldownRemaining === 0 ? (
                  <span className="text-emerald-300">
                    {th.rezeReady(GAME_CONFIG.skills.reze.cooldownShots)}
                  </span>
                ) : (
                  <span className="text-amber-300">
                    {th.cooldownLeft(skill.cooldownRemaining)}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={!canToggleSkill || (!isReady && !skill.isArmed)}
              onClick={onToggleSkill}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition shrink-0 ${
                skill.isArmed
                  ? 'bg-rose-500 border-rose-200 text-white shadow-[0_0_20px_rgba(244,63,94,0.65)] cursor-pointer'
                  : canToggleSkill && isReady
                    ? 'bg-rose-500/20 border-rose-400/65 text-rose-200 hover:bg-rose-500/35 cursor-pointer'
                    : 'bg-slate-800/60 border-white/5 text-slate-500 cursor-not-allowed'
              }`}
            >
              {skill.isArmed
                ? th.rezeActiveBtn
                : isReady
                  ? th.rezeActivateBtn
                  : th.cdShort(skill.cooldownRemaining)}
            </button>
          </>
        ) : isMikasa ? (
          <>
            <div className={`text-[11px] ${isRight ? 'text-right' : 'text-left'}`}>
              <div className="font-semibold text-emerald-200">
                {th.mikasaSkillHeader}
              </div>
              <div className="text-slate-400">
                {skill.cooldownRemaining === 0 ? (
                  <span className="text-emerald-300">
                    {th.mikasaReady(GAME_CONFIG.skills.mikasa.cooldownShots)}
                  </span>
                ) : (
                  <span className="text-amber-300">
                    {th.cooldownLeft(skill.cooldownRemaining)}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={!canToggleSkill || (!isReady && !skill.isArmed)}
              onClick={onToggleSkill}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition shrink-0 ${
                skill.isArmed
                  ? 'bg-emerald-400 border-emerald-100 text-slate-950 shadow-[0_0_20px_rgba(34,197,94,0.6)] cursor-pointer'
                  : canToggleSkill && isReady
                    ? 'bg-emerald-500/20 border-emerald-400/65 text-emerald-200 hover:bg-emerald-500/35 cursor-pointer'
                    : 'bg-slate-800/60 border-white/5 text-slate-500 cursor-not-allowed'
              }`}
            >
              {skill.isArmed
                ? th.mikasaActiveBtn
                : isReady
                  ? th.mikasaActivateBtn
                  : th.cdShort(skill.cooldownRemaining)}
            </button>
          </>
        ) : isWeaver ? (
          <>
            <div className={`text-[11px] ${isRight ? 'text-right' : 'text-left'}`}>
              <div className="font-semibold text-amber-200">
                {th.weaverSkillHeader}
              </div>
              <div className="text-slate-400">
                {skill.cooldownRemaining === 0 ? (
                  <span className="text-emerald-300">
                    {th.weaverReady(GAME_CONFIG.skills.weaver.cooldownShots)}
                  </span>
                ) : (
                  <span className="text-amber-300">
                    {th.cooldownLeft(skill.cooldownRemaining)}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={!canToggleSkill || (!isReady && !skill.isArmed)}
              onClick={onToggleSkill}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition shrink-0 ${
                skill.isArmed
                  ? 'bg-amber-400 border-amber-100 text-slate-950 shadow-[0_0_20px_rgba(245,196,81,0.55)] cursor-pointer'
                  : canToggleSkill && isReady
                    ? 'bg-amber-500/20 border-amber-300/60 text-amber-200 hover:bg-amber-500/35 cursor-pointer'
                    : 'bg-slate-800/60 border-white/5 text-slate-500 cursor-not-allowed'
              }`}
            >
              {skill.isArmed
                ? weaverPickStage !== null
                  ? th.weaverSelectingBtn
                  : th.weaverCancelBtn
                : isReady
                  ? th.weaverActivateBtn
                  : th.cdShort(skill.cooldownRemaining)}
            </button>
          </>
        ) : isCeleste ? (
          <>
            <div className={`text-[11px] ${isRight ? 'text-right' : 'text-left'}`}>
              <div className="font-semibold text-fuchsia-200">
                {th.celesteSkillHeader}
              </div>
              <div className="text-slate-400">
                {skill.cooldownRemaining === 0 ? (
                  <span className="text-emerald-300">
                    {th.celesteReady(GAME_CONFIG.skills.celeste.cooldownShots)}
                  </span>
                ) : (
                  <span className="text-amber-300">
                    {th.cooldownLeft(skill.cooldownRemaining)}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={
                !canToggleSkill ||
                (!isReady && !skill.isArmed) ||
                isCelesteCommitted
              }
              onClick={onToggleSkill}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition shrink-0 ${
                skill.isArmed
                  ? isCelesteCommitted
                    ? 'bg-fuchsia-500/55 border-fuchsia-300/70 text-white shadow-[0_0_18px_rgba(232,121,249,0.5)] cursor-default'
                    : 'bg-fuchsia-400 border-fuchsia-100 text-slate-950 shadow-[0_0_20px_rgba(232,121,249,0.6)] cursor-pointer'
                  : canToggleSkill && isReady
                    ? 'bg-fuchsia-500/20 border-fuchsia-400/65 text-fuchsia-200 hover:bg-fuchsia-500/35 cursor-pointer'
                    : 'bg-slate-800/60 border-white/5 text-slate-500 cursor-not-allowed'
              }`}
            >
              {skill.isArmed
                ? isCelesteCommitted
                  ? th.celesteCommittedBtn
                  : th.celesteCancelBtn
                : isReady
                  ? th.celesteActivateBtn
                  : th.cdShort(skill.cooldownRemaining)}
            </button>
          </>
        ) : (
          <>
            <div className={`text-[11px] ${isRight ? 'text-right' : 'text-left'}`}>
              <div className="font-semibold text-sky-200">
                {th.jebsonSkillHeader}
              </div>
              <div className="text-slate-400">
                {skill.cooldownRemaining === 0 ? (
                  <span className="text-emerald-300">
                    {th.jebsonReady(GAME_CONFIG.skills.jebson.cooldownShots)}
                  </span>
                ) : (
                  <span className="text-amber-300">
                    {th.cooldownLeft(skill.cooldownRemaining)}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={!canToggleSkill || skill.isArmed || !isReady}
              onClick={onToggleSkill}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition shrink-0 ${
                skill.isArmed
                  ? 'bg-sky-500 border-sky-200 text-slate-950 shadow-[0_0_16px_rgba(56,189,248,0.55)] cursor-default'
                  : canToggleSkill && isReady
                    ? 'bg-sky-500/20 border-sky-400/60 text-sky-200 hover:bg-sky-500/35 cursor-pointer'
                    : 'bg-slate-800/60 border-white/5 text-slate-500 cursor-not-allowed'
              }`}
            >
              {skill.isArmed
                ? th.insightActive
                : isReady
                  ? th.activateInsight
                  : th.cdShort(skill.cooldownRemaining)}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const [initialRoomCode] = useState<string | null>(() => readRoomCodeFromUrl());
  const [mode, setMode] = useState<GameMode>(() =>
    readRoomCodeFromUrl() ? 'online' : 'local'
  );
  const [ruleMode, setRuleMode] = useState<RuleMode>('eight_ball');
  const [locale, setLocale] = useState<Locale>(readInitialLocale);
  const [cueSensitivity, setCueSensitivity] = useState<number>(readInitialSensitivity);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [screen, setScreen] = useState<'select' | 'match'>('select');
  const [matchVersion, setMatchVersion] = useState(0);
  const highlight = useShotCallout(screen === 'match', matchVersion);
  const shotCallout = highlight && <ShotCallout key={highlight.id} shot={highlight} />;
  const [sfxEnabled, setSfxEnabled] = useState(() =>
    readInitialBool(SFX_ENABLED_STORAGE_KEY, true)
  );
  const [musicEnabled, setMusicEnabled] = useState(() =>
    readInitialBool(MUSIC_ENABLED_STORAGE_KEY, true)
  );
  const muted = !sfxEnabled;
  const allMuted = !sfxEnabled && !musicEnabled;
  const [characters, setCharacters] = useState<Record<PlayerId, CharacterId>>({
    1: 'lawrence',
    2: 'jebson',
  });
  const [playerNames, setPlayerNames] = useState<Record<PlayerId, string>>(() => ({
    ...DEFAULT_PLAYER_NAMES[readInitialLocale()],
  }));

  // Active online match session (null in local 2P mode)
  const [onlineSession, setOnlineSession] = useState<OnlineCanvasSession | null>(
    null
  );
  const [roomSnapshot, setRoomSnapshot] = useState<RoomSnapshot>(() =>
    realtimeRoom.getSnapshot()
  );
  const [rematchReady, setRematchReady] = useState<Record<string, boolean>>({});
  const [surrenderConfirmOpen, setSurrenderConfirmOpen] = useState(false);
  const [disconnectDismissed, setDisconnectDismissed] = useState(false);
  const [retryingPresence, setRetryingPresence] = useState(false);
  const [dismissedPortrait, setDismissedPortrait] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const {
    isMobileUi,
    isPortrait,
    width: viewportWidth,
    height: viewportHeight,
    onChangeUiModePreference,
  } = useMobileViewport();
  const mobileCompactRails = isMobileUi && viewportHeight < 300;
  const mobilePortrait = isMobileUi && isPortrait;
  const touchCompactButtons = mobilePortrait
    ? viewportWidth < 340
    : mobileCompactRails;
  // Portrait has ample vertical room above/below the width-limited table, so keep the menu pinned.
  const showMobileNav = mobileNavOpen || mobilePortrait;
  // Center the floating control block in the letterbox bands when the screen is wider than the table.
  const mobileRailOffset = Math.max(
    mobileCompactRails ? 2 : 6,
    Math.max(
      0,
      viewportWidth - viewportHeight * (TOTAL_CANVAS_WIDTH / TOTAL_CANVAS_HEIGHT)
    ) /
      4 -
      (mobileCompactRails ? 50 : 28)
  );

  const toggleSkillRef = useRef<(() => void) | null>(null);
  const resetShotModeRef = useRef<(() => void) | null>(null);
  const toggleJumpRef = useRef<(() => void) | null>(null);
  const cycleCurveRef = useRef<(() => void) | null>(null);
  const surrenderRef = useRef<(() => void) | null>(null);
  const powerSliderApiRef = useRef<MobilePowerSliderApi | null>(null);
  const uploadedOnlineMatchRef = useRef<string | null>(null);

  useEffect(() => {
    document.title = TRANSLATIONS[locale].documentTitle;
    document.documentElement.lang = locale === 'en' ? 'en' : 'zh-CN';
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // Ignore storage errors
    }
  }, [locale]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [screen, matchVersion, isMobileUi, isPortrait]);

  // A long roster page can leave the browser scrolled when the match mounts (notably Firefox Android).
  // Keep the full-screen match layer viewport-fixed and reset document scroll on every screen change.
  useEffect(() => {
    window.scrollTo(0, 0);
    const frame = window.requestAnimationFrame(() => window.scrollTo(0, 0));
    return () => window.cancelAnimationFrame(frame);
  }, [screen, matchVersion]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SENSITIVITY_STORAGE_KEY, String(cueSensitivity));
    } catch {
      // Ignore storage errors
    }
  }, [cueSensitivity]);

  // Sound effects and background music are independent switches; both persist.
  useEffect(() => {
    try {
      window.localStorage.setItem(SFX_ENABLED_STORAGE_KEY, String(sfxEnabled));
    } catch {
      // Ignore storage errors
    }
  }, [sfxEnabled]);

  // Restore the mute state before any sound can play when SFX was left off.
  // (Only touch the engine for "muted" here: unmuting plays a confirmation clack.)
  useEffect(() => {
    if (!sfxEnabled) soundEngine.setMuted(true);
    // Runs once on mount; later toggles are handled in handleToggleMute.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(MUSIC_ENABLED_STORAGE_KEY, String(musicEnabled));
    } catch {
      // Ignore storage errors
    }
    musicPlayer.setEnabled(musicEnabled);
  }, [musicEnabled]);

  useEffect(() => {
    musicPlayer.setScene(screen === 'match' ? 'match' : 'menu');
  }, [screen]);

  // Listen to room presence & online rematch events while in an online match
  useEffect(() => {
    if (!onlineSession || screen !== 'match') return;

    const unsubSnap = realtimeRoom.onSnapshot(setRoomSnapshot);

    const unsubRematch = realtimeRoom.onBroadcast('rematch_ready', (payload) => {
      const key = payload.seatId ?? String(payload.playerId);
      setRematchReady((prev) => ({ ...prev, [key]: payload.ready }));
    });

    const unsubMatchStart = realtimeRoom.onBroadcast('match_start', (payload) => {
      const nextRule: RuleMode = payload.ruleMode ?? 'eight_ball';
      const nextBalls: SerializedBallState[] =
        payload.initialBalls ??
        (nextRule === 'snooker' ? createSnookerRack() : createStandardRack()).map((b) => ({
          id: b.id,
          x: b.x,
          y: b.y,
          pocketed: b.pocketed,
        }));
      setRuleMode(nextRule);
      setCharacters(payload.characters);
      setPlayerNames(payload.names);
      setOnlineSession((prev) =>
        prev
          ? {
              ...prev,
              matchId: payload.matchId ?? prev.matchId,
              ruleMode: nextRule,
              seats: payload.seats ?? prev.seats,
              activeSeatByTeam: payload.activeSeatByTeam ?? prev.activeSeatByTeam,
              initialBalls: nextBalls,
              // A rematch starts a fresh match; drop any mid-match snapshot kept for spectators.
              initialMatch: undefined,
              initialSkills: undefined,
              initialSeatSkills: undefined,
              initialFrostDomain: undefined,
              initialRezeBombs: undefined,
              initialRudeusSavedClones: undefined,
              initialConveyorBelts: [],
              initialConveyorPreview: null,
              initialCelesteCastThisTurn: undefined,
              initialWeaverLink: null,
            }
          : prev
      );
      setRematchReady({});
      setSurrenderConfirmOpen(false);
      setMatchVersion((v) => v + 1);
    });

    const unsubReturnRoom = realtimeRoom.onBroadcast('return_to_room', () => {
      void realtimeRoom.updateMyProfile({ ready: false });
      setOnlineSession(null);
      setRematchReady({});
      setSurrenderConfirmOpen(false);
      setMode('online');
      setScreen('select');
    });

    return () => {
      unsubSnap();
      unsubRematch();
      unsubMatchStart();
      unsubReturnRoom();
    };
  }, [onlineSession?.roomCode, screen]);

  // When all seated players confirm online rematch, Host generates a fresh shared rack and launches it
  useEffect(() => {
    if (!onlineSession || !onlineSession.isHost || screen !== 'match') {
      return;
    }
    const requiredKeys: string[] = onlineSession.seats
      ? ALL_TEAM_SEATS.filter((s) => Boolean(onlineSession.seats?.[s]))
      : ['1', '2'];
    if (requiredKeys.length === 0 || !requiredKeys.every((k) => Boolean(rematchReady[k]))) {
      return;
    }

    const rematchRule: RuleMode = onlineSession.ruleMode ?? ruleMode;
    const nextBalls: SerializedBallState[] = (
      rematchRule === 'snooker' ? createSnookerRack() : createStandardRack()
    ).map((b) => ({
      id: b.id,
      x: b.x,
      y: b.y,
      pocketed: b.pocketed,
    }));
    const startSeats: Record<PlayerId, TeamSeatId> | undefined = onlineSession.seats
      ? {
          1: getTeamSeats(1).find((s) => Boolean(onlineSession.seats?.[s])) ?? '1a',
          2: getTeamSeats(2).find((s) => Boolean(onlineSession.seats?.[s])) ?? '2a',
        }
      : undefined;

    const nextMatchId = createMatchId();
    void realtimeRoom.broadcast('match_start', {
      startedBy: onlineSession.myPlayerId ?? 1,
      matchId: nextMatchId,
      ruleMode: rematchRule,
      characters,
      names: playerNames,
      seats: onlineSession.seats,
      activeSeatByTeam: startSeats,
      initialBalls: nextBalls,
      timestamp: Date.now(),
    });

    setOnlineSession((prev) =>
      prev
        ? {
            ...prev,
            matchId: nextMatchId,
            activeSeatByTeam: startSeats,
            initialBalls: nextBalls,
            initialMatch: undefined,
            initialSkills: undefined,
            initialSeatSkills: undefined,
            initialFrostDomain: undefined,
            initialRezeBombs: undefined,
            initialRudeusSavedClones: undefined,
            initialConveyorBelts: [],
            initialConveyorPreview: null,
            initialCelesteCastThisTurn: undefined,
            initialWeaverLink: null,
          }
        : prev
    );
    setRematchReady({});
    setMatchVersion((v) => v + 1);
  }, [rematchReady, onlineSession, screen, characters, playerNames, ruleMode]);

  const handleChangeSensitivity = (val: number) => {
    const clamped = Math.max(0.4, Math.min(2.0, Math.round(val * 10) / 10));
    setCueSensitivity(clamped);
  };

  const handleChangeLocale = (nextLocale: Locale) => {
    if (nextLocale === locale) return;
    const prevDefaults = DEFAULT_PLAYER_NAMES[locale];
    const nextDefaults = DEFAULT_PLAYER_NAMES[nextLocale];
    setPlayerNames((prev) => ({
      1: prev[1] === prevDefaults[1] ? nextDefaults[1] : prev[1],
      2: prev[2] === prevDefaults[2] ? nextDefaults[2] : prev[2],
    }));
    setLocale(nextLocale);
  };

  const [hud, setHud] = useState<GameHudSnapshot>(() => ({
    match: createInitialMatchState(
      DEFAULT_PLAYER_NAMES[readInitialLocale()][1],
      DEFAULT_PLAYER_NAMES[readInitialLocale()][2],
      readInitialLocale()
    ),
    skills: {
      1: createInitialSkillState('lawrence'),
      2: createInitialSkillState('jebson'),
    },
    aimPower: 0,
    isCharging: false,
    isPrecisionMode: false,
    remainingSolids: [1, 2, 3, 4, 5, 6, 7],
    remainingStripes: [9, 10, 11, 12, 13, 14, 15],
    remainingReds: 15,
    eightBallOnTable: true,
    lastShotSpeed: 0,
    lastSubSteps: GAME_CONFIG.physics.minSubSteps,
    awaitingTurnSync: false,
    shotMode: 'normal',
    esdeathNeedsPocket: false,
    esdeathSelectedPocketId: null,
    rudeusNeedsCueChoice: false,
    celestePlacementStage: null,
    weaverPickStage: null,
  }));

  const [activeToast, setActiveToast] = useState<
    | 'dominant_streak'
    | 'cooldown_refresh'
    | 'rudeus_refresh'
    | 'esdeath_refresh'
    | 'mikasa_refresh'
    | 'weaver_refresh'
    | null
  >(null);
  const [eventCallout, setEventCallout] = useState<EventCallout | null>(null);

  useEffect(() => {
    const toast = hud.match.eventToast;
    const toastId = hud.match.eventToastId;
    if (!toast || !toastId) {
      setActiveToast(null);
      return;
    }
    setActiveToast(toast);
    const timer = window.setTimeout(() => {
      setActiveToast(null);
    }, 2400);
    return () => window.clearTimeout(timer);
  }, [hud.match.eventToast, hud.match.eventToastId]);

  useEffect(() => {
    if (screen !== 'match' || !hud.match.bannerText) return;
    if (hud.match.eventToast) {
      setEventCallout(null);
      return;
    }
    const id = Date.now();
    setEventCallout({
      id,
      text: hud.match.bannerText,
      tone: hud.match.bannerTone,
    });
    const timer = window.setTimeout(() => {
      setEventCallout((current) => (current?.id === id ? null : current));
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [
    screen,
    matchVersion,
    hud.match.bannerText,
    hud.match.bannerTone,
    hud.match.eventToast,
    hud.match.turnNumber,
    hud.match.currentPlayer,
  ]);

  const startTime = useRef(0);
  const [elapsed, setElapsed] = useState<number | null>(null);
  useEffect(() => {
    startTime.current = Date.now();
    setElapsed(null);
  }, [matchVersion]);
  const handleHudUpdate = useCallback((snapshot: GameHudSnapshot) => {
    if (snapshot.match.phase === 'game_over') {
      const seconds = Math.max(0, Math.floor((Date.now() - startTime.current) / 1000));
      setElapsed(previous => previous ?? seconds);
    }
    setHud(snapshot);
  }, []);

  // Upload every finished seated-player online match once. Other clients may race
  // to insert the same match_id; the database primary key keeps exactly one record.
  useEffect(() => {
    if (!onlineSession || onlineSession.isSpectator || onlineSession.myPlayerId === null) return;
    const matchId = onlineSession.matchId;
    if (!matchId || uploadedOnlineMatchRef.current === matchId) return;
    if (hud.match.phase !== 'game_over' || hud.match.winner === null || elapsed === null) {
      return;
    }
    const record = buildOnlineMatchRecord({
      matchId,
      match: hud.match,
      seats: onlineSession.seats,
      characters,
      ruleMode: onlineSession.ruleMode ?? ruleMode,
      durationSeconds: elapsed,
    });
    if (!record) return;
    uploadedOnlineMatchRef.current = matchId;
    void uploadOnlineMatch(record);
  }, [hud.match, onlineSession, characters, ruleMode, elapsed]);

  const handleStartLocalMatch = () => {
    soundEngine.unlock();
    setOnlineSession(null);
    setRematchReady({});
    setMatchVersion((v) => v + 1);
    setScreen('match');
  };

  const handleStartOnlineMatch = useCallback((config: OnlineMatchStartConfig) => {
    soundEngine.unlock();
    setRuleMode(config.ruleMode);
    setCharacters(config.characters);
    setPlayerNames(config.names);
    setOnlineSession({
      roomCode: config.roomCode,
      matchId: config.matchId,
      myPlayerId: config.myPlayerId,
      mySeatId: config.mySeatId,
      isSpectator: config.isSpectator,
      isHost: config.isHost,
      ruleMode: config.ruleMode,
      seats: config.seats,
      activeSeatByTeam: config.activeSeatByTeam,
      initialBalls: config.initialBalls,
      initialMatch: config.initialMatch,
      initialSkills: config.initialSkills,
      initialSeatSkills: config.initialSeatSkills,
      initialFrostDomain: config.initialFrostDomain,
      initialRezeBombs: config.initialRezeBombs,
      initialRudeusSavedClones: config.initialRudeusSavedClones,
      initialConveyorBelts: config.initialConveyorBelts,
      initialConveyorPreview: config.initialConveyorPreview,
      initialCelesteCastThisTurn: config.initialCelesteCastThisTurn,
      initialWeaverLink: config.initialWeaverLink ?? null,
    });
    setRematchReady({});
    setMatchVersion((v) => v + 1);
    setScreen('match');
  }, []);

  const handleRestartLocal = () => {
    setMobileNavOpen(false);
    setMatchVersion((v) => v + 1);
  };

  const handleRequestOnlineRematch = () => {
    if (!onlineSession || onlineSession.myPlayerId === null) return;
    const myId = onlineSession.myPlayerId;
    const myKey = onlineSession.mySeatId ?? String(myId);
    setRematchReady((prev) => ({ ...prev, [myKey]: true }));
    void realtimeRoom.broadcast('rematch_ready', {
      playerId: myId,
      seatId: onlineSession.mySeatId ?? undefined,
      ready: true,
    });
  };

  const handleReturnToOnlineRoom = async () => {
    if (onlineSession && onlineSession.myPlayerId !== null) {
      await realtimeRoom.broadcast('return_to_room', {
        requestedBy: onlineSession.myPlayerId,
      });
    }
    await realtimeRoom.updateMyProfile({ ready: false });
    setOnlineSession(null);
    setRematchReady({});
    setMode('online');
    setScreen('select');
  };

  const handleLeaveOnlineMatch = async () => {
    await realtimeRoom.leave();
    setOnlineSession(null);
    setRematchReady({});
    setSurrenderConfirmOpen(false);
    setMode('online');
    setScreen('select');
  };

  useEffect(() => {
    if (!roomSnapshot.opponentDisconnected) {
      setDisconnectDismissed(false);
    }
  }, [roomSnapshot.opponentDisconnected]);

  const handleRetryPresence = async () => {
    setRetryingPresence(true);
    try {
      await realtimeRoom.refreshPresence();
    } finally {
      window.setTimeout(() => setRetryingPresence(false), 600);
    }
  };

  const handleConfirmSurrender = () => {
    setSurrenderConfirmOpen(false);
    surrenderRef.current?.();
  };

  const handleToggleMute = () => {
    const next = !sfxEnabled;
    setSfxEnabled(next);
    soundEngine.setMuted(!next);
  };

  const handleToggleAllAudio = () => {
    const next = allMuted;
    setSfxEnabled(next);
    setMusicEnabled(next);
    soundEngine.setMuted(!next);
  };

  const handleToggleMusic = () => {
    setMusicEnabled((prev) => !prev);
  };

  const handleToggleSkill = () => {
    toggleSkillRef.current?.();
  };

  const handleChangeMode = (nextMode: GameMode) => {
    if (nextMode === 'local') {
      void realtimeRoom.leave();
    }
    setMode(nextMode);
  };

  const handleToggleUiMode = () => {
    setMobileNavOpen(false);
    onChangeUiModePreference(isMobileUi ? 'desktop' : 'mobile');
  };

  if (screen === 'select') {
    return (
      <>
        <CharacterSelectScreen
          locale={locale}
          isMobileUi={isMobileUi}
          mode={mode}
          ruleMode={ruleMode}
          initialRoomCode={initialRoomCode}
          onChangeMode={handleChangeMode}
          onChangeRuleMode={setRuleMode}
          onChangeLocale={handleChangeLocale}
          onOpenSettings={() => setSettingsOpen(true)}
          onToggleUiMode={handleToggleUiMode}
          characters={characters}
          playerNames={playerNames}
          onSelectCharacter={(pid, charId) =>
            setCharacters((prev) => ({ ...prev, [pid]: charId }))
          }
          onChangeName={(pid, name) =>
            setPlayerNames((prev) => ({ ...prev, [pid]: name }))
          }
          onStartMatch={handleStartLocalMatch}
          onStartOnlineMatch={handleStartOnlineMatch}
        />
        <SettingsModal
          open={settingsOpen}
          locale={locale}
          isMobileUi={isMobileUi}
          cueSensitivity={cueSensitivity}
          muted={muted}
          musicEnabled={musicEnabled}
          onChangeSensitivity={handleChangeSensitivity}
          onToggleMute={handleToggleMute}
          onToggleMusic={handleToggleMusic}
          onChangeLocale={handleChangeLocale}
          onClose={() => setSettingsOpen(false)}
        />
      </>
    );
  }

  const th = TRANSLATIONS[locale].hud;
  const to = TRANSLATIONS[locale].online;
  const tmob = TRANSLATIONS[locale].mobile;
  const ts = TRANSLATIONS[locale].settings;
  const { match, skills } = hud;
  const p1 = match.players[1];
  const p2 = match.players[2];
  const p1Remaining =
    p1.group === 'solid'
      ? hud.remainingSolids
      : p1.group === 'stripe'
        ? hud.remainingStripes
        : [];
  const p2Remaining =
    p2.group === 'solid'
      ? hud.remainingSolids
      : p2.group === 'stripe'
        ? hud.remainingStripes
        : [];

  const isOnline = onlineSession !== null;
  const isSpectator = Boolean(onlineSession?.isSpectator || onlineSession?.myPlayerId === null);
  const spectatorCount = roomSnapshot.spectators.length;
  const isSnooker = (onlineSession?.ruleMode ?? ruleMode) === 'snooker';
  const snookerState = match.snooker;
  const snookerTargetLabel = snookerState
    ? snookerState.targetPhase === 'red'
      ? th.snookerTargetRed
      : snookerState.targetPhase === 'color'
        ? th.snookerTargetColor
        : th.snookerEndgameTarget(
            formatSnookerColorName(snookerState.endgameNextColorId, locale)
          )
    : '';
  const activeSeatByTeam = hud.activeSeatByTeam ?? onlineSession?.activeSeatByTeam;
  const activeSeatNow = activeSeatByTeam?.[match.currentPlayer] ?? null;
  const isMyTurn = !onlineSession
    ? true
    : isSpectator
      ? false
      : onlineSession.seats && onlineSession.mySeatId && activeSeatNow
        ? activeSeatNow === onlineSession.mySeatId
        : match.currentPlayer === onlineSession.myPlayerId;
  const isWaitingTeammate =
    Boolean(onlineSession && !isSpectator && !isMyTurn && match.currentPlayer === onlineSession.myPlayerId);
  const currentShooterName =
    activeSeatNow && onlineSession?.seats?.[activeSeatNow]?.name
      ? onlineSession.seats[activeSeatNow]!.name
      : match.players[match.currentPlayer].name;

  const buildTeamMembers = (teamId: PlayerId) => {
    if (!onlineSession?.seats) return undefined;
    const seatsForTeam = getTeamSeats(teamId).filter((s) => Boolean(onlineSession.seats?.[s]));
    if (seatsForTeam.length <= 1) return undefined;
    const curSeatForTeam = activeSeatByTeam?.[teamId] ?? seatsForTeam[0];
    return seatsForTeam.map((seatId) => {
      const info = onlineSession.seats![seatId]!;
      const sk = hud.seatSkills?.[seatId];
      return {
        seatId,
        name: info.name,
        characterId: info.character,
        cooldownRemaining: sk?.cooldownRemaining ?? 0,
        isCurrentShooter: seatId === curSeatForTeam,
        isMe: onlineSession.mySeatId === seatId,
      };
    });
  };
  const team1Members = buildTeamMembers(1);
  const team2Members = buildTeamMembers(2);
  const activeSkill = skills[match.currentPlayer];
  const celesteStage = hud.celestePlacementStage;
  const isCelestePlacing = celesteStage !== null;
  const isLawrencePower =
    match.phase === 'aiming' &&
    activeSkill.characterId === 'lawrence' &&
    activeSkill.isArmed;
  const powerPct = Math.round(hud.aimPower * 100);

  const bannerStyles = {
    info: 'bg-slate-800/80 border-white/10 text-slate-200',
    success: 'bg-emerald-950/75 border-emerald-400/40 text-emerald-200',
    warning: 'bg-orange-950/75 border-orange-400/45 text-orange-200',
    danger: 'bg-rose-950/75 border-rose-400/45 text-rose-200',
  }[match.bannerTone];

  const myRematchKey =
    onlineSession && onlineSession.myPlayerId !== null
      ? (onlineSession.mySeatId ?? String(onlineSession.myPlayerId))
      : null;
  const myRematchReady = myRematchKey ? Boolean(rematchReady[myRematchKey]) : false;
  const oppRematchReady =
    onlineSession && myRematchKey !== null
      ? Object.entries(rematchReady).some(([k, v]) => k !== myRematchKey && v)
      : false;

  const activeSkillReady = canActivateSkill(activeSkill, match.tableState);
  const canUseActiveSkill =
    match.phase === 'aiming' &&
    isMyTurn &&
    (activeSkill.isArmed
      ? activeSkill.characterId !== 'jebson' &&
        (activeSkill.characterId !== 'celeste' || isCelestePlacing)
      : activeSkillReady);

  const initialBreakMessage = TRANSLATIONS[locale].banners.initialBreak(p1.name);

  const renderEventCallout = () => {
    if (!eventCallout) return null;
    const displayText =
      isMobileUi && !isSnooker && eventCallout.text === initialBreakMessage
        ? tmob.initialBreakHint(p1.name)
        : eventCallout.text;
    const { title, detail } = splitBannerMessage(displayText);
    const style = {
      info: {
        frame: 'border-sky-300/55 bg-slate-950/90 shadow-[0_18px_55px_rgba(56,189,248,0.28)]',
        title: 'text-sky-50',
        icon: 'text-sky-300',
      },
      success: {
        frame: 'border-emerald-300/55 bg-emerald-950/90 shadow-[0_18px_55px_rgba(16,185,129,0.32)]',
        title: 'text-emerald-50',
        icon: 'text-emerald-300',
      },
      warning: {
        frame: 'border-amber-300/55 bg-amber-950/90 shadow-[0_18px_55px_rgba(245,158,11,0.3)]',
        title: 'text-amber-50',
        icon: 'text-amber-300',
      },
      danger: {
        frame: 'border-rose-300/55 bg-rose-950/90 shadow-[0_18px_55px_rgba(244,63,94,0.32)]',
        title: 'text-rose-50',
        icon: 'text-rose-300',
      },
    }[eventCallout.tone];
    const Icon =
      eventCallout.tone === 'danger'
        ? AlertTriangle
        : eventCallout.tone === 'warning'
          ? Sparkles
          : eventCallout.tone === 'success'
            ? CheckCircle2
            : Crosshair;
    return (
      <div
        key={eventCallout.id}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-none absolute left-1/2 top-3 z-30 w-full -translate-x-1/2 px-3"
      >
        <div className="animate-event-callout flex justify-center">
          <div
            className={`inline-flex max-w-[min(92vw,42rem)] flex-col items-center rounded-2xl border px-4 py-2 text-center backdrop-blur-md ${style.frame}`}
          >
            <div
              className={`flex items-center justify-center gap-2 text-base font-black tracking-wide sm:text-xl ${style.title}`}
            >
              <Icon className={`h-4 w-4 shrink-0 sm:h-5 sm:w-5 ${style.icon}`} />
              <span>{title}</span>
            </div>
            {detail && (
              <div
                className={`mt-0.5 max-w-[34rem] leading-snug ${
                  /下一球|Next:/.test(detail)
                    ? 'text-[12px] font-bold text-amber-200 sm:text-sm'
                    : 'text-[11px] font-medium text-slate-300 sm:text-xs'
                }`}
              >
                {detail}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderToastBadge = () =>
    hud.rudeusNeedsCueChoice && isMyTurn ? (
      <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 z-30">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full font-black text-xs sm:text-sm tracking-wide border bg-teal-950/95 text-teal-100 border-teal-400 shadow-[0_0_24px_rgba(45,212,191,0.65)]">
          <Layers className="w-4 h-4 text-teal-300 animate-pulse" />
          <span>{th.rudeusPickCuePrompt}</span>
        </div>
      </div>
    ) : hud.esdeathNeedsPocket && isMyTurn ? (
      <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 z-30">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full font-black text-xs sm:text-sm tracking-wide border bg-[#0c4a6e]/95 text-[#e0f2fe] border-[#38bdf8] shadow-[0_0_24px_rgba(56,189,248,0.65)]">
          <Snowflake className="w-4 h-4 text-[#7dd3fc] animate-spin" style={{ animationDuration: '4s' }} />
          <span>{th.esdeathPickPocketPrompt}</span>
        </div>
      </div>
    ) : hud.weaverPickStage && isMyTurn ? (
      <div className="pointer-events-none absolute top-2 left-1/2 z-30 w-max max-w-[94%] -translate-x-1/2">
        <div className="inline-flex items-center gap-2 rounded-2xl border border-amber-300 bg-amber-950/95 px-4 py-1.5 text-[11px] font-black text-amber-50 shadow-[0_0_24px_rgba(245,196,81,0.55)] sm:text-sm">
          <Waypoints className="h-4 w-4 shrink-0 animate-pulse text-amber-200" />
          <span>
            {hud.weaverPickStage === 'first'
              ? th.weaverPickFirstPrompt
              : th.weaverPickSecondPrompt}
          </span>
        </div>
      </div>
    ) : isCelestePlacing && isMyTurn ? (
      <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 z-30 w-max max-w-[94%]">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-2xl font-bold text-[10px] sm:text-xs tracking-wide border bg-fuchsia-950/95 text-fuchsia-100 border-fuchsia-400 shadow-[0_0_24px_rgba(232,121,249,0.55)]">
          <ChevronsRight className="w-4 h-4 text-fuchsia-200 animate-pulse shrink-0" />
          <span>
            {celesteStage === 'position'
              ? isMobileUi
                ? tmob.celestePickPositionPrompt
                : th.celestePickPositionPrompt
              : isMobileUi
                ? tmob.celestePickDirectionPrompt
                : th.celestePickDirectionPrompt}
          </span>
        </div>
      </div>
    ) : activeToast ? (
      <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 z-30 animate-bounce">
        <div
          className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full font-black text-xs sm:text-sm tracking-wider border ${
            activeToast === 'rudeus_refresh'
              ? 'bg-gradient-to-r from-teal-500/95 via-cyan-400/95 to-emerald-400/95 text-slate-950 shadow-[0_0_28px_rgba(45,212,191,0.75)] border-teal-100/80'
              : activeToast === 'esdeath_refresh'
                ? 'bg-gradient-to-r from-sky-500/95 via-cyan-300/95 to-blue-400/95 text-slate-950 shadow-[0_0_28px_rgba(56,189,248,0.8)] border-sky-100/85'
                : activeToast === 'mikasa_refresh'
                  ? 'bg-gradient-to-r from-emerald-500/95 via-green-400/95 to-teal-300/95 text-slate-950 shadow-[0_0_28px_rgba(34,197,94,0.75)] border-emerald-100/80'
                  : activeToast === 'weaver_refresh'
                    ? 'bg-gradient-to-r from-amber-300/95 via-yellow-200/95 to-orange-300/95 text-slate-950 shadow-[0_0_28px_rgba(245,196,81,0.75)] border-amber-100/80'
                  : 'bg-gradient-to-r from-orange-600/95 via-amber-500/95 to-rose-600/95 text-slate-950 shadow-[0_0_28px_rgba(249,115,22,0.75)] border-amber-200/80'
          }`}
        >
          {activeToast === 'rudeus_refresh' ? (
            <Layers className="w-4 h-4" />
          ) : activeToast === 'esdeath_refresh' ? (
            <Snowflake className="w-4 h-4" />
          ) : activeToast === 'mikasa_refresh' ? (
            <Anchor className="w-4 h-4" />
          ) : activeToast === 'weaver_refresh' ? (
            <Waypoints className="w-4 h-4" />
          ) : (
            <Flame className="w-4 h-4 fill-slate-950" />
          )}
          <span>
            {activeToast === 'cooldown_refresh'
              ? th.toastSmashRefreshed
              : activeToast === 'rudeus_refresh'
                ? th.toastRudeusRefreshed
                : activeToast === 'esdeath_refresh'
                  ? th.toastEsdeathRefreshed
                  : activeToast === 'mikasa_refresh'
                    ? th.toastMikasaRefreshed
                    : activeToast === 'weaver_refresh'
                      ? th.toastWeaverRefreshed
                    : th.toastDominantStreak}
          </span>
        </div>
      </div>
    ) : eventCallout ? (
      renderEventCallout()
    ) : null;

  const mobileStatusText =
    !isSnooker && match.phase === 'aiming' && match.bannerText === initialBreakMessage
      ? tmob.initialBreakHint(p1.name)
      : match.phase === 'ball_in_hand' && isMyTurn
        ? tmob.touchBihHint
        : hud.weaverPickStage && isMyTurn
          ? hud.weaverPickStage === 'first'
            ? th.weaverPickFirstPrompt
            : th.weaverPickSecondPrompt
        : isCelestePlacing && isMyTurn
          ? celesteStage === 'position'
            ? tmob.celestePickPositionPrompt
            : tmob.celestePickDirectionPrompt
          : match.bannerText;
  const mobileSkillLabel =
    activeSkill.characterId === 'weaver' && activeSkill.isArmed
      ? hud.weaverPickStage !== null
        ? tmob.weaverSelectingShort
        : tmob.weaverLinkedShort
      : activeSkill.characterId === 'celeste' && activeSkill.isArmed
        ? isCelestePlacing
          ? tmob.celesteCancelShort
          : tmob.celesteDeployedShort
        : activeSkill.isArmed
          ? activeSkill.characterId === 'jebson'
            ? th.insightActive
            : formatCharacterName(activeSkill.characterId, locale)
          : activeSkillReady
            ? formatCharacterName(activeSkill.characterId, locale)
            : th.cdShort(activeSkill.cooldownRemaining);
  const mobileShotDisabled = match.phase !== 'aiming' || !isMyTurn;
  const mobileShotBaseClass = `pointer-events-auto ${
    touchCompactButtons ? 'w-12' : 'w-14'
  } h-11 rounded-xl px-1 text-[10px] font-bold border backdrop-blur-md flex items-center justify-center transition shrink-0`;
  const mobileShotDisabledClass =
    'bg-slate-900/40 border-white/10 text-slate-500 cursor-not-allowed';
  const mobileShotEnabledClass =
    'bg-slate-900/65 border-white/20 text-slate-100 active:bg-slate-700/80 cursor-pointer';
  const mobileCurveLabel =
    hud.shotMode === 'curve_left'
      ? th.shotCurveLeft
      : hud.shotMode === 'curve_right'
        ? th.shotCurveRight
        : th.keyCurve;
  const mobileRailLeft = {
    left: `${mobileRailOffset}px`,
  };
  const mobileRailRight = {
    right: `${mobileRailOffset}px`,
  };

  return (
    <div
      className={
        isMobileUi
          ? 'fixed inset-0 h-[100dvh] w-full overflow-hidden touch-none overscroll-none bg-[radial-gradient(ellipse_at_top,_#0f2922_0%,_#060d14_65%,_#02060a_100%)] text-slate-100'
          : 'min-h-[100dvh] bg-[radial-gradient(ellipse_at_top,_#0f2922_0%,_#060d14_65%,_#02060a_100%)] text-slate-100 flex flex-col items-center justify-center px-3 py-2.5 gap-2'
      }
    >
      {isMobileUi ? (
        <>
          {/* Fullscreen table layer: HUD and controls float above without shrinking the canvas */}
          {shotCallout}
          <div className="absolute inset-0 z-0 touch-none">
            <BilliardsCanvas
              matchVersion={matchVersion}
              ruleMode={ruleMode}
              locale={locale}
              cueSensitivity={cueSensitivity}
              touchSeparatedMode={true}
              onSurfaceTap={
                mobilePortrait ? undefined : () => setMobileNavOpen(true)
              }
              characters={characters}
              playerNames={playerNames}
              onlineSession={onlineSession}
              showPhysicsDebug={false}
              toggleSkillRef={toggleSkillRef}
              resetShotModeRef={resetShotModeRef}
              toggleJumpRef={toggleJumpRef}
              cycleCurveRef={cycleCurveRef}
              surrenderRef={surrenderRef}
              powerSliderApiRef={powerSliderApiRef}
              onHudUpdate={handleHudUpdate}
            />
          </div>

          {/* A tiny turn chip lives in the side band by default; full banners stay in the menu overlay. */}
          {!showMobileNav && (
            <>
                  <div
                    role="status"
                    aria-label={`P${match.currentPlayer} ${tmob.turnLabel}`}
                    className={`pointer-events-none absolute top-0.5 z-10 flex ${
                      mobileCompactRails ? 'w-12' : 'w-14'
                    } items-center justify-center gap-1 rounded-lg border border-white/10 bg-slate-950/65 py-1 text-[9px] font-black leading-none text-slate-100 shadow backdrop-blur-md`}
                    style={mobileRailLeft}
                  >
                    <span
                      className={
                        match.currentPlayer === 1
                          ? 'text-emerald-300'
                          : 'text-sky-300'
                      }
                    >
                      P{match.currentPlayer}
                    </span>
                    <span className="font-bold text-slate-300">{tmob.turnLabel}</span>
                  </div>
                  {match.phase === 'ball_in_hand' && isMyTurn && (
                    <div
                      className="pointer-events-none absolute left-1/2 top-1.5 z-10 flex max-w-[min(68vw,36rem)] -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/10 bg-slate-950/70 px-3 py-1 text-[10px] font-bold text-slate-100 shadow-lg backdrop-blur-md"
                    >
                      <Hand className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                      <span className="truncate">{tmob.touchBihHint}</span>
                    </div>
                  )}
                </>
              )}

              {(!mobileNavOpen || mobilePortrait) && (
                <div
                  className={`pointer-events-none absolute inset-x-0 z-20 ${
                    mobilePortrait ? 'top-[100px]' : 'top-1'
                  }`}
                >
                  {renderToastBadge()}
                </div>
              )}

              {/* Landscape: hidden-by-default tap overlay. Portrait: pinned top menu. */}
              {showMobileNav && (
                <>
                  {mobileNavOpen && !mobilePortrait && (
                    <button
                      type="button"
                      aria-label={tmob.closeMenu}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        setMobileNavOpen(false);
                      }}
                      className="absolute inset-0 z-30 cursor-default bg-slate-950/20"
                    />
                  )}
                  <header
                    className="absolute inset-x-0 top-0 z-40 border-b border-white/10 bg-slate-950/80 px-2 pb-2 pt-2 shadow-[0_12px_36px_rgba(0,0,0,0.35)] backdrop-blur-md"
                  >
                    <div
                      className={`flex w-full items-center justify-between gap-1.5 ${
                        mobilePortrait ? 'flex-wrap' : ''
                      }`}
                    >
                      {/* P1 Compact Pill */}
                      <div
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border min-w-0 flex-1 ${
                          mobilePortrait ? 'order-1' : ''
                        } ${
                          match.currentPlayer === 1 && match.phase !== 'game_over'
                            ? 'bg-emerald-950/70 border-emerald-400/75 shadow-[0_0_12px_rgba(16,185,129,0.25)]'
                            : 'bg-slate-900/75 border-white/10 opacity-70'
                        }`}
                      >
                        <span className="w-6 h-6 rounded-full bg-emerald-500 text-slate-950 font-black text-[11px] flex items-center justify-center shrink-0">
                          P1
                        </span>
                        <div className="min-w-0 flex-1 leading-tight">
                          <div className="text-[11px] font-bold text-white truncate flex items-center gap-1">
                            <span className="truncate">{p1.name}</span>
                            <span className="text-[9px] text-slate-300 opacity-80">
                              ({formatCharacterName(skills[1].characterId, locale)})
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {isSnooker && snookerState
                              ? th.snookerScore(snookerState.scores[1])
                              : p1.group === null
                                ? th.openTable
                                : p1Remaining.length === 0
                                  ? '8-Ball'
                                  : `${formatGroupName(p1.group, locale)} · ${p1Remaining.length}`}
                          </div>
                        </div>
                        {p1.streakCount >= 2 && (
                          <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-orange-500/25 text-orange-300 border border-orange-400/40 shrink-0">
                            🔥{p1.streakCount}
                          </span>
                        )}
                      </div>

                      {/* Center Utility Controls (44x44px touch targets) */}
                      <div
                        className={
                          mobilePortrait
                            ? 'order-3 flex w-full flex-wrap items-center justify-center gap-1'
                            : 'flex items-center gap-1 shrink-0'
                        }
                      >
                        <button
                          type="button"
                          onClick={handleToggleUiMode}
                          aria-label={ts.switchToDesktop}
                          title={ts.switchUiTitle}
                          className="min-w-[44px] min-h-[44px] px-2 rounded-xl bg-slate-900/85 border border-white/15 text-slate-200 active:bg-slate-700 flex items-center justify-center gap-1 text-[10px] font-bold cursor-pointer"
                        >
                          <Monitor className="w-3.5 h-3.5 text-sky-300" />
                          {ts.switchToDesktop}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMobileNavOpen(false);
                            setSettingsOpen(true);
                          }}
                          aria-label={TRANSLATIONS[locale].settings.buttonLabel}
                          className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-900/85 border border-white/15 text-slate-200 active:bg-slate-700 flex items-center justify-center cursor-pointer"
                        >
                          <Settings className="w-4 h-4 text-emerald-400" />
                        </button>
                        <button
                          type="button"
                          onClick={handleToggleAllAudio}
                          aria-label={allMuted ? th.unmuteTitle : th.muteTitle}
                          className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-900/85 border border-white/15 text-slate-200 active:bg-slate-700 flex items-center justify-center cursor-pointer"
                        >
                          {allMuted ? (
                            <VolumeX className="w-4 h-4 text-rose-400" />
                          ) : (
                            <Volume2 className="w-4 h-4 text-emerald-400" />
                          )}
                        </button>
                        {isOnline ? (
                          <>
                            {!isSpectator && match.phase !== 'game_over' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setMobileNavOpen(false);
                                  setSurrenderConfirmOpen(true);
                                }}
                                aria-label={to.surrenderBtn}
                                className="min-w-[44px] min-h-[44px] px-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 active:bg-amber-500/35 flex items-center justify-center cursor-pointer"
                              >
                                <Flag className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setMobileNavOpen(false);
                                void handleLeaveOnlineMatch();
                              }}
                              aria-label={to.leaveRoom}
                              className="min-w-[44px] min-h-[44px] px-2 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 active:bg-rose-500/35 flex items-center justify-center cursor-pointer"
                            >
                              <LogOut className="w-4 h-4" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setMobileNavOpen(false);
                                setScreen('select');
                              }}
                              aria-label={th.rosterBtn}
                              className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-900/85 border border-white/15 text-slate-200 active:bg-slate-700 flex items-center justify-center cursor-pointer"
                            >
                              <ArrowLeft className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={handleRestartLocal}
                              aria-label={th.restartBtn}
                              className="min-w-[44px] min-h-[44px] rounded-xl bg-emerald-600 active:bg-emerald-500 text-white flex items-center justify-center cursor-pointer"
                            >
                              <RotateCcw className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>

                      {/* P2 Compact Pill */}
                      <div
                        className={`flex items-center flex-row-reverse gap-1.5 px-2.5 py-1 rounded-xl border min-w-0 flex-1 text-right ${
                          mobilePortrait ? 'order-2' : ''
                        } ${
                          match.currentPlayer === 2 && match.phase !== 'game_over'
                            ? 'bg-sky-950/70 border-sky-400/75 shadow-[0_0_12px_rgba(56,189,248,0.25)]'
                            : 'bg-slate-900/75 border-white/10 opacity-70'
                        }`}
                      >
                        <span className="w-6 h-6 rounded-full bg-sky-400 text-slate-950 font-black text-[11px] flex items-center justify-center shrink-0">
                          P2
                        </span>
                        <div className="min-w-0 flex-1 leading-tight">
                          <div className="text-[11px] font-bold text-white truncate flex items-center justify-end gap-1">
                            <span className="text-[9px] text-slate-300 opacity-80">
                              ({formatCharacterName(skills[2].characterId, locale)})
                            </span>
                            <span className="truncate">{p2.name}</span>
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {isSnooker && snookerState
                              ? th.snookerScore(snookerState.scores[2])
                              : p2.group === null
                                ? th.openTable
                                : p2Remaining.length === 0
                                  ? '8-Ball'
                                  : `${formatGroupName(p2.group, locale)} · ${p2Remaining.length}`}
                          </div>
                        </div>
                        {p2.streakCount >= 2 && (
                          <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-orange-500/25 text-orange-300 border border-orange-400/40 shrink-0">
                            🔥{p2.streakCount}
                          </span>
                        )}
                      </div>
                    </div>

                    {!mobilePortrait && (
                      <div
                        className={`mt-1.5 flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${bannerStyles}`}
                      >
                        <span className="truncate">{mobileStatusText}</span>
                        {onlineSession && (
                          <span className="shrink-0 font-mono text-[10px] font-bold text-sky-200">
                            {onlineSession.roomCode}
                          </span>
                        )}
                      </div>
                    )}
                  </header>
                </>
              )}

              {/* Floating touch controls: landscape side bands, or portrait bottom dock */}
              {(mobilePortrait || !mobileNavOpen) && (
                <>
              <div
                className={
                  mobilePortrait
                    ? 'pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 px-2 pb-2'
                    : 'contents'
                }
              >
              <div
                className={
                  mobilePortrait
                    ? 'pointer-events-none flex w-full items-center justify-center gap-1.5'
                    : `pointer-events-none absolute inset-y-0 z-20 ${
                        mobileCompactRails
                          ? 'grid auto-cols-max grid-flow-col grid-rows-[auto_auto_auto] place-content-center gap-1'
                          : 'flex flex-col items-center justify-center gap-1.5'
                      }`
                }
                style={mobilePortrait ? undefined : mobileRailLeft}
              >
                <button
                  type="button"
                  disabled={!canUseActiveSkill}
                  onClick={handleToggleSkill}
                  title={mobileSkillLabel}
                  className={`pointer-events-auto flex ${
                    touchCompactButtons ? 'h-12 w-12' : 'h-14 w-14'
                  } shrink-0 flex-col items-center justify-center gap-1 rounded-2xl border p-1 text-[9px] font-black leading-none backdrop-blur-md transition ${
                    activeSkill.isArmed
                      ? activeSkill.characterId === 'lawrence'
                        ? 'bg-rose-600/80 border-rose-300 text-white shadow-[0_0_16px_rgba(244,63,94,0.45)]'
                        : activeSkill.characterId === 'yun'
                          ? 'bg-violet-500/80 border-violet-200 text-slate-950 shadow-[0_0_16px_rgba(167,139,250,0.5)]'
                          : activeSkill.characterId === 'rudeus'
                            ? 'bg-teal-400/80 border-teal-100 text-slate-950 shadow-[0_0_16px_rgba(45,212,191,0.5)]'
                            : activeSkill.characterId === 'esdeath'
                              ? 'bg-[#38bdf8]/80 border-[#e0f2fe] text-slate-950 shadow-[0_0_16px_rgba(56,189,248,0.55)]'
                              : activeSkill.characterId === 'reze'
                                ? 'bg-rose-500/80 border-rose-200 text-white shadow-[0_0_18px_rgba(244,63,94,0.55)]'
                                : activeSkill.characterId === 'mikasa'
                                  ? 'bg-emerald-400/80 border-emerald-100 text-slate-950 shadow-[0_0_18px_rgba(34,197,94,0.55)]'
                                    : activeSkill.characterId === 'celeste'
                                      ? isCelestePlacing
                                        ? 'bg-fuchsia-400/80 border-fuchsia-100 text-slate-950 shadow-[0_0_18px_rgba(232,121,249,0.55)]'
                                        : 'bg-fuchsia-500/60 border-fuchsia-300/70 text-white shadow-[0_0_18px_rgba(232,121,249,0.4)]'
                                      : activeSkill.characterId === 'weaver'
                                        ? 'bg-amber-400/85 border-amber-100 text-slate-950 shadow-[0_0_18px_rgba(245,196,81,0.55)]'
                                      : 'bg-sky-500/80 border-sky-200 text-slate-950 shadow-[0_0_16px_rgba(56,189,248,0.5)]'
                      : canUseActiveSkill
                        ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-100 active:bg-emerald-500/35 cursor-pointer shadow-lg'
                        : 'bg-slate-900/55 border-white/10 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  {activeSkill.characterId === 'lawrence' ? (
                    <Flame className="w-4 h-4 shrink-0" />
                  ) : activeSkill.characterId === 'yun' ? (
                    <Ghost className="w-4 h-4 shrink-0" />
                  ) : activeSkill.characterId === 'rudeus' ? (
                    <Layers className="w-4 h-4 shrink-0" />
                  ) : activeSkill.characterId === 'esdeath' ? (
                    <Snowflake className="w-4 h-4 shrink-0" />
                  ) : activeSkill.characterId === 'reze' ? (
                    <Bomb className="w-4 h-4 shrink-0" />
                  ) : activeSkill.characterId === 'mikasa' ? (
                    <Anchor className="w-4 h-4 shrink-0" />
                  ) : activeSkill.characterId === 'celeste' ? (
                    <ChevronsRight className="w-4 h-4 shrink-0" />
                  ) : activeSkill.characterId === 'weaver' ? (
                    <Waypoints className="w-4 h-4 shrink-0" />
                  ) : (
                    <Eye className="w-4 h-4 shrink-0" />
                  )}
                  <span className="max-w-full truncate">{mobileSkillLabel}</span>
                </button>

                <button
                  type="button"
                  disabled={match.phase !== 'aiming' || !isMyTurn}
                  aria-pressed={hud.isPrecisionMode}
                  title={tmob.fineAimBtn}
                  onClick={() => powerSliderApiRef.current?.toggleFineAim()}
                  className={`pointer-events-auto flex h-11 ${
                    touchCompactButtons ? 'w-12' : 'w-14'
                  } shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl border p-1 text-[10px] font-bold backdrop-blur-md transition ${
                    hud.isPrecisionMode
                      ? 'bg-sky-500/45 border-sky-400 text-sky-50 shadow-[0_0_12px_rgba(56,189,248,0.35)]'
                      : match.phase === 'aiming' && isMyTurn
                        ? 'bg-slate-900/65 border-white/20 text-slate-100 active:bg-slate-700/80 cursor-pointer'
                        : 'bg-slate-900/40 border-white/10 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <Crosshair className="w-4 h-4" />
                  <span>{tmob.fineAimBtn}</span>
                </button>

                <button
                  type="button"
                  disabled={mobileShotDisabled}
                  title={th.shotNormalLabel}
                  onClick={() => resetShotModeRef.current?.()}
                  className={`${mobileShotBaseClass} ${
                    hud.shotMode === 'normal'
                      ? 'bg-emerald-500/30 border-emerald-400/70 text-emerald-100'
                      : mobileShotDisabled
                        ? mobileShotDisabledClass
                        : mobileShotEnabledClass
                  }`}
                >
                  {th.shotNormalLabel}
                </button>
                <button
                  type="button"
                  disabled={mobileShotDisabled}
                  title={th.keyJump}
                  onClick={() => toggleJumpRef.current?.()}
                  className={`${mobileShotBaseClass} ${
                    hud.shotMode === 'jump'
                      ? 'bg-amber-500/30 border-amber-400 text-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.3)]'
                      : mobileShotDisabled
                        ? mobileShotDisabledClass
                        : mobileShotEnabledClass
                  }`}
                >
                  {th.keyJump}
                </button>
                <button
                  type="button"
                  disabled={mobileShotDisabled}
                  title={mobileCurveLabel}
                  aria-label={mobileCurveLabel}
                  onClick={() => cycleCurveRef.current?.()}
                  className={`${mobileShotBaseClass} ${
                    hud.shotMode === 'curve_left' || hud.shotMode === 'curve_right'
                      ? 'bg-pink-500/35 border-pink-400 text-pink-100 shadow-[0_0_12px_rgba(244,114,182,0.35)]'
                      : mobileShotDisabled
                        ? mobileShotDisabledClass
                        : mobileShotEnabledClass
                  }`}
                >
                  {hud.shotMode === 'curve_left'
                    ? '↺'
                    : hud.shotMode === 'curve_right'
                      ? '↻'
                      : th.keyCurve}
                </button>
              </div>

              <div
                className={
                  mobilePortrait
                    ? 'pointer-events-auto w-full max-w-[460px]'
                    : 'pointer-events-none absolute top-1/2 z-20 h-[min(calc(100dvh-1rem),360px)] -translate-y-1/2'
                }
                style={mobilePortrait ? undefined : mobileRailRight}
              >
                <div className={mobilePortrait ? '' : 'pointer-events-auto h-full'}>
                  <MobilePowerSlider
                    disabled={
                      match.phase !== 'aiming' ||
                      !isMyTurn ||
                      hud.esdeathNeedsPocket ||
                      hud.rudeusNeedsCueChoice ||
                      isCelestePlacing ||
                      hud.weaverPickStage !== null
                    }
                    power={hud.aimPower}
                    isBoosted={isLawrencePower}
                    orientation={mobilePortrait ? 'horizontal' : 'vertical'}
                    pullLabel={mobilePortrait ? tmob.pullLabelHorizontal : tmob.pullLabel}
                    cancelLabel={tmob.cancelLabel}
                    onChangePower={(p, charging) =>
                      powerSliderApiRef.current?.setPower(p, charging)
                    }
                    onRelease={() => powerSliderApiRef.current?.release()}
                    onCancel={() => powerSliderApiRef.current?.cancel()}
                  />
                </div>
              </div>
              </div>
            </>
          )}

          {/* Portrait Orientation Guidance Overlay (dismissible) */}
          {isPortrait && !dismissedPortrait && (
            <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-6">
              <div className="w-full max-w-xs bg-slate-900 border border-emerald-400/40 rounded-3xl p-6 text-center flex flex-col items-center gap-4 shadow-2xl">
                <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
                  <Smartphone className="w-7 h-7 rotate-90" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-white">{tmob.rotateTitle}</h2>
                  <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                    {tmob.rotateDesc}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDismissedPortrait(true)}
                  className="w-full min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-slate-200 font-bold text-xs cursor-pointer"
                >
                  {tmob.continuePortrait}
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          {/* Top 2-Player Match & Skill HUD (Desktop) */}
      <header className="w-full max-w-[1140px] flex flex-col gap-2.5">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_250px_1fr] gap-3 items-stretch">
          <PlayerHudCard
            locale={locale}
            playerId={1}
            name={p1.name}
            isMeOnline={onlineSession?.myPlayerId === 1}
            group={p1.group}
            tableState={match.tableState}
            skill={skills[1]}
            isActive={match.phase !== 'game_over' && match.currentPlayer === 1}
            canToggleSkill={
              match.phase === 'aiming' &&
              match.currentPlayer === 1 &&
              isMyTurn
            }
            isBallInHand={match.phase === 'ball_in_hand' && match.currentPlayer === 1}
            remainingIds={p1Remaining}
            eightBallOnTable={hud.eightBallOnTable}
            shotsTaken={p1.shotsTaken}
            foulsCommitted={p1.foulsCommitted}
            streakCount={p1.streakCount}
            snookerScore={isSnooker ? (snookerState?.scores[1] ?? 0) : undefined}
            snookerBreak={isSnooker ? (snookerState?.currentBreak ?? 0) : undefined}
            celestePlacing={isCelestePlacing && match.currentPlayer === 1}
            weaverPickStage={hud.weaverPickStage}
            teamMembers={team1Members}
            align="left"
            onToggleSkill={handleToggleSkill}
          />

          {/* Center Match Status & Utility Controls */}
          <div className="flex flex-col items-center justify-between gap-2 bg-slate-900/75 border border-white/10 rounded-2xl px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <span
                className={`w-6 h-6 rounded-full border flex items-center justify-center text-xs font-black text-white ${
                  isSnooker
                    ? 'bg-rose-600 border-rose-300'
                    : 'bg-slate-950 border-emerald-400/70'
                }`}
              >
                {isSnooker ? 'S' : '8'}
              </span>
              <span className="text-xs font-bold tracking-wide text-white">
                {isSnooker ? th.snookerTitle(match.turnNumber) : th.turnTitle(match.turnNumber)}
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap justify-center">
              {onlineSession && (
                <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/35">
                  <Wifi className="w-2.5 h-2.5" />
                  {to.onlineRoomBadge(onlineSession.roomCode)}
                </span>
              )}
              {isOnline && (isSpectator || spectatorCount > 0) && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-200 border border-violet-400/40">
                  <Eye className="w-2.5 h-2.5 text-violet-300" />
                  {isSpectator
                    ? to.spectatingLiveBadge(spectatorCount, MAX_SPECTATORS)
                    : to.spectatorsCount(spectatorCount, MAX_SPECTATORS)}
                </span>
              )}
              {isOnline && !isMyTurn && match.phase !== 'game_over' && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-200 border border-amber-400/35 whitespace-nowrap">
                  <Loader2 className="w-2.5 h-2.5 animate-spin" />
                  {hud.awaitingTurnSync
                    ? to.syncingTurnResult
                    : isWaitingTeammate
                      ? to.waitingTeammateShot(currentShooterName)
                      : match.phase === 'ball_in_hand'
                        ? to.waitingOpponentBallInHand
                        : to.waitingOpponentShot}
                </span>
              )}
              {isSnooker ? (
                <>
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-200 border border-rose-400/35">
                    {snookerTargetLabel}
                  </span>
                  {hud.remainingReds > 0 && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-white/10">
                      {th.snookerRedsLeft(hud.remainingReds)}
                    </span>
                  )}
                </>
              ) : match.isBreakShot ? (
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30">
                  {th.breakShot}
                </span>
              ) : match.phase === 'ball_in_hand' ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-400/35">
                  <Hand className="w-3 h-3" />
                  {th.ballInHand}
                </span>
              ) : match.tableState === 'open' ? (
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/30">
                  {th.openTable}
                </span>
              ) : (
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                  {th.groupsLocked}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleToggleUiMode}
                title={ts.switchToMobile}
                aria-label={ts.switchToMobile}
                className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-slate-800/80 border border-white/10 text-slate-300 hover:bg-slate-700/80 hover:text-white transition cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5 text-sky-400" />
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                title={TRANSLATIONS[locale].settings.buttonLabel}
                className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-slate-800/80 border border-white/10 text-slate-300 hover:bg-slate-700/80 hover:text-white transition cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-emerald-400" />
              </button>
              <button
                type="button"
                onClick={() => handleChangeLocale(locale === 'zh' ? 'en' : 'zh')}
                title={locale === 'zh' ? 'Switch to English' : '切换为中文'}
                className="inline-flex items-center gap-1 px-2 h-7 rounded-lg text-[10px] font-bold bg-slate-800/80 border border-white/10 text-slate-300 hover:bg-slate-700/80 transition cursor-pointer"
              >
                <Globe className="w-3 h-3 text-emerald-400" />
                {locale === 'zh' ? 'EN' : '中'}
              </button>
              <button
                type="button"
                onClick={handleToggleAllAudio}
                aria-label={allMuted ? th.unmuteTitle : th.muteTitle}
                title={allMuted ? th.unmuteTitle : th.muteTitle}
                className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-slate-800/80 border border-white/10 text-slate-300 hover:bg-slate-700/80 transition cursor-pointer"
              >
                {allMuted ? (
                  <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                )}
              </button>
              {isOnline ? (
                <>
                  {!isSpectator && match.phase !== 'game_over' && (
                    <button
                      type="button"
                      onClick={() => setSurrenderConfirmOpen(true)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/35 text-amber-200 transition cursor-pointer"
                    >
                      <Flag className="w-3 h-3" />
                      {to.surrenderBtn}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleLeaveOnlineMatch}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/35 text-rose-200 transition cursor-pointer"
                  >
                    <LogOut className="w-3 h-3" />
                    {to.leaveRoom}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setScreen('select')}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-800/80 border border-white/10 text-slate-300 hover:bg-slate-700/80 transition cursor-pointer"
                  >
                    <ArrowLeft className="w-3 h-3" />
                    {th.rosterBtn}
                  </button>
                  <button
                    type="button"
                    onClick={handleRestartLocal}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    {th.restartBtn}
                  </button>
                </>
              )}
            </div>
          </div>

          <PlayerHudCard
            locale={locale}
            playerId={2}
            name={p2.name}
            isMeOnline={onlineSession?.myPlayerId === 2}
            group={p2.group}
            tableState={match.tableState}
            skill={skills[2]}
            isActive={match.phase !== 'game_over' && match.currentPlayer === 2}
            canToggleSkill={
              match.phase === 'aiming' &&
              match.currentPlayer === 2 &&
              isMyTurn
            }
            isBallInHand={match.phase === 'ball_in_hand' && match.currentPlayer === 2}
            remainingIds={p2Remaining}
            eightBallOnTable={hud.eightBallOnTable}
            shotsTaken={p2.shotsTaken}
            foulsCommitted={p2.foulsCommitted}
            streakCount={p2.streakCount}
            snookerScore={isSnooker ? (snookerState?.scores[2] ?? 0) : undefined}
            snookerBreak={isSnooker ? (snookerState?.currentBreak ?? 0) : undefined}
            celestePlacing={isCelestePlacing && match.currentPlayer === 2}
            weaverPickStage={hud.weaverPickStage}
            teamMembers={team2Members}
            align="right"
            onToggleSkill={handleToggleSkill}
          />
        </div>

      </header>

      {/* Main 2D Pool Table Canvas + Floating Skill Highlight Toast */}
      <div className="relative w-full max-w-[1140px] mx-auto">
        {shotCallout}
        {renderToastBadge()}
        <BilliardsCanvas
          matchVersion={matchVersion}
          ruleMode={ruleMode}
          locale={locale}
          cueSensitivity={cueSensitivity}
          touchSeparatedMode={false}
          characters={characters}
          playerNames={playerNames}
          onlineSession={onlineSession}
          showPhysicsDebug={false}
          toggleSkillRef={toggleSkillRef}
          resetShotModeRef={resetShotModeRef}
          toggleJumpRef={toggleJumpRef}
          cycleCurveRef={cycleCurveRef}
          surrenderRef={surrenderRef}
          powerSliderApiRef={powerSliderApiRef}
          onHudUpdate={handleHudUpdate}
        />
      </div>

      {/* Bottom Power Gauge & Controls Bar */}
      <footer className="w-full max-w-[1140px] bg-slate-900/75 border border-white/10 backdrop-blur-md rounded-2xl px-5 py-3 flex flex-col gap-2 shadow-lg overflow-visible">
        <div className="flex flex-wrap items-center justify-between gap-4 overflow-visible">
          {/* Power Bar */}
          <div className="flex items-center gap-3 flex-1 min-w-[260px] overflow-visible">
            <span className="text-xs font-semibold text-slate-300 whitespace-nowrap flex items-center gap-1.5">
              {isLawrencePower || powerPct >= 99 ? (
                <Flame className="w-3.5 h-3.5 text-orange-400 animate-pulse" />
              ) : (
                <Crosshair className="w-3.5 h-3.5 text-emerald-400" />
              )}
              {isLawrencePower ? th.powerBoosted : th.powerNormal}
            </span>
            <div className="relative flex-1 h-3.5 overflow-visible">
              <div
                className={`relative w-full h-full bg-slate-950 rounded-full overflow-hidden border transition-shadow ${
                  powerPct >= 99
                    ? 'border-orange-400/90 shadow-[0_0_20px_rgba(249,115,22,0.7)]'
                    : 'border-white/10'
                }`}
              >
                <div
                  className={`h-full transition-[width] duration-75 rounded-full ${
                    powerPct >= 99
                      ? 'animate-fire-bar'
                      : isLawrencePower
                        ? 'bg-gradient-to-r from-amber-400 via-orange-500 to-rose-600'
                        : 'bg-gradient-to-r from-emerald-400 via-lime-400 to-amber-400'
                  }`}
                  style={{
                    width: `${powerPct}%`,
                    ...(powerPct >= 99
                      ? {
                          backgroundImage: isLawrencePower
                            ? 'linear-gradient(90deg, #dc2626, #f97316, #fde047, #f97316, #dc2626)'
                            : 'linear-gradient(90deg, #ea580c, #facc15, #f97316, #ef4444, #ea580c)',
                        }
                      : {}),
                  }}
                />
              </div>
              {/* Dynamic flickering flames along the power bar when fully charged (100%) */}
              {powerPct >= 99 && <PowerBarFlames isBoosted={isLawrencePower} />}
            </div>
            <span
              className={`text-xs font-mono font-bold w-16 text-right ${
                powerPct >= 99 || isLawrencePower ? 'text-orange-300' : 'text-emerald-300'
              }`}
            >
              {powerPct}%{isLawrencePower ? '×2.0' : ''}
            </span>
          </div>

          {/* Compact Shot Mode Switcher: Normal | Jump (W) | Curve (E) */}
          <div className="inline-flex items-center gap-1 p-0.5 rounded-xl bg-slate-950/80 border border-white/10">
            <button
              type="button"
              disabled={match.phase !== 'aiming' || !isMyTurn}
              onClick={() => resetShotModeRef.current?.()}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                hud.shotMode === 'normal'
                  ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50 cursor-pointer'
                  : match.phase === 'aiming' && isMyTurn
                    ? 'text-slate-400 hover:text-white cursor-pointer border border-transparent'
                    : 'text-slate-600 cursor-not-allowed border border-transparent'
              }`}
            >
              {th.shotNormalLabel}
            </button>
            <button
              type="button"
              disabled={match.phase !== 'aiming' || !isMyTurn}
              onClick={() => toggleJumpRef.current?.()}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                hud.shotMode === 'jump'
                  ? 'bg-amber-500/25 border-amber-400 text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.35)] cursor-pointer'
                  : match.phase === 'aiming' && isMyTurn
                    ? 'border-transparent text-slate-300 hover:text-white cursor-pointer'
                    : 'border-transparent text-slate-600 cursor-not-allowed'
              }`}
            >
              {th.shotJumpLabel}
            </button>
            <button
              type="button"
              disabled={match.phase !== 'aiming' || !isMyTurn}
              onClick={() => cycleCurveRef.current?.()}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                hud.shotMode === 'curve_left' || hud.shotMode === 'curve_right'
                  ? 'bg-pink-500/25 border-pink-400 text-pink-200 shadow-[0_0_12px_rgba(244,114,182,0.35)] cursor-pointer'
                  : match.phase === 'aiming' && isMyTurn
                    ? 'border-transparent text-slate-300 hover:text-white cursor-pointer'
                    : 'border-transparent text-slate-600 cursor-not-allowed'
              }`}
            >
              {hud.shotMode === 'curve_left'
                ? th.shotCurveLeft
                : hud.shotMode === 'curve_right'
                  ? th.shotCurveRight
                  : th.shotCurveOff}
            </button>
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-400 font-mono">
            <span>
              {th.lastShotSpeed}{' '}
              <strong className="text-slate-100">{hud.lastShotSpeed} px/s</strong>
            </span>
            {hud.isPrecisionMode && (
              <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-400/30 font-sans font-semibold">
                {th.fineAimBadge}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs border-t border-white/5 pt-2 text-slate-400">
          <span>
            {hud.awaitingTurnSync
              ? to.syncingTurnResult
              : isOnline && !isMyTurn && match.phase !== 'game_over'
                ? match.phase === 'ball_in_hand'
                  ? to.waitingOpponentBallInHand
                  : to.waitingOpponentShot
                : hud.weaverPickStage !== null
                  ? (
                      <span className="font-semibold text-amber-200">
                        {hud.weaverPickStage === 'first'
                          ? th.weaverPickFirstPrompt
                          : th.weaverPickSecondPrompt}
                      </span>
                    )
                : celesteStage !== null
                  ? (
                      <span className="text-fuchsia-200 font-semibold">
                        {celesteStage === 'position'
                          ? th.celestePickPositionPrompt
                          : th.celestePickDirectionPrompt}
                      </span>
                    )
                  : match.phase === 'aiming' &&
                    hud.shotMode === 'jump' &&
                    hud.isCharging &&
                    hud.aimPower < GAME_CONFIG.physics.jumpMinEffectivePower
                  ? (
                      <span className="text-rose-300 font-semibold">
                        {th.jumpLowPowerHint}
                      </span>
                    )
                  : match.phase === 'aiming' &&
                      hud.shotMode !== 'normal' &&
                      activeSkill.characterId === 'jebson' &&
                      activeSkill.isArmed
                    ? (
                        <span className="text-sky-300 font-semibold">
                          {th.jebsonSynergyHint}
                        </span>
                      )
                    : match.phase === 'ball_in_hand'
                      ? th.footerBallInHand
                      : match.phase === 'shooting'
                        ? th.footerShooting
                        : th.footerAiming}
          </span>
          <span>
            <kbd className="px-1 py-0.5 bg-slate-800 rounded text-slate-200">Q</kbd>{' '}
            {th.keySkill} ·{' '}
            <kbd className="px-1 py-0.5 bg-slate-800 rounded text-slate-200">W</kbd>{' '}
            {th.keyJump} ·{' '}
            <kbd className="px-1 py-0.5 bg-slate-800 rounded text-slate-200">E</kbd>{' '}
            {th.keyCurve} ·{' '}
            <kbd className="px-1 py-0.5 bg-slate-800 rounded text-slate-200">Shift</kbd>{' '}
            {th.keyFine} ·{' '}
            <kbd className="px-1 py-0.5 bg-slate-800 rounded text-slate-200">←/→</kbd>{' '}
            {th.keyAngle} · {th.rightClick}
            <kbd className="px-1 py-0.5 bg-slate-800 rounded text-slate-200">Esc</kbd>{' '}
            {th.keyCancel}
          </span>
        </div>
      </footer>
        </>
      )}

      {/* Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        locale={locale}
        isMobileUi={isMobileUi}
        cueSensitivity={cueSensitivity}
        muted={muted}
        musicEnabled={musicEnabled}
        onChangeSensitivity={handleChangeSensitivity}
        onToggleMute={handleToggleMute}
        onToggleMusic={handleToggleMusic}
        onChangeLocale={handleChangeLocale}
        onClose={() => setSettingsOpen(false)}
      />

      {/* Online Surrender Confirmation Modal */}
      {isOnline && surrenderConfirmOpen && match.phase !== 'game_over' && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-slate-900 border border-amber-400/45 rounded-3xl p-6 shadow-[0_24px_80px_rgba(0,0,0,0.85)] text-center flex flex-col items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/45 flex items-center justify-center text-amber-300">
              <Flag className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white">{to.surrenderConfirmTitle}</h2>
              <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                {to.surrenderConfirmDesc}
              </p>
            </div>
            <div className="w-full flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSurrenderConfirmOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm transition cursor-pointer border border-white/10"
              >
                {to.surrenderCancelBtn}
              </button>
              <button
                type="button"
                onClick={handleConfirmSurrender}
                className="flex-1 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-black text-sm transition cursor-pointer shadow-lg"
              >
                {to.surrenderConfirmBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Online Opponent Disconnected Overlay (dismissible + manual re-sync) */}
      {isOnline && roomSnapshot.opponentDisconnected && !disconnectDismissed && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="relative w-full max-w-md bg-slate-900 border border-amber-400/45 rounded-3xl p-6 shadow-[0_24px_80px_rgba(0,0,0,0.85)] text-center flex flex-col items-center gap-4">
            <button
              type="button"
              onClick={() => setDisconnectDismissed(true)}
              aria-label={to.dismissDisconnect}
              className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-400/45 flex items-center justify-center text-amber-300">
              <WifiOff className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-xl font-black text-white">{to.disconnectTitle}</h2>
              <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                {to.disconnectDesc}
              </p>
            </div>
            <div className="w-full flex flex-col gap-2.5">
              <div className="w-full flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={retryingPresence}
                  onClick={() => void handleRetryPresence()}
                  className="flex-1 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-black text-sm transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  {retryingPresence ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RotateCcw className="w-4 h-4" />
                  )}
                  {to.retryReconnect}
                </button>
                <button
                  type="button"
                  onClick={() => setDisconnectDismissed(true)}
                  className="flex-1 py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm transition cursor-pointer border border-white/10"
                >
                  {to.dismissDisconnect}
                </button>
              </div>
              <button
                type="button"
                onClick={handleLeaveOnlineMatch}
                className="w-full py-2.5 rounded-2xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/40 font-bold text-sm transition cursor-pointer flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                {to.backToLobby}
              </button>
            </div>
          </div>
        </div>
      )}

      {match.phase === 'game_over' && match.winner !== null && elapsed !== null && !highlight?.finish && (
        <MatchResults match={match} characters={characters} teams={{1: team1Members, 2: team2Members}}
          locale={locale} seconds={elapsed} online={isOnline} me={isSpectator ? null : onlineSession?.myPlayerId ?? null}
          ready={myRematchReady} invited={oppRematchReady}
          back={isOnline ? handleReturnToOnlineRoom : () => setScreen('select')}
          replay={isOnline ? handleRequestOnlineRematch : handleRestartLocal} />
      )}
    </div>
  );
}
