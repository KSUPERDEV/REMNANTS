import { useCallback, useEffect, useRef, useState } from 'react';
import { CampaignModal } from './components/CampaignModal';
import { GameHud, type HudSnapshot } from './components/GameHud';
import {
  EndMatchModal,
  LeaderboardModal,
  OnlineModal,
  PauseModal,
  ReplaysModal,
  SkirmishModal,
} from './components/Modals';
import { StoryOverlay } from './components/StoryOverlay';
import { TitleScreen } from './components/TitleScreen';
import { soundEngine } from './game/audio';
import {
  evaluateMissionObjectives,
  getNextMission,
  getTriggeredTransmission,
  loadCampaignProgress,
  markMissionResult,
  saveCampaignProgress,
  type CampaignMission,
  type CampaignProgress,
  type EvaluatedObjective,
  type MissionLiveStats,
  type RadioTransmission,
} from './game/campaign';
import { getMapMeta } from './game/maps';
import { IsometricRenderer } from './game/renderer';
import { RemnantsSimulation } from './game/simulation';
import {
  ALL_NATIONS,
  BUILDING_SPECS,
  PLAYER_COLORS,
  SIM_DT,
  UNIT_SPECS,
  type BuildingType,
  type Difficulty,
  type FpsLimit,
  type GameCommand,
  type GameMode,
  type MapId,
  type NationId,
  type PlayerConfig,
  type ReplayData,
  type UnitType,
} from './game/types';
import {
  auth,
  ensurePlayerProfile,
  fetchLeaderboard,
  fetchPublicReplays,
  getAuthErrorMessageTh,
  loadLocalReplays,
  loadSavedFps,
  onAuthStateChanged,
  recordCompletedMatch,
  saveCloudReplay,
  saveLocalReplay,
  savePreferredFpsLocal,
  signInCommander,
  signOutCommander,
  updatePlayerPreferences,
  type LeaderboardRow,
  type PlayerProfile,
} from './lib/firebase';
import { mpClient, type OnlineRoom } from './lib/multiplayer';

type AppScreen = 'title' | 'playing' | 'paused' | 'gameover';
type ActiveModal = 'none' | 'campaign' | 'skirmish' | 'online' | 'leaderboard' | 'replays';

const ALL_BUILDINGS: BuildingType[] = ['cy', 'power', 'refinery', 'barracks', 'factory', 'radar', 'tech', 'turret', 'repair'];
const ALL_UNITS: UnitType[] = ['harvester', 'engineer', 'rifle', 'rocket', 'shock', 'light_tank', 'mbt', 'artillery', 'special', 'mcv'];

