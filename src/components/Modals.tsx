import { useEffect, useState } from 'react';
import { Crown, Lock, LogIn, Play, RotateCcw, Trophy, Users, Video, X } from 'lucide-react';
import { MAP_LIST } from '../game/maps';
import { formatWinRate, getRankTier, RANK_TIER_COLORS } from '../game/ranking';
import {
  ALL_NATIONS,
  NATIONS,
  type Difficulty,
  type MapId,
  type NationId,
  type ReplayData,
} from '../game/types';
import type { LeaderboardRow, PlayerProfile } from '../lib/firebase';
import type { OnlineRoom } from '../lib/multiplayer';

function ModalFrame({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-3 sm:p-6">
      <div
        role="dialog"
        aria-label={title}
        className={`ra2-panel rounded w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} max-h-[90dvh] flex flex-col overflow-hidden`}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <h2 className="font-display text-2xl font-bold tracking-wide text-white">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-[#9aa5b1] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 overflow-y-auto ra2-scroll flex-1">{children}</div>
      </div>
    </div>
  );
}

export function SkirmishModal({
  initialMap,
  initialNation,
  onClose,
  onStart,
}: {
  initialMap: MapId;
  initialNation: NationId;
  onClose: () => void;
  onStart: (opts: { mapId: MapId; nation: NationId; playerCount: number; difficulty: Difficulty }) => void;
}) {
  const [mapId, setMapId] = useState<MapId>(initialMap);
  const [nation, setNation] = useState<NationId>(initialNation);
  const [playerCount, setPlayerCount] = useState(2);
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');

  return (
    <ModalFrame title="ตั้งค่าการรบ · เลือกแมพทั้ง 5" onClose={onClose} wide>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mb-5">
        {MAP_LIST.map((m) => {
          const active = mapId === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setMapId(m.id)}
              className={`ra2-slot text-left p-3 rounded cursor-pointer transition-all ${
                active ? 'ra2-slot-active' : 'opacity-85 hover:opacity-100'
              }`}
            >
              <div
                className="h-14 rounded mb-2 border border-black/40 relative overflow-hidden"
                style={{
                  background: `linear-gradient(135deg, ${m.palette.baseA} 0%, ${m.palette.water} 52%, ${m.palette.baseB} 100%)`,
                }}
              >
                <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-2 bg-[#facc15]/60" />
              </div>
              <div className="text-sm font-bold text-white">{m.nameTh}</div>
              <div className="text-[11px] text-[#9aa5b1]">{m.name} · 1–8 คน</div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
        <div>
          <label className="block text-xs text-[#9aa5b1] mb-1.5">ชาติของคุณ</label>
          <select
            value={nation}
            onChange={(e) => setNation(e.target.value as NationId)}
            className="w-full ra2-slot px-3 py-2 rounded text-sm text-white"
          >
            {ALL_NATIONS.map((nid) => (
              <option key={nid} value={nid}>
                {NATIONS[nid].nameTh} ({NATIONS[nid].specialUnitName})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs text-[#9aa5b1] mb-1.5">จำนวนผู้เล่น (1–8)</label>
          <select
            value={playerCount}
            onChange={(e) => setPlayerCount(Number(e.target.value))}
            className="w-full ra2-slot px-3 py-2 rounded text-sm text-white"
          >
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <option key={n} value={n}>
                {n} คน {n === 1 ? '(ฝึกซ้อม)' : `(คุณ + AI ${n - 1})`}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs text-[#9aa5b1] mb-1.5">ความฉลาด AI</label>
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as Difficulty)}
            className="w-full ra2-slot px-3 py-2 rounded text-sm text-white"
          >
            <option value="easy">ง่าย</option>
            <option value="normal">ปานกลาง</option>
            <option value="hard">ยาก</option>
          </select>
        </div>
      </div>

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="ra2-btn-secondary px-4 py-2 rounded text-sm text-white cursor-pointer">
          ยกเลิก
        </button>
        <button
          type="button"
          onClick={() => onStart({ mapId, nation, playerCount, difficulty })}
          className="ra2-btn-primary px-6 py-2 rounded text-sm font-bold text-white cursor-pointer"
        >
          เริ่มสงคราม
        </button>
      </div>
    </ModalFrame>
  );
}

export function OnlineModal({
  isAuthenticated,
  authLoading,
  onSignIn,
  nation,
  socketId,
  onlineCount,
  queueStatus,
  room,
  errorMsg,
  onClose,
  onJoinQueue,
  onLeaveQueue,
  onCreateRoom,
  onJoinRoom,
  onUpdateSlot,
  onStartRoom,
  onLeaveRoom,
}: {
  isAuthenticated: boolean;
  authLoading: boolean;
  onSignIn: () => void;
  nation: NationId;
  socketId: string | null;
  onlineCount: number;
  queueStatus: { mode: string; count: number; needed: number } | null;
  room: OnlineRoom | null;
  errorMsg: string | null;
  onClose: () => void;
  onJoinQueue: (mode: '1v1' | '2v2' | 'ffa4' | 'ffa8') => void;
  onLeaveQueue: () => void;
  onCreateRoom: (mapId: MapId, maxPlayers: number) => void;
  onJoinRoom: (code: string) => void;
  onUpdateSlot: (patch: { nation?: NationId; ready?: boolean; mapId?: MapId }) => void;
  onStartRoom: (fillAI: boolean) => void;
  onLeaveRoom: () => void;
}) {
  const [joinCode, setJoinCode] = useState('');
  const [mapId, setMapId] = useState<MapId>('iron_crossing');
  const [maxPlayers, setMaxPlayers] = useState(4);
  const isHost = room?.hostSocketId === socketId;

  return (
    <ModalFrame title="ออนไลน์ 1–8 คน · จับคู่อัตโนมัติ" onClose={onClose} wide>
      {errorMsg && (
        <div className="mb-3 px-3 py-2 rounded bg-[#962318]/40 border border-[#f87171]/60 text-xs text-[#fecaca]">
          {errorMsg}
        </div>
      )}

      {!isAuthenticated ? (
        <div className="py-10 px-4 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-full bg-[#1e2630] border border-[#d9a441]/50 flex items-center justify-center">
            <Lock className="w-7 h-7 text-[#ffd86b]" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-lg font-bold text-white">จำเป็นต้องเข้าสู่ระบบก่อนเล่นออนไลน์</h3>
            <p className="text-xs sm:text-sm text-[#9aa5b1] max-w-md mx-auto">
              กรุณาเข้าสู่ระบบด้วยบัญชี Google เพื่อบันทึกแรงค์กิ้ง MMR จับคู่อัตโนมัติ สร้างห้องเล่นกับเพื่อน 1–8 คน และบันทึกรีเพลย์การแข่งขัน
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="ra2-btn-secondary px-5 py-2.5 rounded text-xs font-bold text-white cursor-pointer"
            >
              กลับ
            </button>
            <button
              type="button"
              disabled={authLoading}
              onClick={onSignIn}
              className="ra2-btn-primary px-6 py-2.5 rounded text-sm font-bold text-white flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <LogIn className="w-4 h-4" />
              {authLoading ? 'กำลังเชื่อมต่อ...' : 'เข้าสู่ระบบด้วย Google'}
            </button>
          </div>
        </div>
      ) : !room ? (
        <div className="space-y-5">
          <div className="flex items-center justify-between text-xs text-[#9aa5b1]">
            <span className="flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[#3ef0b4]" />
              ผู้เล่นออนไลน์ขณะนี้: <strong className="text-white font-mono-num">{onlineCount}</strong>
            </span>
          </div>

          {/* Automatic Matchmaking */}
          <div>
            <h3 className="text-sm font-bold text-[#ffd86b] mb-2">จับคู่อัตโนมัติ (Ranked Queue)</h3>
            {queueStatus ? (
              <div className="ra2-slot p-4 rounded flex items-center justify-between">
                <div>
                  <div className="text-sm font-bold text-white">
                    กำลังหาคู่โหมด {queueStatus.mode.toUpperCase()}...
                  </div>
                  <div className="text-xs text-[#9aa5b1] font-mono-num">
                    รอผู้เล่น {queueStatus.count} / {queueStatus.needed} คน
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onLeaveQueue}
                  className="ra2-btn-secondary px-4 py-2 rounded text-xs font-bold text-white cursor-pointer"
                >
                  ยกเลิกคิว
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(['1v1', '2v2', 'ffa4', 'ffa8'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onJoinQueue(mode)}
                    className="ra2-slot p-3 rounded text-center cursor-pointer hover:border-[#d9a441]"
                  >
                    <div className="font-display text-xl font-bold text-white">{mode.toUpperCase()}</div>
                    <div className="text-[11px] text-[#9aa5b1]">
                      {mode === '1v1' ? '2 คน' : mode === '2v2' ? '4 คนแบ่งทีม' : mode === 'ffa4' ? '4 คนตะลุมบอน' : '8 คนมหาสงคราม'}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Create / Join Custom Room */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-white/10">
            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-white">สร้างห้องเล่นเอง</h3>
              <select
                value={mapId}
                onChange={(e) => setMapId(e.target.value as MapId)}
                className="w-full ra2-slot px-3 py-2 rounded text-xs text-white"
              >
                {MAP_LIST.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nameTh} ({m.name})
                  </option>
                ))}
              </select>
              <select
                value={maxPlayers}
                onChange={(e) => setMaxPlayers(Number(e.target.value))}
                className="w-full ra2-slot px-3 py-2 rounded text-xs text-white"
              >
                {[2, 4, 6, 8].map((n) => (
                  <option key={n} value={n}>
                    สูงสุด {n} คน
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => onCreateRoom(mapId, maxPlayers)}
                className="w-full ra2-btn-primary py-2.5 rounded text-sm font-bold text-white cursor-pointer"
              >
                สร้างห้อง
              </button>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-white">เข้าร่วมด้วยรหัสห้อง</h3>
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="เช่น AB12CD"
                maxLength={6}
                className="w-full ra2-slot px-3 py-2 rounded text-sm font-mono-num text-white uppercase"
              />
              <button
                type="button"
                disabled={joinCode.trim().length < 4}
                onClick={() => onJoinRoom(joinCode.trim())}
                className="w-full ra2-btn-secondary py-2.5 rounded text-sm font-bold text-white cursor-pointer disabled:opacity-40"
              >
                เข้าร่วมห้อง
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
            <div>
              <div className="text-xs text-[#9aa5b1]">รหัสห้อง</div>
              <div className="font-mono-num text-2xl font-bold text-[#ffd86b] tracking-widest">{room.code}</div>
            </div>
            <div className="text-right text-xs text-[#cbd5e1]">
              <div>{MAP_LIST.find((m) => m.id === room.mapId)?.nameTh ?? room.mapId}</div>
              <div>{room.players.length} / {room.maxPlayers} ช่อง</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {room.players.map((p) => (
              <div key={p.socketId} className="ra2-slot p-2.5 rounded flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-3.5 h-3.5 rounded-sm shrink-0" style={{ backgroundColor: p.color }} />
                  <div>
                    <div className="text-xs font-bold text-white">{p.name}</div>
                    <div className="text-[10px] text-[#9aa5b1]">
                      {NATIONS[p.nation].nameTh} · ทีม {p.team + 1}
                    </div>
                  </div>
                </div>
                <span className={`text-[10px] font-bold ${p.ready ? 'text-[#3ef0b4]' : 'text-[#9aa5b1]'}`}>
                  {p.ready ? 'พร้อม' : 'รอ'}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10">
            <div className="flex items-center gap-2">
              <select
                value={nation}
                onChange={(e) => onUpdateSlot({ nation: e.target.value as NationId })}
                className="ra2-slot px-2.5 py-2 rounded text-xs text-white"
              >
                {ALL_NATIONS.map((nid) => (
                  <option key={nid} value={nid}>
                    {NATIONS[nid].nameTh}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={onLeaveRoom}
                className="ra2-btn-secondary px-3 py-2 rounded text-xs text-white cursor-pointer"
              >
                ออกจากห้อง
              </button>
            </div>
            {isHost ? (
              <button
                type="button"
                onClick={() => onStartRoom(true)}
                className="ra2-btn-primary px-5 py-2 rounded text-sm font-bold text-white cursor-pointer"
              >
                เริ่มเกม (เติม AI ให้ครบ)
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onUpdateSlot({ ready: true })}
                className="ra2-btn-primary px-5 py-2 rounded text-sm font-bold text-white cursor-pointer"
              >
                พร้อมรบ
              </button>
            )}
          </div>
        </div>
      )}
    </ModalFrame>
  );
}

export function LeaderboardModal({
  profile,
  rows,
  loading,
  onClose,
}: {
  profile: PlayerProfile | null;
  rows: LeaderboardRow[];
  loading: boolean;
  onClose: () => void;
}) {
  const [list, setList] = useState<LeaderboardRow[]>(rows);
  useEffect(() => {
    setList(rows);
  }, [rows]);

  return (
    <ModalFrame title="ลีดเดอร์บอร์ดและแรงค์กิ้ง" onClose={onClose} wide>
      {profile && (
        <div className="ra2-slot p-3 rounded mb-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-[#9aa5b1]">อันดับของคุณ</div>
            <div className="text-base font-bold text-white">{profile.callsign}</div>
          </div>
          <div className="text-right font-mono-num">
            <div className="text-sm font-bold" style={{ color: RANK_TIER_COLORS[getRankTier(profile.mmr)] }}>
              {getRankTier(profile.mmr)} · {profile.mmr} MMR
            </div>
            <div className="text-[11px] text-[#9aa5b1]">
              ชนะ {profile.wins} · แพ้ {profile.losses} ({formatWinRate(profile.wins, profile.losses)})
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="py-10 text-center text-sm text-[#9aa5b1]">กำลังโหลดตารางอันดับ...</div>
      ) : list.length === 0 ? (
        <div className="py-10 text-center space-y-2">
          <Trophy className="w-8 h-8 text-[#9aa5b1] mx-auto" />
          <div className="text-sm text-[#cbd5e1]">ยังไม่มีผู้เล่นจัดอันดับในระบบ</div>
          <div className="text-xs text-[#9aa5b1]">เข้าสู่ระบบ Google และจบแมตช์แรกเพื่อขึ้นสู่ลีดเดอร์บอร์ด</div>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[#9aa5b1]">
                <th className="py-2 pr-2">#</th>
                <th className="py-2 pr-2">ผู้บัญชาการ</th>
                <th className="py-2 pr-2">ชาติ</th>
                <th className="py-2 pr-2">แรงค์</th>
                <th className="py-2 pr-2 text-right">MMR</th>
                <th className="py-2 text-right">ชนะ/แพ้</th>
              </tr>
            </thead>
            <tbody>
              {list.map((row, idx) => (
                <tr key={row.uid} className="border-b border-white/5 hover:bg-white/5">
                  <td className="py-2.5 pr-2 font-mono-num text-[#ffd86b]">
                    {idx === 0 ? <Crown className="w-4 h-4 inline" /> : idx + 1}
                  </td>
                  <td className="py-2.5 pr-2 font-bold text-white">{row.callsign}</td>
                  <td className="py-2.5 pr-2 text-[#cbd5e1]">{NATIONS[row.nation]?.nameTh ?? row.nation}</td>
                  <td className="py-2.5 pr-2 font-semibold" style={{ color: RANK_TIER_COLORS[row.rankTier] }}>
                    {row.rankTier}
                  </td>
                  <td className="py-2.5 pr-2 text-right font-mono-num font-bold text-white">{row.mmr}</td>
                  <td className="py-2.5 text-right font-mono-num text-[#9aa5b1]">
                    {row.wins}/{row.losses}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </ModalFrame>
  );
}

export function ReplaysModal({
  replays,
  loading,
  onClose,
  onWatch,
}: {
  replays: ReplayData[];
  loading: boolean;
  onClose: () => void;
  onWatch: (replay: ReplayData) => void;
}) {
  return (
    <ModalFrame title="คลังรีเพลย์การแข่งขัน" onClose={onClose} wide>
      {loading ? (
        <div className="py-10 text-center text-sm text-[#9aa5b1]">กำลังโหลดรีเพลย์...</div>
      ) : replays.length === 0 ? (
        <div className="py-10 text-center space-y-2">
          <Video className="w-8 h-8 text-[#9aa5b1] mx-auto" />
          <div className="text-sm text-[#cbd5e1]">ยังไม่มีรีเพลย์ที่บันทึกไว้</div>
          <div className="text-xs text-[#9aa5b1]">เมื่อจบการแข่งขัน ระบบจะบันทึกรีเพลย์ให้อัตโนมัติ</div>
        </div>
      ) : (
        <div className="space-y-2">
          {replays.map((rep) => (
            <div key={rep.id} className="ra2-slot p-3 rounded flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-white">{rep.title}</div>
                <div className="text-[11px] text-[#9aa5b1]">
                  {MAP_LIST.find((m) => m.id === rep.mapId)?.nameTh ?? rep.mapId} · {rep.players.length} คน · ผู้ชนะ: {rep.winnerName} ·{' '}
                  {Math.max(1, Math.round(rep.durationTicks / 20))}s
                </div>
              </div>
              <button
                type="button"
                onClick={() => onWatch(rep)}
                className="ra2-btn-primary px-4 py-2 rounded text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                รับชม
              </button>
            </div>
          ))}
        </div>
      )}
    </ModalFrame>
  );
}

export function PauseModal({
  onResume,
  onRestart,
  onTitle,
}: {
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
}) {
  return (
    <ModalFrame title="หยุดเกมชั่วคราว" onClose={onResume}>
      <div className="space-y-2.5">
        <button type="button" onClick={onResume} className="w-full ra2-btn-primary py-3 rounded text-sm font-bold text-white cursor-pointer">
          เล่นต่อ
        </button>
        <button type="button" onClick={onRestart} className="w-full ra2-btn-secondary py-3 rounded text-sm font-bold text-white cursor-pointer flex items-center justify-center gap-2">
          <RotateCcw className="w-4 h-4" /> เริ่มแมตช์ใหม่
        </button>
        <button type="button" onClick={onTitle} className="w-full ra2-btn-secondary py-3 rounded text-sm text-[#cbd5e1] cursor-pointer">
          กลับหน้าหลัก
        </button>
      </div>
    </ModalFrame>
  );
}

export function EndMatchModal({
  victory,
  durationSec,
  unitsDestroyed,
  oreHarvested,
  mmrDelta,
  missionTitle,
  debriefText,
  nextMissionLabel,
  onNextMission,
  onWatchReplay,
  onPlayAgain,
  onTitle,
}: {
  victory: boolean;
  durationSec: number;
  unitsDestroyed: number;
  oreHarvested: number;
  mmrDelta: number | null;
  missionTitle?: string | null;
  debriefText?: string | null;
  nextMissionLabel?: string | null;
  onNextMission?: (() => void) | null;
  onWatchReplay: () => void;
  onPlayAgain: () => void;
  onTitle: () => void;
}) {
  const mins = Math.floor(durationSec / 60);
  const secs = String(durationSec % 60).padStart(2, '0');
  const title = missionTitle
    ? victory
      ? `สำเร็จภารกิจ · ${missionTitle}`
      : `ภารกิจล้มเหลว · ${missionTitle}`
    : victory
      ? 'ชัยชนะเด็ดขาด!'
      : 'ฐานทัพถูกทำลาย';

  return (
    <ModalFrame title={title} onClose={onTitle}>
      {debriefText && (
        <div className="ra2-slot p-3.5 rounded mb-4 text-xs sm:text-sm text-[#e2e8f0] leading-relaxed">
          {debriefText}
        </div>
      )}

      <div className="grid grid-cols-3 gap-2 mb-5 text-center">
        <div className="ra2-slot p-3 rounded">
          <div className="text-[10px] text-[#9aa5b1]">เวลา</div>
          <div className="font-mono-num text-lg font-bold text-white">{mins}:{secs}</div>
        </div>
        <div className="ra2-slot p-3 rounded">
          <div className="text-[10px] text-[#9aa5b1]">ทำลายศัตรู</div>
          <div className="font-mono-num text-lg font-bold text-[#ff8a75]">{unitsDestroyed}</div>
        </div>
        <div className="ra2-slot p-3 rounded">
          <div className="text-[10px] text-[#9aa5b1]">เก็บแร่รวม</div>
          <div className="font-mono-num text-lg font-bold text-[#ffd86b]">${oreHarvested}</div>
        </div>
      </div>

      {mmrDelta !== null && (
        <div className="text-center mb-4 font-mono-num text-sm font-bold" style={{ color: mmrDelta >= 0 ? '#3ef0b4' : '#f87171' }}>
          MMR {mmrDelta >= 0 ? `+${mmrDelta}` : mmrDelta}
        </div>
      )}

      <div className="space-y-2.5">
        {victory && nextMissionLabel && onNextMission ? (
          <>
            <button
              type="button"
              data-start="true"
              onClick={onNextMission}
              className="w-full ra2-btn-primary py-3 rounded text-sm font-bold text-white cursor-pointer"
            >
              {nextMissionLabel}
            </button>
            <button
              type="button"
              onClick={onPlayAgain}
              className="w-full ra2-btn-secondary py-2.5 rounded text-sm font-bold text-white cursor-pointer"
            >
              เล่นภารกิจนี้ซ้ำ
            </button>
          </>
        ) : (
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="w-full ra2-btn-primary py-3 rounded text-sm font-bold text-white cursor-pointer"
          >
            {missionTitle ? 'เริ่มภารกิจใหม่อีกครั้ง' : 'เล่นอีกครั้ง'}
          </button>
        )}
        <button
          type="button"
          onClick={onWatchReplay}
          className="w-full ra2-btn-secondary py-2.5 rounded text-sm font-bold text-[#7ec8ff] cursor-pointer"
        >
          ดูรีเพลย์แมตช์นี้
        </button>
        <button
          type="button"
          onClick={onTitle}
          className="w-full ra2-btn-secondary py-2.5 rounded text-sm text-[#cbd5e1] cursor-pointer"
        >
          กลับหน้าหลัก
        </button>
      </div>
    </ModalFrame>
  );
}
