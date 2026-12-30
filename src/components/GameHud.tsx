import { useState, type RefObject } from 'react';
import {
  Crosshair,
  Home,
  MousePointerClick,
  Pause,
  Play,
  Shield,
  SlidersHorizontal,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BUILDING_SPECS,
  NATIONS,
  UNIT_SPECS,
  type BuildCategory,
  type BuildingType,
  type FpsLimit,
  type NationId,
  type PlayerState,
  type UnitType,
} from '../game/types';
import { EntityIcon } from './TacticalIcons';

export interface HudSnapshot {
  credits: number;
  powerProduced: number;
  powerUsed: number;
  tick: number;
  fpsActual: number;
  nation: NationId;
  selectedUnitCount: number;
  selectedBuildingId: number | null;
  selectedBuildingType: BuildingType | null;
  selectedHasMcv: boolean;
  readyBuilding: BuildingType | null;
  buildQueues: PlayerState['buildQueues'];
  unlockedBuildings: Record<BuildingType, boolean>;
  unlockedUnits: Record<UnitType, boolean>;
  unitsCount: number;
  enemiesLeft: number;
}

interface GameHudProps {
  hud: HudSnapshot;
  minimapRef: RefObject<HTMLCanvasElement | null>;
  fpsLimit: FpsLimit;
  onChangeFps: (fps: FpsLimit) => void;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onQueueBuilding: (t: BuildingType) => void;
  onCancelBuilding: (cat: 'structures' | 'defense') => void;
  onStartPlaceBuilding: (t: BuildingType) => void;
  onQueueUnit: (t: UnitType) => void;
  onSellSelected: () => void;
  onDeployMcv: () => void;
  onSelectAllArmy: () => void;
  onCenterBase: () => void;
  onToggleAttackMove: () => void;
  attackMoveMode: boolean;
  onToggleLeftClickMove: () => void;
  leftClickMove: boolean;
  onStopSelected: () => void;
  isReplay?: boolean;
  replaySpeed?: number;
  replayPaused?: boolean;
  replayProgress?: number;
  replayDuration?: number;
  onReplayToggle?: () => void;
  onReplaySpeed?: (s: number) => void;
  onReplayExit?: () => void;
  onMinimapClick: (nx: number, ny: number) => void;
}

const STRUCTURE_LIST: BuildingType[] = ['power', 'refinery', 'barracks', 'factory', 'radar', 'tech'];
const DEFENSE_LIST: BuildingType[] = ['turret', 'repair'];
const INFANTRY_LIST: UnitType[] = ['rifle', 'rocket', 'shock', 'engineer'];
const VEHICLE_LIST: UnitType[] = ['harvester', 'light_tank', 'mbt', 'artillery', 'special', 'mcv'];

