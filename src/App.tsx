import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Crosshair,
  Eye,
  Flame,
  Ghost,
  Globe,
  Hand,
  Loader2,
  LogOut,
  RotateCcw,
  Settings,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { soundEngine } from './audio/soundEngine';
import {
  BilliardsCanvas,
  type GameHudSnapshot,
  type OnlineCanvasSession,
} from './components/BilliardsCanvas';
import { CharacterSelectScreen } from './components/CharacterSelectScreen';
import {
  PlayerCardTopFlames,
  PowerBarFlames,
  StreakFireBadge,
} from './components/DynamicFlame';
import type { OnlineMatchStartConfig } from './components/OnlineLobbyPanel';
import { SettingsModal } from './components/SettingsModal';
import { GAME_CONFIG } from './config/gameConfig';
import { createStandardRack } from './engine/rack';
import {
  DEFAULT_PLAYER_NAMES,
  TRANSLATIONS,
  type Locale,
} from './i18n/translations';
import { readRoomCodeFromUrl, realtimeRoom } from './network/realtimeRoom';
import type { GameMode, RoomSnapshot, SerializedBallState } from './network/types';
import {
  createInitialMatchState,
  formatGroupName,
} from './rules/eightBallRules';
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
} from './types/game';

const LOCALE_STORAGE_KEY = 'skill-billiards-locale';
const SENSITIVITY_STORAGE_KEY = 'skill-billiards-sensitivity';

