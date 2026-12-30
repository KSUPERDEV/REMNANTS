import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { calculateMmrDelta, getRankTier, type RankTier } from '../game/ranking';
import { serializeReplayCommandsSafe } from '../game/simulation';
import type { FpsLimit, GameMode, MapId, NationId, ReplayData } from '../game/types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: { providerId?: string | null; email?: string | null }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export interface PlayerProfile {
  uid: string;
  callsign: string;
  nation: NationId;
  mmr: number;
  rankTier: RankTier;
  wins: number;
  losses: number;
  matchesPlayed: number;
  favoriteMap: MapId;
  preferredFps: FpsLimit;
}

export interface LeaderboardRow {
  uid: string;
  callsign: string;
  nation: NationId;
  mmr: number;
  rankTier: RankTier;
  wins: number;
  losses: number;
}

const LOCAL_REPLAYS_KEY = 'remnants_local_replays_v1';
const LOCAL_FPS_KEY = 'remnants_fps_limit_v1';

export function loadSavedFps(): FpsLimit {
  try {
    const raw = Number(localStorage.getItem(LOCAL_FPS_KEY));
    if (raw === 15 || raw === 30 || raw === 60 || raw === 120) return raw;
  } catch {
    // ignore storage errors
  }
  return 60;
}

export function savePreferredFpsLocal(fps: FpsLimit) {
  try {
    localStorage.setItem(LOCAL_FPS_KEY, String(fps));
  } catch {
    // ignore
  }
}

export function getAuthErrorMessageTh(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  switch (code) {
    case 'auth/unauthorized-domain':
      return `โดเมน "${host}" ยังไม่ได้รับอนุญาตใน Firebase Auth กรุณาเพิ่มใน Firebase Console → Authentication → Settings → Authorized domains`;
    case 'auth/popup-blocked':
      return 'เบราว์เซอร์บล็อกหน้าต่างล็อกอิน Google กรุณาอนุญาต Pop-up แล้วลองใหม่';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'ยกเลิกการเข้าสู่ระบบด้วย Google';
    case 'auth/operation-not-allowed':
      return 'ยังไม่ได้เปิดใช้งาน Google Sign-In ใน Firebase Console';
    case 'auth/network-request-failed':
      return 'เชื่อมต่อเครือข่ายเพื่อเข้าสู่ระบบไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ต';
    case 'auth/invalid-api-key':
      return 'ค่า API Key ของ Firebase ไม่ถูกต้อง';
    default:
      return code
        ? `เข้าสู่ระบบ Google ไม่สำเร็จ (${code})`
        : 'การเข้าสู่ระบบถูกยกเลิกหรือไม่สำเร็จ';
  }
}

export async function signInCommander(): Promise<User | null> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  await ensurePlayerProfile(cred.user);
  return cred.user;
}

export async function signOutCommander(): Promise<void> {
  await signOut(auth);
}

export { onAuthStateChanged };

function sanitizeCallsign(raw: string | null | undefined): string {
  const clean = (raw || 'Commander').trim().slice(0, 28);
  return clean.length >= 2 ? clean : 'Commander';
}

const inFlightProfiles = new Map<string, Promise<PlayerProfile>>();

