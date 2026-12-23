import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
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
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { createStandardRack } from '../engine/rack';
import { TRANSLATIONS, type Locale } from '../i18n/translations';
import {
  buildInviteUrl,
  normalizeRoomCode,
  realtimeRoom,
} from '../network/realtimeRoom';
import { isSupabaseConfigured } from '../network/supabaseClient';
import type { RoomSnapshot, SerializedBallState } from '../network/types';
import type { CharacterId, PlayerId } from '../types/game';

export interface OnlineMatchStartConfig {
  roomCode: string;
  myPlayerId: PlayerId;
  isHost: boolean;
  characters: Record<PlayerId, CharacterId>;
  names: Record<PlayerId, string>;
  initialBalls: SerializedBallState[];
}

interface OnlineLobbyPanelProps {
  locale: Locale;
  initialRoomCode: string | null;
  defaultNickname: string;
  onSwitchToLocal: () => void;
  onStartOnlineMatch: (config: OnlineMatchStartConfig) => void;
}

export function OnlineLobbyPanel({
  locale,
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
  const [submittingAction, setSubmittingAction] = useState<'create' | 'join' | null>(null);
  const inFlightClickRef = useRef(false);

  // Subscribe to RealtimeRoomService snapshots & match_start broadcast
  useEffect(() => {
    const unsubSnap = realtimeRoom.onSnapshot(setSnapshot);
    const unsubStart = realtimeRoom.onBroadcast('match_start', (payload) => {
      const snap = realtimeRoom.getSnapshot();
      if (!snap.roomCode || !snap.myPlayerId) return;
      const balls =
        payload.initialBalls ??
        createStandardRack().map((b) => ({
          id: b.id,
          x: b.x,
          y: b.y,
          pocketed: b.pocketed,
        }));
      onStartOnlineMatch({
        roomCode: snap.roomCode,
        myPlayerId: snap.myPlayerId,
        isHost: snap.isHost,
        characters: payload.characters,
        names: payload.names,
        initialBalls: balls,
      });
    });
    return () => {
      unsubSnap();
      unsubStart();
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
      });
    } finally {
      inFlightClickRef.current = false;
      setSubmittingAction(null);
    }
  };

  const handleJoinRoom = async () => {
    if (inFlightClickRef.current || snapshot.status === 'connecting') return;
    inFlightClickRef.current = true;
    setSubmittingAction('join');
    try {
      await realtimeRoom.joinRoom(joinCode, {
        name: nickname.trim() || defaultNickname,
        character: 'jebson',
      });
    } finally {
      inFlightClickRef.current = false;
      setSubmittingAction(null);
    }
  };

  const handleLeaveRoom = async () => {
    await realtimeRoom.leave();
  };

  const handleSelectMyCharacter = async (charId: CharacterId) => {
    await realtimeRoom.updateMyProfile({ character: charId });
  };

  const handleToggleReady = async () => {
    if (!snapshot.myPlayerId) return;
    const me = snapshot.peers[snapshot.myPlayerId];
    if (!me) return;
    await realtimeRoom.updateMyProfile({ ready: !me.ready });
  };

  const handleStartOnlineMatch = async () => {
    const p1 = snapshot.peers[1];
    const p2 = snapshot.peers[2];
    if (!p1 || !p2 || !p1.ready || !p2.ready || !snapshot.myPlayerId || !snapshot.roomCode) {
      return;
    }

    const initialBalls: SerializedBallState[] = createStandardRack().map((b) => ({
      id: b.id,
      x: b.x,
      y: b.y,
      pocketed: b.pocketed,
    }));

    const payload = {
      startedBy: snapshot.myPlayerId,
      characters: { 1: p1.character, 2: p2.character } as Record<PlayerId, CharacterId>,
      names: { 1: p1.name, 2: p2.name } as Record<PlayerId, string>,
      initialBalls,
      timestamp: Date.now(),
    };
    await realtimeRoom.broadcast('match_start', payload);

    onStartOnlineMatch({
      roomCode: snapshot.roomCode,
      myPlayerId: snapshot.myPlayerId,
      isHost: snapshot.isHost,
      characters: payload.characters,
      names: payload.names,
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
  if (snapshot.status === 'connected' && snapshot.roomCode && snapshot.myPlayerId) {
    const p1 = snapshot.peers[1];
    const p2 = snapshot.peers[2];
    const onlineCount = (p1 ? 1 : 0) + (p2 ? 1 : 0);
    const me = snapshot.peers[snapshot.myPlayerId];
    const bothReady = Boolean(p1 && p2 && p1.ready && p2.ready);

    const profiles: Array<{
      id: CharacterId;
      name: string;
      skillName: string;
      roleTag: string;
      bullets: string[];
    }> = [
      {
        id: 'lawrence',
        name: 'Lawrence',
        skillName: ts.lawrence.skillName,
        roleTag: ts.lawrence.roleTag,
        bullets: ts.lawrence.bullets,
      },
      {
        id: 'jebson',
        name: 'Jebson',
        skillName: ts.jebson.skillName,
        roleTag: ts.jebson.roleTag,
        bullets: ts.jebson.bullets,
      },
      {
        id: 'yun',
        name: 'Yun',
        skillName: ts.yun.skillName,
        roleTag: ts.yun.roleTag,
        bullets: ts.yun.bullets,
      },
      {
        id: 'rudeus',
        name: 'Rudeus',
        skillName: ts.rudeus.skillName,
        roleTag: ts.rudeus.roleTag,
        bullets: ts.rudeus.bullets,
      },
    ];

    return (
      <div className="flex flex-col gap-4">
        {/* Room Header Banner */}
        <div className="bg-slate-900/80 border border-emerald-400/35 backdrop-blur-md rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-lg">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/35 px-2.5 py-1 rounded-full">
              <Wifi className="w-3.5 h-3.5" />
              {to.playersCount(onlineCount)}
            </span>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-400">
                {to.roomCodeLabel}:
              </span>
              <span className="text-lg font-mono font-black tracking-[0.2em] text-white bg-slate-950 px-3 py-0.5 rounded-xl border border-white/15">
                {snapshot.roomCode}
              </span>
            </div>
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

        {/* Two Player Room Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {([1, 2] as PlayerId[]).map((pid) => {
            const peer = snapshot.peers[pid];
            const isMe = snapshot.myPlayerId === pid;

            return (
              <section
                key={pid}
                className={`rounded-3xl p-5 border backdrop-blur-md flex flex-col gap-4 shadow-xl transition ${
                  isMe
                    ? 'bg-slate-900/85 border-emerald-400/45'
                    : 'bg-slate-900/65 border-white/10'
                }`}
              >
                {/* Slot Header */}
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-black border shrink-0 ${
                        pid === 1
                          ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                          : 'bg-sky-400 text-slate-950 border-sky-200'
                      }`}
                    >
                      P{pid}
                    </span>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-white">
                          {peer ? peer.name : to.waitingOpponent}
                        </span>
                        {isMe && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/35">
                            {to.youTag}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {pid === 1 ? to.hostTag : to.guestTag}
                      </span>
                    </div>
                  </div>

                  {peer ? (
                    <span
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${
                        peer.ready
                          ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                          : 'bg-slate-800 border-white/10 text-slate-300'
                      }`}
                    >
                      {peer.ready ? to.readyBadge : to.notReadyBadge}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
                      {to.waitingOpponent}
                    </span>
                  )}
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
                ) : (
                  <div className="flex flex-col gap-3">
                    {profiles.map((char) => {
                      const isPicked = peer.character === char.id;
                      const theme =
                        char.id === 'lawrence'
                          ? {
                              picked: 'bg-orange-950/45 border-orange-400 shadow-[0_0_20px_rgba(249,115,22,0.2)]',
                              iconBox: 'bg-orange-500/20 border-orange-400/50 text-orange-300',
                              tag: 'bg-orange-500/20 text-orange-200 border-orange-400/35',
                              check: 'bg-orange-500 border-orange-300 text-slate-950',
                              dot: 'bg-orange-400',
                            }
                          : char.id === 'yun'
                            ? {
                                picked: 'bg-violet-950/45 border-violet-400 shadow-[0_0_20px_rgba(167,139,250,0.22)]',
                                iconBox: 'bg-violet-500/20 border-violet-400/50 text-violet-300',
                                tag: 'bg-violet-500/20 text-violet-200 border-violet-400/35',
                                check: 'bg-violet-400 border-violet-200 text-slate-950',
                                dot: 'bg-violet-400',
                              }
                            : char.id === 'rudeus'
                              ? {
                                  picked: 'bg-teal-950/45 border-teal-400 shadow-[0_0_20px_rgba(45,212,191,0.22)]',
                                  iconBox: 'bg-teal-500/20 border-teal-400/50 text-teal-300',
                                  tag: 'bg-teal-500/20 text-teal-200 border-teal-400/35',
                                  check: 'bg-teal-400 border-teal-200 text-slate-950',
                                  dot: 'bg-teal-400',
                                }
                              : {
                                picked: 'bg-sky-950/45 border-sky-400 shadow-[0_0_20px_rgba(56,189,248,0.2)]',
                                iconBox: 'bg-sky-500/20 border-sky-400/50 text-sky-300',
                                tag: 'bg-sky-500/20 text-sky-200 border-sky-400/35',
                                check: 'bg-sky-400 border-sky-200 text-slate-950',
                                dot: 'bg-sky-400',
                              };

                      return (
                        <button
                          key={char.id}
                          type="button"
                          disabled={!isMe || peer.ready}
                          onClick={() => handleSelectMyCharacter(char.id)}
                          className={`text-left rounded-2xl p-3.5 border transition-all duration-200 ${
                            isMe && !peer.ready
                              ? 'cursor-pointer'
                              : 'cursor-default'
                          } ${
                            isPicked
                              ? theme.picked
                              : 'bg-slate-950/55 border-white/10 opacity-65 hover:opacity-90'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <div
                                className={`w-9 h-9 rounded-xl flex items-center justify-center border shrink-0 ${theme.iconBox}`}
                              >
                                {char.id === 'lawrence' ? (
                                  <Flame className="w-5 h-5" />
                                ) : char.id === 'yun' ? (
                                  <Ghost className="w-5 h-5" />
                                ) : char.id === 'rudeus' ? (
                                  <Layers className="w-5 h-5" />
                                ) : (
                                  <Eye className="w-5 h-5" />
                                )}
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-black text-white">
                                    {char.name}
                                  </span>
                                  <span
                                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${theme.tag}`}
                                  >
                                    {char.skillName}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-400">
                                  {char.roleTag}
                                </p>
                              </div>
                            </div>

                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center border shrink-0 ${
                                isPicked
                                  ? theme.check
                                  : 'bg-slate-900 border-white/15 text-transparent'
                              }`}
                            >
                              <Check className="w-3 h-3 stroke-[3]" />
                            </span>
                          </div>

                          <ul className="mt-2 space-y-1 text-[11px] text-slate-300/90">
                            {char.bullets.map((line, i) => (
                              <li key={i} className="flex items-start gap-1.5">
                                <span
                                  className={`mt-1 w-1.5 h-1.5 rounded-full shrink-0 ${theme.dot}`}
                                />
                                <span>{line}</span>
                              </li>
                            ))}
                          </ul>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>

        {/* Bottom Ready / Start Match Bar */}
        <div className="bg-slate-900/75 border border-white/10 rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-4 shadow-lg">
          <div className="text-xs text-slate-300 font-medium">
            {bothReady
              ? snapshot.isHost
                ? to.readyBadge + '!'
                : to.waitingHostStart
              : to.waitingBothReady}
          </div>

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
              onClick={handleJoinRoom}
              className="px-6 py-3 rounded-2xl bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-sm transition cursor-pointer flex items-center gap-1.5 shrink-0"
            >
              {isConnecting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {to.joiningBtn}
                </>
              ) : (
                to.joinRoomBtn
              )}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
