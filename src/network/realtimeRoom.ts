import type { RealtimeChannel } from '@supabase/supabase-js';
import type { CharacterId, PlayerId, RuleMode } from '../types/game';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';
import {
  MAX_SPECTATORS,
  type RealtimeBroadcastMap,
  type RoomErrorCode,
  type RoomPeerRole,
  type RoomPeerState,
  type RoomSnapshot,
} from './types';

/** Unambiguous 6-character alphabet (omits 0, O, 1, I) */
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(length = 6): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

export function buildInviteUrl(roomCode: string): string {
  if (typeof window === 'undefined') return `?room=${roomCode}`;
  const url = new URL(window.location.href);
  url.searchParams.set('room', roomCode);
  return url.toString();
}

export function readRoomCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('room');
  if (!raw) return null;
  const normalized = normalizeRoomCode(raw);
  return normalized.length > 0 ? normalized : null;
}

function createClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `client-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

type SnapshotListener = (snapshot: RoomSnapshot) => void;
type BroadcastHandler<K extends keyof RealtimeBroadcastMap> = (
  payload: RealtimeBroadcastMap[K]
) => void;

/**
 * Pure frontend Supabase Realtime (Broadcast + Presence) room service.
 * Manages 2-player rooms (`pool-room-${roomCode}`) with strict capacity checks,
 * live character/ready sync, disconnect detection, and typed broadcast events.
 */
/** Generous per-attempt Realtime subscribe timeout (18s) for cold starts & slow networks */
const SUBSCRIBE_TIMEOUT_MS = 18000;
/** Number of silent retries after initial failure (total attempts = 1 + 2 = 3) */
const MAX_SILENT_RETRIES = 2;
/** Delay before each silent retry (ms) */
const RETRY_DELAY_MS = 1200;
/** Max wait for initial Presence sync echo after SUBSCRIBED */
const INITIAL_PRESENCE_WAIT_MS = 1800;
/** Grace period before showing opponentDisconnected (absorbs transient Presence/WS hiccups) */
const DISCONNECT_GRACE_MS = 6000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export class RealtimeRoomService {
  private channel: RealtimeChannel | null = null;
  private myClientId = createClientId();
  private myProfile: RoomPeerState | null = null;
  private hadOpponentConnected = false;
  /** In-flight handshake lock preventing concurrent create/join clicks from aborting an active socket */
  private isConnecting = false;
  /** Monotonic session token so explicit leave() cleanly aborts any pending retry loop */
  private connectSessionId = 0;
  /** Grace timer delaying opponentDisconnected so brief Presence flickers self-heal */
  private disconnectGraceTimer: number | null = null;
  /** Timestamp of last broadcast received from a remote peer */
  private lastRemoteBroadcastAt = 0;
  /** Cleanup for window visibility/online auto-retrack listeners */
  private lifecycleCleanup: (() => void) | null = null;

  private snapshot: RoomSnapshot = {
    status: 'idle',
    roomCode: null,
    myClientId: this.myClientId,
    myRole: null,
    myPlayerId: null,
    peers: {},
    spectators: [],
    isHost: false,
    error: null,
    opponentDisconnected: false,
  };

  private snapshotListeners = new Set<SnapshotListener>();
  private broadcastListeners = new Map<
    keyof RealtimeBroadcastMap,
    Set<(payload: unknown) => void>
  >();

  public getSnapshot(): RoomSnapshot {
    return {
      ...this.snapshot,
      peers: { ...this.snapshot.peers },
      spectators: [...this.snapshot.spectators],
    };
  }

  public onSnapshot(listener: SnapshotListener): () => void {
    this.snapshotListeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.snapshotListeners.delete(listener);
    };
  }

  public onBroadcast<K extends keyof RealtimeBroadcastMap>(
    event: K,
    handler: BroadcastHandler<K>
  ): () => void {
    let set = this.broadcastListeners.get(event);
    if (!set) {
      set = new Set();
      this.broadcastListeners.set(event, set);
    }
    const wrapped = handler as (payload: unknown) => void;
    set.add(wrapped);
    return () => {
      set?.delete(wrapped);
    };
  }

  private emitSnapshot(patch: Partial<RoomSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    const snap = this.getSnapshot();
    for (const listener of this.snapshotListeners) {
      listener(snap);
    }
  }

  /**
   * Creates a new 6-character room and joins as Player 1 (Host, breaks first).
   */
  public async createRoom(profile: {
    name: string;
    character: CharacterId;
    ruleMode?: RuleMode;
  }): Promise<{ ok: boolean; roomCode?: string; error?: RoomErrorCode }> {
    const code = generateRoomCode(6);
    return this.connectToRoom(code, 'create', profile);
  }

  /**
   * Joins an existing 6-character room as Player 2, or automatically enters the
   * Spectator Bench (max 3) if 2 players are already seated or `preferredRole === 'spectator'`.
   * Rejects with `room_full` if all player & spectator seats are occupied, or `room_not_found` if empty.
   */
  public async joinRoom(
    rawCode: string,
    profile: {
      name: string;
      character: CharacterId;
      ruleMode?: RuleMode;
      preferredRole?: RoomPeerRole;
    }
  ): Promise<{ ok: boolean; roomCode?: string; error?: RoomErrorCode }> {
    const code = normalizeRoomCode(rawCode);
    if (code.length < 4) {
      this.emitSnapshot({ status: 'error', error: 'invalid_code' });
      return { ok: false, error: 'invalid_code' };
    }
    return this.connectToRoom(code, 'join', profile);
  }

  private async cleanupChannelSilently(ch: RealtimeChannel | null): Promise<void> {
    if (!ch) return;
    if (this.channel === ch) {
      this.channel = null;
    }
    try {
      await ch.untrack();
    } catch {
      // Ignore untrack errors on failed/closed channels
    }
    const supabase = getSupabaseClient();
    if (supabase) {
      try {
        await supabase.removeChannel(ch);
      } catch {
        // Ignore removeChannel errors
      }
    }
  }

  private async connectToRoom(
    roomCode: string,
    mode: 'create' | 'join',
    profile: {
      name: string;
      character: CharacterId;
      ruleMode?: RuleMode;
      preferredRole?: RoomPeerRole;
    }
  ): Promise<{ ok: boolean; roomCode?: string; error?: RoomErrorCode }> {
    // Re-entrancy guard: never interrupt an in-flight WebSocket handshake
    if (this.isConnecting) {
      return { ok: false };
    }

    if (!isSupabaseConfigured()) {
      this.emitSnapshot({ status: 'error', error: 'not_configured' });
      return { ok: false, error: 'not_configured' };
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      this.emitSnapshot({ status: 'error', error: 'not_configured' });
      return { ok: false, error: 'not_configured' };
    }

    this.isConnecting = true;
    const sessionId = ++this.connectSessionId;

    try {
      // Clean up any previously connected channel only when one exists
      if (this.channel) {
        await this.cleanupChannelSilently(this.channel);
      }
      if (sessionId !== this.connectSessionId) {
        return { ok: false };
      }

      this.myProfile = null;
      this.hadOpponentConnected = false;
      this.emitSnapshot({
        status: 'connecting',
        roomCode,
        myRole: null,
        myPlayerId: null,
        peers: {},
        spectators: [],
        isHost: mode === 'create',
        error: null,
        opponentDisconnected: false,
      });

      const channelName = `pool-room-${roomCode}`;
      const eventNames: Array<keyof RealtimeBroadcastMap> = [
        'match_start',
        'aim_update',
        'ball_in_hand_update',
        'shot_execute',
        'turn_settled',
        'rematch_ready',
        'return_to_room',
        'surrender',
        'mikasa_anchor_action',
        'rudeus_select_cue',
        'presence_ping',
        'spectator_sync_request',
        'spectator_sync_state',
      ];

      let activeChannel: RealtimeChannel | null = null;
      let firstSyncPromise: Promise<void> = Promise.resolve();

      // Silent retry loop: tolerates cold-start WebSocket drops / transient TIMED_OUT / CHANNEL_ERROR
      for (let attempt = 0; attempt <= MAX_SILENT_RETRIES; attempt++) {
        if (sessionId !== this.connectSessionId) {
          return { ok: false };
        }

        const channel = supabase.channel(channelName, {
          config: {
            presence: { key: this.myClientId },
            broadcast: { self: false },
          },
        });
        this.channel = channel;

        for (const ev of eventNames) {
          channel.on('broadcast', { event: ev }, ({ payload }) => {
            this.lastRemoteBroadcastAt = Date.now();
            // Any live broadcast proves the remote peer is still connected: heal false disconnects
            if (ev === 'presence_ping') {
              if (this.channel === channel && this.myProfile) {
                void channel.track(this.myProfile).catch(() => {});
              }
            }
            if (this.disconnectGraceTimer !== null) {
              window.clearTimeout(this.disconnectGraceTimer);
              this.disconnectGraceTimer = null;
            }
            if (this.snapshot.opponentDisconnected) {
              this.emitSnapshot({ opponentDisconnected: false });
            }
            const set = this.broadcastListeners.get(ev);
            if (!set) return;
            for (const handler of set) {
              handler(payload);
            }
          });
        }

        let resolveFirstSync: (() => void) | null = null;
        firstSyncPromise = new Promise<void>((resolve) => {
          resolveFirstSync = resolve;
        });

        channel.on('presence', { event: 'sync' }, () => {
          if (resolveFirstSync) {
            const fn = resolveFirstSync;
            resolveFirstSync = null;
            fn();
          }
          this.syncPresenceState();
        });

        const subscribeResult = await new Promise<'SUBSCRIBED' | 'ERROR'>((resolve) => {
          let settled = false;
          const timer = window.setTimeout(() => {
            if (!settled) {
              settled = true;
              resolve('ERROR');
            }
          }, SUBSCRIBE_TIMEOUT_MS);

          channel.subscribe((status) => {
            // After initial connect, Supabase may silently reconnect the socket and fire SUBSCRIBED again.
            // Presence is NOT auto-retracked by Supabase on reconnect, so we MUST re-track here!
            if (settled) {
              if (status === 'SUBSCRIBED' && this.channel === channel && this.myProfile) {
                void channel.track(this.myProfile).catch(() => {});
              }
              return;
            }
            if (status === 'SUBSCRIBED') {
              settled = true;
              window.clearTimeout(timer);
              resolve('SUBSCRIBED');
            } else if (
              status === 'CHANNEL_ERROR' ||
              status === 'TIMED_OUT' ||
              status === 'CLOSED'
            ) {
              settled = true;
              window.clearTimeout(timer);
              resolve('ERROR');
            }
          });
        });

        // If user cancelled / switched mode while awaiting handshake, abort cleanly
        if (sessionId !== this.connectSessionId) {
          await this.cleanupChannelSilently(channel);
          return { ok: false };
        }

        if (subscribeResult === 'SUBSCRIBED') {
          activeChannel = channel;
          break;
        }

        // Failed attempt: clean up failed channel silently without flashing an error banner
        await this.cleanupChannelSilently(channel);
        if (attempt < MAX_SILENT_RETRIES) {
          await sleep(RETRY_DELAY_MS);
        }
      }

      if (!activeChannel) {
        this.emitSnapshot({
          status: 'error',
          roomCode: null,
          error: 'connection_failed',
        });
        return { ok: false, error: 'connection_failed' };
      }

      // Wait briefly for initial Presence state from Supabase so we see existing occupants
      await Promise.race([
        firstSyncPromise,
        sleep(INITIAL_PRESENCE_WAIT_MS),
      ]);

      if (sessionId !== this.connectSessionId) {
        await this.cleanupChannelSilently(activeChannel);
        return { ok: false };
      }

      const existingPeers = this.extractPresencePeers().filter(
        (p) => p.clientId !== this.myClientId
      );
      const existingPlayers = existingPeers.filter(
        (p) => p.role !== 'spectator' && (p.playerId === 1 || p.playerId === 2)
      );
      const existingSpectators = existingPeers.filter((p) => p.role === 'spectator');

      let assignedRole: RoomPeerRole = 'player';
      let assignedPlayerId: PlayerId | null = 1;

      if (mode === 'join') {
        if (existingPeers.length === 0) {
          await this.cleanupChannelSilently(activeChannel);
          this.emitSnapshot({ status: 'error', roomCode: null, error: 'room_not_found' });
          return { ok: false, error: 'room_not_found' };
        }
        const wantsSpectate =
          profile.preferredRole === 'spectator' || existingPlayers.length >= 2;
        if (wantsSpectate) {
          if (existingSpectators.length >= MAX_SPECTATORS) {
            await this.cleanupChannelSilently(activeChannel);
            this.emitSnapshot({ status: 'error', roomCode: null, error: 'room_full' });
            return { ok: false, error: 'room_full' };
          }
          assignedRole = 'spectator';
          assignedPlayerId = null;
        } else {
          assignedRole = 'player';
          assignedPlayerId = existingPlayers.some((p) => p.playerId === 1) ? 2 : 1;
        }
      }

      this.myProfile = {
        clientId: this.myClientId,
        role: assignedRole,
        playerId: assignedPlayerId,
        name:
          profile.name.trim() ||
          (assignedRole === 'spectator'
            ? `观众 ${existingSpectators.length + 1}`
            : assignedPlayerId === 1
              ? 'P1'
              : 'P2'),
        character: profile.character,
        ready: false,
        joinedAt: Date.now(),
        ruleMode: profile.ruleMode ?? 'eight_ball',
      };

      const trackStatus = await activeChannel.track(this.myProfile);
      if (sessionId !== this.connectSessionId) {
        await this.cleanupChannelSilently(activeChannel);
        return { ok: false };
      }
      if (trackStatus !== 'ok') {
        await this.cleanupChannelSilently(activeChannel);
        this.emitSnapshot({
          status: 'error',
          roomCode: null,
          error: 'connection_failed',
        });
        return { ok: false, error: 'connection_failed' };
      }

      this.emitSnapshot({
        status: 'connected',
        roomCode,
        myRole: assignedRole,
        myPlayerId: assignedPlayerId,
        isHost: assignedRole === 'player' && assignedPlayerId === 1,
        error: null,
        opponentDisconnected: false,
      });
      this.installLifecycleRetrack();
      this.syncPresenceState();

      if (assignedRole === 'spectator') {
        // If a match is already underway, ask the host for a live board snapshot
        void this.broadcast('spectator_sync_request', {
          requesterClientId: this.myClientId,
        });
      }

      return { ok: true, roomCode };
    } finally {
      if (sessionId === this.connectSessionId) {
        this.isConnecting = false;
      }
    }
  }

  private extractPresencePeers(): RoomPeerState[] {
    if (!this.channel) return [];
    const rawState = this.channel.presenceState<RoomPeerState>();
    const list: RoomPeerState[] = [];

    for (const entries of Object.values(rawState)) {
      if (!entries || entries.length === 0) continue;
      // Pick the latest presence entry for each client key
      const latest = entries[entries.length - 1];
      if (
        latest &&
        latest.clientId &&
        (latest.role === 'spectator' || latest.playerId === 1 || latest.playerId === 2)
      ) {
        list.push(latest);
      }
    }

    return list.sort((a, b) =>
      a.joinedAt !== b.joinedAt
        ? a.joinedAt - b.joinedAt
        : a.clientId.localeCompare(b.clientId)
    );
  }

  private syncPresenceState(): void {
    if (!this.channel || !this.myProfile) return;

    const allPeers = this.extractPresencePeers();
    const playerPeers = allPeers.filter(
      (p) => p.role !== 'spectator' && (p.playerId === 1 || p.playerId === 2)
    );
    const spectatorPeers = allPeers.filter((p) => p.role === 'spectator');

    // Race-condition overflow guard for players (>2): demote to spectator if seat open, else leave
    if (this.myProfile.role !== 'spectator' && playerPeers.length > 2) {
      const myRank = playerPeers.findIndex((p) => p.clientId === this.myClientId);
      if (myRank >= 2) {
        if (spectatorPeers.length < MAX_SPECTATORS) {
          this.myProfile = {
            ...this.myProfile,
            role: 'spectator',
            playerId: null,
            ready: false,
          };
          void this.channel.track(this.myProfile);
          this.emitSnapshot({
            myRole: 'spectator',
            myPlayerId: null,
            isHost: false,
          });
        } else {
          void this.leave().then(() => {
            this.emitSnapshot({ status: 'error', error: 'room_full' });
          });
          return;
        }
      }
    }

    // Race-condition overflow guard for spectators (> MAX_SPECTATORS)
    if (this.myProfile.role === 'spectator' && spectatorPeers.length > MAX_SPECTATORS) {
      const mySpecRank = spectatorPeers.findIndex((p) => p.clientId === this.myClientId);
      if (mySpecRank >= MAX_SPECTATORS) {
        void this.leave().then(() => {
          this.emitSnapshot({ status: 'error', error: 'room_full' });
        });
        return;
      }
    }

    const peersBySlot: Partial<Record<PlayerId, RoomPeerState>> = {};
    for (const p of playerPeers.slice(0, 2)) {
      if (p.playerId !== 1 && p.playerId !== 2) continue;
      if (!peersBySlot[p.playerId]) {
        peersBySlot[p.playerId] = p;
      } else {
        const fallbackSlot: PlayerId = p.playerId === 1 ? 2 : 1;
        peersBySlot[fallbackSlot] = { ...p, playerId: fallbackSlot };
      }
    }

    const spectatorsList = spectatorPeers.slice(0, MAX_SPECTATORS);

    // Ensure our own local profile is always visible immediately even before echo
    if (this.myProfile.role === 'spectator') {
      if (!spectatorsList.some((s) => s.clientId === this.myClientId)) {
        spectatorsList.push(this.myProfile);
      }
    } else if (this.myProfile.playerId && !peersBySlot[this.myProfile.playerId]) {
      peersBySlot[this.myProfile.playerId] = this.myProfile;
    }

    let opponentDisconnected = this.snapshot.opponentDisconnected;
    if (this.myProfile.role !== 'spectator' && this.myProfile.playerId !== null) {
      const opponentId: PlayerId = this.myProfile.playerId === 1 ? 2 : 1;
      const hasOpponentNow = Boolean(peersBySlot[opponentId]);
      if (hasOpponentNow) {
        this.hadOpponentConnected = true;
        if (this.disconnectGraceTimer !== null) {
          window.clearTimeout(this.disconnectGraceTimer);
          this.disconnectGraceTimer = null;
        }
        opponentDisconnected = false;
      } else if (this.hadOpponentConnected) {
        // Don't immediately pop up disconnect on transient Presence flickers:
        // proactively ping the room so a silently reconnected peer re-tracks immediately,
        // and only flag opponentDisconnected if still absent after DISCONNECT_GRACE_MS.
        const recentlyHeardBroadcast =
          Date.now() - this.lastRemoteBroadcastAt < DISCONNECT_GRACE_MS;
        if (recentlyHeardBroadcast) {
          opponentDisconnected = false;
        }
        if (this.disconnectGraceTimer === null && !opponentDisconnected) {
          void this.refreshPresence();
          this.disconnectGraceTimer = window.setTimeout(() => {
            this.disconnectGraceTimer = null;
            if (!this.channel || !this.myProfile) return;
            const latestPeers = this.extractPresencePeers().filter(
              (p) => p.role !== 'spectator' && (p.playerId === 1 || p.playerId === 2)
            );
            const oppStillMissing = !latestPeers.some(
              (p) => p.clientId !== this.myClientId
            );
            const heardRecently =
              Date.now() - this.lastRemoteBroadcastAt < DISCONNECT_GRACE_MS;
            if (oppStillMissing && !heardRecently && this.hadOpponentConnected) {
              this.emitSnapshot({ opponentDisconnected: true });
            }
          }, DISCONNECT_GRACE_MS);
        }
      } else {
        opponentDisconnected = false;
      }
    } else {
      opponentDisconnected = false;
    }

    this.emitSnapshot({
      myRole: this.myProfile.role ?? 'player',
      myPlayerId: this.myProfile.playerId,
      isHost: this.myProfile.role !== 'spectator' && this.myProfile.playerId === 1,
      peers: peersBySlot,
      spectators: spectatorsList,
      opponentDisconnected,
    });
  }

  private installLifecycleRetrack(): void {
    this.removeLifecycleRetrack();
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const onRecover = () => {
      if (document.visibilityState === 'visible') {
        void this.refreshPresence();
      }
    };
    const onOnline = () => {
      void this.refreshPresence();
    };
    document.addEventListener('visibilitychange', onRecover);
    window.addEventListener('online', onOnline);
    this.lifecycleCleanup = () => {
      document.removeEventListener('visibilitychange', onRecover);
      window.removeEventListener('online', onOnline);
    };
  }

  private removeLifecycleRetrack(): void {
    if (this.lifecycleCleanup) {
      this.lifecycleCleanup();
      this.lifecycleCleanup = null;
    }
  }

  /**
   * Re-tracks our own Presence entry and pings the room so any silently reconnected
   * peer also re-tracks immediately. Useful for auto-healing and manual "Retry Sync".
   */
  public async refreshPresence(): Promise<void> {
    if (!this.channel || !this.myProfile || this.snapshot.status !== 'connected') return;
    try {
      await this.channel.track(this.myProfile);
    } catch {
      // Ignore transient track error
    }
    try {
      await this.broadcast('presence_ping', {
        senderClientId: this.myClientId,
        timestamp: Date.now(),
      });
    } catch {
      // Ignore transient broadcast error
    }
  }

  /**
   * Switches the local client between a Player seat and the Spectator Bench while in the lobby.
   */
  public async switchRole(targetRole: RoomPeerRole): Promise<boolean> {
    if (!this.channel || !this.myProfile) return false;
    const snap = this.getSnapshot();
    if (targetRole === 'spectator') {
      if (this.myProfile.role === 'spectator') return true;
      if (snap.spectators.length >= MAX_SPECTATORS) return false;
      this.hadOpponentConnected = false;
      this.myProfile = {
        ...this.myProfile,
        role: 'spectator',
        playerId: null,
        ready: false,
      };
    } else {
      if (this.myProfile.role !== 'spectator') return true;
      const openSlot: PlayerId | null = !snap.peers[1] ? 1 : !snap.peers[2] ? 2 : null;
      if (!openSlot) return false;
      this.hadOpponentConnected = false;
      this.myProfile = {
        ...this.myProfile,
        role: 'player',
        playerId: openSlot,
        ready: false,
      };
    }
    this.syncPresenceState();
    await this.channel.track(this.myProfile);
    return true;
  }

  /**
   * Updates the local player's name, character, or ready status and syncs via Presence.
   */
  public async updateMyProfile(
    patch: Partial<Pick<RoomPeerState, 'name' | 'character' | 'ready' | 'ruleMode'>>
  ): Promise<void> {
    if (!this.channel || !this.myProfile) return;
    this.myProfile = {
      ...this.myProfile,
      ...patch,
    };
    // Optimistically reflect locally and push to Supabase Presence
    this.syncPresenceState();
    await this.channel.track(this.myProfile);
  }

  /**
   * Broadcasts a typed Realtime event to the other player in the room.
   */
  public async broadcast<K extends keyof RealtimeBroadcastMap>(
    event: K,
    payload: RealtimeBroadcastMap[K]
  ): Promise<void> {
    if (!this.channel || this.snapshot.status !== 'connected') return;
    await this.channel.send({
      type: 'broadcast',
      event,
      payload,
    });
  }

  /**
   * Cleanly leaves the current room and removes the Supabase Realtime channel.
   */
  public async leave(): Promise<void> {
    // Invalidate any in-flight connect/retry loop cleanly
    this.connectSessionId++;
    this.isConnecting = false;
    if (this.disconnectGraceTimer !== null) {
      window.clearTimeout(this.disconnectGraceTimer);
      this.disconnectGraceTimer = null;
    }
    this.removeLifecycleRetrack();
    const ch = this.channel;
    this.channel = null;
    this.myProfile = null;
    this.hadOpponentConnected = false;

    if (ch) {
      await this.cleanupChannelSilently(ch);
    }

    if (this.snapshot.status !== 'idle' || this.snapshot.roomCode !== null || this.snapshot.error !== null) {
      this.emitSnapshot({
        status: 'idle',
        roomCode: null,
        myRole: null,
        myPlayerId: null,
        peers: {},
        spectators: [],
        isHost: false,
        error: null,
        opponentDisconnected: false,
      });
    }
  }
}

export const realtimeRoom = new RealtimeRoomService();
