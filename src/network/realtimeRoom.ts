import type { RealtimeChannel } from '@supabase/supabase-js';
import type { CharacterId, PlayerId } from '../types/game';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';
import type {
  RealtimeBroadcastMap,
  RoomErrorCode,
  RoomPeerState,
  RoomSnapshot,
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
export class RealtimeRoomService {
  private channel: RealtimeChannel | null = null;
  private myClientId = createClientId();
  private myProfile: RoomPeerState | null = null;
  private hadOpponentConnected = false;

  private snapshot: RoomSnapshot = {
    status: 'idle',
    roomCode: null,
    myClientId: this.myClientId,
    myPlayerId: null,
    peers: {},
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
  }): Promise<{ ok: boolean; roomCode?: string; error?: RoomErrorCode }> {
    const code = generateRoomCode(6);
    return this.connectToRoom(code, 'create', profile);
  }

  /**
   * Joins an existing 6-character room as Player 2.
   * Rejects with `room_full` if 2 players are already present, or `room_not_found` if empty.
   */
  public async joinRoom(
    rawCode: string,
    profile: { name: string; character: CharacterId }
  ): Promise<{ ok: boolean; roomCode?: string; error?: RoomErrorCode }> {
    const code = normalizeRoomCode(rawCode);
    if (code.length < 4) {
      this.emitSnapshot({ status: 'error', error: 'invalid_code' });
      return { ok: false, error: 'invalid_code' };
    }
    return this.connectToRoom(code, 'join', profile);
  }

  private async connectToRoom(
    roomCode: string,
    mode: 'create' | 'join',
    profile: { name: string; character: CharacterId }
  ): Promise<{ ok: boolean; roomCode?: string; error?: RoomErrorCode }> {
    if (!isSupabaseConfigured()) {
      this.emitSnapshot({ status: 'error', error: 'not_configured' });
      return { ok: false, error: 'not_configured' };
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      this.emitSnapshot({ status: 'error', error: 'not_configured' });
      return { ok: false, error: 'not_configured' };
    }

    // Leave any existing channel cleanly before connecting to a new one
    await this.leave();

    this.hadOpponentConnected = false;
    this.emitSnapshot({
      status: 'connecting',
      roomCode,
      myPlayerId: null,
      peers: {},
      isHost: mode === 'create',
      error: null,
      opponentDisconnected: false,
    });

    const channelName = `pool-room-${roomCode}`;
    const channel = supabase.channel(channelName, {
      config: {
        presence: { key: this.myClientId },
        broadcast: { self: false },
      },
    });
    this.channel = channel;

    // Wire all typed broadcast events
    const eventNames: Array<keyof RealtimeBroadcastMap> = [
      'match_start',
      'aim_update',
      'ball_in_hand_update',
      'shot_execute',
      'turn_settled',
      'rematch_ready',
      'return_to_room',
      'surrender',
    ];
    for (const ev of eventNames) {
      channel.on('broadcast', { event: ev }, ({ payload }) => {
        const set = this.broadcastListeners.get(ev);
        if (!set) return;
        for (const handler of set) {
          handler(payload);
        }
      });
    }

    // Track presence syncs
    let resolveFirstSync: (() => void) | null = null;
    const firstSyncPromise = new Promise<void>((resolve) => {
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

    // Subscribe to the Realtime channel
    const subscribeResult = await new Promise<'SUBSCRIBED' | 'ERROR'>((resolve) => {
      let settled = false;
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve('ERROR');
        }
      }, 8000);

      channel.subscribe((status) => {
        if (settled) return;
        if (status === 'SUBSCRIBED') {
          settled = true;
          window.clearTimeout(timer);
          resolve('SUBSCRIBED');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          settled = true;
          window.clearTimeout(timer);
          resolve('ERROR');
        }
      });
    });

    if (subscribeResult !== 'SUBSCRIBED') {
      await this.leave();
      this.emitSnapshot({ status: 'error', error: 'connection_failed' });
      return { ok: false, error: 'connection_failed' };
    }

    // Wait briefly for initial Presence state from Supabase so we see existing occupants
    await Promise.race([
      firstSyncPromise,
      new Promise<void>((resolve) => window.setTimeout(resolve, 750)),
    ]);

    const existingPeers = this.extractPresencePeers().filter(
      (p) => p.clientId !== this.myClientId
    );

    if (mode === 'join') {
      if (existingPeers.length >= 2) {
        await this.leave();
        this.emitSnapshot({ status: 'error', error: 'room_full' });
        return { ok: false, error: 'room_full' };
      }
      if (existingPeers.length === 0) {
        await this.leave();
        this.emitSnapshot({ status: 'error', error: 'room_not_found' });
        return { ok: false, error: 'room_not_found' };
      }
    }

    const assignedPlayerId: PlayerId =
      mode === 'create'
        ? 1
        : existingPeers.some((p) => p.playerId === 1)
          ? 2
          : 1;

    this.myProfile = {
      clientId: this.myClientId,
      playerId: assignedPlayerId,
      name: profile.name.trim() || (assignedPlayerId === 1 ? 'P1' : 'P2'),
      character: profile.character,
      ready: false,
      joinedAt: Date.now(),
    };

    const trackStatus = await channel.track(this.myProfile);
    if (trackStatus !== 'ok') {
      await this.leave();
      this.emitSnapshot({ status: 'error', error: 'connection_failed' });
      return { ok: false, error: 'connection_failed' };
    }

    this.emitSnapshot({
      status: 'connected',
      roomCode,
      myPlayerId: assignedPlayerId,
      isHost: assignedPlayerId === 1,
      error: null,
      opponentDisconnected: false,
    });
    this.syncPresenceState();

    return { ok: true, roomCode };
  }

  private extractPresencePeers(): RoomPeerState[] {
    if (!this.channel) return [];
    const rawState = this.channel.presenceState<RoomPeerState>();
    const list: RoomPeerState[] = [];

    for (const entries of Object.values(rawState)) {
      if (!entries || entries.length === 0) continue;
      // Pick the latest presence entry for each client key
      const latest = entries[entries.length - 1];
      if (latest && latest.clientId && (latest.playerId === 1 || latest.playerId === 2)) {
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

    // Race-condition overflow guard: if >2 clients somehow joined simultaneously,
    // anyone ranked 3rd+ by (joinedAt, clientId) leaves cleanly with `room_full`.
    if (allPeers.length > 2) {
      const myRank = allPeers.findIndex((p) => p.clientId === this.myClientId);
      if (myRank >= 2) {
        void this.leave().then(() => {
          this.emitSnapshot({ status: 'error', error: 'room_full' });
        });
        return;
      }
    }

    const peersBySlot: Partial<Record<PlayerId, RoomPeerState>> = {};
    for (const p of allPeers.slice(0, 2)) {
      if (!peersBySlot[p.playerId]) {
        peersBySlot[p.playerId] = p;
      } else {
        const fallbackSlot: PlayerId = p.playerId === 1 ? 2 : 1;
        peersBySlot[fallbackSlot] = { ...p, playerId: fallbackSlot };
      }
    }

    // Ensure our own local profile is always visible immediately even before echo
    if (!peersBySlot[this.myProfile.playerId]) {
      peersBySlot[this.myProfile.playerId] = this.myProfile;
    }

    const opponentId: PlayerId = this.myProfile.playerId === 1 ? 2 : 1;
    const hasOpponentNow = Boolean(peersBySlot[opponentId]);
    if (hasOpponentNow) {
      this.hadOpponentConnected = true;
    }

    const opponentDisconnected = this.hadOpponentConnected && !hasOpponentNow;

    this.emitSnapshot({
      peers: peersBySlot,
      opponentDisconnected,
    });
  }

  /**
   * Updates the local player's name, character, or ready status and syncs via Presence.
   */
  public async updateMyProfile(
    patch: Partial<Pick<RoomPeerState, 'name' | 'character' | 'ready'>>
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
    const ch = this.channel;
    this.channel = null;
    this.myProfile = null;
    this.hadOpponentConnected = false;

    if (ch) {
      try {
        await ch.untrack();
      } catch {
        // Ignore untrack error if already disconnected
      }
      const supabase = getSupabaseClient();
      if (supabase) {
        try {
          await supabase.removeChannel(ch);
        } catch {
          // Ignore removeChannel error
        }
      }
    }

    this.emitSnapshot({
      status: 'idle',
      roomCode: null,
      myPlayerId: null,
      peers: {},
      isHost: false,
      error: null,
      opponentDisconnected: false,
    });
  }
}

export const realtimeRoom = new RealtimeRoomService();