function readInitialLocale(): Locale {
  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === 'en' || saved === 'zh') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'zh';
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
  align,
  onToggleSkill,
}: PlayerHudCardProps) {
  const th = TRANSLATIONS[locale].hud;
  const to = TRANSLATIONS[locale].online;
  const isOnEight = group !== null && remainingIds.length === 0 && eightBallOnTable;
  const isRight = align === 'right';
  const isLawrence = skill.characterId === 'lawrence';
  const isYun = skill.characterId === 'yun';
  const isReady = canActivateSkill(skill, tableState);
  const isYunOpenBlocked = isYun && tableState === 'open';
  const isOnFire = streakCount >= 2;

  const activeBorder = isOnFire
    ? 'bg-gradient-to-br from-orange-950/60 via-amber-950/40 to-rose-950/50 border-orange-400/90 shadow-[0_0_32px_rgba(249,115,22,0.38)]'
    : isLawrence
      ? 'bg-orange-950/35 border-orange-400/75 shadow-[0_0_26px_rgba(249,115,22,0.22)]'
      : isYun
        ? 'bg-violet-950/40 border-violet-400/75 shadow-[0_0_26px_rgba(167,139,250,0.25)]'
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
                      : 'bg-sky-500/20 text-sky-300 border-sky-400/35'
                }`}
              >
                {isLawrence ? (
                  <>
                    <Flame className="w-2.5 h-2.5" /> Lawrence
                  </>
                ) : isYun ? (
                  <>
                    <Ghost className="w-2.5 h-2.5" /> Yun
                  </>
                ) : (
                  <>
                    <Eye className="w-2.5 h-2.5" /> Jebson
                  </>
                )}
              </span>
              {isActive && (
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300 border border-emerald-400/40">
                  {isBallInHand ? th.placeCueBall : th.activeTurn}
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {isOnEight ? (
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

      {/* Middle Row: Remaining Target Balls */}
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
                {isYunOpenBlocked ? (
                  <span className="text-slate-400">{th.yunOpenTableLocked}</span>
                ) : skill.cooldownRemaining === 0 ? (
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
                : isYunOpenBlocked
                  ? th.yunOpenTableBtn
                  : isReady
                    ? th.yunActivateBtn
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
              disabled={!canToggleSkill || (!isReady && !skill.isArmed)}
              onClick={onToggleSkill}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition shrink-0 ${
                skill.isArmed
                  ? 'bg-sky-500 border-sky-200 text-slate-950 shadow-[0_0_16px_rgba(56,189,248,0.55)] cursor-pointer'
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
  const [locale, setLocale] = useState<Locale>(readInitialLocale);
  const [cueSensitivity, setCueSensitivity] = useState<number>(readInitialSensitivity);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [screen, setScreen] = useState<'select' | 'match'>('select');
  const [matchVersion, setMatchVersion] = useState(0);
  const [muted, setMuted] = useState(false);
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
  const [rematchReady, setRematchReady] = useState<Record<PlayerId, boolean>>({
    1: false,
    2: false,
  });

  const toggleSkillRef = useRef<(() => void) | null>(null);
  const resetShotModeRef = useRef<(() => void) | null>(null);
  const toggleJumpRef = useRef<(() => void) | null>(null);
  const cycleCurveRef = useRef<(() => void) | null>(null);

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
    try {
      window.localStorage.setItem(SENSITIVITY_STORAGE_KEY, String(cueSensitivity));
    } catch {
      // Ignore storage errors
    }
  }, [cueSensitivity]);

  // Listen to room presence & online rematch events while in an online match
  useEffect(() => {
    if (!onlineSession || screen !== 'match') return;

    const unsubSnap = realtimeRoom.onSnapshot(setRoomSnapshot);

    const unsubRematch = realtimeRoom.onBroadcast('rematch_ready', (payload) => {
      setRematchReady((prev) => ({ ...prev, [payload.playerId]: payload.ready }));
    });

    const unsubMatchStart = realtimeRoom.onBroadcast('match_start', (payload) => {
      const nextBalls: SerializedBallState[] =
        payload.initialBalls ??
        createStandardRack().map((b) => ({
          id: b.id,
          x: b.x,
          y: b.y,
          pocketed: b.pocketed,
        }));
      setCharacters(payload.characters);
      setPlayerNames(payload.names);
      setOnlineSession((prev) =>
        prev ? { ...prev, initialBalls: nextBalls } : prev
      );
      setRematchReady({ 1: false, 2: false });
      setMatchVersion((v) => v + 1);
    });

    const unsubReturnRoom = realtimeRoom.onBroadcast('return_to_room', () => {
      void realtimeRoom.updateMyProfile({ ready: false });
      setOnlineSession(null);
      setRematchReady({ 1: false, 2: false });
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

  // When both players confirm online rematch, Host generates a fresh shared rack and launches it
  useEffect(() => {
    if (
      !onlineSession ||
      !onlineSession.isHost ||
      screen !== 'match' ||
      !rematchReady[1] ||
      !rematchReady[2]
    ) {
      return;
    }

    const nextBalls: SerializedBallState[] = createStandardRack().map((b) => ({
      id: b.id,
      x: b.x,
      y: b.y,
      pocketed: b.pocketed,
    }));

    void realtimeRoom.broadcast('match_start', {
      startedBy: 1,
      characters,
      names: playerNames,
      initialBalls: nextBalls,
      timestamp: Date.now(),
    });

    setOnlineSession((prev) =>
      prev ? { ...prev, initialBalls: nextBalls } : prev
    );
    setRematchReady({ 1: false, 2: false });
    setMatchVersion((v) => v + 1);
  }, [rematchReady, onlineSession, screen, characters, playerNames]);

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
    eightBallOnTable: true,
    lastShotSpeed: 0,
    lastSubSteps: GAME_CONFIG.physics.minSubSteps,
    awaitingTurnSync: false,
    shotMode: 'normal',
  }));

  const [activeToast, setActiveToast] = useState<'dominant_streak' | 'cooldown_refresh' | null>(null);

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

  const handleHudUpdate = useCallback((snapshot: GameHudSnapshot) => {
    setHud(snapshot);
  }, []);

  const handleStartLocalMatch = () => {
    soundEngine.unlock();
    setOnlineSession(null);
    setRematchReady({ 1: false, 2: false });
    setMatchVersion((v) => v + 1);
    setScreen('match');
  };

  const handleStartOnlineMatch = useCallback((config: OnlineMatchStartConfig) => {
    soundEngine.unlock();
    setCharacters(config.characters);
    setPlayerNames(config.names);
    setOnlineSession({
      roomCode: config.roomCode,
      myPlayerId: config.myPlayerId,
      isHost: config.isHost,
      initialBalls: config.initialBalls,
    });
    setRematchReady({ 1: false, 2: false });
    setMatchVersion((v) => v + 1);
    setScreen('match');
  }, []);

  const handleRestartLocal = () => {
    setMatchVersion((v) => v + 1);
  };

  const handleRequestOnlineRematch = () => {
    if (!onlineSession) return;
    const myId = onlineSession.myPlayerId;
    setRematchReady((prev) => ({ ...prev, [myId]: true }));
    void realtimeRoom.broadcast('rematch_ready', {
      playerId: myId,
      ready: true,
    });
  };

  const handleReturnToOnlineRoom = async () => {
    if (onlineSession) {
      await realtimeRoom.broadcast('return_to_room', {
        requestedBy: onlineSession.myPlayerId,
      });
    }
    await realtimeRoom.updateMyProfile({ ready: false });
    setOnlineSession(null);
    setRematchReady({ 1: false, 2: false });
    setMode('online');
    setScreen('select');
  };

  const handleLeaveOnlineMatch = async () => {
    await realtimeRoom.leave();
    setOnlineSession(null);
    setRematchReady({ 1: false, 2: false });
    setMode('online');
    setScreen('select');
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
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

  if (screen === 'select') {
    return (
      <>
        <CharacterSelectScreen
          locale={locale}
          mode={mode}
          initialRoomCode={initialRoomCode}
          onChangeMode={handleChangeMode}
          onChangeLocale={handleChangeLocale}
          onOpenSettings={() => setSettingsOpen(true)}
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
          cueSensitivity={cueSensitivity}
          muted={muted}
          onChangeSensitivity={handleChangeSensitivity}
          onToggleMute={handleToggleMute}
          onChangeLocale={handleChangeLocale}
          onClose={() => setSettingsOpen(false)}
        />
      </>
    );
  }

  const th = TRANSLATIONS[locale].hud;
  const tm = TRANSLATIONS[locale].modal;
  const to = TRANSLATIONS[locale].online;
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
  const isMyTurn = !onlineSession || match.currentPlayer === onlineSession.myPlayerId;
  const activeSkill = skills[match.currentPlayer];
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

  const myRematchReady = onlineSession ? rematchReady[onlineSession.myPlayerId] : false;
  const oppRematchReady = onlineSession
    ? rematchReady[onlineSession.myPlayerId === 1 ? 2 : 1]
    : false;

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_#0f2922_0%,_#060d14_65%,_#02060a_100%)] text-slate-100 flex flex-col items-center justify-center px-4 pt-8 pb-4 gap-3">
      {/* Top 2-Player Match & Skill HUD */}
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
              (!onlineSession || onlineSession.myPlayerId === 1)
            }
            isBallInHand={match.phase === 'ball_in_hand' && match.currentPlayer === 1}
            remainingIds={p1Remaining}
            eightBallOnTable={hud.eightBallOnTable}
            shotsTaken={p1.shotsTaken}
            foulsCommitted={p1.foulsCommitted}
            streakCount={p1.streakCount}
            align="left"
            onToggleSkill={handleToggleSkill}
          />

          {/* Center Match Status & Utility Controls */}
          <div className="flex flex-col items-center justify-between gap-2 bg-slate-900/75 border border-white/10 rounded-2xl px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-slate-950 border border-emerald-400/70 flex items-center justify-center text-xs font-black text-white">
                8
              </span>
              <span className="text-xs font-bold tracking-wide text-white">
                {th.turnTitle(match.turnNumber)}
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap justify-center">
              {onlineSession && (
                <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/35">
                  <Wifi className="w-2.5 h-2.5" />
                  {to.onlineRoomBadge(onlineSession.roomCode)}
                </span>
              )}
              {match.isBreakShot ? (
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
                onClick={handleToggleMute}
                title={muted ? th.unmuteTitle : th.muteTitle}
                className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-slate-800/80 border border-white/10 text-slate-300 hover:bg-slate-700/80 transition cursor-pointer"
              >
                {muted ? (
                  <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                )}
              </button>
              {isOnline ? (
                <button
                  type="button"
                  onClick={handleLeaveOnlineMatch}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/35 text-rose-200 transition cursor-pointer"
                >
                  <LogOut className="w-3 h-3" />
                  {to.leaveRoom}
                </button>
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
              (!onlineSession || onlineSession.myPlayerId === 2)
            }
            isBallInHand={match.phase === 'ball_in_hand' && match.currentPlayer === 2}
            remainingIds={p2Remaining}
            eightBallOnTable={hud.eightBallOnTable}
            shotsTaken={p2.shotsTaken}
            foulsCommitted={p2.foulsCommitted}
            streakCount={p2.streakCount}
            align="right"
            onToggleSkill={handleToggleSkill}
          />
        </div>

        {/* Turn / Skill / Foul Event Banner */}
        <div
          className={`w-full rounded-xl px-4 py-2 border text-xs font-medium flex items-center justify-between gap-3 transition-colors ${bannerStyles}`}
        >
          <div className="flex items-center gap-2">
            {match.bannerTone === 'danger' ? (
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
            ) : match.bannerTone === 'warning' ? (
              <Sparkles className="w-4 h-4 shrink-0 text-orange-400" />
            ) : match.bannerTone === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            ) : (
              <Crosshair className="w-4 h-4 shrink-0 text-sky-400" />
            )}
            <span>{match.bannerText}</span>
          </div>

          {isOnline && !isMyTurn && match.phase !== 'game_over' ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/35 whitespace-nowrap">
              <Loader2 className="w-3 h-3 animate-spin" />
              {hud.awaitingTurnSync
                ? to.syncingTurnResult
                : match.phase === 'ball_in_hand'
                  ? to.waitingOpponentBallInHand
                  : to.waitingOpponentShot}
            </span>
          ) : (
            <span className="text-[11px] font-semibold opacity-70 whitespace-nowrap">
              8-Ball Skill Pool
            </span>
          )}
        </div>
      </header>

      {/* Main 2D Pool Table Canvas + Floating Skill Highlight Toast */}
      <div className="relative w-full max-w-[1140px] mx-auto">
        {activeToast && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 animate-bounce">
            <div className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-gradient-to-r from-orange-600/95 via-amber-500/95 to-rose-600/95 text-slate-950 font-black text-sm tracking-wider shadow-[0_0_28px_rgba(249,115,22,0.75)] border border-amber-200/80">
              <Flame className="w-4 h-4 fill-slate-950" />
              <span>
                {activeToast === 'cooldown_refresh'
                  ? th.toastSmashRefreshed
                  : th.toastDominantStreak}
              </span>
            </div>
          </div>
        )}
        <BilliardsCanvas
          matchVersion={matchVersion}
          locale={locale}
          cueSensitivity={cueSensitivity}
          characters={characters}
          playerNames={playerNames}
          onlineSession={onlineSession}
          showPhysicsDebug={false}
          toggleSkillRef={toggleSkillRef}
          resetShotModeRef={resetShotModeRef}
          toggleJumpRef={toggleJumpRef}
          cycleCurveRef={cycleCurveRef}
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
              {powerPct}%{isLawrencePower ? '×1.5' : ''}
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

      {/* Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        locale={locale}
        cueSensitivity={cueSensitivity}
        muted={muted}
        onChangeSensitivity={handleChangeSensitivity}
        onToggleMute={handleToggleMute}
        onChangeLocale={handleChangeLocale}
        onClose={() => setSettingsOpen(false)}
      />

      {/* Online Opponent Disconnected Overlay */}
      {isOnline && roomSnapshot.opponentDisconnected && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-amber-400/45 rounded-3xl p-6 shadow-[0_24px_80px_rgba(0,0,0,0.85)] text-center flex flex-col items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-400/45 flex items-center justify-center text-amber-300">
              <WifiOff className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-xl font-black text-white">{to.disconnectTitle}</h2>
              <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                {to.disconnectDesc}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLeaveOnlineMatch}
              className="w-full py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm transition cursor-pointer flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              {to.backToLobby}
            </button>
          </div>
        </div>
      )}

      {/* Game Over / Victory Settlement Modal */}
      {match.phase === 'game_over' && match.winner !== null && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-emerald-400/40 rounded-3xl p-6 shadow-[0_24px_80px_rgba(0,0,0,0.85)] text-center flex flex-col items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center text-emerald-300 shadow-[0_0_30px_rgba(16,185,129,0.35)]">
              <Trophy className="w-8 h-8" />
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-emerald-400">
                {tm.overline}
              </p>
              <h2 className="text-2xl font-black text-white mt-1">
                {tm.winnerTitle(
                  match.players[match.winner].name,
                  formatCharacterName(characters[match.winner])
                )}
              </h2>
              <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                {match.winReason}
              </p>
            </div>

            <div className="w-full grid grid-cols-2 gap-3 bg-slate-950/70 border border-white/10 rounded-2xl p-3.5 text-xs">
              {([1, 2] as PlayerId[]).map((pid) => {
                const pl = match.players[pid];
                const isWinner = match.winner === pid;
                return (
                  <div
                    key={pid}
                    className={`rounded-xl p-2.5 border ${
                      isWinner
                        ? 'bg-emerald-950/50 border-emerald-400/40'
                        : 'bg-slate-900/60 border-white/5'
                    }`}
                  >
                    <div className="font-bold text-white flex items-center justify-center gap-1">
                      {pl.name} ({formatCharacterName(characters[pid])})
                      {isWinner && <span className="text-emerald-400">★</span>}
                    </div>
                    <div className="text-slate-400 mt-1">
                      {tm.groupLabel(formatGroupName(pl.group, locale))}
                    </div>
                    <div className="text-slate-400 mt-0.5">
                      {tm.statsLine(pl.shotsTaken, pl.foulsCommitted)}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Online Rematch Status Banner */}
            {isOnline && (myRematchReady || oppRematchReady) && (
              <div className="w-full rounded-xl px-3.5 py-2 bg-sky-950/70 border border-sky-400/40 text-sky-200 text-xs font-semibold">
                {myRematchReady ? to.rematchRequested : to.opponentWantsRematch}
              </div>
            )}

            <div className="w-full flex items-center gap-3">
              {isOnline ? (
                <>
                  <button
                    type="button"
                    onClick={handleReturnToOnlineRoom}
                    className="flex-1 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm transition cursor-pointer flex items-center justify-center gap-1.5 border border-white/10"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    {to.returnToRoom}
                  </button>
                  <button
                    type="button"
                    disabled={myRematchReady}
                    onClick={handleRequestOnlineRematch}
                    className={`flex-1 py-3 rounded-2xl font-black text-sm tracking-wide shadow-lg transition flex items-center justify-center gap-1.5 ${
                      myRematchReady
                        ? 'bg-slate-800 text-slate-400 border border-white/10 cursor-not-allowed'
                        : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                    }`}
                  >
                    {myRematchReady ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        {to.waitingRematchConfirm}
                      </>
                    ) : (
                      <>
                        <RotateCcw className="w-4 h-4" />
                        {oppRematchReady ? to.acceptRematch : tm.rematch}
                      </>
                    )}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setScreen('select')}
                    className="flex-1 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm transition cursor-pointer flex items-center justify-center gap-1.5 border border-white/10"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    {tm.changeRoster}
                  </button>
                  <button
                    type="button"
                    onClick={handleRestartLocal}
                    className="flex-1 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm tracking-wide shadow-lg transition cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <RotateCcw className="w-4 h-4" />
                    {tm.rematch}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
