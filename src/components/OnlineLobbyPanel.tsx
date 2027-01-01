import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  Bomb,
  Check,
  ChevronsRight,
  Copy,
  Eye,
  Flame,
  Ghost,
  Layers,
  Link2,
  Loader2,
  LogOut,
  Play,
  PlusCircle,
  Snowflake,
  Users,
  Waypoints,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { createStandardRack } from '../engine/rack';
import { createSnookerRack } from '../rules/snookerRules';
import {
  getCharacterSelectCopy,
  TRANSLATIONS,
  type Locale,
} from '../i18n/translations';
import {
  buildInviteUrl,
  normalizeRoomCode,
  realtimeRoom,
} from '../network/realtimeRoom';
import { isSupabaseConfigured } from '../network/supabaseClient';
import {
  ALL_TEAM_SEATS,
  MAX_PLAYERS,
  MAX_SPECTATORS,
  createMatchId,
  getTeamSeats,
  getTeammateSeat,
  type RoomSnapshot,
  type SerializedBallState,
  type TeamSeatId,
  type TeamSeatsRoster,
} from '../network/types';
import { formatCharacterName } from '../skills/skillManager';
import { CharacterCooldownRow, SkillBulletList } from './SkillBulletText';
import type { ConveyorPreviewState } from '../skills/celeste';
import type {
  CharacterId,
  ConveyorBeltState,
  FrostDomainState,
  MatchState,
  PlayerId,
  PlayerSkillState,
  RezeBombState,
  RuleMode,
  Vec2,
  WeaverLinkState,
} from '../types/game';

export interface OnlineMatchStartConfig {
  roomCode: string;
  matchId?: string;
  myPlayerId: PlayerId | null;
  mySeatId: TeamSeatId | null;
  isSpectator: boolean;
  isHost: boolean;
  ruleMode: RuleMode;
  characters: Record<PlayerId, CharacterId>;
  names: Record<PlayerId, string>;
  /** Full 2-to-4 player team roster (1a/1b/2a/2b) for 1v1 / 1v2 / 2v1 / 2v2 matches */
  seats?: TeamSeatsRoster;
  /** Initial active shooter seat per team */
  activeSeatByTeam?: Record<PlayerId, TeamSeatId>;
  initialBalls: SerializedBallState[];
  /** Present when a spectator joins mid-match via spectator_sync_state */
  initialMatch?: MatchState;
  initialSkills?: Record<PlayerId, PlayerSkillState>;
  initialSeatSkills?: Partial<Record<TeamSeatId, PlayerSkillState>>;
  initialFrostDomain?: FrostDomainState | null;
  initialRezeBombs?: RezeBombState[];
  initialRudeusSavedClones?: Record<PlayerId, Vec2[]>;
  initialConveyorBelts?: ConveyorBeltState[];
  initialConveyorPreview?: ConveyorPreviewState | null;
  initialCelesteCastThisTurn?: boolean;
  /** Present when a spectator joins while a Weaver selection or committed link is live */
  initialWeaverLink?: WeaverLinkState | null;
}

interface OnlineLobbyPanelProps {
  locale: Locale;
  ruleMode: RuleMode;
  initialRoomCode: string | null;
  defaultNickname: string;
  onSwitchToLocal: () => void;
  onStartOnlineMatch: (config: OnlineMatchStartConfig) => void;
}