function makeDefaultHud(nation: NationId): HudSnapshot {
  const unlockedBuildings = {} as Record<BuildingType, boolean>;
  const unlockedUnits = {} as Record<UnitType, boolean>;
  for (const b of ALL_BUILDINGS) unlockedBuildings[b] = false;
  for (const u of ALL_UNITS) unlockedUnits[u] = false;
  return {
    credits: 5000,
    powerProduced: 20,
    powerUsed: 0,
    tick: 0,
    fpsActual: 60,
    nation,
    selectedUnitCount: 0,
    selectedBuildingId: null,
    selectedBuildingType: null,
    selectedHasMcv: false,
    readyBuilding: null,
    buildQueues: { structures: null, defense: null, infantry: [], vehicles: [] },
    unlockedBuildings,
    unlockedUnits,
    unitsCount: 0,
    enemiesLeft: 1,
  };
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<RemnantsSimulation | null>(null);
  const rendererRef = useRef<IsometricRenderer | null>(null);
  const activePlayerIdRef = useRef(0);
  const isOnlineMatchRef = useRef(false);
  const isReplayRef = useRef(false);
  const replaySpeedRef = useRef(1);
  const replayPausedRef = useRef(false);
  const lastReplayRef = useRef<ReplayData | null>(null);
  const lastMatchOptsRef = useRef<{ mapId: MapId; nation: NationId; playerCount: number; difficulty: Difficulty }>({
    mapId: 'iron_crossing',
    nation: 'alliance',
    playerCount: 2,
    difficulty: 'normal',
  });

  const keysRef = useRef(new Set<string>());
  const attackMoveModeRef = useRef(false);
  const fpsLimitRef = useRef<FpsLimit>(loadSavedFps());
  const screenRef = useRef<AppScreen>('title');
  const endHandledRef = useRef(false);
  const profileRef = useRef<PlayerProfile | null>(null);
  const activePointerIdsRef = useRef(new Set<number>());
  const multiTouchActiveRef = useRef(false);
  const activeMissionRef = useRef<CampaignMission | null>(null);
  const activeMissionNationRef = useRef<NationId>('alliance');
  const firedTransmissionsRef = useRef(new Set<string>());
  const controlGroupsRef = useRef<Map<number, number[]>>(new Map());
  const lastUnitClickRef = useRef<{ id: number; time: number }>({ id: -1, time: 0 });
  const [canvasCursor, setCanvasCursor] = useState<'default' | 'pointer' | 'crosshair'>('default');

  // React UI state
  const [screen, setScreen] = useState<AppScreen>('title');
  const [modal, setModal] = useState<ActiveModal>('none');
  const [nation, setNation] = useState<NationId>('alliance');
  const [fpsLimit, setFpsLimit] = useState<FpsLimit>(fpsLimitRef.current);
  const [muted, setMuted] = useState(false);
  const [attackMoveMode, setAttackMoveMode] = useState(false);
  const leftClickMoveRef = useRef(true);
  const [leftClickMove, setLeftClickMove] = useState(true);
  const [hud, setHud] = useState<HudSnapshot>(() => makeDefaultHud('alliance'));
  const [isReplay, setIsReplay] = useState(false);
  const [replaySpeed, setReplaySpeed] = useState(1);
  const [replayPaused, setReplayPaused] = useState(false);
  const [replayDuration, setReplayDuration] = useState(1);

  // Story / Campaign State
  const [campaignProgress, setCampaignProgress] = useState<CampaignProgress>(() => loadCampaignProgress());
  const [activeMission, setActiveMission] = useState<CampaignMission | null>(null);
  const [missionObjectives, setMissionObjectives] = useState<EvaluatedObjective[]>([]);
  const [activeTransmission, setActiveTransmission] = useState<RadioTransmission | null>(null);

  // Firebase Auth & Data
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  profileRef.current = profile;
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [lbLoading, setLbLoading] = useState(false);
  const [replays, setReplays] = useState<ReplayData[]>([]);
  const [replaysLoading, setReplaysLoading] = useState(false);

  // End match summary
  const [endSummary, setEndSummary] = useState<{
    victory: boolean;
    durationSec: number;
    unitsDestroyed: number;
    oreHarvested: number;
    mmrDelta: number | null;
    missionTitle: string | null;
    debriefText: string | null;
    nextMission: CampaignMission | null;
  }>({
    victory: true,
    durationSec: 0,
    unitsDestroyed: 0,
    oreHarvested: 0,
    mmrDelta: null,
    missionTitle: null,
    debriefText: null,
    nextMission: null,
  });

  // Online Multiplayer State
  const [socketId, setSocketId] = useState<string | null>(null);
  const [onlineCount, setOnlineCount] = useState(1);
  const [queueStatus, setQueueStatus] = useState<{ mode: string; count: number; needed: number } | null>(null);
  const [room, setRoom] = useState<OnlineRoom | null>(null);
  const [mpError, setMpError] = useState<string | null>(null);

  const setAppScreen = useCallback((next: AppScreen) => {
    screenRef.current = next;
    document.body.dataset.state = next;
    setScreen(next);
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          const p = await ensurePlayerProfile(user);
          setProfile(p);
          setNation(p.nation);
          if (p.preferredFps) {
            setFpsLimit(p.preferredFps);
            fpsLimitRef.current = p.preferredFps;
          }
        } catch {
          // ignore if offline
        }
      } else {
        setProfile(null);
        mpClient.disconnect();
        setRoom(null);
        setQueueStatus(null);
        setSocketId(null);
      }
    });
    return unsub;
  }, []);

  // Keep command dispatch unified (local vs server-authoritative WebSocket)
  const dispatchCommand = useCallback((command: GameCommand) => {
    if (isReplayRef.current) return;
    if (isOnlineMatchRef.current) {
      mpClient.sendCommand(command);
    } else {
      simRef.current?.applyCommand(command);
    }
  }, []);

  // Build snapshot for HUD (~6Hz)
  const pushHudSnapshot = useCallback((fpsActual: number) => {
    const sim = simRef.current;
    const renderer = rendererRef.current;
    if (!sim || !renderer) return;
    const pid = activePlayerIdRef.current;
    const ps = sim.getPlayer(pid);
    if (!ps) return;

    const unlockedBuildings = {} as Record<BuildingType, boolean>;
    const unlockedUnits = {} as Record<UnitType, boolean>;
    for (const bt of ALL_BUILDINGS) {
      unlockedBuildings[bt] = BUILDING_SPECS[bt].requires.every((r) => sim.hasBuilding(pid, r));
    }
    for (const ut of ALL_UNITS) {
      unlockedUnits[ut] = UNIT_SPECS[ut].requires.every((r) => sim.hasBuilding(pid, r));
    }

    const selB = renderer.selectedBuildingId !== null
      ? sim.buildings.find((b) => b.id === renderer.selectedBuildingId) ?? null
      : null;
    const selHasMcv = Array.from(renderer.selectedUnitIds).some((id) =>
      sim.units.some((u) => u.id === id && u.playerId === pid && u.type === 'mcv')
    );

    setHud({
      credits: ps.credits,
      powerProduced: ps.powerProduced,
      powerUsed: ps.powerUsed,
      tick: sim.tick,
      fpsActual,
      nation: ps.config.nation,
      selectedUnitCount: renderer.selectedUnitIds.size,
      selectedBuildingId: selB?.id ?? null,
      selectedBuildingType: selB?.type ?? null,
      selectedHasMcv: selHasMcv,
      readyBuilding: ps.readyBuilding,
      buildQueues: {
        structures: ps.buildQueues.structures ? { ...ps.buildQueues.structures } : null,
        defense: ps.buildQueues.defense ? { ...ps.buildQueues.defense } : null,
        infantry: ps.buildQueues.infantry.map((e) => ({ ...e })),
        vehicles: ps.buildQueues.vehicles.map((e) => ({ ...e })),
      },
      unlockedBuildings,
      unlockedUnits,
      unitsCount: sim.units.filter((u) => u.playerId === pid).length,
      enemiesLeft: sim.players.filter((p) => !p.defeated && p.config.team !== ps.config.team).length,
    });

    const mission = activeMissionRef.current;
    if (mission && !isReplayRef.current) {
      const buildingCounts: Partial<Record<BuildingType, number>> = {};
      for (const b of sim.buildings) {
        if (b.playerId === pid) {
          buildingCounts[b.type] = (buildingCounts[b.type] ?? 0) + 1;
        }
      }
      const unitCounts: Partial<Record<UnitType, number>> = {};
      for (const u of sim.units) {
        if (u.playerId === pid) {
          unitCounts[u.type] = (unitCounts[u.type] ?? 0) + 1;
        }
      }
      const enemyPlayers = sim.players.filter((p) => p.config.team !== ps.config.team);
      const enemiesDefeated = enemyPlayers.filter((p) => p.defeated).length;
      const stats: MissionLiveStats = {
        tick: sim.tick,
        oreHarvested: ps.oreHarvested,
        unitsDestroyed: ps.unitsDestroyed,
        enemiesDefeated,
        buildingCounts,
        unitCounts,
        allEnemiesDefeated: enemyPlayers.length > 0 && enemiesDefeated === enemyPlayers.length,
      };
      setMissionObjectives(evaluateMissionObjectives(mission, stats));
      const triggered = getTriggeredTransmission(mission, stats, firedTransmissionsRef.current);
      if (triggered) {
        firedTransmissionsRef.current.add(triggered.id);
        setActiveTransmission(triggered);
        soundEngine.playRadioChime();
      }
    }
  }, []);

  const launchMatch = useCallback(
    (opts: {
      mapId: MapId;
      mode: GameMode;
      seed: number;
      players: PlayerConfig[];
      localPlayerId: number;
      online: boolean;
      startingCredits?: number;
      replayCommands?: ReplayData['commands'];
      replayDurationTicks?: number;
      fromUserGesture?: boolean;
    }) => {
      if (opts.fromUserGesture !== false) soundEngine.unlock();
      endHandledRef.current = false;
      activePlayerIdRef.current = opts.localPlayerId;
      isOnlineMatchRef.current = opts.online;
      const replayMode = Boolean(opts.replayCommands);
      isReplayRef.current = replayMode;
      replayPausedRef.current = false;
      replaySpeedRef.current = 1;
      setIsReplay(replayMode);
      setReplayPaused(false);
      setReplaySpeed(1);
      setReplayDuration(opts.replayDurationTicks ?? 1);

      const sim = new RemnantsSimulation({
        mapId: opts.mapId,
        mode: opts.mode,
        seed: opts.seed,
        players: opts.players,
        startingCredits: opts.startingCredits,
        recordReplay: !replayMode,
        replayCommands: opts.replayCommands,
      });
      simRef.current = sim;

      if (rendererRef.current) {
        rendererRef.current.activePlayerId = opts.localPlayerId;
        rendererRef.current.revealAll = replayMode;
        rendererRef.current.selectedUnitIds.clear();
        rendererRef.current.selectedBuildingId = null;
        rendererRef.current.placementType = null;
        rendererRef.current.setSimulation(sim);
      } else {
        const renderer = new IsometricRenderer(sim, opts.localPlayerId, replayMode);
        rendererRef.current = renderer;
      }

      keysRef.current.clear();
      controlGroupsRef.current.clear();
      lastUnitClickRef.current = { id: -1, time: 0 };
      setCanvasCursor('default');
      attackMoveModeRef.current = false;
      setAttackMoveMode(false);
      setModal('none');
      setAppScreen('playing');
      pushHudSnapshot(fpsLimitRef.current);
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    },
    [pushHudSnapshot, setAppScreen]
  );

  const startSkirmish = useCallback(
    (opts: { mapId: MapId; nation: NationId; playerCount: number; difficulty: Difficulty; fromUserGesture?: boolean }) => {
      activeMissionRef.current = null;
      setActiveMission(null);
      setMissionObjectives([]);
      setActiveTransmission(null);
      firedTransmissionsRef.current.clear();

      lastMatchOptsRef.current = { mapId: opts.mapId, nation: opts.nation, playerCount: opts.playerCount, difficulty: opts.difficulty };
      const nationsPool: NationId[] = ALL_NATIONS;
      const players: PlayerConfig[] = [
        {
          id: 0,
          uid: profile?.uid,
          name: profile?.callsign || 'คุณ (Commander)',
          nation: opts.nation,
          color: PLAYER_COLORS[0],
          team: 0,
          isAI: false,
          difficulty: opts.difficulty,
          spawnIndex: 0,
        },
      ];
      for (let i = 1; i < opts.playerCount; i++) {
        players.push({
          id: i,
          name: `AI Commander ${i}`,
          nation: nationsPool[(i + 1) % nationsPool.length],
          color: PLAYER_COLORS[i % PLAYER_COLORS.length],
          team: i,
          isAI: true,
          difficulty: opts.difficulty,
          spawnIndex: i,
        });
      }
      launchMatch({
        mapId: opts.mapId,
        mode: opts.playerCount <= 2 ? 'skirmish' : opts.playerCount <= 4 ? 'ffa4' : 'ffa8',
        seed: Math.floor(Math.random() * 999999) + 1,
        players,
        localPlayerId: 0,
        online: false,
        fromUserGesture: opts.fromUserGesture,
      });
    },
    [launchMatch, profile]
  );

  const startCampaignMission = useCallback(
    (mission: CampaignMission, chosenNation?: NationId) => {
      const playerNation = mission.allowNationChoice && chosenNation ? chosenNation : mission.playerNation;
      activeMissionRef.current = mission;
      activeMissionNationRef.current = playerNation;
      firedTransmissionsRef.current.clear();
      setActiveMission(mission);
      setActiveTransmission(null);
      setMissionObjectives([]);
      setNation(playerNation);

      const players: PlayerConfig[] = [
        {
          id: 0,
          uid: profile?.uid,
          name: profile?.callsign || 'ผู้บัญชาการ',
          nation: playerNation,
          color: PLAYER_COLORS[0],
          team: 0,
          isAI: false,
          difficulty: mission.difficulty,
          spawnIndex: 0,
        },
        ...mission.forces.map((f, idx) => ({
          id: idx + 1,
          name: f.name,
          nation: f.nation,
          color: f.isAlly ? '#3ef0b4' : PLAYER_COLORS[(idx + 1) % PLAYER_COLORS.length],
          team: f.team,
          isAI: true,
          difficulty: f.difficulty,
          spawnIndex: idx + 1,
        })),
      ];

      launchMatch({
        mapId: mission.mapId,
        mode: players.length <= 2 ? 'skirmish' : 'ffa4',
        seed: mission.order * 10007 + 42,
        players,
        localPlayerId: 0,
        online: false,
        startingCredits: mission.startingCredits,
        fromUserGesture: true,
      });
    },
    [launchMatch, profile]
  );

  // ?autostart=1 support for instant testing
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      startSkirmish({ ...lastMatchOptsRef.current, fromUserGesture: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Wire WebSocket events
  useEffect(() => {
    mpClient.setEvents({
      onWelcome: (sid, online) => {
        setSocketId(sid);
        setOnlineCount(online);
      },
      onQueueStatus: (mode, count, needed) => {
        setQueueStatus({ mode, count, needed });
        setMpError(null);
      },
      onQueueLeft: () => setQueueStatus(null),
      onRoomUpdate: (r) => {
        setRoom(r);
        setMpError(null);
      },
      onMatchStart: (r) => {
        activeMissionRef.current = null;
        setActiveMission(null);
        setMissionObjectives([]);
        setActiveTransmission(null);
        firedTransmissionsRef.current.clear();
        setQueueStatus(null);
        setRoom(null);
        const mySlot = r.players.find((p) => p.socketId === mpClient.socketId);
        const players: PlayerConfig[] = r.players.map((p) => ({
          id: p.slotId,
          uid: p.uid,
          name: p.name,
          nation: p.nation,
          color: p.color,
          team: p.team,
          isAI: p.isAI,
          difficulty: p.difficulty,
          spawnIndex: p.slotId,
        }));
        launchMatch({
          mapId: r.mapId,
          mode: r.mode,
          seed: r.seed,
          players,
          localPlayerId: mySlot?.slotId ?? 0,
          online: true,
        });
      },
      onGameCmd: (_tick, cmdId, command) => {
        simRef.current?.applyCommand(command, cmdId);
      },
      onError: (msg) => setMpError(msg),
    });
  }, [launchMatch]);

  // Title-screen Enter/Space handshake + layout-independent physical key controls (works with Thai & English keyboards)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (screenRef.current === 'title' && modal === 'none') {
        if (e.code === 'Enter' || e.code === 'Space' || e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          startSkirmish(lastMatchOptsRef.current);
        }
        return;
      }
      if (screenRef.current === 'playing') {
        const code = e.code;
        if (
          code === 'ArrowUp' ||
          code === 'ArrowDown' ||
          code === 'ArrowLeft' ||
          code === 'ArrowRight' ||
          code === 'Space'
        ) {
          e.preventDefault();
        }
        if (e.key === 'Escape' || code === 'Escape' || code === 'KeyP') {
          if (rendererRef.current?.placementType) {
            rendererRef.current.placementType = null;
          } else if (isReplayRef.current) {
            replayPausedRef.current = !replayPausedRef.current;
            setReplayPaused(replayPausedRef.current);
          } else {
            setAppScreen('paused');
          }
          return;
        }
        if (code === 'KeyM' && !e.repeat) {
          setMuted((prev) => {
            soundEngine.setMuted(!prev);
            return !prev;
          });
          return;
        }
        if (code === 'KeyH' || code === 'Space') {
          if (code === 'Space') e.preventDefault();
          if (!e.repeat) rendererRef.current?.focusOnPlayer(activePlayerIdRef.current);
          return;
        }
        // Ctrl+A / Cmd+A selects all combat units without highlighting page text
        if ((e.ctrlKey || e.metaKey) && code === 'KeyA' && !isReplayRef.current) {
          e.preventDefault();
          const sim = simRef.current;
          const r = rendererRef.current;
          if (sim && r) {
            r.selectedUnitIds.clear();
            r.selectedBuildingId = null;
            for (const u of sim.units) {
              if (u.playerId === activePlayerIdRef.current && u.type !== 'harvester' && u.type !== 'engineer') {
                r.selectedUnitIds.add(u.id);
              }
            }
            soundEngine.playClick();
          }
          return;
        }
        // Classic RTS control groups: Ctrl+1..9 saves selection, 1..9 recalls it
        if (/^Digit[1-9]$/.test(code) && !isReplayRef.current) {
          const groupNum = Number(code.slice(5));
          const sim = simRef.current;
          const r = rendererRef.current;
          if (sim && r) {
            if (e.ctrlKey || e.metaKey) {
              e.preventDefault();
              if (r.selectedUnitIds.size > 0) {
                controlGroupsRef.current.set(groupNum, Array.from(r.selectedUnitIds));
                soundEngine.playClick();
              }
            } else {
              const saved = controlGroupsRef.current.get(groupNum);
              if (saved && saved.length > 0) {
                const alive = new Set(sim.units.filter((u) => u.playerId === activePlayerIdRef.current).map((u) => u.id));
                const next = saved.filter((id) => alive.has(id));
                if (next.length > 0) {
                  r.selectedUnitIds.clear();
                  r.selectedBuildingId = null;
                  for (const id of next) r.selectedUnitIds.add(id);
                  soundEngine.playClick();
                }
              }
            }
          }
          return;
        }
        // Use Q for Attack-Move and X for Stop so A/S stay dedicated to WASD camera panning
        if (code === 'KeyQ' && !e.repeat && !isReplayRef.current) {
          attackMoveModeRef.current = !attackMoveModeRef.current;
          setAttackMoveMode(attackMoveModeRef.current);
          setCanvasCursor(attackMoveModeRef.current ? 'crosshair' : 'default');
        }
        if (code === 'KeyX' && !e.repeat && !isReplayRef.current && rendererRef.current) {
          const ids = Array.from(rendererRef.current.selectedUnitIds);
          if (ids.length) {
            dispatchCommand({ cmd: 'stop_units', playerId: activePlayerIdRef.current, unitIds: ids });
          }
        }
        keysRef.current.add(code);
      } else if (screenRef.current === 'paused' && (e.key === 'Escape' || e.code === 'Escape' || e.code === 'KeyP')) {
        setAppScreen('playing');
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
      keysRef.current.delete(e.key.toLowerCase());
    };
    const clearKeys = () => keysRef.current.clear();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearKeys);
    document.addEventListener('visibilitychange', clearKeys);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearKeys);
      document.removeEventListener('visibilitychange', clearKeys);
    };
  }, [dispatchCommand, modal, setAppScreen, startSkirmish]);

  // Main fixed-timestep simulation + selectable 15/30/60/120 FPS render loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastRender = lastTime;
    let simAccum = 0;
    let hudAccum = 0;
    let frameCount = 0;
    let fpsTimer = lastTime;
    let measuredFps: number = fpsLimitRef.current;

    const handleEndOfMatch = async (sim: RemnantsSimulation) => {
      if (endHandledRef.current || isReplayRef.current) return;
      endHandledRef.current = true;
      const pid = activePlayerIdRef.current;
      const ps = sim.getPlayer(pid);
      if (!ps) return;
      const victory = sim.winnerTeam === ps.config.team;
      const durationSec = Math.round(sim.tick * SIM_DT);

      // Save replay locally immediately
      const repId = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const mapName = getMapMeta(sim.mapId).nameTh;
      const replay = sim.exportReplay(repId, `${mapName} · ${ps.config.name}`);
      lastReplayRef.current = replay;
      saveLocalReplay(replay);

      if (isOnlineMatchRef.current) {
        mpClient.notifyMatchEnd();
      }

      const mission = activeMissionRef.current;
      let mmrDelta: number | null = null;
      const curProfile = profileRef.current;

      if (mission) {
        setCampaignProgress((prev) => {
          const next = markMissionResult(prev, mission.id, victory, durationSec);
          saveCampaignProgress(next);
          return next;
        });
      } else if (curProfile) {
        try {
          await saveCloudReplay(curProfile.uid, replay);
          const opponents = sim.players
            .filter((p) => p.config.team !== ps.config.team)
            .map(() => 1000);
          const res = await recordCompletedMatch({
            profile: curProfile,
            mapId: sim.mapId,
            mode: sim.mode,
            playerCount: sim.players.length,
            nation: ps.config.nation,
            victory,
            durationSec,
            unitsDestroyed: ps.unitsDestroyed,
            oreHarvested: ps.oreHarvested,
            opponentMmrs: opponents,
          });
          setProfile(res.newProfile);
          mmrDelta = res.mmrDelta;
        } catch {
          // keep local result if offline
        }
      }

      setActiveTransmission(null);
      setEndSummary({
        victory,
        durationSec,
        unitsDestroyed: ps.unitsDestroyed,
        oreHarvested: ps.oreHarvested,
        mmrDelta,
        missionTitle: mission ? mission.titleTh : null,
        debriefText: mission ? (victory ? mission.victoryDebriefTh : mission.defeatDebriefTh) : null,
        nextMission: mission && victory ? getNextMission(mission.id) : null,
      });
      setAppScreen('gameover');
    };

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      const rawDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const sim = simRef.current;
      const renderer = rendererRef.current;
      const canvas = canvasRef.current;

      if (screenRef.current === 'playing' && sim && renderer && canvas) {
        // Smooth camera pan via physical WASD / Arrow keys (Thai & English layouts)
        const panSpeed = (520 / renderer.zoom) * rawDt;
        const keys = keysRef.current;
        if (keys.has('KeyW') || keys.has('ArrowUp')) renderer.camY -= panSpeed;
        if (keys.has('KeyS') || keys.has('ArrowDown')) renderer.camY += panSpeed;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) renderer.camX -= panSpeed;
        if (keys.has('KeyD') || keys.has('ArrowRight')) renderer.camX += panSpeed;
        renderer.clampCamera();

        // Fixed-timestep simulation ticks (paused during hitstop or replay pause)
        if (sim.hitstopTimer > 0) {
          sim.hitstopTimer = Math.max(0, sim.hitstopTimer - rawDt);
        } else if (!isReplayRef.current || !replayPausedRef.current) {
          const speedMult = isReplayRef.current ? replaySpeedRef.current : 1;
          simAccum += rawDt * speedMult;
          let steps = 0;
          while (simAccum >= SIM_DT && steps < 6) {
            sim.step();
            simAccum -= SIM_DT;
            steps += 1;
            const evs = sim.drainEvents();
            if (evs.length) renderer.processEvents(evs, true);
          }
          if (sim.gameOver && !isReplayRef.current) {
            void handleEndOfMatch(sim);
          }
        }

        renderer.updateFX(rawDt);

        // Selectable 15 / 30 / 60 / 120 FPS render gate
        const minFrameMs = 1000 / fpsLimitRef.current;
        if (now - lastRender >= minFrameMs - 1) {
          lastRender = now;
          const rawDpr = window.devicePixelRatio || 1;
          const dpr = fpsLimitRef.current <= 30 ? 1 : Math.min(1.5, rawDpr);
          const cw = canvas.clientWidth;
          const ch = canvas.clientHeight;
          if (cw > 0 && ch > 0) {
            if (canvas.width !== Math.floor(cw * dpr) || canvas.height !== Math.floor(ch * dpr)) {
              canvas.width = Math.floor(cw * dpr);
              canvas.height = Math.floor(ch * dpr);
            }
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
              renderer.render(ctx, cw, ch);
            }
          }

          if (minimapRef.current) {
            const mctx = minimapRef.current.getContext('2d');
            if (mctx) {
              renderer.renderMinimap(mctx, minimapRef.current.width, minimapRef.current.height);
            }
          }

          frameCount += 1;
          const elapsed = now - fpsTimer;
          if (elapsed >= 500) {
            if (elapsed < 2000) {
              measuredFps = Math.max(1, Math.round((frameCount * 1000) / elapsed));
            }
            frameCount = 0;
            fpsTimer = now;
          }
        }

        hudAccum += rawDt;
        if (hudAccum >= 0.16) {
          hudAccum = 0;
          pushHudSnapshot(measuredFps);
        }
      }
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [pushHudSnapshot, setAppScreen]);

  // Canvas pointer & touch interactions (select, box select, move/attack, pinch-zoom, two-finger pan)
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const middlePanRef = useRef<{ x: number; y: number } | null>(null);
  const touchPanRef = useRef<{ x: number; y: number; dist: number } | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    soundEngine.unlock();
    const canvas = canvasRef.current;
    const renderer = rendererRef.current;
    const sim = simRef.current;
    if (!canvas || !renderer || !sim || screenRef.current !== 'playing') return;

    activePointerIdsRef.current.add(e.pointerId);
    if (e.pointerType === 'touch' && activePointerIdsRef.current.size >= 2) {
      multiTouchActiveRef.current = true;
      dragStartRef.current = null;
      renderer.dragBox = null;
      return;
    }

    if (e.button === 1) {
      e.preventDefault();
      middlePanRef.current = { x: e.clientX, y: e.clientY };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore unsupported pointer capture
      }
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const world = renderer.screenToTile(sx, sy, rect.width, rect.height);
    const ground = renderer.screenToGroundTile(sx, sy, rect.width, rect.height);

    // Building placement on click (uses exact tile top-left diamond grid)
    if (e.button === 0 && renderer.placementType) {
      dispatchCommand({
        cmd: 'place_building',
        playerId: activePlayerIdRef.current,
        buildingType: renderer.placementType,
        tx: world.tx,
        ty: world.ty,
      });
      renderer.placementType = null;
      return;
    }

    // Right-click (or Ctrl+Left-click on Mac trackpad) contextual Move / Attack / Capture / Repair
    const isCommandClick =
      e.button === 2 || (e.button === 0 && e.ctrlKey && renderer.selectedUnitIds.size > 0);
    if (isCommandClick) {
      const selIds = Array.from(renderer.selectedUnitIds);
      if (selIds.length === 0) return;

      const enemyUnit = renderer.pickUnitAtScreen(
        sx,
        sy,
        rect.width,
        rect.height,
        (u) => sim.isEnemy(activePlayerIdRef.current, u.playerId) && renderer.isTileVisible(u.x, u.y),
        12
      );
      if (enemyUnit) {
        renderer.addOrderPulse(enemyUnit.x, enemyUnit.y, 'attack');
        dispatchCommand({
          cmd: 'attack_target',
          playerId: activePlayerIdRef.current,
          unitIds: selIds,
          targetId: enemyUnit.id,
          targetKind: 'unit',
        });
        return;
      }

      const enemyB = renderer.pickBuildingAtScreen(
        sx,
        sy,
        rect.width,
        rect.height,
        (b) =>
          sim.isEnemy(activePlayerIdRef.current, b.playerId) &&
          renderer.isTileExplored(b.tx + b.size / 2, b.ty + b.size / 2)
      );
      if (enemyB) {
        renderer.addOrderPulse(enemyB.tx + enemyB.size / 2, enemyB.ty + enemyB.size / 2, 'attack');
        dispatchCommand({
          cmd: 'attack_target',
          playerId: activePlayerIdRef.current,
          unitIds: selIds,
          targetId: enemyB.id,
          targetKind: 'building',
        });
        return;
      }

      // Allow Engineer right-clicking damaged allied/own building to repair it
      const hasEngineer = selIds.some((id) =>
        sim.units.some((u) => u.id === id && u.playerId === activePlayerIdRef.current && u.type === 'engineer')
      );
      if (hasEngineer) {
        const allyDamagedB = renderer.pickBuildingAtScreen(
          sx,
          sy,
          rect.width,
          rect.height,
          (b) => !sim.isEnemy(activePlayerIdRef.current, b.playerId) && b.hp < b.maxHp
        );
        if (allyDamagedB) {
          renderer.addOrderPulse(allyDamagedB.tx + allyDamagedB.size / 2, allyDamagedB.ty + allyDamagedB.size / 2, 'move');
          dispatchCommand({
            cmd: 'attack_target',
            playerId: activePlayerIdRef.current,
            unitIds: selIds,
            targetId: allyDamagedB.id,
            targetKind: 'building',
          });
          return;
        }
      }

      renderer.addOrderPulse(ground.x, ground.y, attackMoveModeRef.current ? 'attack' : 'move');
      dispatchCommand({
        cmd: 'move_units',
        playerId: activePlayerIdRef.current,
        unitIds: selIds,
        x: ground.x,
        y: ground.y,
        attackMove: attackMoveModeRef.current,
      });
      attackMoveModeRef.current = false;
      setAttackMoveMode(false);
      return;
    }

    if (e.button !== 0) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore unsupported pointer capture
    }
    dragStartRef.current = { x: sx, y: sy };
    renderer.dragBox = { x1: sx, y1: sy, x2: sx, y2: sy };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const renderer = rendererRef.current;
    const sim = simRef.current;
    if (!canvas || !renderer) return;
    if (middlePanRef.current) {
      renderer.camX -= (e.clientX - middlePanRef.current.x) / renderer.zoom;
      renderer.camY -= (e.clientY - middlePanRef.current.y) / renderer.zoom;
      renderer.clampCamera();
      middlePanRef.current = { x: e.clientX, y: e.clientY };
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const world = renderer.screenToTile(sx, sy, rect.width, rect.height);
    renderer.hoverTile = { tx: world.tx, ty: world.ty };
    if (dragStartRef.current && renderer.dragBox) {
      renderer.dragBox.x2 = sx;
      renderer.dragBox.y2 = sy;
      return;
    }
    if (screenRef.current === 'playing' && sim) {
      if (renderer.placementType || attackMoveModeRef.current) {
        setCanvasCursor('crosshair');
      } else {
        const pid = activePlayerIdRef.current;
        const hoveringEnemy =
          renderer.selectedUnitIds.size > 0 &&
          Boolean(
            renderer.pickUnitAtScreen(
              sx,
              sy,
              rect.width,
              rect.height,
              (u) => sim.isEnemy(pid, u.playerId) && renderer.isTileVisible(u.x, u.y),
              8
            )
          );
        if (hoveringEnemy) {
          setCanvasCursor('crosshair');
        } else {
          const hoveringFriend = Boolean(
            renderer.pickUnitAtScreen(sx, sy, rect.width, rect.height, (u) => u.playerId === pid, 8) ||
              renderer.pickBuildingAtScreen(sx, sy, rect.width, rect.height, (b) => b.playerId === pid)
          );
          setCanvasCursor(hoveringFriend ? 'pointer' : 'default');
        }
      }
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointerIdsRef.current.delete(e.pointerId);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    if (activePointerIdsRef.current.size === 0) {
      multiTouchActiveRef.current = false;
    }
    middlePanRef.current = null;
    dragStartRef.current = null;
    if (rendererRef.current) rendererRef.current.dragBox = null;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointerIdsRef.current.delete(e.pointerId);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    if (middlePanRef.current && e.button === 1) {
      middlePanRef.current = null;
      return;
    }
    const canvas = canvasRef.current;
    const renderer = rendererRef.current;
    const sim = simRef.current;
    if (multiTouchActiveRef.current) {
      dragStartRef.current = null;
      if (renderer) renderer.dragBox = null;
      if (activePointerIdsRef.current.size === 0) multiTouchActiveRef.current = false;
      return;
    }
    if (!canvas || !renderer || !sim || !dragStartRef.current) return;

    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const start = dragStartRef.current;
    dragStartRef.current = null;
    renderer.dragBox = null;

    const dragDist = Math.hypot(sx - start.x, sy - start.y);
    const pid = activePlayerIdRef.current;

    if (dragDist > 12) {
      // Box select friendly units (Shift adds to existing selection)
      const minX = Math.min(start.x, sx);
      const maxX = Math.max(start.x, sx);
      const minY = Math.min(start.y, sy);
      const maxY = Math.max(start.y, sy);
      if (!e.shiftKey) renderer.selectedUnitIds.clear();
      renderer.selectedBuildingId = null;
      for (const u of sim.units) {
        if (u.playerId !== pid) continue;
        const p = renderer.tileToWorldPx(u.x, u.y);
        const sp = renderer.worldPxToScreen(p.px, p.py + 12, rect.width, rect.height);
        if (sp.sx >= minX - 6 && sp.sx <= maxX + 6 && sp.sy >= minY - 6 && sp.sy <= maxY + 6) {
          renderer.selectedUnitIds.add(u.id);
        }
      }
      if (renderer.selectedUnitIds.size > 0) soundEngine.playClick();
      return;
    }

    const ground = renderer.screenToGroundTile(sx, sy, rect.width, rect.height);
    // Attack-move click on touch/desktop
    if (attackMoveModeRef.current && renderer.selectedUnitIds.size > 0) {
      renderer.addOrderPulse(ground.x, ground.y, 'attack');
      dispatchCommand({
        cmd: 'move_units',
        playerId: pid,
        unitIds: Array.from(renderer.selectedUnitIds),
        x: ground.x,
        y: ground.y,
        attackMove: true,
      });
      attackMoveModeRef.current = false;
      setAttackMoveMode(false);
      return;
    }

    const clickedUnit = renderer.pickUnitAtScreen(
      sx,
      sy,
      rect.width,
      rect.height,
      (u) => u.playerId === pid,
      10
    );
    if (clickedUnit) {
      const now = performance.now();
      const isDouble =
        lastUnitClickRef.current.id === clickedUnit.id && now - lastUnitClickRef.current.time < 340;
      lastUnitClickRef.current = { id: clickedUnit.id, time: now };

      if (isDouble) {
        // Double-click selects all visible friendly units of the same type
        renderer.selectedUnitIds.clear();
        renderer.selectedBuildingId = null;
        for (const u of sim.units) {
          if (u.playerId !== pid || u.type !== clickedUnit.type) continue;
          const p = renderer.tileToWorldPx(u.x, u.y);
          const sp = renderer.worldPxToScreen(p.px, p.py + 12, rect.width, rect.height);
          if (sp.sx >= 0 && sp.sx <= rect.width && sp.sy >= 0 && sp.sy <= rect.height) {
            renderer.selectedUnitIds.add(u.id);
          }
        }
      } else if (e.shiftKey) {
        if (renderer.selectedUnitIds.has(clickedUnit.id)) {
          renderer.selectedUnitIds.delete(clickedUnit.id);
        } else {
          renderer.selectedUnitIds.add(clickedUnit.id);
        }
        renderer.selectedBuildingId = null;
      } else {
        renderer.selectedUnitIds.clear();
        renderer.selectedUnitIds.add(clickedUnit.id);
        renderer.selectedBuildingId = null;
      }
      soundEngine.playClick();
      return;
    }

    const clickedB = renderer.pickBuildingAtScreen(
      sx,
      sy,
      rect.width,
      rect.height,
      (b) => b.playerId === pid
    );
    if (clickedB) {
      renderer.selectedUnitIds.clear();
      renderer.selectedBuildingId = clickedB.id;
      soundEngine.playClick();
      return;
    }

    // Red Alert 2 / mobile friendly: clicking/tapping open ground or enemy while units selected issues move/attack order!
    if ((e.pointerType === 'touch' || leftClickMoveRef.current) && renderer.selectedUnitIds.size > 0 && !e.shiftKey) {
      const selIds = Array.from(renderer.selectedUnitIds);
      const enemyUnit = renderer.pickUnitAtScreen(
        sx,
        sy,
        rect.width,
        rect.height,
        (u) => sim.isEnemy(pid, u.playerId) && renderer.isTileVisible(u.x, u.y),
        14
      );
      if (enemyUnit) {
        renderer.addOrderPulse(enemyUnit.x, enemyUnit.y, 'attack');
        dispatchCommand({ cmd: 'attack_target', playerId: pid, unitIds: selIds, targetId: enemyUnit.id, targetKind: 'unit' });
        return;
      }
      const enemyB = renderer.pickBuildingAtScreen(
        sx,
        sy,
        rect.width,
        rect.height,
        (b) => sim.isEnemy(pid, b.playerId) && renderer.isTileExplored(b.tx + b.size / 2, b.ty + b.size / 2)
      );
      if (enemyB) {
        renderer.addOrderPulse(enemyB.tx + enemyB.size / 2, enemyB.ty + enemyB.size / 2, 'attack');
        dispatchCommand({ cmd: 'attack_target', playerId: pid, unitIds: selIds, targetId: enemyB.id, targetKind: 'building' });
        return;
      }
      const hasEngineer = selIds.some((id) =>
        sim.units.some((u) => u.id === id && u.playerId === pid && u.type === 'engineer')
      );
      if (hasEngineer) {
        const allyDamagedB = renderer.pickBuildingAtScreen(
          sx,
          sy,
          rect.width,
          rect.height,
          (b) => !sim.isEnemy(pid, b.playerId) && b.hp < b.maxHp
        );
        if (allyDamagedB) {
          renderer.addOrderPulse(allyDamagedB.tx + allyDamagedB.size / 2, allyDamagedB.ty + allyDamagedB.size / 2, 'move');
          dispatchCommand({ cmd: 'attack_target', playerId: pid, unitIds: selIds, targetId: allyDamagedB.id, targetKind: 'building' });
          return;
        }
      }
      renderer.addOrderPulse(ground.x, ground.y, 'move');
      dispatchCommand({ cmd: 'move_units', playerId: pid, unitIds: selIds, x: ground.x, y: ground.y, attackMove: false });
      return;
    }

    if (!e.shiftKey) {
      renderer.selectedUnitIds.clear();
      renderer.selectedBuildingId = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    renderer.zoom = Math.max(0.55, Math.min(1.8, renderer.zoom + delta));
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const renderer = rendererRef.current;
    if (!renderer || e.touches.length !== 2) {
      touchPanRef.current = null;
      return;
    }
    const [a, b] = [e.touches[0], e.touches[1]];
    const cx = (a.clientX + b.clientX) / 2;
    const cy = (a.clientY + b.clientY) / 2;
    const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    if (touchPanRef.current) {
      renderer.camX -= (cx - touchPanRef.current.x) / renderer.zoom;
      renderer.camY -= (cy - touchPanRef.current.y) / renderer.zoom;
      const scaleDelta = (dist - touchPanRef.current.dist) * 0.003;
      renderer.zoom = Math.max(0.55, Math.min(1.8, renderer.zoom + scaleDelta));
    }
    touchPanRef.current = { x: cx, y: cy, dist };
  };

  const handleChangeFps = (fps: FpsLimit) => {
    setFpsLimit(fps);
    fpsLimitRef.current = fps;
    savePreferredFpsLocal(fps);
    if (profile) void updatePlayerPreferences(profile.uid, { preferredFps: fps });
  };

  const connectOnlineAuthenticated = useCallback(async (p: PlayerProfile, currentNation: NationId) => {
    const user = auth.currentUser;
    if (!user) return false;
    try {
      const idToken = await user.getIdToken();
      mpClient.connect({
        uid: p.uid,
        name: p.callsign,
        nation: currentNation,
        idToken,
      });
      setMpError(null);
      return true;
    } catch {
      setMpError('ไม่สามารถยืนยันตัวตนได้ กรุณาล็อกอินใหม่อีกครั้ง');
      return false;
    }
  }, []);

  const handleSignIn = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    setMpError(null);
    try {
      const user = await signInCommander();
      if (user) {
        const p = await ensurePlayerProfile(user);
        setProfile(p);
        setNation(p.nation);
        if (modal === 'online') {
          await connectOnlineAuthenticated(p, p.nation);
        }
      }
    } catch (error) {
      console.error('Google Sign-In failed:', error);
      const msg = getAuthErrorMessageTh(error);
      setAuthError(msg);
      setMpError(msg);
    } finally {
      setAuthLoading(false);
    }
  }, [connectOnlineAuthenticated, modal]);

  const openOnlineModal = async () => {
    setMpError(null);
    setModal('online');
    if (profile && auth.currentUser) {
      await connectOnlineAuthenticated(profile, nation);
    }
  };

  const openLeaderboardModal = async () => {
    setModal('leaderboard');
    setLbLoading(true);
    const rows = await fetchLeaderboard();
    setLeaderboard(rows);
    setLbLoading(false);
  };

  const openReplaysModal = async () => {
    setModal('replays');
    setReplaysLoading(true);
    const local = loadLocalReplays();
    const cloud = await fetchPublicReplays();
    const seen = new Set(local.map((r) => r.id));
    setReplays([...local, ...cloud.filter((c) => !seen.has(c.id))]);
    setReplaysLoading(false);
  };

  return (
    <div className={`relative w-full h-[100dvh] overflow-hidden bg-[#10151a] ${screen === 'playing' ? 'select-none' : ''}`}>
      {/* Persistent Game Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onWheel={handleWheel}
        onTouchMove={handleTouchMove}
        onTouchEnd={() => {
          touchPanRef.current = null;
        }}
        style={{ cursor: canvasCursor }}
        className={`absolute inset-0 w-full h-full block touch-none ${screen === 'title' ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
      />

      {screen === 'title' && (
        <TitleScreen
          nation={nation}
          onSelectNation={(n) => {
            setNation(n);
            lastMatchOptsRef.current.nation = n;
            if (profile) void updatePlayerPreferences(profile.uid, { nation: n });
          }}
          fpsLimit={fpsLimit}
          onSelectFps={handleChangeFps}
          profile={profile}
          authLoading={authLoading}
          authError={authError}
          onDismissAuthError={() => setAuthError(null)}
          onSignIn={() => void handleSignIn()}
          onSignOut={() => void signOutCommander()}
          onQuickStart={() => startSkirmish({ ...lastMatchOptsRef.current, nation })}
          onOpenCampaign={() => setModal('campaign')}
          onOpenSkirmish={() => setModal('skirmish')}
          onOpenOnline={openOnlineModal}
          onOpenLeaderboard={openLeaderboardModal}
          onOpenReplays={openReplaysModal}
        />
      )}

      {(screen === 'playing' || screen === 'paused' || screen === 'gameover') && (
        <GameHud
          hud={hud}
          minimapRef={minimapRef}
          fpsLimit={fpsLimit}
          onChangeFps={handleChangeFps}
          muted={muted}
          onToggleMute={() =>
            setMuted((prev) => {
              soundEngine.setMuted(!prev);
              return !prev;
            })
          }
          onPause={() => setAppScreen(screen === 'paused' ? 'playing' : 'paused')}
          onQueueBuilding={(bt) => {
            soundEngine.playClick();
            dispatchCommand({ cmd: 'queue_building', playerId: activePlayerIdRef.current, buildingType: bt });
          }}
          onCancelBuilding={(cat) =>
            dispatchCommand({ cmd: 'cancel_building', playerId: activePlayerIdRef.current, category: cat })
          }
          onStartPlaceBuilding={(bt) => {
            if (rendererRef.current) rendererRef.current.placementType = bt;
          }}
          onQueueUnit={(ut) => {
            soundEngine.playClick();
            dispatchCommand({ cmd: 'queue_unit', playerId: activePlayerIdRef.current, unitType: ut });
          }}
          onSellSelected={() => {
            const bid = rendererRef.current?.selectedBuildingId;
            if (bid !== null && bid !== undefined) {
              dispatchCommand({ cmd: 'sell_building', playerId: activePlayerIdRef.current, buildingId: bid });
              rendererRef.current!.selectedBuildingId = null;
            }
          }}
          onDeployMcv={() => {
            const sim = simRef.current;
            const r = rendererRef.current;
            if (!sim || !r) return;
            const mcv = sim.units.find(
              (u) => r.selectedUnitIds.has(u.id) && u.playerId === activePlayerIdRef.current && u.type === 'mcv'
            );
            if (mcv) {
              dispatchCommand({ cmd: 'deploy_mcv', playerId: activePlayerIdRef.current, unitId: mcv.id });
            }
          }}
          onSelectAllArmy={() => {
            const sim = simRef.current;
            const r = rendererRef.current;
            if (!sim || !r) return;
            r.selectedUnitIds.clear();
            r.selectedBuildingId = null;
            for (const u of sim.units) {
              if (u.playerId === activePlayerIdRef.current && u.type !== 'harvester' && u.type !== 'engineer') {
                r.selectedUnitIds.add(u.id);
              }
            }
            soundEngine.playClick();
          }}
          onCenterBase={() => rendererRef.current?.focusOnPlayer(activePlayerIdRef.current)}
          onToggleAttackMove={() => {
            attackMoveModeRef.current = !attackMoveModeRef.current;
            setAttackMoveMode(attackMoveModeRef.current);
            setCanvasCursor(attackMoveModeRef.current ? 'crosshair' : 'default');
          }}
          attackMoveMode={attackMoveMode}
          onToggleLeftClickMove={() => {
            leftClickMoveRef.current = !leftClickMoveRef.current;
            setLeftClickMove(leftClickMoveRef.current);
          }}
          leftClickMove={leftClickMove}
          onStopSelected={() => {
            const ids = Array.from(rendererRef.current?.selectedUnitIds ?? []);
            if (ids.length > 0) {
              dispatchCommand({ cmd: 'stop_units', playerId: activePlayerIdRef.current, unitIds: ids });
            }
          }}
          isReplay={isReplay}
          replaySpeed={replaySpeed}
          replayPaused={replayPaused}
          replayProgress={hud.tick}
          replayDuration={replayDuration}
          onReplayToggle={() => {
            replayPausedRef.current = !replayPausedRef.current;
            setReplayPaused(replayPausedRef.current);
          }}
          onReplaySpeed={(s) => {
            replaySpeedRef.current = s;
            setReplaySpeed(s);
          }}
          onReplayExit={() => {
            isReplayRef.current = false;
            setIsReplay(false);
            setAppScreen('title');
          }}
          onMinimapClick={(nx, ny) => {
            const sim = simRef.current;
            if (sim && rendererRef.current) {
              rendererRef.current.focusOnTile(nx * sim.map.width, ny * sim.map.height);
            }
          }}
        />
      )}

      {(screen === 'playing' || screen === 'paused') && activeMission && !isReplay && (
        <StoryOverlay
          mission={activeMission}
          objectives={missionObjectives}
          transmission={activeTransmission}
          onDismissTransmission={() => setActiveTransmission(null)}
        />
      )}

      {modal === 'campaign' && (
        <CampaignModal
          progress={campaignProgress}
          defaultNation={nation}
          onClose={() => setModal('none')}
          onStartMission={(mission, chosenNation) => startCampaignMission(mission, chosenNation)}
        />
      )}

      {modal === 'skirmish' && (
        <SkirmishModal
          initialMap={lastMatchOptsRef.current.mapId}
          initialNation={nation}
          onClose={() => setModal('none')}
          onStart={(opts) => {
            setNation(opts.nation);
            startSkirmish(opts);
          }}
        />
      )}

      {modal === 'online' && (
        <OnlineModal
          isAuthenticated={Boolean(profile && auth.currentUser)}
          authLoading={authLoading}
          onSignIn={() => void handleSignIn()}
          nation={nation}
          socketId={socketId}
          onlineCount={onlineCount}
          queueStatus={queueStatus}
          room={room}
          errorMsg={mpError}
          onClose={() => setModal('none')}
          onJoinQueue={(mode) => mpClient.joinQueue(mode)}
          onLeaveQueue={() => mpClient.leaveQueue()}
          onCreateRoom={(mapId, maxPlayers) =>
            mpClient.createRoom({
              roomName: `${profile?.callsign || 'Commander'}'s Room`,
              mapId,
              mode: maxPlayers === 2 ? '1v1' : maxPlayers <= 4 ? 'ffa4' : 'ffa8',
              maxPlayers,
            })
          }
          onJoinRoom={(code) => mpClient.joinRoom(code)}
          onUpdateSlot={(patch) => {
            if (patch.nation) setNation(patch.nation);
            mpClient.updateSlot(patch);
          }}
          onStartRoom={(fillAI) => mpClient.startRoom(fillAI)}
          onLeaveRoom={() => {
            mpClient.leaveRoom();
            setRoom(null);
          }}
        />
      )}

      {modal === 'leaderboard' && (
        <LeaderboardModal
          profile={profile}
          rows={leaderboard}
          loading={lbLoading}
          onClose={() => setModal('none')}
        />
      )}

      {modal === 'replays' && (
        <ReplaysModal
          replays={replays}
          loading={replaysLoading}
          onClose={() => setModal('none')}
          onWatch={(rep) => {
            activeMissionRef.current = null;
            setActiveMission(null);
            setMissionObjectives([]);
            setActiveTransmission(null);
            launchMatch({
              mapId: rep.mapId,
              mode: rep.mode,
              seed: rep.seed,
              players: rep.players,
              localPlayerId: 0,
              online: false,
              replayCommands: rep.commands,
              replayDurationTicks: rep.durationTicks,
            });
          }}
        />
      )}

      {screen === 'paused' && (
        <PauseModal
          onResume={() => setAppScreen('playing')}
          onRestart={() => {
            if (isOnlineMatchRef.current) {
              mpClient.leaveRoom();
              setRoom(null);
              isOnlineMatchRef.current = false;
            }
            if (activeMissionRef.current) {
              startCampaignMission(activeMissionRef.current, activeMissionNationRef.current);
              return;
            }
            startSkirmish(lastMatchOptsRef.current);
          }}
          onTitle={() => {
            if (isOnlineMatchRef.current) {
              mpClient.leaveRoom();
              setRoom(null);
              isOnlineMatchRef.current = false;
            }
            activeMissionRef.current = null;
            setActiveMission(null);
            setMissionObjectives([]);
            setActiveTransmission(null);
            setAppScreen('title');
          }}
        />
      )}

      {screen === 'gameover' && (
        <EndMatchModal
          victory={endSummary.victory}
          durationSec={endSummary.durationSec}
          unitsDestroyed={endSummary.unitsDestroyed}
          oreHarvested={endSummary.oreHarvested}
          mmrDelta={endSummary.mmrDelta}
          missionTitle={endSummary.missionTitle}
          debriefText={endSummary.debriefText}
          nextMissionLabel={
            endSummary.nextMission
              ? `ภารกิจถัดไป: ${endSummary.nextMission.titleTh}`
              : null
          }
          onNextMission={
            endSummary.nextMission
              ? () => {
                  const next = endSummary.nextMission!;
                  startCampaignMission(
                    next,
                    next.allowNationChoice ? nation : undefined
                  );
                }
              : null
          }
          onPlayAgain={() => {
            if (isOnlineMatchRef.current) {
              mpClient.leaveRoom();
              setRoom(null);
              isOnlineMatchRef.current = false;
              setAppScreen('title');
              openOnlineModal();
              return;
            }
            if (activeMissionRef.current) {
              startCampaignMission(activeMissionRef.current, activeMissionNationRef.current);
              return;
            }
            startSkirmish(lastMatchOptsRef.current);
          }}
          onWatchReplay={() => {
            const rep = lastReplayRef.current;
            if (!rep) return;
            launchMatch({
              mapId: rep.mapId,
              mode: rep.mode,
              seed: rep.seed,
              players: rep.players,
              localPlayerId: 0,
              online: false,
              replayCommands: rep.commands,
              replayDurationTicks: rep.durationTicks,
            });
          }}
          onTitle={() => {
            activeMissionRef.current = null;
            setActiveMission(null);
            setMissionObjectives([]);
            setActiveTransmission(null);
            setAppScreen('title');
          }}
        />
      )}
    </div>
  );
}
