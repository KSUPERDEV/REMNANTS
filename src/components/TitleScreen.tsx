import { BookOpen, LogIn, LogOut, Play, Trophy, Users, Video } from 'lucide-react';
import { getRankTier, RANK_TIER_COLORS } from '../game/ranking';
import { ALL_NATIONS, NATIONS, type FpsLimit, type NationId } from '../game/types';
import type { PlayerProfile } from '../lib/firebase';

const TITLE_KEY_ART = '/src/assets/images/title_key_art_1798400491022.jpg';

interface TitleScreenProps {
  nation: NationId;
  onSelectNation: (n: NationId) => void;
  fpsLimit: FpsLimit;
  onSelectFps: (fps: FpsLimit) => void;
  profile: PlayerProfile | null;
  authLoading: boolean;
  authError?: string | null;
  onDismissAuthError?: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onQuickStart: () => void;
  onOpenCampaign: () => void;
  onOpenSkirmish: () => void;
  onOpenOnline: () => void;
  onOpenLeaderboard: () => void;
  onOpenReplays: () => void;
}

export function TitleScreen({
  nation,
  onSelectNation,
  fpsLimit,
  onSelectFps,
  profile,
  authLoading,
  authError,
  onDismissAuthError,
  onSignIn,
  onSignOut,
  onQuickStart,
  onOpenCampaign,
  onOpenSkirmish,
  onOpenOnline,
  onOpenLeaderboard,
  onOpenReplays,
}: TitleScreenProps) {
  const rankTier = profile ? getRankTier(profile.mmr) : 'Bronze';

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-[#10151a]">
      {/* Illustrated Key-Art Backdrop with negative space on left third */}
      <img
        src={TITLE_KEY_ART}
        alt="REMNANTS armored battlefield with river bridge and golden ore fields"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-center"
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(12,17,22,0.94) 0%, rgba(12,17,22,0.82) 38%, rgba(12,17,22,0.28) 72%, rgba(12,17,22,0.45) 100%)',
        }}
      />

      {/* Minimal top-right account / FPS utility strip */}
      <div className="relative z-10 flex items-center justify-end gap-3 px-5 pt-4 sm:px-8 sm:pt-6">
        <div className="hidden sm:flex items-center gap-1 ra2-panel px-2 py-1 rounded">
          <span className="text-[11px] font-semibold text-[#9aa5b1] px-1">FPS</span>
          {([15, 30, 60, 120] as FpsLimit[]).map((fps) => (
            <button
              key={fps}
              type="button"
              onClick={() => onSelectFps(fps)}
              className={`px-2 py-0.5 text-xs font-mono-num rounded cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                fpsLimit === fps
                  ? 'bg-[#d99b1e] text-[#11161b] font-bold'
                  : 'text-[#cbd5e1] hover:bg-white/10'
              }`}
            >
              {fps}
            </button>
          ))}
        </div>

        {profile ? (
          <div className="flex items-center gap-3 ra2-panel px-3 py-1.5 rounded">
            <div className="text-right leading-tight">
              <div className="text-xs font-bold text-white whitespace-nowrap">{profile.callsign}</div>
              <div className="text-[11px] font-mono-num" style={{ color: RANK_TIER_COLORS[rankTier] }}>
                {rankTier} · {profile.mmr} MMR
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Sign out"
              className="p-1.5 text-[#9aa5b1] hover:text-white cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={authLoading}
            onClick={onSignIn}
            className="ra2-btn-secondary flex items-center gap-2 px-3.5 py-2 rounded text-xs font-semibold text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogIn className="w-3.5 h-3.5" />
            {authLoading ? 'กำลังเชื่อมต่อ...' : 'เข้าสู่ระบบ Google'}
          </button>
        )}
      </div>

      {authError && (
        <div
          role="alert"
          className="fixed top-16 right-5 sm:right-8 z-30 max-w-sm ra2-panel border-[#ef4444]/70 rounded px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-[#fecaca] shadow-xl"
        >
          <span className="flex-1 leading-relaxed">{authError}</span>
          {onDismissAuthError && (
            <button
              type="button"
              onClick={onDismissAuthError}
              aria-label="ปิดข้อความแจ้งเตือน"
              className="text-[#fca5a5] hover:text-white font-bold cursor-pointer px-1"
            >
              ×
            </button>
          )}
        </div>
      )}

      {/* Left-third Title Lockup & Menu */}
      <main className="relative z-10 flex flex-col justify-center h-[calc(100dvh-110px)] max-w-xl px-6 sm:px-12 lg:px-16">
        {/* Bespoke SVG Military Emblem + Wordmark */}
        <div className="flex items-center gap-3 mb-2">
          <svg viewBox="0 0 48 48" className="w-11 h-11 shrink-0" aria-hidden="true">
            <path d="M24 3l18 9v14c0 10-7.5 16.5-18 19-10.5-2.5-18-9-18-19V12L24 3z" fill="#20272f" stroke="#d99b1e" strokeWidth="2.5" />
            <path d="M24 10l9 14-9 14-9-14 9-14z" fill="#c93a2b" />
            <path d="M24 16l4 8-4 8-4-8 4-8z" fill="#fde047" />
          </svg>
          <span className="text-xs font-semibold tracking-[0.22em] text-[#d9a441] uppercase">
            Real-Time Strategy
          </span>
        </div>

        <h1 className="font-display text-6xl sm:text-7xl font-bold tracking-[0.04em] text-white hud-text-shadow leading-none mb-2">
          REMNANTS
        </h1>
        <p className="text-sm sm:text-base text-[#cbd5e1] max-w-md mb-6 leading-relaxed">
          สร้างฐานทัพ เก็บแร่ทองคำ ผลิตกองทัพรถถังและยูนิตพิเศษประจำชาติ รองรับ 1–8 คนออนไลน์และมือถือ
        </p>

        {/* Compact 5-Nation Quick-Selector */}
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 mb-6 max-w-lg">
          {ALL_NATIONS.map((nid) => {
            const spec = NATIONS[nid];
            const active = nation === nid;
            return (
              <button
                key={nid}
                type="button"
                onClick={() => onSelectNation(nid)}
                className={`ra2-slot flex flex-col items-center p-1.5 sm:p-2 rounded cursor-pointer transition-all min-w-0 ${
                  active ? 'ra2-slot-active' : 'opacity-80 hover:opacity-100'
                }`}
              >
                <img
                  src={spec.emblemPath}
                  alt={spec.name}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 sm:w-11 sm:h-11 rounded object-cover mb-1 border border-black/50"
                />
                <span className="text-[10px] sm:text-xs font-bold text-white whitespace-nowrap truncate max-w-full">
                  {spec.nameTh}
                </span>
                <span className="hidden sm:block text-[9px] text-[#9aa5b1] truncate max-w-full">
                  {spec.specialUnitNameTh}
                </span>
              </button>
            );
          })}
        </div>

        {/* Primary & Secondary Menu Actions */}
        <div className="flex flex-col sm:flex-row gap-2.5 mb-4 max-w-lg">
          <button
            type="button"
            data-start="true"
            onClick={onQuickStart}
            className="ra2-btn-primary flex-1 flex items-center justify-center gap-2 px-5 py-3.5 rounded text-sm sm:text-base font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <Play className="w-4 h-4 fill-current" />
            เริ่มรบทันที
          </button>
          <button
            type="button"
            onClick={onOpenCampaign}
            className="ra2-btn-secondary flex-1 flex items-center justify-center gap-2 px-4 py-3.5 rounded text-sm font-bold text-[#ffd86b] cursor-pointer whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-4 h-4 text-[#ffd86b]" />
            โหมดเนื้อเรื่อง
          </button>
          <button
            type="button"
            onClick={onOpenOnline}
            className="ra2-btn-secondary flex-1 flex items-center justify-center gap-2 px-4 py-3.5 rounded text-sm font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <Users className="w-4 h-4 text-[#7ec8ff]" />
            ออนไลน์ 1–8
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-[#cbd5e1]">
          <button
            type="button"
            onClick={onOpenSkirmish}
            className="hover:text-[#ffd86b] underline-offset-4 hover:underline cursor-pointer whitespace-nowrap"
          >
            เลือกแมพทั้ง 5 / ตั้งค่าห้อง
          </button>
          <span aria-hidden="true" className="text-[#4a5568]">·</span>
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="flex items-center gap-1.5 hover:text-[#ffd86b] cursor-pointer whitespace-nowrap"
          >
            <Trophy className="w-3.5 h-3.5 text-[#f0b94b]" />
            ลีดเดอร์บอร์ด
          </button>
          <span aria-hidden="true" className="text-[#4a5568]">·</span>
          <button
            type="button"
            onClick={onOpenReplays}
            className="flex items-center gap-1.5 hover:text-[#ffd86b] cursor-pointer whitespace-nowrap"
          >
            <Video className="w-3.5 h-3.5 text-[#7ec8ff]" />
            รีเพลย์การแข่งขัน
          </button>
        </div>
      </main>

      {/* Borderless Bottom Control Hint */}
      <footer className="relative z-10 flex items-center justify-between px-6 sm:px-12 lg:px-16 pb-4 text-[11px] text-[#9aa5b1]">
        <span>คลิกซ้าย/ลาก เลือกทหาร · คลิกขวา สั่งเคลื่อนที่/โจมตี · WASD เลื่อนกล้อง · Q บุก · X หยุด · Esc หยุดเกม</span>
        <span className="hidden sm:inline font-mono-num">5 แมพ · 5 ชาติ · 15/30/60/120 FPS</span>
      </footer>
    </div>
  );
}