export function GameHud({
  hud,
  minimapRef,
  fpsLimit,
  onChangeFps,
  muted,
  onToggleMute,
  onPause,
  onQueueBuilding,
  onCancelBuilding,
  onStartPlaceBuilding,
  onQueueUnit,
  onSellSelected,
  onDeployMcv,
  onSelectAllArmy,
  onCenterBase,
  onToggleAttackMove,
  attackMoveMode,
  onToggleLeftClickMove,
  leftClickMove,
  onStopSelected,
  isReplay,
  replaySpeed = 1,
  replayPaused,
  replayProgress = 0,
  replayDuration = 1,
  onReplayToggle,
  onReplaySpeed,
  onReplayExit,
  onMinimapClick,
}: GameHudProps) {
  const [tab, setTab] = useState<BuildCategory>('structures');
  const [mobileOpen, setMobileOpen] = useState(false);

  const nationSpec = NATIONS[hud.nation];
  const lowPower = hud.powerUsed > hud.powerProduced;
  const powerRatio = Math.min(1, hud.powerProduced / Math.max(1, hud.powerProduced + hud.powerUsed));
  const elapsedSec = Math.floor(hud.tick / 20);
  const mins = Math.floor(elapsedSec / 60);
  const secs = String(elapsedSec % 60).padStart(2, '0');

  const handleMinimapPointer = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    onMinimapClick(nx, ny);
  };

  return (
    <div className="fixed inset-0 pointer-events-none z-20 flex">
      {/* Top-Left Compact Telemetry Cluster */}
      <div className="pointer-events-auto fixed top-2.5 left-2.5 flex items-center gap-2 sm:gap-3 ra2-panel px-3 py-1.5 rounded">
        <div className="flex flex-col leading-none">
          <span className="text-[9px] uppercase tracking-wider text-[#9aa5b1]">Credits</span>
          <span className="font-mono-num text-lg sm:text-xl font-bold text-[#ffd86b]">
            ${Math.round(hud.credits).toLocaleString()}
          </span>
        </div>
        <div className="w-px h-7 bg-white/10" />
        <div className="flex flex-col leading-none">
          <span className="text-[9px] uppercase tracking-wider text-[#9aa5b1]">
            Power {lowPower ? '!' : ''}
          </span>
          <span className={`font-mono-num text-xs sm:text-sm font-bold ${lowPower ? 'text-[#f87171]' : 'text-[#3ef0b4]'}`}>
            {hud.powerUsed}/{hud.powerProduced}
          </span>
        </div>
        <div className="hidden sm:block w-px h-7 bg-white/10" />
        <div className="hidden sm:flex flex-col leading-none">
          <span className="text-[9px] uppercase tracking-wider text-[#9aa5b1]">Time</span>
          <span className="font-mono-num text-sm font-semibold text-white">
            {mins}:{secs}
          </span>
        </div>
        <div className="hidden md:block w-px h-7 bg-white/10" />
        <div className="hidden md:flex flex-col leading-none">
          <span className="text-[9px] uppercase tracking-wider text-[#9aa5b1]">Army</span>
          <span className="font-mono-num text-sm font-semibold text-white">{hud.unitsCount}</span>
        </div>
      </div>

      {/* Top-Right Compact Utility Buttons (before desktop sidebar) */}
      <div className="pointer-events-auto fixed top-2.5 right-2.5 md:right-[252px] flex items-center gap-1.5">
        <div className="hidden sm:flex items-center gap-0.5 ra2-panel p-1 rounded">
          {([15, 30, 60, 120] as FpsLimit[]).map((fps) => (
            <button
              key={fps}
              type="button"
              onClick={() => onChangeFps(fps)}
              title={`Target ${fps} FPS`}
              className={`px-1.5 py-0.5 text-[10px] font-mono-num rounded cursor-pointer ${
                fpsLimit === fps ? 'bg-[#d99b1e] text-[#11161b] font-bold' : 'text-[#9aa5b1] hover:text-white'
              }`}
            >
              {fps}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onToggleMute}
          aria-label="Mute audio"
          tabIndex={-1}
          className="ra2-panel w-9 h-9 rounded flex items-center justify-center text-[#e2e8f0] hover:border-[#d9a441] cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4 text-[#f87171]" /> : <Volume2 className="w-4 h-4" />}
        </button>
        {!isReplay && (
          <button
            type="button"
            onClick={onPause}
            aria-label="Pause game"
            tabIndex={-1}
            className="ra2-panel w-9 h-9 rounded flex items-center justify-center text-[#e2e8f0] hover:border-[#d9a441] cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label="Toggle build menu"
          className="md:hidden ra2-panel px-2.5 h-9 rounded flex items-center gap-1 text-xs font-bold text-[#ffd86b] cursor-pointer"
        >
          {mobileOpen ? <X className="w-4 h-4" /> : <SlidersHorizontal className="w-4 h-4" />}
          <span>สร้าง</span>
        </button>
      </div>

      {/* Bottom-Left Quick Tactical Bar (great for mobile & desktop) */}
      {!isReplay && (
        <div className="pointer-events-auto fixed bottom-3 left-2.5 flex flex-wrap items-center gap-1.5 max-w-[calc(100vw-260px)]">
          <button
            type="button"
            tabIndex={-1}
            onClick={onCenterBase}
            title="กลับฐาน (Space / H)"
            className="ra2-panel px-2.5 py-2 rounded flex items-center gap-1.5 text-xs font-semibold text-white hover:border-[#d9a441] cursor-pointer"
          >
            <Home className="w-3.5 h-3.5 text-[#ffd86b]" />
            <span className="hidden sm:inline">ฐาน</span>
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={onSelectAllArmy}
            title="เลือกกองทัพทั้งหมด (Ctrl+A)"
            className="ra2-panel px-2.5 py-2 rounded flex items-center gap-1.5 text-xs font-semibold text-white hover:border-[#d9a441] cursor-pointer"
          >
            <Shield className="w-3.5 h-3.5 text-[#7ec8ff]" />
            <span className="hidden sm:inline">ทั้งกองทัพ</span>
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={onToggleAttackMove}
            title="บุกโจมตี (Q)"
            className={`ra2-panel px-2.5 py-2 rounded flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
              attackMoveMode ? 'ra2-slot-active text-[#ffd86b]' : 'text-white'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5 text-[#f87171]" />
            <span className="hidden sm:inline">บุก</span>
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={onToggleLeftClickMove}
            title="สลับคลิกซ้ายสั่งเดิน/โจมตี (แบบ Red Alert 2)"
            className={`ra2-panel px-2.5 py-2 rounded flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
              leftClickMove ? 'ra2-slot-active text-[#3ef0b4]' : 'text-white'
            }`}
          >
            <MousePointerClick className="w-3.5 h-3.5 text-[#3ef0b4]" />
            <span className="hidden sm:inline">{leftClickMove ? 'คลิกซ้ายเดิน' : 'คลิกขวาเดิน'}</span>
          </button>
          {hud.selectedUnitCount > 0 && (
            <>
              <button
                type="button"
                tabIndex={-1}
                onClick={onStopSelected}
                title="หยุดยูนิต (X)"
                className="ra2-panel px-2.5 py-2 rounded flex items-center gap-1.5 text-xs font-semibold text-white hover:border-[#d9a441] cursor-pointer"
              >
                <Square className="w-3 h-3 text-[#cbd5e1]" />
                <span className="hidden sm:inline">หยุด</span>
              </button>
              <div className="ra2-panel px-2.5 py-2 rounded text-[11px] font-semibold text-[#6ee7b7] font-mono-num whitespace-nowrap">
                เลือก {hud.selectedUnitCount} ตัว
              </div>
            </>
          )}
          {hud.selectedHasMcv && (
            <button
              type="button"
              tabIndex={-1}
              onClick={onDeployMcv}
              className="ra2-btn-primary px-3 py-2 rounded text-xs font-bold text-white cursor-pointer"
            >
              กางฐาน MCV
            </button>
          )}
          {hud.selectedBuildingId !== null && hud.selectedBuildingType !== 'cy' && (
            <button
              type="button"
              tabIndex={-1}
              onClick={onSellSelected}
              className="ra2-panel px-2.5 py-2 rounded flex items-center gap-1 text-xs font-semibold text-[#f87171] hover:border-[#f87171] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>ขาย 55%</span>
            </button>
          )}
        </div>
      )}

      {/* Replay Theater Playback Strip */}
      {isReplay && (
        <div className="pointer-events-auto fixed bottom-4 left-1/2 -translate-x-1/2 ra2-panel px-4 py-2.5 rounded flex items-center gap-3 w-[92vw] max-w-xl">
          <button
            type="button"
            onClick={onReplayToggle}
            className="ra2-btn-secondary w-9 h-9 rounded flex items-center justify-center text-white cursor-pointer shrink-0"
          >
            {replayPaused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4" />}
          </button>
          <div className="flex-1">
            <div className="h-2 bg-black/50 rounded overflow-hidden">
              <div
                className="h-full bg-[#ffd86b]"
                style={{ width: `${Math.min(100, (replayProgress / Math.max(1, replayDuration)) * 100)}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] font-mono-num text-[#9aa5b1] mt-1">
              <span>REPLAY · {mins}:{secs}</span>
              <span>{replaySpeed}x</span>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {[1, 2, 4].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onReplaySpeed?.(s)}
                className={`px-2 py-1 text-xs font-mono-num rounded cursor-pointer ${
                  replaySpeed === s ? 'bg-[#d99b1e] text-[#11161b] font-bold' : 'text-[#cbd5e1] bg-black/30'
                }`}
              >
                {s}x
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onReplayExit}
            className="ra2-btn-primary px-3 py-1.5 rounded text-xs font-bold text-white cursor-pointer shrink-0"
          >
            ออก
          </button>
        </div>
      )}

      {/* Classic RA2 Right Command Sidebar (desktop fixed, mobile slide-in) */}
      {!isReplay && (
        <aside
          className={`pointer-events-auto fixed top-0 right-0 bottom-0 w-[240px] ra2-panel border-y-0 border-r-0 flex flex-col transition-transform duration-200 md:translate-x-0 ${
            mobileOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          {/* Nation Header + Live FPS */}
          <div className="flex items-center justify-between px-3 py-2 border-b border-white/10">
            <div className="flex items-center gap-2 min-w-0">
              <img
                src={nationSpec.emblemPath}
                alt={nationSpec.name}
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded object-cover border border-white/20 shrink-0"
              />
              <div className="leading-tight truncate">
                <div className="text-xs font-bold text-white truncate">{nationSpec.nameTh}</div>
                <div className="text-[10px] font-mono-num text-[#9aa5b1]">{hud.fpsActual} FPS</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="md:hidden text-[#9aa5b1] hover:text-white p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Interactive Radar Minimap */}
          <div className="p-2 border-b border-white/10 bg-[#14191f]">
            <canvas
              ref={minimapRef}
              width={220}
              height={150}
              onClick={handleMinimapPointer}
              className="w-full h-[140px] rounded border border-[#3c4652] cursor-crosshair block"
            />
            {/* Vertical-style power bar */}
            <div className="mt-1.5 flex items-center gap-2">
              <span className="text-[9px] text-[#9aa5b1] uppercase">PWR</span>
              <div className="flex-1 h-2 bg-black/60 rounded overflow-hidden">
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${Math.round(powerRatio * 100)}%`,
                    backgroundColor: lowPower ? '#ef4444' : '#3ef0b4',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Ready-to-place alert banner */}
          {hud.readyBuilding && (
            <button
              type="button"
              onClick={() => onStartPlaceBuilding(hud.readyBuilding!)}
              className="mx-2 mt-2 py-2 px-3 rounded bg-[#d99b1e] text-[#11161b] font-bold text-xs flex items-center justify-between cursor-pointer animate-pulse"
            >
              <span>วาง: {BUILDING_SPECS[hud.readyBuilding].nameTh}</span>
              <span>คลิกแผนที่</span>
            </button>
          )}

          {/* Category Tabs */}
          <div className="grid grid-cols-4 gap-1 px-2 pt-2">
            {(
              [
                ['structures', 'ฐาน'],
                ['defense', 'ป้อม'],
                ['infantry', 'ทหาร'],
                ['vehicles', 'รถถัง'],
              ] as Array<[BuildCategory, string]>
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`py-1.5 text-[11px] font-bold rounded cursor-pointer transition-colors ${
                  tab === k
                    ? 'bg-[#d99b1e] text-[#11161b]'
                    : 'bg-black/30 text-[#cbd5e1] hover:bg-white/10'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Build / Train Grid */}
          <div className="flex-1 overflow-y-auto ra2-scroll p-2 grid grid-cols-2 gap-1.5 content-start">
            {(tab === 'structures' ? STRUCTURE_LIST : tab === 'defense' ? DEFENSE_LIST : []).map(
              (bt) => {
                const spec = BUILDING_SPECS[bt];
                const unlocked = hud.unlockedBuildings[bt];
                const q = hud.buildQueues[spec.category];
                const isBuilding = q?.item === bt;
                const isReady = hud.readyBuilding === bt;
                const categoryBusy =
                  (q !== null && !isBuilding) ||
                  (hud.readyBuilding !== null &&
                    !isReady &&
                    BUILDING_SPECS[hud.readyBuilding].category === spec.category);
                const pct = isBuilding && q ? Math.round((q.progress / q.total) * 100) : 0;
                const label = bt === 'turret' ? nationSpec.turretName : spec.nameTh;
                return (
                  <button
                    key={bt}
                    type="button"
                    disabled={!unlocked || (!isReady && !isBuilding && (categoryBusy || hud.credits < spec.cost))}
                    onClick={() => {
                      if (isReady) onStartPlaceBuilding(bt);
                      else if (isBuilding) onCancelBuilding(spec.category);
                      else onQueueBuilding(bt);
                    }}
                    className={`ra2-slot relative p-2 rounded flex flex-col items-center text-center cursor-pointer overflow-hidden disabled:opacity-40 disabled:cursor-not-allowed ${
                      isReady ? 'ra2-slot-active' : ''
                    }`}
                  >
                    {isBuilding && (
                      <div
                        className="absolute inset-x-0 bottom-0 bg-[#d99b1e]/30 pointer-events-none"
                        style={{ height: `${pct}%` }}
                      />
                    )}
                    <EntityIcon id={bt} nation={hud.nation} className="w-7 h-7 mb-1 relative z-10" />
                    <span className="text-[11px] font-bold text-white leading-tight relative z-10 line-clamp-1">
                      {label}
                    </span>
                    <span className="text-[10px] font-mono-num text-[#ffd86b] relative z-10">
                      {isReady ? 'พร้อมวาง' : isBuilding ? `${pct}%` : `$${spec.cost}`}
                    </span>
                  </button>
                );
              }
            )}

            {(tab === 'infantry' ? INFANTRY_LIST : tab === 'vehicles' ? VEHICLE_LIST : []).map(
              (ut) => {
                const spec = UNIT_SPECS[ut];
                const unlocked = hud.unlockedUnits[ut];
                const qEntry = hud.buildQueues[spec.category].find((e) => e.item === ut);
                const pct = qEntry ? Math.round((qEntry.progress / qEntry.total) * 100) : 0;
                const label = ut === 'special' ? nationSpec.specialUnitNameTh : spec.nameTh;
                return (
                  <button
                    key={ut}
                    type="button"
                    disabled={!unlocked || hud.credits < spec.cost}
                    onClick={() => onQueueUnit(ut)}
                    className={`ra2-slot relative p-2 rounded flex flex-col items-center text-center cursor-pointer overflow-hidden disabled:opacity-40 disabled:cursor-not-allowed ${
                      ut === 'special' ? 'border-[#d99b1e]/60' : ''
                    }`}
                  >
                    {qEntry && (
                      <div
                        className="absolute inset-x-0 bottom-0 bg-[#3ef0b4]/25 pointer-events-none"
                        style={{ height: `${pct}%` }}
                      />
                    )}
                    <EntityIcon id={ut} nation={hud.nation} className="w-7 h-7 mb-1 relative z-10" />
                    <span className="text-[11px] font-bold text-white leading-tight relative z-10 line-clamp-1">
                      {label}
                    </span>
                    <span className="text-[10px] font-mono-num text-[#ffd86b] relative z-10">
                      {qEntry ? `x${qEntry.count} · ${pct}%` : `$${spec.cost}`}
                    </span>
                  </button>
                );
              }
            )}
          </div>

          {/* Mobile FPS Quick Picker inside Sidebar */}
          <div className="sm:hidden px-2 py-2 border-t border-white/10 flex items-center justify-between">
            <span className="text-[10px] text-[#9aa5b1]">FPS</span>
            <div className="flex gap-1">
              {([15, 30, 60, 120] as FpsLimit[]).map((fps) => (
                <button
                  key={fps}
                  type="button"
                  onClick={() => onChangeFps(fps)}
                  className={`px-2 py-0.5 text-[10px] font-mono-num rounded ${
                    fpsLimit === fps ? 'bg-[#d99b1e] text-[#11161b] font-bold' : 'bg-black/30 text-[#cbd5e1]'
                  }`}
                >
                  {fps}
                </button>
              ))}
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