export function OnlineLobbyPanel({
  locale,
  ruleMode,
  initialRoomCode,
  defaultNickname,
  onSwitchToLocal,
  onStartOnlineMatch,
}: OnlineLobbyPanelProps) {
  const to = TRANSLATIONS[locale].online;
  const ts = TRANSLATIONS[locale].select;
  const configured = isSupabaseConfigured();

  const [nickname, setNickname] = useState(defaultNickname);
  const [joinCode, setJoinCode] = useState(initialRoomCode ?? '');
  const [snapshot, setSnapshot] = useState<RoomSnapshot>(() =>
    realtimeRoom.getSnapshot()
  );
  const [copiedKind, setCopiedKind] = useState<'code' | 'link' | null>(null);
  const [submittingAction, setSubmittingAction] = useState<'create' | 'join' | 'spectate' | null>(null);
  const [inspectedSeatByTeam, setInspectedSeatByTeam] = useState<Record<PlayerId, TeamSeatId>>({
    1: '1a',
    2: '2a',
  });
  const inFlightClickRef = useRef(false);

  // Subscribe to RealtimeRoomService snapshots, match_start, and mid-match spectator_sync_state
  useEffect(() => {
    const unsubSnap = realtimeRoom.onSnapshot(setSnapshot);
    const unsubStart = realtimeRoom.onBroadcast('match_start', (payload) => {
      const snap = realtimeRoom.getSnapshot();
      if (!snap.roomCode || (!snap.myPlayerId && snap.myRole !== 'spectator')) return;
      const mode: RuleMode = payload.ruleMode ?? 'eight_ball';
      const balls =
        payload.initialBalls ??
        (mode === 'snooker' ? createSnookerRack() : createStandardRack()).map((b) => ({
          id: b.id,
          x: b.x,
          y: b.y,
          pocketed: b.pocketed,
        }));
      onStartOnlineMatch({
        roomCode: snap.roomCode,
        matchId: payload.matchId,
        myPlayerId: snap.myPlayerId,
        mySeatId: snap.mySeatId,
        isSpectator: snap.myRole === 'spectator',
        isHost: snap.isHost,
        ruleMode: mode,
        characters: payload.characters,
        names: payload.names,
        seats: payload.seats,
        activeSeatByTeam: payload.activeSeatByTeam,
        initialBalls: balls,
      });
    });
    const unsubSpecSync = realtimeRoom.onBroadcast('spectator_sync_state', (payload) => {
      const snap = realtimeRoom.getSnapshot();
      if (
        !snap.roomCode ||
        snap.myRole !== 'spectator' ||
        payload.targetClientId !== snap.myClientId
      ) {
        return;
      }
      onStartOnlineMatch({
        roomCode: snap.roomCode,
        matchId: payload.matchId,
        myPlayerId: null,
        mySeatId: null,
        isSpectator: true,
        isHost: false,
        ruleMode: payload.ruleMode,
        characters: payload.characters,
        names: payload.names,
        seats: payload.seats,
        activeSeatByTeam: payload.activeSeatByTeam,
        initialBalls: payload.balls,
        initialMatch: payload.match,
        initialSkills: payload.skills,
        initialSeatSkills: payload.seatSkills,
        initialFrostDomain: payload.frostDomain ?? null,
        initialRezeBombs: payload.rezeBombs ?? [],
        initialRudeusSavedClones: payload.rudeusSavedClones,
        initialConveyorBelts: payload.conveyorBelts ?? [],
        initialConveyorPreview: payload.conveyorPreview ?? null,
        initialCelesteCastThisTurn: payload.celesteCastThisTurn === true,
        initialWeaverLink: payload.weaverLink ?? null,
      });
    });
    return () => {
      unsubSnap();
      unsubStart();
      unsubSpecSync();
    };
  }, [onStartOnlineMatch]);

  // Keep nickname synced if user changes locale before joining a room
  useEffect(() => {
    if (snapshot.status === 'idle') {
      setNickname((prev) =>
        prev === '玩家 1' || prev === 'Player 1' ? defaultNickname : prev
      );
    }
  }, [defaultNickname, snapshot.status]);

  const handleCopy = async (kind: 'code' | 'link') => {
    if (!snapshot.roomCode) return;
    const text =
      kind === 'code' ? snapshot.roomCode : buildInviteUrl(snapshot.roomCode);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKind(kind);
      window.setTimeout(() => setCopiedKind(null), 1800);
    } catch {
      // Fallback for non-HTTPS clipboard restrictions
      window.prompt(kind === 'code' ? to.roomCodeLabel : to.copyLink, text);
    }
  };

  const handleCreateRoom = async () => {
    if (inFlightClickRef.current || snapshot.status === 'connecting') return;
    inFlightClickRef.current = true;
    setSubmittingAction('create');
    try {
      await realtimeRoom.createRoom({
        name: nickname.trim() || defaultNickname,
        character: 'lawrence',
        ruleMode,
      });
    } finally {
      inFlightClickRef.current = false;
      setSubmittingAction(null);
    }
  };

  const handleJoinRoom = async (preferredRole: 'player' | 'spectator' = 'player') => {
    if (inFlightClickRef.current || snapshot.status === 'connecting') return;
    inFlightClickRef.current = true;
    setSubmittingAction(preferredRole === 'spectator' ? 'spectate' : 'join');
    try {
      await realtimeRoom.joinRoom(joinCode, {
        name: nickname.trim() || defaultNickname,
        character: 'jebson',
        preferredRole,
      });
    } finally {
      inFlightClickRef.current = false;
      setSubmittingAction(null);
    }
  };

  const handleSwitchRole = async (targetRole: 'player' | 'spectator') => {
    await realtimeRoom.switchRole(targetRole);
  };

  const handleSwitchSeat = async (seatId: TeamSeatId) => {
    const ok = await realtimeRoom.switchSeat(seatId);
    if (ok) {
      const team: PlayerId = seatId === '1a' || seatId === '1b' ? 1 : 2;
      setInspectedSeatByTeam((prev) => ({ ...prev, [team]: seatId }));
    }
  };

  const handleLeaveRoom = async () => {
    await realtimeRoom.leave();
  };

  const handleSelectMyCharacter = async (charId: CharacterId) => {
    const mySeat = snapshot.mySeatId;
    if (mySeat) {
      const teammate = snapshot.seatPeers[getTeammateSeat(mySeat)];
      if (teammate && teammate.character === charId) {
        return; // Same team cannot pick duplicate characters
      }
    }
    await realtimeRoom.updateMyProfile({ character: charId });
  };

  const handleChangeRoomRuleMode = async (nextRule: RuleMode) => {
    if (!snapshot.isHost) return;
    await realtimeRoom.updateMyProfile({ ruleMode: nextRule });
  };

  const handleToggleReady = async () => {
    if (!snapshot.mySeatId) return;
    const me = snapshot.seatPeers[snapshot.mySeatId];
    if (!me) return;
    await realtimeRoom.updateMyProfile({ ready: !me.ready });
  };

  const handleStartOnlineMatch = async () => {
    const team1Seats = getTeamSeats(1).filter((s) => Boolean(snapshot.seatPeers[s]));
    const team2Seats = getTeamSeats(2).filter((s) => Boolean(snapshot.seatPeers[s]));
    const allSeated = [...team1Seats, ...team2Seats]
      .map((s) => snapshot.seatPeers[s])
      .filter((p): p is NonNullable<typeof p> => Boolean(p));

    if (
      team1Seats.length === 0 ||
      team2Seats.length === 0 ||
      !allSeated.every((p) => p.ready) ||
      !snapshot.myPlayerId ||
      !snapshot.roomCode
    ) {
      return;
    }

    const hostPeer =
      snapshot.seatPeers['1a'] ??
      allSeated.find((p) => p.clientId === snapshot.myClientId) ??
      allSeated[0];
    const roomRuleMode: RuleMode = hostPeer?.ruleMode ?? 'eight_ball';
    const initialBalls: SerializedBallState[] = (
      roomRuleMode === 'snooker' ? createSnookerRack() : createStandardRack()
    ).map((b) => ({
      id: b.id,
      x: b.x,
      y: b.y,
      pocketed: b.pocketed,
    }));

    const seats: TeamSeatsRoster = {};
    for (const s of ALL_TEAM_SEATS) {
      const peer = snapshot.seatPeers[s];
      if (peer) {
        seats[s] = { name: peer.name, character: peer.character };
      }
    }
    const activeSeatByTeam: Record<PlayerId, TeamSeatId> = {
      1: team1Seats[0],
      2: team2Seats[0],
    };
    const t1Lead = snapshot.seatPeers[team1Seats[0]]!;
    const t2Lead = snapshot.seatPeers[team2Seats[0]]!;
    const matchId = createMatchId();

    const payload = {
      startedBy: snapshot.myPlayerId,
      matchId,
      ruleMode: roomRuleMode,
      characters: { 1: t1Lead.character, 2: t2Lead.character } as Record<PlayerId, CharacterId>,
      names: { 1: t1Lead.name, 2: t2Lead.name } as Record<PlayerId, string>,
      seats,
      activeSeatByTeam,
      initialBalls,
      timestamp: Date.now(),
    };
    await realtimeRoom.broadcast('match_start', payload);

    onStartOnlineMatch({
      roomCode: snapshot.roomCode,
      matchId,
      myPlayerId: snapshot.myPlayerId,
      mySeatId: snapshot.mySeatId,
      isSpectator: false,
      isHost: snapshot.isHost,
      ruleMode: roomRuleMode,
      characters: payload.characters,
      names: payload.names,
      seats,
      activeSeatByTeam,
      initialBalls,
    });
  };

  // --- Guard: Supabase env vars not configured ---
  if (!configured) {
    return (
      <div className="bg-slate-900/80 border border-amber-400/35 backdrop-blur-md rounded-3xl p-6 sm:p-8 shadow-xl flex flex-col items-center text-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-300">
          <WifiOff className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-black text-white">{to.notConfiguredTitle}</h2>
        <p className="text-sm text-slate-300 max-w-xl leading-relaxed">
          {to.notConfiguredDesc}
        </p>

        <ol className="w-full max-w-lg text-left bg-slate-950/70 border border-white/10 rounded-2xl p-4 space-y-2 text-xs text-slate-300">
          {to.notConfiguredSteps.map((step, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-mono font-bold flex items-center justify-center shrink-0 text-[11px]">
                {i + 1}
              </span>
              <span className="pt-0.5">{step}</span>
            </li>
          ))}
        </ol>

        <button
          type="button"
          onClick={onSwitchToLocal}
          className="mt-1 px-6 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm transition cursor-pointer"
        >
          {to.backToLocal}
        </button>
      </div>
    );
  }

  // --- Connected Room View: Character Selection & Ready Sync ---
  if (
    snapshot.status === 'connected' &&
    snapshot.roomCode &&
    (snapshot.myPlayerId || snapshot.myRole === 'spectator')
  ) {
    const team1Seats = getTeamSeats(1);
    const team2Seats = getTeamSeats(2);
    const team1Count = team1Seats.filter((s) => Boolean(snapshot.seatPeers[s])).length;
    const team2Count = team2Seats.filter((s) => Boolean(snapshot.seatPeers[s])).length;
    const onlineCount = team1Count + team2Count;
    const isSpectator = snapshot.myRole === 'spectator';
    const me = snapshot.mySeatId ? snapshot.seatPeers[snapshot.mySeatId] : undefined;
    const allSeatedPeers = ALL_TEAM_SEATS.map((s) => snapshot.seatPeers[s]).filter(
      (p): p is NonNullable<typeof p> => Boolean(p)
    );
    const hasBothTeams = team1Count >= 1 && team2Count >= 1;
    const bothReady = hasBothTeams && allSeatedPeers.every((p) => p.ready);
    const hostPeer = snapshot.seatPeers['1a'] ?? allSeatedPeers[0];

    const roomRule: RuleMode = hostPeer?.ruleMode ?? 'eight_ball';
    const profiles = (
      ['lawrence', 'jebson', 'yun', 'rudeus', 'esdeath', 'reze', 'mikasa', 'celeste', 'weaver'] as CharacterId[]
    ).map((id) => {
      const copy = getCharacterSelectCopy(locale, id, roomRule);
      return {
        id,
        name: formatCharacterName(id, locale),
        skillName: copy.skillName,
        roleTag: copy.roleTag,
        summary: copy.summary,
        bullets: copy.bullets,
        cooldown: copy.cooldown,
      };
    });

    return (
      <div className="flex flex-col gap-4">
        {/* Room Header Banner */}
        <div className="bg-slate-900/80 border border-emerald-400/35 backdrop-blur-md rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-lg">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/35 px-2.5 py-1 rounded-full">
              <Wifi className="w-3.5 h-3.5" />
              {to.playersCount(onlineCount)}
            </span>
            {hasBothTeams && (
              <span className="inline-flex items-center gap-1 text-xs font-black text-amber-200 bg-amber-500/15 border border-amber-400/35 px-2.5 py-1 rounded-full">
                {to.teamModeBadge(team1Count, team2Count)}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-violet-200 bg-violet-500/15 border border-violet-400/35 px-2.5 py-1 rounded-full">
              <Eye className="w-3.5 h-3.5 text-violet-300" />
              {to.spectatorsCount(snapshot.spectators.length, MAX_SPECTATORS)}
            </span>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-400">
                {to.roomCodeLabel}:
              </span>
              <span className="text-lg font-mono font-black tracking-[0.2em] text-white bg-slate-950 px-3 py-0.5 rounded-xl border border-white/15">
                {snapshot.roomCode}
              </span>
            </div>

            {/* Online Room Rule Mode Switcher (Host toggles, Guest sees live synced mode) */}
            {(() => {
              return (
                <div className="inline-flex items-center gap-1 p-0.5 rounded-full bg-slate-950/90 border border-white/10">
                  <button
                    type="button"
                    disabled={!snapshot.isHost}
                    onClick={() => void handleChangeRoomRuleMode('eight_ball')}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
                      roomRule === 'eight_ball'
                        ? 'bg-amber-400 text-slate-950 shadow'
                        : snapshot.isHost
                          ? 'text-slate-300 hover:text-white cursor-pointer'
                          : 'text-slate-500 cursor-default'
                    }`}
                  >
                    {ts.ruleEightBall}
                  </button>
                  <button
                    type="button"
                    disabled={!snapshot.isHost}
                    onClick={() => void handleChangeRoomRuleMode('snooker')}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
                      roomRule === 'snooker'
                        ? 'bg-rose-500 text-white shadow'
                        : snapshot.isHost
                          ? 'text-slate-300 hover:text-white cursor-pointer'
                          : 'text-slate-500 cursor-default'
                    }`}
                  >
                    {ts.ruleSnooker}
                  </button>
                </div>
              );
            })()}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => handleCopy('code')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 transition cursor-pointer"
            >
              {copiedKind === 'code' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  {to.copied}
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-300" />
                  {to.copyCode}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleCopy('link')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 transition cursor-pointer"
            >
              {copiedKind === 'link' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  {to.copied}
                </>
              ) : (
                <>
                  <Link2 className="w-3.5 h-3.5" />
                  {to.copyLink}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleLeaveRoom}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              {to.leaveRoom}
            </button>
          </div>
        </div>

        {/* Opponent Disconnected Notice */}
        {snapshot.opponentDisconnected && (
          <div className="rounded-xl px-4 py-2.5 bg-amber-950/70 border border-amber-400/45 text-amber-200 text-xs font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{to.opponentLeftWarn}</span>
          </div>
        )}

        {/* Two Team Cards (Team 1: 1A/1B vs Team 2: 2A/2B, supports 1v1 / 1v2 / 2v1 / 2v2) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {([1, 2] as PlayerId[]).map((pid) => {
            const seatsForTeam = getTeamSeats(pid);
            const mySeatInTeam =
              snapshot.mySeatId && seatsForTeam.includes(snapshot.mySeatId)
                ? snapshot.mySeatId
                : null;
            const preferredInspect = inspectedSeatByTeam[pid];
            const activeSeatId: TeamSeatId =
              mySeatInTeam ??
              (snapshot.seatPeers[preferredInspect] ? preferredInspect : null) ??
              seatsForTeam.find((s) => Boolean(snapshot.seatPeers[s])) ??
              seatsForTeam[0];
            const peer = snapshot.seatPeers[activeSeatId];
            const isMe = snapshot.mySeatId === activeSeatId && Boolean(peer);
            const teammatePeer = snapshot.seatPeers[getTeammateSeat(activeSeatId)];
            const teammateLockedChar: CharacterId | null =
              isMe && teammatePeer ? teammatePeer.character : null;
            const teamSeatedCount = seatsForTeam.filter((s) => Boolean(snapshot.seatPeers[s])).length;

            return (
              <section
                key={pid}
                className={`rounded-3xl p-5 border backdrop-blur-md flex flex-col gap-4 shadow-xl transition ${
                  mySeatInTeam
                    ? 'bg-slate-900/85 border-emerald-400/45'
                    : 'bg-slate-900/65 border-white/10'
                }`}
              >
                {/* Team Header */}
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-black border shrink-0 ${
                        pid === 1
                          ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                          : 'bg-sky-400 text-slate-950 border-sky-200'
                      }`}
                    >
                      T{pid}
                    </span>
                    <div>
                      <div className="text-sm font-black text-white">
                        {to.teamLabel(pid)}
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {teamSeatedCount}/2
                      </span>
                    </div>
                  </div>
                </div>

                {/* 2 Team Seats Row (1A / 1B or 2A / 2B) */}
                <div className="grid grid-cols-2 gap-2">
                  {seatsForTeam.map((seatId) => {
                    const seatPeer = snapshot.seatPeers[seatId];
                    const isSelfSeat = snapshot.mySeatId === seatId;
                    const isViewingSeat = activeSeatId === seatId;
                    if (!seatPeer) {
                      return (
                        <button
                          key={seatId}
                          type="button"
                          onClick={() => void handleSwitchSeat(seatId)}
                          className="rounded-2xl px-3 py-2.5 border border-dashed border-white/15 bg-slate-950/45 hover:bg-emerald-500/10 hover:border-emerald-400/50 text-left transition cursor-pointer flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-mono font-black text-slate-400 uppercase">
                              {seatId}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {to.emptySeatLabel}
                            </div>
                          </div>
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 shrink-0">
                            {to.joinSeatBtn}
                          </span>
                        </button>
                      );
                    }
                    return (
                      <button
                        key={seatId}
                        type="button"
                        onClick={() =>
                          setInspectedSeatByTeam((prev) => ({ ...prev, [pid]: seatId }))
                        }
                        className={`rounded-2xl px-3 py-2 border text-left transition cursor-pointer flex flex-col gap-1 ${
                          isSelfSeat
                            ? 'bg-emerald-500/15 border-emerald-400/60 shadow-[0_0_12px_rgba(16,185,129,0.2)]'
                            : isViewingSeat
                              ? 'bg-slate-800/80 border-sky-400/45'
                              : 'bg-slate-950/60 border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[10px] font-mono font-black px-1.5 py-0.5 rounded bg-slate-900 text-slate-300 uppercase shrink-0">
                              {seatId}
                            </span>
                            <span className="text-xs font-bold text-white truncate">
                              {seatPeer.name}
                            </span>
                            {isSelfSeat && (
                              <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full bg-emerald-500/25 text-emerald-300 border border-emerald-400/40 shrink-0">
                                {to.youTag}
                              </span>
                            )}
                          </div>
                          <span
                            className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-full border shrink-0 ${
                              seatPeer.ready
                                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                                : 'bg-slate-800 border-white/10 text-slate-400'
                            }`}
                          >
                            {seatPeer.ready ? to.readyBadge : to.notReadyBadge}
                          </span>
                        </div>
                        <div className="text-[10.5px] text-slate-300 truncate">
                          {formatCharacterName(seatPeer.character, locale)}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Slot Body */}
                {!peer ? (
                  <div className="flex-1 min-h-[210px] flex flex-col items-center justify-center text-center gap-3 px-4 py-8 rounded-2xl border border-dashed border-white/15 bg-slate-950/40">
                    <Users className="w-9 h-9 text-slate-500" />
                    <p className="text-sm font-bold text-slate-300">
                      {to.waitingOpponent}
                    </p>
                    <p className="text-xs text-slate-400 max-w-xs leading-relaxed">
                      {to.waitingOpponentHint}
                    </p>
                  </div>
                ) : (() => {
                  const getTheme = (id: CharacterId) => {
                    switch (id) {
                      case 'lawrence':
                        return {
                          picked: 'border-orange-400 shadow-[0_0_22px_rgba(249,115,22,0.4)]',
                          flowBg: 'linear-gradient(125deg, rgba(124,45,18,0.88), rgba(234,88,12,0.52), rgba(220,38,38,0.45), rgba(154,52,18,0.88))',
                          shimmer: 'linear-gradient(90deg, transparent, rgba(254,215,170,0.45), transparent)',
                          card: 'bg-orange-950/35 border-orange-400/50',
                          iconBox: 'bg-orange-500/20 border-orange-400/50 text-orange-300',
                          tag: 'bg-orange-500/20 text-orange-200 border-orange-400/35',
                          check: 'bg-orange-500 border-orange-300 text-slate-950',
                          dot: 'bg-orange-400',
                        };
                      case 'yun':
                        return {
                          picked: 'border-violet-400 shadow-[0_0_22px_rgba(167,139,250,0.4)]',
                          flowBg: 'linear-gradient(125deg, rgba(59,7,100,0.88), rgba(124,58,237,0.52), rgba(192,132,252,0.38), rgba(76,29,149,0.88))',
                          shimmer: 'linear-gradient(90deg, transparent, rgba(233,213,255,0.48), transparent)',
                          card: 'bg-violet-950/35 border-violet-400/50',
                          iconBox: 'bg-violet-500/20 border-violet-400/50 text-violet-300',
                          tag: 'bg-violet-500/20 text-violet-200 border-violet-400/35',
                          check: 'bg-violet-400 border-violet-200 text-slate-950',
                          dot: 'bg-violet-400',
                        };
                      case 'rudeus':
                        return {
                          picked: 'border-teal-400 shadow-[0_0_22px_rgba(45,212,191,0.4)]',
                          flowBg: 'linear-gradient(125deg, rgba(19,78,74,0.88), rgba(13,148,136,0.54), rgba(45,212,191,0.38), rgba(17,94,89,0.88))',
                          shimmer: 'linear-gradient(90deg, transparent, rgba(204,251,241,0.48), transparent)',
                          card: 'bg-teal-950/35 border-teal-400/50',
                          iconBox: 'bg-teal-500/20 border-teal-400/50 text-teal-300',
                          tag: 'bg-teal-500/20 text-teal-200 border-teal-400/35',
                          check: 'bg-teal-400 border-teal-200 text-slate-950',
                          dot: 'bg-teal-400',
                        };
                      case 'esdeath':
                        return {
                          picked: 'border-[#38bdf8] shadow-[0_0_24px_rgba(56,189,248,0.46)]',
                          flowBg: 'linear-gradient(125deg, rgba(8,47,73,0.9), rgba(2,132,199,0.56), rgba(186,230,253,0.4), rgba(12,74,110,0.9))',
                          shimmer: 'linear-gradient(90deg, transparent, rgba(224,242,254,0.6), transparent)',
                          card: 'bg-[#0c4a6e]/45 border-[#38bdf8]/55',
                          iconBox: 'bg-[#38bdf8]/20 border-[#e0f2fe]/60 text-[#e0f2fe]',
                          tag: 'bg-[#38bdf8]/20 text-[#e0f2fe] border-[#38bdf8]/45',
                          check: 'bg-[#38bdf8] border-[#e0f2fe] text-slate-950',
                          dot: 'bg-[#7dd3fc]',
                        };
                      case 'reze':
                        return {
                          picked: 'border-rose-400 shadow-[0_0_24px_rgba(244,63,94,0.5)]',
                          flowBg: 'linear-gradient(125deg, rgba(76,5,25,0.92), rgba(225,29,72,0.56), rgba(251,113,133,0.42), rgba(136,19,55,0.92))',
                          shimmer: 'linear-gradient(90deg, transparent, rgba(254,205,211,0.56), transparent)',
                          card: 'bg-rose-950/40 border-rose-400/55',
                          iconBox: 'bg-rose-500/20 border-rose-400/55 text-rose-300',
                          tag: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
                          check: 'bg-rose-500 border-rose-200 text-slate-950',
                          dot: 'bg-rose-400',
                        };
                      case 'mikasa':
                        return {
                          picked: 'border-emerald-400 shadow-[0_0_24px_rgba(34,197,94,0.5)]',
                          flowBg: 'linear-gradient(125deg, rgba(5,46,22,0.92), rgba(22,163,74,0.54), rgba(239,68,68,0.28), rgba(20,83,45,0.92))',
                          shimmer: 'linear-gradient(90deg, transparent, rgba(187,247,208,0.55), transparent)',
                          card: 'bg-emerald-950/40 border-emerald-400/55',
                          iconBox: 'bg-emerald-500/20 border-emerald-400/55 text-emerald-300',
                          tag: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
                          check: 'bg-emerald-400 border-emerald-200 text-slate-950',
                          dot: 'bg-emerald-400',
                        };
                      case 'celeste':
                        return {
                          picked: 'border-fuchsia-400 shadow-[0_0_24px_rgba(232,121,249,0.5)]',
                          flowBg: 'linear-gradient(125deg, rgba(74,4,78,0.92), rgba(162,28,175,0.56), rgba(232,121,249,0.4), rgba(112,26,117,0.92))',
                          shimmer: 'linear-gradient(90deg, transparent, rgba(250,232,255,0.55), transparent)',
                          card: 'bg-fuchsia-950/40 border-fuchsia-400/55',
                          iconBox: 'bg-fuchsia-500/20 border-fuchsia-400/55 text-fuchsia-200',
                          tag: 'bg-fuchsia-500/20 text-fuchsia-100 border-fuchsia-400/40',
                          check: 'bg-fuchsia-400 border-fuchsia-100 text-slate-950',
                          dot: 'bg-fuchsia-300',
                        };
                      case 'weaver':
                        return {
                          picked: 'border-amber-300 shadow-[0_0_24px_rgba(245,196,81,0.48)]',
                          flowBg: 'linear-gradient(125deg, rgba(69,43,8,0.92), rgba(161,98,7,0.6), rgba(245,196,81,0.46), rgba(87,54,12,0.92))',
                          shimmer: 'linear-gradient(90deg, transparent, rgba(255,243,196,0.58), transparent)',
                          card: 'bg-amber-950/40 border-amber-300/55',
                          iconBox: 'bg-amber-500/20 border-amber-300/55 text-amber-200',
                          tag: 'bg-amber-500/20 text-amber-100 border-amber-300/40',
                          check: 'bg-amber-400 border-amber-100 text-slate-950',
                          dot: 'bg-amber-300',
                        };
                      default:
                        return {
                          picked: 'border-sky-400 shadow-[0_0_22px_rgba(56,189,248,0.38)]',
                          flowBg: 'linear-gradient(125deg, rgba(12,74,110,0.88), rgba(2,132,199,0.52), rgba(56,189,248,0.38), rgba(7,89,133,0.88))',
                          shimmer: 'linear-gradient(90deg, transparent, rgba(186,230,253,0.45), transparent)',
                          card: 'bg-sky-950/35 border-sky-400/50',
                          iconBox: 'bg-sky-500/20 border-sky-400/50 text-sky-300',
                          tag: 'bg-sky-500/20 text-sky-200 border-sky-400/35',
                          check: 'bg-sky-400 border-sky-200 text-slate-950',
                          dot: 'bg-sky-400',
                        };
                    }
                  };
                  const renderIcon = (id: CharacterId, cls = 'w-5 h-5') =>
                    id === 'lawrence' ? (
                      <Flame className={cls} />
                    ) : id === 'yun' ? (
                      <Ghost className={cls} />
                    ) : id === 'rudeus' ? (
                      <Layers className={cls} />
                    ) : id === 'esdeath' ? (
                      <Snowflake className={cls} />
                    ) : id === 'reze' ? (
                      <Bomb className={cls} />
                    ) : id === 'mikasa' ? (
                      <Anchor className={cls} />
                    ) : id === 'celeste' ? (
                      <ChevronsRight className={cls} />
                    ) : id === 'weaver' ? (
                      <Waypoints className={cls} />
                    ) : (
                      <Eye className={cls} />
                    );
                  const activeChar =
                    profiles.find((p) => p.id === peer.character) ?? profiles[0];
                  const activeTheme = getTheme(activeChar.id);

                  return (
                    <div className="flex flex-col gap-3">
                      {/* All 9 characters visible at once on desktop; 3x3 on narrow screens */}
                      <div className="grid grid-cols-3 xl:grid-cols-9 gap-1.5">
                        {profiles.map((char) => {
                          const isPicked = peer.character === char.id;
                          const isLockedByTeammate = teammateLockedChar === char.id;
                          const theme = getTheme(char.id);
                          return (
                            <button
                              key={char.id}
                              type="button"
                              disabled={!isMe || peer.ready || isLockedByTeammate}
                              onClick={() => handleSelectMyCharacter(char.id)}
                              title={isLockedByTeammate ? to.teammateTakenTag : undefined}
                              style={isPicked ? { backgroundImage: theme.flowBg } : undefined}
                              className={`relative overflow-hidden flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-2xl border transition-all duration-150 min-h-[58px] ${
                                isMe && !peer.ready && !isLockedByTeammate
                                  ? 'cursor-pointer'
                                  : 'cursor-not-allowed'
                              } ${
                                isPicked
                                  ? `${theme.picked} animate-char-flow`
                                  : isLockedByTeammate
                                    ? 'bg-slate-950/40 border-rose-400/30 opacity-40 grayscale'
                                    : 'bg-slate-950/60 border-white/10 opacity-65 hover:opacity-95'
                              }`}
                            >
                              {isLockedByTeammate && (
                                <span className="relative z-10 absolute top-0.5 inset-x-0.5 text-[8px] font-black text-rose-200 bg-rose-950/90 rounded px-0.5 py-0.2 truncate text-center">
                                  {to.teammateTakenTag}
                                </span>
                              )}
                              {isPicked && (
                                <span
                                  aria-hidden="true"
                                  style={{ backgroundImage: theme.shimmer }}
                                  className="pointer-events-none absolute inset-y-0 left-0 w-1/2 animate-char-shimmer"
                                />
                              )}
                              {isPicked && (
                                <span
                                  className={`relative z-10 absolute top-1 right-1 w-3.5 h-3.5 rounded-full flex items-center justify-center border ${theme.check}`}
                                >
                                  <Check className="w-2.5 h-2.5 stroke-[3.5]" />
                                </span>
                              )}
                              <div
                                className={`relative z-10 w-8 h-8 rounded-xl flex items-center justify-center border ${theme.iconBox}`}
                              >
                                {renderIcon(char.id, 'w-4 h-4')}
                              </div>
                              <span className="relative z-10 text-[10px] font-black text-white truncate w-full text-center">
                                {char.name}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Focused Selected Character Card */}
                      <div
                        className={`rounded-2xl p-3.5 border transition-colors ${activeTheme.card}`}
                      >
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center border shrink-0 ${activeTheme.iconBox}`}
                          >
                            {renderIcon(activeChar.id, 'w-5 h-5')}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-black text-white">
                                {activeChar.name}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${activeTheme.tag}`}
                              >
                                {activeChar.skillName}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-300/80">
                              {activeChar.roleTag}
                            </p>
                          </div>
                        </div>

                        <p className="mt-2.5 text-xs font-medium leading-relaxed text-slate-100">
                          {activeChar.summary}
                        </p>
                        <SkillBulletList
                          lines={activeChar.bullets}
                          dotClass={activeTheme.dot}
                          className="mt-2 space-y-1 text-xs leading-relaxed text-slate-300"
                        />
                        <CharacterCooldownRow label={ts.cooldownLabel} text={activeChar.cooldown} />
                      </div>
                    </div>
                  );
                })()}
              </section>
            );
          })}
        </div>

        {/* Spectator Bench (Max 3 Spectators) */}
        <div className="bg-slate-900/75 border border-violet-400/25 rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-lg">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-xs font-black text-violet-200">
              <Eye className="w-4 h-4 text-violet-400" />
              {to.spectatorBenchTitle(snapshot.spectators.length, MAX_SPECTATORS)}
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              {[0, 1, 2].map((seatIdx) => {
                const spec = snapshot.spectators[seatIdx];
                if (!spec) {
                  return (
                    <span
                      key={seatIdx}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold text-slate-500 bg-slate-950/60 border border-dashed border-white/10"
                    >
                      {to.spectatorEmptySeat}
                    </span>
                  );
                }
                const isSelfSpec = spec.clientId === snapshot.myClientId;
                return (
                  <span
                    key={spec.clientId}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${
                      isSelfSpec
                        ? 'bg-violet-500/25 border-violet-400/60 text-violet-100 shadow-[0_0_12px_rgba(167,139,250,0.3)]'
                        : 'bg-slate-800/80 border-white/15 text-slate-200'
                    }`}
                  >
                    <Eye className="w-3 h-3 text-violet-300" />
                    <span>{spec.name}</span>
                    {isSelfSpec && (
                      <span className="text-[10px] text-emerald-300 font-black">
                        {to.youTag}
                      </span>
                    )}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isSpectator && onlineCount < MAX_PLAYERS && (
              <button
                type="button"
                onClick={() => void handleSwitchRole('player')}
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 transition cursor-pointer"
              >
                {to.takePlayerSeat}
              </button>
            )}
            {!isSpectator && !snapshot.isHost && snapshot.spectators.length < MAX_SPECTATORS && (
              <button
                type="button"
                onClick={() => void handleSwitchRole('spectator')}
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-violet-500/15 hover:bg-violet-500/25 border border-violet-400/40 text-violet-200 transition cursor-pointer"
              >
                {to.moveToSpectator}
              </button>
            )}
          </div>
        </div>

        {/* Bottom Ready / Start Match Bar */}
        <div className="bg-slate-900/75 border border-white/10 rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-4 shadow-lg">
          <div className="text-xs text-slate-300 font-medium">
            {isSpectator
              ? to.spectatorWaitingMatch
              : !hasBothTeams
                ? to.needBothTeams
                : bothReady
                  ? snapshot.isHost
                    ? to.readyBadge + '!'
                    : to.waitingHostStart
                  : to.waitingBothReady}
          </div>

          {!isSpectator && (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleToggleReady}
                className={`px-5 py-2.5 rounded-2xl font-black text-sm border transition cursor-pointer ${
                  me?.ready
                    ? 'bg-slate-800 border-white/15 text-slate-200 hover:bg-slate-700'
                    : 'bg-sky-500 hover:bg-sky-400 border-sky-300 text-slate-950 shadow-[0_0_20px_rgba(56,189,248,0.35)]'
                }`}
              >
                {me?.ready ? to.cancelReady : to.clickReady}
              </button>

              {snapshot.isHost && (
                <button
                  type="button"
                  disabled={!bothReady}
                  onClick={handleStartOnlineMatch}
                  className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-2xl font-black text-sm transition ${
                    bothReady
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-[0_0_28px_rgba(16,185,129,0.45)] cursor-pointer'
                      : 'bg-slate-800/70 text-slate-500 border border-white/5 cursor-not-allowed'
                  }`}
                >
                  <Play className="w-4 h-4 fill-current" />
                  {to.startOnlineMatch}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // --- Idle / Connecting / Error Entry View: Create or Join Room ---
  const isConnecting = snapshot.status === 'connecting' || submittingAction !== null;

  return (
    <div className="flex flex-col gap-5">
      {/* URL ?room= Auto-fill Banner */}
      {initialRoomCode && (
        <div className="rounded-xl px-4 py-2.5 bg-sky-950/70 border border-sky-400/40 text-sky-200 text-xs font-semibold flex items-center gap-2">
          <Link2 className="w-4 h-4 text-sky-400 shrink-0" />
          <span>{to.urlInviteDetected(initialRoomCode)}</span>
        </div>
      )}

      {/* Error Banner */}
      {snapshot.error && (
        <div className="rounded-xl px-4 py-2.5 bg-rose-950/75 border border-rose-400/45 text-rose-200 text-xs font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{to.errors[snapshot.error]}</span>
        </div>
      )}

      {/* Nickname Row */}
      <div className="bg-slate-900/75 border border-white/10 rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-3 text-sm font-bold text-slate-200">
          <span>{to.yourNickname}</span>
          <input
            type="text"
            value={nickname}
            maxLength={14}
            placeholder={to.nicknamePlaceholder}
            onChange={(e) => setNickname(e.target.value)}
            className="bg-slate-950/80 border border-white/15 focus:border-emerald-400/70 focus:outline-none rounded-xl px-3.5 py-1.5 text-sm font-bold text-white w-48"
          />
        </label>
        <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300 font-semibold">
          <Wifi className="w-3.5 h-3.5" />
          Supabase Realtime Ready
        </span>
      </div>

      {/* Create vs Join Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Create Room */}
        <section className="bg-slate-900/75 border border-white/10 backdrop-blur-md rounded-3xl p-6 flex flex-col justify-between gap-5 shadow-xl">
          <div className="flex flex-col gap-2">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 flex items-center justify-center">
              <PlusCircle className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-black text-white">{to.createRoomTitle}</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              {to.createRoomDesc}
            </p>
          </div>

          <button
            type="button"
            disabled={isConnecting}
            onClick={handleCreateRoom}
            className="w-full py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-black text-sm tracking-wide shadow-[0_0_24px_rgba(16,185,129,0.35)] transition cursor-pointer flex items-center justify-center gap-2"
          >
            {isConnecting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {to.creatingBtn}
              </>
            ) : (
              <>
                <PlusCircle className="w-4 h-4" />
                {to.createRoomBtn}
              </>
            )}
          </button>
        </section>

        {/* Join Room */}
        <section className="bg-slate-900/75 border border-white/10 backdrop-blur-md rounded-3xl p-6 flex flex-col justify-between gap-5 shadow-xl">
          <div className="flex flex-col gap-2">
            <div className="w-11 h-11 rounded-2xl bg-sky-500/15 border border-sky-400/40 text-sky-300 flex items-center justify-center">
              <Users className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-black text-white">{to.joinRoomTitle}</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              {to.joinRoomDesc}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <input
              type="text"
              value={joinCode}
              maxLength={6}
              placeholder={to.roomCodePlaceholder}
              onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && joinCode.length >= 4 && !isConnecting) {
                  void handleJoinRoom();
                }
              }}
              className="flex-1 bg-slate-950/85 border border-white/15 focus:border-sky-400/70 focus:outline-none rounded-2xl px-4 py-3 text-base font-mono font-black tracking-[0.22em] text-white uppercase text-center"
            />
            <button
              type="button"
              disabled={isConnecting || joinCode.length < 4}
              onClick={() => void handleJoinRoom('player')}
              className="px-5 py-3 rounded-2xl bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-sm transition cursor-pointer flex items-center gap-1.5 shrink-0"
            >
              {isConnecting && submittingAction === 'join' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {to.joiningBtn}
                </>
              ) : (
                to.joinRoomBtn
              )}
            </button>
            <button
              type="button"
              disabled={isConnecting || joinCode.length < 4}
              onClick={() => void handleJoinRoom('spectator')}
              className="px-4 py-3 rounded-2xl bg-violet-500/20 hover:bg-violet-500/30 disabled:bg-slate-800/60 disabled:text-slate-500 border border-violet-400/45 disabled:border-white/5 text-violet-200 font-black text-sm transition cursor-pointer flex items-center gap-1.5 shrink-0"
            >
              {isConnecting && submittingAction === 'spectate' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
              {to.spectateBtn}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