export function ensurePlayerProfile(user: User): Promise<PlayerProfile> {
  const existingPromise = inFlightProfiles.get(user.uid);
  if (existingPromise) return existingPromise;

  const task = (async (): Promise<PlayerProfile> => {
    const path = `playerProfiles/${user.uid}`;
    try {
      const ref = doc(db, 'playerProfiles', user.uid);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        return snap.data() as PlayerProfile;
      }
      const callsign = sanitizeCallsign(user.displayName || user.email?.split('@')[0]);
      const initial: PlayerProfile = {
        uid: user.uid,
        callsign,
        nation: 'alliance',
        mmr: 1000,
        rankTier: 'Bronze',
        wins: 0,
        losses: 0,
        matchesPlayed: 0,
        favoriteMap: 'iron_crossing',
        preferredFps: loadSavedFps(),
      };
      await setDoc(ref, { ...initial, updatedAt: serverTimestamp() });
      await setDoc(doc(db, 'leaderboard', user.uid), {
        uid: user.uid,
        callsign,
        nation: 'alliance',
        mmr: 1000,
        rankTier: 'Bronze',
        wins: 0,
        losses: 0,
        isPublic: true,
        updatedAt: serverTimestamp(),
      });
      if (user.email) {
        await setDoc(doc(db, 'playerPrivate', user.uid), {
          uid: user.uid,
          email: user.email.slice(0, 160),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return initial;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    } finally {
      inFlightProfiles.delete(user.uid);
    }
  })();

  inFlightProfiles.set(user.uid, task);
  return task;
}

export async function updatePlayerPreferences(
  uid: string,
  patch: Partial<Pick<PlayerProfile, 'callsign' | 'nation' | 'favoriteMap' | 'preferredFps'>>
) {
  const path = `playerProfiles/${uid}`;
  try {
    const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.callsign) cleanPatch.callsign = sanitizeCallsign(patch.callsign);
    if (patch.nation) cleanPatch.nation = patch.nation;
    if (patch.favoriteMap) cleanPatch.favoriteMap = patch.favoriteMap;
    if (patch.preferredFps) cleanPatch.preferredFps = patch.preferredFps;
    await updateDoc(doc(db, 'playerProfiles', uid), cleanPatch);

    if (patch.callsign || patch.nation) {
      const lbPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (patch.callsign) lbPatch.callsign = sanitizeCallsign(patch.callsign);
      if (patch.nation) lbPatch.nation = patch.nation;
      await updateDoc(doc(db, 'leaderboard', uid), lbPatch);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordCompletedMatch(opts: {
  profile: PlayerProfile;
  mapId: MapId;
  mode: GameMode;
  playerCount: number;
  nation: NationId;
  victory: boolean;
  durationSec: number;
  unitsDestroyed: number;
  oreHarvested: number;
  opponentMmrs: number[];
}): Promise<{ newProfile: PlayerProfile; mmrDelta: number }> {
  const mmrDelta = calculateMmrDelta(
    opts.profile.mmr,
    opts.opponentMmrs,
    opts.victory,
    opts.mode === 'skirmish'
  );
  const newMmr = Math.max(0, Math.min(4000, opts.profile.mmr + mmrDelta));
  const rankTier = getRankTier(newMmr);
  const wins = opts.profile.wins + (opts.victory ? 1 : 0);
  const losses = opts.profile.losses + (opts.victory ? 0 : 1);
  const matchesPlayed = opts.profile.matchesPlayed + 1;

  try {
    await addDoc(collection(db, 'matchResults'), {
      ownerUid: opts.profile.uid,
      mapId: opts.mapId,
      mode: opts.mode,
      playerCount: Math.max(1, Math.min(8, opts.playerCount)),
      nation: opts.nation,
      victory: opts.victory,
      mmrDelta,
      durationSec: Math.max(0, Math.round(opts.durationSec)),
      unitsDestroyed: Math.max(0, Math.round(opts.unitsDestroyed)),
      oreHarvested: Math.max(0, Math.round(opts.oreHarvested)),
      createdAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'playerProfiles', opts.profile.uid), {
      mmr: newMmr,
      rankTier,
      wins,
      losses,
      matchesPlayed,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'leaderboard', opts.profile.uid), {
      mmr: newMmr,
      rankTier,
      wins,
      losses,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'matchResults');
  }

  return {
    mmrDelta,
    newProfile: { ...opts.profile, mmr: newMmr, rankTier, wins, losses, matchesPlayed },
  };
}

export async function fetchLeaderboard(): Promise<LeaderboardRow[]> {
  try {
    const q = query(
      collection(db, 'leaderboard'),
      where('isPublic', '==', true),
      orderBy('mmr', 'desc'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LeaderboardRow);
  } catch (error) {
    console.warn('Leaderboard fetch failed:', error);
    return [];
  }
}

export function loadLocalReplays(): ReplayData[] {
  try {
    const raw = localStorage.getItem(LOCAL_REPLAYS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalReplay(replay: ReplayData) {
  try {
    const existing = loadLocalReplays().filter((r) => r.id !== replay.id);
    const next = [replay, ...existing].slice(0, 12);
    localStorage.setItem(LOCAL_REPLAYS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage limits
  }
}

export async function saveCloudReplay(uid: string, replay: ReplayData): Promise<void> {
  const playersFull = JSON.stringify(replay.players);
  const playersJson = playersFull.length <= 4096 ? playersFull : '[]';
  const commandsJson = serializeReplayCommandsSafe(replay.commands, 118000);
  try {
    await setDoc(doc(db, 'replays', replay.id), {
      ownerUid: uid,
      title: replay.title.slice(0, 64),
      mapId: replay.mapId,
      mode: replay.mode,
      seed: Math.max(0, Math.round(replay.seed)),
      durationTicks: Math.max(1, Math.round(replay.durationTicks)),
      winnerName: replay.winnerName.slice(0, 32),
      playersJson,
      commandsJson,
      isPublic: true,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `replays/${replay.id}`);
  }
}

export async function fetchPublicReplays(): Promise<ReplayData[]> {
  try {
    const q = query(
      collection(db, 'replays'),
      where('isPublic', '==', true),
      orderBy('createdAt', 'desc'),
      limit(12)
    );
    const snap = await getDocs(q);
    const out: ReplayData[] = [];
    for (const d of snap.docs) {
      try {
        const data = d.data();
        const players = JSON.parse(String(data.playersJson || '[]'));
        const commands = JSON.parse(String(data.commandsJson || '[]'));
        if (!Array.isArray(players) || !Array.isArray(commands)) continue;
        out.push({
          id: d.id,
          title: String(data.title || 'Match Replay'),
          mapId: data.mapId,
          mode: data.mode,
          seed: Number(data.seed || 1),
          durationTicks: Number(data.durationTicks || 1),
          winnerName: String(data.winnerName || 'Unknown'),
          players,
          commands,
          createdAt:
            data.createdAt && typeof data.createdAt.toDate === 'function'
              ? data.createdAt.toDate().toISOString()
              : new Date().toISOString(),
          isPublic: true,
          ownerUid: data.ownerUid,
        } as ReplayData);
      } catch {
        // skip corrupted replay document so remaining entries still load
      }
    }
    return out;
  } catch (error) {
    console.warn('Public replays fetch failed:', error);
    return [];
  }
}
