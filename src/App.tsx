import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Activity, Camera, Eye, EyeOff, Layers, RotateCcw, Table2, X } from 'lucide-react';
import {
  PLCScanEngine,
  type FaultId,
  type ForceMode,
  type LadderRung,
  type PLCSnapshot,
} from './engine/PLCScanEngine';
import { PLCAudioSynth } from './engine/PLCAudioSynth';
import { WebSerialBridge } from './engine/WebSerialBridge';
import { WebSocketHardwareBridge } from './engine/WebSocketHardwareBridge';
import {
  LOCALE_STORAGE_KEY,
  TRANSLATIONS,
  loadSavedLocale,
  localized,
  type Locale,
} from './i18n/translations';
import {
  decodeProjectFromHash,
  encodeProjectToHash,
  type SharedProjectPayload,
} from './engine/ProjectShare';
import { HapticsBridge } from './engine/HapticsBridge';
import {
  FAULT_MISSION_ID,
  claimReward,
  createMissionTelemetry,
  diagnoseFault,
  evaluateMission,
  pickMysteryFault,
  restartMissionAttempt,
  updateMissionTelemetry,
  type MissionTelemetry,
} from './engine/missionProgress';
import {
  FACTORY_SCENE_DESCRIPTORS,
  FactoryScenes3D,
  type CameraPresetId,
  type FactorySceneId,
  type ProjectedTag,
} from './three/FactoryScenes3D';
import {
  CHALLENGE_MISSIONS,
  DEMO_PROJECTS,
  type PLCChallengeMission,
} from './data/PLCProjects';
import { TUTORIAL_FINISH } from './data/tutorial';
import { LadderEditor } from './components/LadderEditor';
import { Tutorial } from './components/Tutorial';
import { ErrorBoundary } from './components/ErrorBoundary';
import { extractSample, LogicAnalyzer, type ScopeSample } from './components/LogicAnalyzer';
import { IOWatchTable } from './components/IOWatchTable';
import {
  ArduinoExportDialog,
  ConfettiOverlay,
  FaultLabDrawer,
  MissionBanner,
  ProjectSelectorDialog,
  QuickIOStrip,
  TopControlBar,
  ViewportExpandButton,
} from './components/WorkbenchHUD';

const STORAGE_STATE_KEY = 'plclab3d_v1_state';
const STORAGE_BADGES_KEY = 'plclab3d_v1_badges';
const STORAGE_ONBOARDED_KEY = 'plclab3d_v2_onboarded';
const MAX_UNDO_HISTORY = 50;
const MAX_SCOPE_SAMPLES = 600; // 15s at 40Hz

interface PersistedState {
  sceneId: FactorySceneId;
  activePresetId: string | null;
  activeMissionId: string | null;
  rungs: LadderRung[];
}

/** Everything the tutorial puts aside and brings back when it ends. */
interface TutorialBackup extends PersistedState {
  telemetry: MissionTelemetry;
  history: LadderRung[][];
  historyIdx: number;
}

function loadSavedState(): PersistedState {
  // 1. Check URL #p=... shared project hash first
  if (typeof window !== 'undefined' && window.location.hash.startsWith('#p=')) {
    const shared = decodeProjectFromHash(
      window.location.hash,
      Object.keys(FACTORY_SCENE_DESCRIPTORS)
    );
    if (shared) {
      return {
        sceneId: shared.sceneId,
        activePresetId: null,
        activeMissionId: null,
        rungs: shared.rungs,
      };
    }
  }

  // 2. Load from localStorage
  try {
    const raw = localStorage.getItem(STORAGE_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedState;
      if (parsed && Array.isArray(parsed.rungs) && parsed.sceneId in FACTORY_SCENE_DESCRIPTORS) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupt storage
  }

  const def = DEMO_PROJECTS[0];
  return {
    sceneId: def.sceneId,
    activePresetId: def.id,
    activeMissionId: null,
    rungs: structuredClone(def.rungs),
  };
}

function loadSavedBadges(): Record<string, number> {
  try {
    const raw = localStorage.getItem(STORAGE_BADGES_KEY);
    if (raw) return JSON.parse(raw) as Record<string, number>;
  } catch {
    // ignore
  }
  return {};
}

export default function App() {
  const initialState = useMemo(() => loadSavedState(), []);
  const [sceneId, setSceneId] = useState<FactorySceneId>(initialState.sceneId);
  const [activePresetId, setActivePresetId] = useState<string | null>(initialState.activePresetId);
  const [activeMissionId, setActiveMissionId] = useState<string | null>(initialState.activeMissionId);
  const [rungs, setRungs] = useState<LadderRung[]>(initialState.rungs);
  const [badges, setBadges] = useState<Record<string, number>>(() => loadSavedBadges());

  // 50-Step Undo / Redo History
  const historyRef = useRef<LadderRung[][]>([structuredClone(initialState.rungs)]);
  const historyIdxRef = useRef<number>(0);
  const [historyMeta, setHistoryMeta] = useState({ idx: 0, len: 1 });

  const [expandMode, setExpandMode] = useState<'split' | '3d' | 'ladder'>('split');
  const [desktopSplitPct, setDesktopSplitPct] = useState<number>(45);
  const [workbenchTab, setWorkbenchTab] = useState<'ladder' | 'scope' | 'watch'>('ladder');
  const [projectDialogOpen, setProjectDialogOpen] = useState(false);
  const [arduinoDialogOpen, setArduinoDialogOpen] = useState(false);
  const [faultLabOpen, setFaultLabOpen] = useState(false);
  const [mysteryFaultActive, setMysteryFaultActive] = useState(false);
  const [show3DTags, setShow3DTags] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('iso');
  const [projectedTags, setProjectedTags] = useState<ProjectedTag[]>([]);
  const [muted, setMuted] = useState(false);
  const [confettiActive, setConfettiActive] = useState(false);
  const [serialConnected, setSerialConnected] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [locale, setLocale] = useState<Locale>(() => loadSavedLocale());
  const [contextLost, setContextLost] = useState(false);
  const [hintDismissed, setHintDismissed] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const camPopoverId = useId();
  const camPopoverRef = useRef<HTMLDivElement>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [tourStep, setTourStep] = useState<number | null>(() => {
    try {
      return localStorage.getItem(STORAGE_ONBOARDED_KEY) ? null : 0;
    } catch {
      return null;
    }
  });

  const tutorialBackupRef = useRef<TutorialBackup | null>(null);
  /** The tutorial's practice program is on screen, not the user's own work. */
  const tutorialRunning = tourStep !== null && tourStep > 0;

  const audioRef = useRef<PLCAudioSynth | null>(null);
  if (!audioRef.current) {
    audioRef.current = new PLCAudioSynth();
  }

  const initialTelemetry = useMemo(
    () => createMissionTelemetry(initialState.activeMissionId),
    [initialState]
  );
  const engineRef = useRef<PLCScanEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new PLCScanEngine(initialState.rungs);
    // A reloaded fault mission needs its hidden fault back in the engine
    if (initialTelemetry.injectedMissionFault) {
      engineRef.current.setActiveFaults([initialTelemetry.injectedMissionFault]);
    }
  }

  const serialRef = useRef<WebSerialBridge | null>(null);
  if (!serialRef.current) {
    serialRef.current = new WebSerialBridge();
  }

  const wsRef = useRef<WebSocketHardwareBridge | null>(null);
  if (!wsRef.current) {
    wsRef.current = new WebSocketHardwareBridge();
  }

  const t = TRANSLATIONS[locale];

  const [snapshot, setSnapshot] = useState<PLCSnapshot>(() => engineRef.current!.getSnapshot());
  const scopeSamplesRef = useRef<ScopeSample[]>([]);
  const telemetryRef = useRef<MissionTelemetry>(initialTelemetry);
  const prevSnapRef = useRef<PLCSnapshot>(snapshot);
  const rungsRef = useRef<LadderRung[]>(rungs);

  const mainSplitRef = useRef<HTMLElement>(null);
  const viewportContainerRef = useRef<HTMLDivElement>(null);
  const threeRef = useRef<FactoryScenes3D | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? null : cur));
      toastTimerRef.current = null;
    }, 2400);
  }, []);

  useEffect(() => {
    setHintDismissed(false);
  }, [activePresetId, sceneId]);

  const activeMission: PLCChallengeMission | null = useMemo(
    () => CHALLENGE_MISSIONS.find((m) => m.id === activeMissionId) ?? null,
    [activeMissionId]
  );

  /**
   * Starts a clean mission attempt: progress, program memory and crate score all
   * restart together, so leftovers of an earlier attempt can never count.
   */
  const startNewAttempt = useCallback(() => {
    const tel = telemetryRef.current;
    if (tel.missionId === null || tel.done) return;
    telemetryRef.current = restartMissionAttempt(tel);
    engineRef.current!.clearProgramState();
    threeRef.current?.resetSortStats();
    prevSnapRef.current = engineRef.current!.getSnapshot();
  }, []);

  /** Applies a new program; a logic change (not a comment) restarts the attempt. */
  const applyRungs = useCallback(
    (nextRungs: LadderRung[]) => {
      const logicOf = (list: LadderRung[]) =>
        JSON.stringify(list, (key, value) => (key === 'comment' ? undefined : value));
      if (logicOf(nextRungs) !== logicOf(rungsRef.current)) startNewAttempt();
      rungsRef.current = nextRungs;
      engineRef.current!.setProgram(nextRungs);
      setRungs(nextRungs);
    },
    [startNewAttempt]
  );

  const commitRungsWithHistory = useCallback((nextRungs: LadderRung[], resetHistory = false) => {
    const cloned = structuredClone(nextRungs);
    if (resetHistory) {
      historyRef.current = [cloned];
      historyIdxRef.current = 0;
    } else {
      const sliced = historyRef.current.slice(0, historyIdxRef.current + 1);
      sliced.push(cloned);
      if (sliced.length > MAX_UNDO_HISTORY) {
        sliced.shift();
      }
      historyRef.current = sliced;
      historyIdxRef.current = sliced.length - 1;
    }
    setHistoryMeta({ idx: historyIdxRef.current, len: historyRef.current.length });
    applyRungs(nextRungs);
  }, [applyRungs]);

  const handleUndo = useCallback(() => {
    if (historyIdxRef.current <= 0) return;
    historyIdxRef.current -= 1;
    const snapRungs = structuredClone(historyRef.current[historyIdxRef.current]);
    setHistoryMeta({ idx: historyIdxRef.current, len: historyRef.current.length });
    applyRungs(snapRungs);
  }, [applyRungs]);

  const handleRedo = useCallback(() => {
    if (historyIdxRef.current >= historyRef.current.length - 1) return;
    historyIdxRef.current += 1;
    const snapRungs = structuredClone(historyRef.current[historyIdxRef.current]);
    setHistoryMeta({ idx: historyIdxRef.current, len: historyRef.current.length });
    applyRungs(snapRungs);
  }, [applyRungs]);

  // Global Ctrl+Z / Ctrl+Y shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  // Persist workspace to localStorage automatically
  useEffect(() => {
    if (tutorialRunning) return; // a reload must bring the user's own program back
    try {
      const payload: PersistedState = {
        sceneId,
        activePresetId,
        activeMissionId,
        rungs,
      };
      localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(payload));
    } catch {
      // ignore quota error
    }
  }, [sceneId, activePresetId, activeMissionId, rungs, tutorialRunning]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_BADGES_KEY, JSON.stringify(badges));
    } catch {
      // ignore
    }
  }, [badges]);

  // Keep engine program synced with edited rungs
  useEffect(() => {
    engineRef.current?.setProgram(rungs);
  }, [rungs]);

  // Initialize Three.js 3D Factory Viewport
  useEffect(() => {
    const container = viewportContainerRef.current;
    const engine = engineRef.current;
    const audio = audioRef.current;
    if (!container || !engine || !audio) return;

    const three = new FactoryScenes3D(container, audio, {
      onManualInput: (index, state) => {
        engine.setManualInput(index, state);
        if (!engine.isRunning()) {
          setSnapshot(engine.getSnapshot());
        }
      },
      onSensorUpdate: (sensors) => {
        engine.setSensorInputs(sensors);
      },
      onAnalogSensorUpdate: (values) => {
        engine.setSensorAnalogInputs(values);
      },
      onManualAnalogUpdate: (index, value) => {
        engine.setManualAnalogInput(index, value);
        if (!engine.isRunning()) {
          setSnapshot(engine.getSnapshot());
        }
      },
      onSortEvent: (stats) => {
        telemetryRef.current.sort = stats;
      },
      onContextLostChange: (lost) => {
        setContextLost(lost);
      },
    });
    three.loadScene(sceneId);
    threeRef.current = three;

    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      three.dispose();
      threeRef.current = null;
      audio.dispose();
      void serialRef.current?.disconnect();
      wsRef.current?.disconnect();
    };
    // Run once on mount; scene switches call threeRef.current.loadScene
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Deterministic 40Hz (25ms) PLC Scan Cycle Loop
  useEffect(() => {
    const engine = engineRef.current!;
    const timer = window.setInterval(() => {
      if (!engine.isRunning()) return;
      const snap = engine.step();
      threeRef.current?.applySnapshot(snap);

      // Record sample into 40Hz Logic Analyzer ring buffer
      const buf = scopeSamplesRef.current;
      buf.push(extractSample(snap, performance.now()));
      if (buf.length > MAX_SCOPE_SAMPLES) {
        buf.splice(0, buf.length - MAX_SCOPE_SAMPLES);
      }

      // Stream to USB Web Serial or Wi-Fi WebSocket hardware if connected
      if (serialRef.current?.isConnected()) {
        void serialRef.current.sendOutputs(snap.outputs, snap.analogOutputs);
      }
      if (wsRef.current?.isConnected()) {
        wsRef.current.sendOutputs(snap.outputs, snap.analogOutputs);
      }

      // Update challenge telemetry when mission is active
      if (activeMission) {
        updateMissionTelemetry(telemetryRef.current, prevSnapRef.current, snap, rungsRef.current);
      }

      prevSnapRef.current = snap;
      setSnapshot(snap);
    }, engine.getScanRateMs());

    return () => window.clearInterval(timer);
  }, [activeMission]);

  // Project 3D floating tag overlays when enabled
  useEffect(() => {
    if (!show3DTags) {
      setProjectedTags([]);
      return;
    }
    let raf = 0;
    let lastUpdate = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - lastUpdate < 33) return; // ~30Hz crisp HUD projection
      lastUpdate = now;
      if (threeRef.current) {
        setProjectedTags(threeRef.current.getProjectedTags());
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [show3DTags, sceneId]);

  // Evaluate mission completion & award 3-star badge + confetti + haptics
  const missionEval = useMemo(() => {
    if (!activeMission) return null;
    return evaluateMission(activeMission, snapshot, telemetryRef.current, rungs, locale);
  }, [activeMission, snapshot, rungs, locale]);

  useEffect(() => {
    if (
      activeMission &&
      missionEval?.passed &&
      claimReward(telemetryRef.current, activeMission.id, missionEval.stars)
    ) {
      audioRef.current?.playSuccessChime();
      HapticsBridge.success();
      setConfettiActive(true);
      setBadges((prev) => ({
        ...prev,
        [activeMission.id]: Math.max(prev[activeMission.id] ?? 0, missionEval.stars),
      }));
    }
  }, [activeMission, missionEval]);

  const handleToggleRun = useCallback(() => {
    audioRef.current?.unlock();
    audioRef.current?.playUiClick();
    HapticsBridge.medium();
    const engine = engineRef.current!;
    const nextRun = !engine.isRunning();
    if (nextRun) startNewAttempt();
    engine.setRunning(nextRun);
    if (!nextRun) {
      audioRef.current?.setMotorHum(false);
      audioRef.current?.setAlarmBuzzer(false);
    }
    const snap = engine.getSnapshot();
    prevSnapRef.current = snap;
    threeRef.current?.applySnapshot(snap);
    setSnapshot(snap);
  }, [startNewAttempt]);

  const handleStepOnce = useCallback(() => {
    audioRef.current?.unlock();
    audioRef.current?.playUiClick();
    HapticsBridge.light();
    const engine = engineRef.current!;
    // Pause continuous scan first if currently running
    if (engine.isRunning()) {
      engine.setRunning(false);
      audioRef.current?.setMotorHum(false);
      audioRef.current?.setAlarmBuzzer(false);
    }
    const snap = engine.stepOnce(engine.getScanRateMs());
    threeRef.current?.applySnapshot(snap);
    const buf = scopeSamplesRef.current;
    buf.push(extractSample(snap, performance.now()));
    if (buf.length > MAX_SCOPE_SAMPLES) {
      buf.splice(0, buf.length - MAX_SCOPE_SAMPLES);
    }
    prevSnapRef.current = snap;
    setSnapshot(snap);
    showToast(t.toastScan(snap.scanCount, snap.configuredScanRateMs));
  }, [showToast, t]);

  const handleToggleWs = useCallback(async () => {
    audioRef.current?.playUiClick();
    const bridge = wsRef.current!;
    if (bridge.isConnected()) {
      bridge.disconnect();
      setWsConnected(false);
      showToast(t.toastWsOff);
      return;
    }
    const url = window.prompt(
      t.promptWsUrl,
      'ws://192.168.4.1:81'
    );
    if (!url) return;
    const ok = await bridge.connect(
      url,
      (frame) => {
        const eng = engineRef.current;
        if (!eng) return;
        if (frame.inputs) {
          frame.inputs.forEach((v, i) => eng.setManualInput(i, v));
        }
        if (frame.analogInputs) {
          eng.setSensorAnalogInputs(frame.analogInputs);
        }
        if (!eng.isRunning()) setSnapshot(eng.getSnapshot());
      },
      (connected, err) => {
        setWsConnected(connected);
        if (err) showToast(err);
      }
    );
    if (ok) showToast(t.toastWsOn(url));
  }, [showToast, t]);

  /** Drops mission state on the way out, including mission 9's hidden fault. */
  const leaveMission = useCallback(() => {
    if (telemetryRef.current.injectedMissionFault) {
      engineRef.current?.clearFaults();
    }
    telemetryRef.current = createMissionTelemetry(null);
    setActiveMissionId(null);
  }, []);

  const handleMissionHintUsed = useCallback(() => {
    telemetryRef.current.hintUsed = true;
  }, []);

  const handleDiagnoseMissionFault = useCallback(
    (guessId: FaultId) => {
      audioRef.current?.playUiClick();
      const result = diagnoseFault(telemetryRef.current, guessId);
      if (result === 'not-inspected') {
        showToast(t.inspectFirst);
      } else if (result === 'correct') {
        engineRef.current?.clearFaults();
        const snap = engineRef.current!.getSnapshot();
        threeRef.current?.applySnapshot(snap);
        setSnapshot(snap);
        showToast(t.toastDiagnosisRight);
      } else {
        showToast(t.toastDiagnosisWrong(t.faultTitles[guessId] ?? guessId));
      }
    },
    [showToast, t]
  );

  const handleResetAll = useCallback(() => {
    audioRef.current?.unlock();
    audioRef.current?.playUiClick();
    HapticsBridge.light();
    const engine = engineRef.current!;
    engine.resetMemory();
    threeRef.current?.resetSimulationState();
    scopeSamplesRef.current = [];
    telemetryRef.current = restartMissionAttempt(telemetryRef.current);
    if (telemetryRef.current.injectedMissionFault) {
      engine.setActiveFaults([telemetryRef.current.injectedMissionFault]);
    }
    const snap = engine.getSnapshot();
    prevSnapRef.current = snap;
    threeRef.current?.applySnapshot(snap);
    setSnapshot(snap);
  }, []);

  const handleManualInput = useCallback((index: number, state: boolean) => {
    audioRef.current?.unlock();
    audioRef.current?.playUiClick();
    engineRef.current?.setManualInput(index, state);
    threeRef.current?.syncToggleVisual(index, state);
    if (!engineRef.current?.isRunning()) {
      setSnapshot(engineRef.current!.getSnapshot());
    }
  }, []);

  const handleManualAnalogChange = useCallback((index: number, value: number | null) => {
    engineRef.current?.setManualAnalogInput(index, value);
    if (index === 1 && value !== null) {
      threeRef.current?.setCabinetPotentiometer(value / 1000);
    }
    if (!engineRef.current?.isRunning()) {
      setSnapshot(engineRef.current!.getSnapshot());
    }
  }, []);

  const handleCycleForceMode = useCallback((index: number) => {
    audioRef.current?.unlock();
    audioRef.current?.playUiClick();
    const engine = engineRef.current!;
    const current = engine.getSnapshot().forceModes[index];
    const order: ForceMode[] = ['AUTO', 'FORCE_ON', 'FORCE_OFF'];
    const next = order[(order.indexOf(current) + 1) % order.length];
    engine.setForceMode(index, next);
    if (telemetryRef.current.missionId !== FAULT_MISSION_ID) startNewAttempt();
    setSnapshot(engine.getSnapshot());
  }, [startNewAttempt]);

  const handleToggleFault = useCallback((id: FaultId) => {
    audioRef.current?.playUiClick();
    const engine = engineRef.current!;
    engine.toggleFault(id);
    const snap = engine.getSnapshot();
    threeRef.current?.applySnapshot(snap);
    setSnapshot(snap);
  }, []);

  const handleInjectMysteryFault = useCallback(() => {
    audioRef.current?.playUiClick();
    const engine = engineRef.current!;
    engine.setActiveFaults([pickMysteryFault(sceneId)]);
    setMysteryFaultActive(true);
    const snap = engine.getSnapshot();
    threeRef.current?.applySnapshot(snap);
    setSnapshot(snap);
    showToast(t.mysteryInjected);
  }, [sceneId, showToast, t]);

  const handleClearFaults = useCallback(() => {
    audioRef.current?.playUiClick();
    const engine = engineRef.current!;
    engine.clearFaults();
    setMysteryFaultActive(false);
    const snap = engine.getSnapshot();
    threeRef.current?.applySnapshot(snap);
    setSnapshot(snap);
  }, []);

  const handleToggleSerial = useCallback(async () => {
    audioRef.current?.playUiClick();
    if (!WebSerialBridge.isSupported()) {
      showToast(t.toastSerialUnsupported);
      return;
    }
    const bridge = serialRef.current!;
    if (bridge.isConnected()) {
      await bridge.disconnect();
      setSerialConnected(false);
      showToast(t.toastSerialOff);
      return;
    }
    try {
      const ok = await bridge.connect(
        (hwInputs) => {
          const eng = engineRef.current;
          if (!eng) return;
          hwInputs.forEach((v, i) => eng.setManualInput(i, v));
          if (!eng.isRunning()) setSnapshot(eng.getSnapshot());
        },
        () => {
          setSerialConnected(false);
          showToast(t.toastSerialOff);
        }
      );
      setSerialConnected(ok);
      if (ok) showToast(t.toastSerialOn);
    } catch {
      showToast(t.toastSerialFailed);
    }
  }, [showToast, t]);

  const handleShareLink = useCallback(async () => {
    audioRef.current?.playUiClick();
    HapticsBridge.light();
    const hash = encodeProjectToHash(sceneId, rungs);
    window.history.replaceState(null, '', hash);
    const fullUrl = window.location.href;
    try {
      await navigator.clipboard.writeText(fullUrl);
      showToast(t.toastLinkCopied);
    } catch {
      showToast(t.toastLinkInBar);
    }
  }, [sceneId, rungs, showToast, t]);

  /**
   * Stops the PLC and shows a scene with a clean machine. The 3D view must get the
   * stopped snapshot too, or the new machine keeps following the old outputs.
   */
  const openScene = useCallback((id: FactorySceneId, faults: FaultId[] = []) => {
    const engine = engineRef.current!;
    engine.setRunning(false);
    engine.resetMemory();
    engine.setActiveFaults(faults);
    setMysteryFaultActive(false);
    setSceneId(id);
    scopeSamplesRef.current = [];
    const snap = engine.getSnapshot();
    prevSnapRef.current = snap;
    threeRef.current?.applySnapshot(snap);
    threeRef.current?.loadScene(id);
    setSnapshot(snap);
  }, []);

  const handleImportProject = useCallback(
    (payload: SharedProjectPayload) => {
      audioRef.current?.playUiClick();
      leaveMission();
      openScene(payload.sceneId);
      commitRungsWithHistory(structuredClone(payload.rungs), true);
      setActivePresetId(null);
      showToast(t.toastImported(localized(FACTORY_SCENE_DESCRIPTORS[payload.sceneId], locale).shortName));
    },
    [commitRungsWithHistory, leaveMission, openScene, showToast, t, locale]
  );

  const handleSelectScene = useCallback(
    (id: FactorySceneId) => {
      audioRef.current?.playUiClick();
      leaveMission();
      openScene(id);
      setActivePresetId(null);
    },
    [leaveMission, openScene]
  );

  const handleSelectDemo = useCallback(
    (demoId: string) => {
      const demo = DEMO_PROJECTS.find((d) => d.id === demoId);
      if (!demo) return;
      audioRef.current?.playUiClick();
      leaveMission();
      openScene(demo.sceneId);
      commitRungsWithHistory(structuredClone(demo.rungs), true);
      setActivePresetId(demo.id);
    },
    [commitRungsWithHistory, leaveMission, openScene]
  );

  const handleSelectMission = useCallback(
    (mission: PLCChallengeMission) => {
      audioRef.current?.playUiClick();
      telemetryRef.current = createMissionTelemetry(mission.id);
      const hiddenFault = telemetryRef.current.injectedMissionFault;
      openScene(mission.sceneId, hiddenFault ? [hiddenFault] : []);
      commitRungsWithHistory(structuredClone(mission.starterRungs), true);
      setActiveMissionId(mission.id);
      setActivePresetId(null);
    },
    [commitRungsWithHistory, openScene]
  );

  const handleToggleMute = useCallback(() => {
    const next = !muted;
    setMuted(next);
    audioRef.current?.setMuted(next);
  }, [muted]);

  const handleToggleLocale = useCallback(() => {
    setLocale((prev) => {
      const next: Locale = prev === 'en' ? 'hi' : 'en';
      try {
        localStorage.setItem(LOCALE_STORAGE_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const beginTutorial = () => {
    audioRef.current?.unlock();
    tutorialBackupRef.current = {
      sceneId,
      activePresetId,
      activeMissionId,
      rungs,
      telemetry: telemetryRef.current,
      history: historyRef.current,
      historyIdx: historyIdxRef.current,
    };
    setFaultLabOpen(false);
    setExpandMode('split');
    setWorkbenchTab('ladder');
    handleSelectDemo(DEMO_PROJECTS[0].id);
    setTourStep(1);
  };

  const endTutorial = () => {
    const backup = tutorialBackupRef.current;
    tutorialBackupRef.current = null;
    if (backup) {
      const telemetry = restartMissionAttempt(backup.telemetry);
      telemetryRef.current = telemetry;
      openScene(backup.sceneId, telemetry.injectedMissionFault ? [telemetry.injectedMissionFault] : []);
      applyRungs(backup.rungs);
      historyRef.current = backup.history;
      historyIdxRef.current = backup.historyIdx;
      setHistoryMeta({ idx: backup.historyIdx, len: backup.history.length });
      setActiveMissionId(backup.activeMissionId);
      setActivePresetId(backup.activePresetId);
    }
    setTourStep(null);
    try {
      localStorage.setItem(STORAGE_ONBOARDED_KEY, '1');
    } catch {
      // ignore
    }
  };

  /** True when the program put aside is more than the untouched first demo. */
  const tutorialHidesOwnWork = () => {
    const backup = tutorialBackupRef.current;
    if (!backup) return false;
    const demo = DEMO_PROJECTS[0];
    return backup.activePresetId !== demo.id || JSON.stringify(backup.rungs) !== JSON.stringify(demo.rungs);
  };

  const handleTutorialNext = () => {
    const next = (tourStep ?? 0) + 1;
    setTourStep(next);
    if (next === TUTORIAL_FINISH) {
      HapticsBridge.success();
      audioRef.current?.playSuccessChime();
      setConfettiActive(true);
    }
  };

  const handleDividerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startPct = desktopSplitPct;
    const containerW = mainSplitRef.current?.clientWidth || window.innerWidth;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const nextPct = startPct + (dx / containerW) * 100;
      setDesktopSplitPct(Math.max(28, Math.min(72, Math.round(nextPct))));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const labelIn = (lang: Locale) => {
    const words = TRANSLATIONS[lang];
    if (activeMission) {
      return `${words.mission} ${activeMission.number}: ${localized(activeMission, lang).title}`;
    }
    const demo = DEMO_PROJECTS.find((d) => d.id === activePresetId);
    if (demo) return localized(demo, lang).title;
    return `${localized(FACTORY_SCENE_DESCRIPTORS[sceneId], lang).shortName} (${words.custom})`;
  };
  const activeLabel = labelIn(locale);
  /** Exported files keep English names, which every toolchain accepts. */
  const exportLabel = labelIn('en');
  const activeDemo = DEMO_PROJECTS.find((d) => d.id === activePresetId);

  const totalEarnedStars = useMemo(
    () => Object.values(badges).reduce((sum, s) => sum + s, 0),
    [badges]
  );

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#070b14] text-slate-100">
      <ConfettiOverlay
        active={confettiActive}
        onDone={() => setConfettiActive(false)}
      />

      {tourStep !== null && (
        <Tutorial
          step={tourStep}
          snapshot={snapshot}
          rungs={rungs}
          locale={locale}
          hasOwnProgram={tutorialHidesOwnWork()}
          onBegin={beginTutorial}
          onNext={handleTutorialNext}
          onStepDone={() => HapticsBridge.light()}
          onExit={endTutorial}
          onPlayMission={() => {
            endTutorial();
            handleSelectMission(CHALLENGE_MISSIONS[0]);
          }}
          onToggleLocale={handleToggleLocale}
        />
      )}

      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-sky-400/50 bg-slate-900/95 px-4 py-2 text-xs font-semibold text-sky-100 shadow-2xl backdrop-blur"
        >
          {toastMsg}
        </div>
      )}

      <TopControlBar
        running={snapshot.running}
        scanTimeMs={snapshot.scanTimeMs}
        scanRateMs={snapshot.configuredScanRateMs}
        sceneId={sceneId}
        activeLabel={activeLabel}
        muted={muted}
        earnedStars={totalEarnedStars}
        activeFaultCount={snapshot.activeFaults.length}
        faultLabOpen={faultLabOpen}
        serialConnected={serialConnected}
        wsConnected={wsConnected}
        locale={locale}
        t={t}
        onToggleRun={handleToggleRun}
        onStepOnce={handleStepOnce}
        onResetAll={handleResetAll}
        onToggleMute={handleToggleMute}
        onToggleFaultLab={() => {
          audioRef.current?.playUiClick();
          setFaultLabOpen((v) => !v);
        }}
        onToggleSerial={handleToggleSerial}
        onToggleWs={handleToggleWs}
        onToggleLocale={handleToggleLocale}
        onShareLink={handleShareLink}
        onOpenProjectDrawer={() => {
          audioRef.current?.playUiClick();
          setProjectDialogOpen(true);
        }}
        onOpenArduinoModal={() => {
          audioRef.current?.playUiClick();
          setArduinoDialogOpen(true);
        }}
        onStartTour={() => setTourStep(0)}
      />

      <FaultLabDrawer
        open={faultLabOpen}
        activeFaults={snapshot.activeFaults}
        concealed={mysteryFaultActive || activeMissionId === FAULT_MISSION_ID}
        locked={activeMissionId === FAULT_MISSION_ID}
        onReveal={() => setMysteryFaultActive(false)}
        t={t}
        onToggleFault={handleToggleFault}
        onInjectMystery={handleInjectMysteryFault}
        onClearAll={handleClearFaults}
        onClose={() => setFaultLabOpen(false)}
      />

      {/* Responsive Split Workbench with Draggable Desktop Divider & Mobile Landscape Support */}
      <main ref={mainSplitRef} className="workbench-split">
        {/* 3D Factory Pane + Quick I/O Strip */}
        <section
          aria-label="3D Factory Simulation Viewport"
          style={
            expandMode === 'split'
              ? ({ '--split-w': `${desktopSplitPct}%` } as React.CSSProperties)
              : undefined
          }
          className={`flex min-h-0 flex-col border-slate-800 ${
            expandMode === 'ladder'
              ? 'hidden'
              : expandMode === '3d'
                ? 'safe-area-bottom h-full w-full'
                : 'workbench-pane-3d'
          }`}
        >
          <ErrorBoundary scope="viewport3d">
            <div className="viewport-3d relative flex-1 overflow-hidden bg-[#090f1d]">
              {/* Absolute, so the canvas size never props the pane open */}
              <div ref={viewportContainerRef} className="absolute inset-0" />

              {contextLost && (
                <div
                  role="alert"
                  className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-slate-950/90 p-4 text-center backdrop-blur"
                >
                  <p className="text-xs font-bold text-amber-300">
                    3D Graphics Context Paused
                  </p>
                  <p className="max-w-xs text-[11px] text-slate-400">
                    The browser reclaimed WebGL resources while inactive. Waiting for restoration or tap reload.
                  </p>
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="touch-target flex items-center gap-1.5 rounded-lg border border-sky-500/50 bg-sky-500/20 px-3 py-1.5 text-xs font-bold text-sky-200"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reload 3D View
                  </button>
                </div>
              )}

              {/* 3D Floating I/O Tag Callout Overlay (pre-clamped safely inside viewport bounds) */}
              {show3DTags && (
                <div className="pointer-events-none absolute inset-0 overflow-hidden">
                  {projectedTags.map((tag) =>
                    tag.visible ? (
                      <div
                        key={tag.id}
                        data-testid="projected-3d-tag"
                        style={{
                          transform: `translate(${tag.x}px, ${tag.y}px)`,
                        }}
                        className={`absolute top-0 left-0 flex max-w-[148px] items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold shadow-lg backdrop-blur ${
                          tag.kind === 'output'
                            ? tag.active
                              ? 'border-emerald-400 bg-emerald-950/85 text-emerald-200'
                              : 'border-slate-600/80 bg-slate-950/80 text-slate-300'
                            : tag.kind === 'analog'
                              ? 'border-amber-400/80 bg-amber-950/85 text-amber-200'
                              : tag.active
                                ? 'border-sky-400 bg-sky-950/85 text-sky-200'
                                : 'border-slate-600/80 bg-slate-950/80 text-slate-300'
                        }`}
                      >
                        <span className="shrink-0">{tag.address}</span>
                        <span className="truncate font-sans text-[9px] font-medium opacity-85">
                          {tag.valueText ?? tag.label}
                        </span>
                      </div>
                    ) : null
                  )}
                </div>
              )}

              {/* Non-Colliding Top HUD Bar (Flex layout prevents left/right cluster overlap on narrow screens) */}
              <div className="pointer-events-none absolute inset-x-2 top-2 flex items-start justify-between gap-1.5">
                {/* Top-left Scene Telemetry Badge */}
                <div className="flex min-w-0 max-w-[48%] items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-950/85 px-2 py-1 text-[10px] backdrop-blur sm:max-w-none sm:px-2.5 sm:text-[11px]">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      snapshot.activeFaults.length > 0
                        ? 'animate-pulse bg-rose-500 shadow-[0_0_6px_#f43f5e]'
                        : snapshot.running
                          ? 'animate-pulse bg-emerald-400 shadow-[0_0_6px_#4ade80]'
                          : 'bg-amber-400'
                    }`}
                  />
                  <span className="truncate font-semibold text-slate-200">
                    {localized(FACTORY_SCENE_DESCRIPTORS[sceneId], locale).shortName}
                  </span>
                  <span className="hidden text-slate-500 sm:inline">•</span>
                  <span className="hidden shrink-0 font-mono text-[10px] text-slate-400 tabular-nums sm:inline">
                    {snapshot.activeFaults.length > 0
                      ? `${snapshot.activeFaults.length} FAULT`
                      : snapshot.running
                        ? 'LIVE 3D'
                        : 'STANDBY'}
                  </span>
                </div>

                {/* Top-right 3D Tags Toggle, Camera Presets & Expand */}
                <div className="pointer-events-auto flex shrink-0 items-center gap-1">
                  {/* Desktop / Tablet Segmented Camera Presets */}
                  <div className="hidden items-center rounded-lg border border-slate-700/80 bg-slate-950/85 p-0.5 backdrop-blur sm:flex">
                    {(['iso', 'top', 'front', 'side'] as CameraPresetId[]).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          audioRef.current?.playUiClick();
                          setCameraPreset(preset);
                          threeRef.current?.setCameraPreset(preset);
                        }}
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase transition ${
                          cameraPreset === preset
                            ? 'bg-sky-500 text-slate-950'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>

                  {/* Mobile Compact Camera Preset Popover (< 640px) */}
                  <div className="relative flex sm:hidden">
                    <button
                      type="button"
                      popoverTarget={camPopoverId}
                      aria-label="Camera presets"
                      className="hmi-bezel-btn flex h-8 items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/85 px-2 font-mono text-[10px] font-bold uppercase text-slate-200 backdrop-blur hover:border-sky-400"
                    >
                      <span>{cameraPreset}</span>
                      <span className="text-sky-400">▾</span>
                    </button>
                    <div
                      ref={camPopoverRef}
                      id={camPopoverId}
                      popover="auto"
                      className="hmi-anchored-popover z-40 rounded-xl border border-slate-700 bg-slate-900/95 p-1 shadow-2xl backdrop-blur"
                    >
                      <div className="flex items-center gap-1">
                        {(['iso', 'top', 'front', 'side'] as CameraPresetId[]).map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => {
                              audioRef.current?.playUiClick();
                              setCameraPreset(preset);
                              threeRef.current?.setCameraPreset(preset);
                              try {
                                (
                                  camPopoverRef.current as
                                    | (HTMLDivElement & { hidePopover?: () => void })
                                    | null
                                )?.hidePopover?.();
                              } catch {
                                // ignore
                              }
                            }}
                            className={`touch-target rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-bold uppercase transition ${
                              cameraPreset === preset
                                ? 'bg-sky-500 text-slate-950'
                                : 'text-slate-200 hover:bg-slate-800'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-pressed={show3DTags}
                    onClick={() => {
                      audioRef.current?.playUiClick();
                      setShow3DTags((v) => !v);
                    }}
                    title="Toggle floating 3D I/O tags"
                    className={`hmi-bezel-btn flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-bold backdrop-blur transition ${
                      show3DTags
                        ? 'border-sky-400 bg-sky-500/25 text-sky-200'
                        : 'border-slate-700/80 bg-slate-900/85 text-slate-300 hover:border-sky-400'
                    }`}
                  >
                    {show3DTags ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    <span className="hidden min-[420px]:inline">3D </span>
                    <span>Tags</span>
                  </button>

                  <button
                    type="button"
                    aria-label="Reset 3D camera"
                    onClick={() => {
                      audioRef.current?.playUiClick();
                      setCameraPreset('iso');
                      threeRef.current?.resetCamera();
                    }}
                    className="hmi-bezel-btn flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900/85 text-slate-200 backdrop-blur transition hover:border-sky-400 hover:text-white"
                  >
                    <Camera className="h-4 w-4" />
                  </button>

                  <ViewportExpandButton
                    expanded={expandMode === '3d'}
                    onToggle={() => {
                      audioRef.current?.playUiClick();
                      setExpandMode((m) => (m === '3d' ? 'split' : '3d'));
                    }}
                    label={expandMode === '3d' ? 'Exit 3D fullscreen' : 'Expand 3D viewport'}
                  />
                </div>
              </div>

              {/* Active Demo Hint Pill */}
              {activePresetId && !snapshot.running && !hintDismissed && tourStep === null && (
                <div className="pointer-events-none absolute right-2 bottom-2 left-2 flex items-center justify-between gap-2 rounded-lg border border-sky-500/40 bg-slate-950/85 px-2.5 py-1 text-[10px] text-sky-200 backdrop-blur sm:px-3 sm:py-1.5 sm:text-[11px]">
                  <span className="line-clamp-2 min-w-0">
                    {activeDemo && localized(activeDemo, locale).hint}
                  </span>
                  <button
                    type="button"
                    aria-label="Dismiss hint"
                    onClick={() => setHintDismissed(true)}
                    className="pointer-events-auto shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </ErrorBoundary>

          <QuickIOStrip
            sceneId={sceneId}
            snapshot={snapshot}
            onManualInput={handleManualInput}
            onCycleForceMode={handleCycleForceMode}
            onManualAnalogChange={handleManualAnalogChange}
          />
        </section>

        {/* Desktop & Landscape Draggable Split Divider Handle */}
        {expandMode === 'split' && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize 3D viewport and Ladder editor split"
            tabIndex={0}
            onPointerDown={handleDividerPointerDown}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') setDesktopSplitPct((p) => Math.max(28, p - 2));
              if (e.key === 'ArrowRight') setDesktopSplitPct((p) => Math.min(72, p + 2));
            }}
            className="workbench-divider w-1.5 shrink-0 cursor-col-resize items-center justify-center border-x border-slate-800 bg-slate-900 transition hover:bg-sky-500/40"
          >
            <div className="h-8 w-0.5 rounded-full bg-slate-600" />
          </div>
        )}

        {/* Right/Bottom Workbench: Ladder Editor | Timing Scope | I/O Watch Table */}
        <section
          aria-label="PLC Programming Workbench"
          style={
            expandMode === 'split'
              ? ({ '--ladder-w': `${100 - desktopSplitPct}%` } as React.CSSProperties)
              : undefined
          }
          className={`safe-area-bottom relative flex min-h-0 flex-col ${
            expandMode === '3d'
              ? 'hidden'
              : expandMode === 'ladder'
                ? 'h-full w-full'
                : 'workbench-pane-ladder'
          }`}
        >
          {activeMission && missionEval && (
            <MissionBanner
              key={activeMission.id}
              mission={localized(activeMission, locale)}
              statusText={missionEval.statusText}
              passed={missionEval.passed}
              stars={missionEval.stars}
              t={t}
              onDiagnoseFault={handleDiagnoseMissionFault}
              onHintUsed={handleMissionHintUsed}
              onExitMission={() => {
                leaveMission();
                setSnapshot(engineRef.current!.getSnapshot());
              }}
            />
          )}

          {/* Workbench Tab Strip */}
          <div
            id="tour-workbench-tabs"
            className="hmi-chrome-bar flex items-center justify-between border-b border-slate-800 px-2"
          >
            <div
              role="tablist"
              aria-label="Workbench Views"
              className="flex flex-nowrap items-center overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              <button
                type="button"
                role="tab"
                id="tab-ladder"
                aria-selected={workbenchTab === 'ladder'}
                onClick={() => {
                  audioRef.current?.playUiClick();
                  setWorkbenchTab('ladder');
                }}
                className={`hmi-tab flex shrink-0 items-center gap-1 px-2 py-2 text-[11px] font-bold transition sm:gap-1.5 sm:px-3 sm:text-xs ${
                  workbenchTab === 'ladder' ? 'text-sky-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span className="sm:hidden">{t.ladderTabShort}</span>
                <span className="hidden sm:inline">{t.ladderTab}</span>
              </button>
              <button
                type="button"
                role="tab"
                id="tab-scope"
                aria-selected={workbenchTab === 'scope'}
                onClick={() => {
                  audioRef.current?.playUiClick();
                  setWorkbenchTab('scope');
                }}
                className={`hmi-tab flex shrink-0 items-center gap-1 px-2 py-2 text-[11px] font-bold transition sm:gap-1.5 sm:px-3 sm:text-xs ${
                  workbenchTab === 'scope' ? 'text-emerald-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Activity className="h-3.5 w-3.5 shrink-0" />
                <span>{t.scopeTab}</span>
              </button>
              <button
                type="button"
                role="tab"
                id="tab-watch"
                aria-selected={workbenchTab === 'watch'}
                onClick={() => {
                  audioRef.current?.playUiClick();
                  setWorkbenchTab('watch');
                }}
                className={`hmi-tab flex shrink-0 items-center gap-1 px-2 py-2 text-[11px] font-bold transition sm:gap-1.5 sm:px-3 sm:text-xs ${
                  workbenchTab === 'watch' ? 'text-amber-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Table2 className="h-3.5 w-3.5 shrink-0" />
                <span>{t.watchTabShort}</span>
              </button>
            </div>

            <div className="shrink-0 pl-2">
              <ViewportExpandButton
                expanded={expandMode === 'ladder'}
                onToggle={() => {
                  audioRef.current?.playUiClick();
                  setExpandMode((m) => (m === 'ladder' ? 'split' : 'ladder'));
                }}
                label={
                  expandMode === 'ladder'
                    ? 'Exit Workbench fullscreen'
                    : 'Expand Workbench'
                }
              />
            </div>
          </div>

          <div className="relative min-h-0 flex-1">
            {workbenchTab === 'ladder' && (
              <div role="tabpanel" aria-labelledby="tab-ladder" className="h-full">
                <LadderEditor
                  rungs={rungs}
                  snapshot={snapshot}
                  sceneId={sceneId}
                  canUndo={historyMeta.idx > 0}
                  canRedo={historyMeta.idx < historyMeta.len - 1}
                  t={t}
                  onUndo={handleUndo}
                  onRedo={handleRedo}
                  onChangeRungs={(next) => commitRungsWithHistory(next, false)}
                  onPlayClick={() => audioRef.current?.playUiClick()}
                />
              </div>
            )}

            {workbenchTab === 'scope' && (
              <div role="tabpanel" aria-labelledby="tab-scope" className="h-full">
                <LogicAnalyzer samplesRef={scopeSamplesRef} snapshot={snapshot} />
              </div>
            )}

            {workbenchTab === 'watch' && (
              <div role="tabpanel" aria-labelledby="tab-watch" className="h-full">
                <IOWatchTable
                  sceneId={sceneId}
                  snapshot={snapshot}
                  onCycleForceMode={handleCycleForceMode}
                  onManualAnalogChange={handleManualAnalogChange}
                />
              </div>
            )}
          </div>
        </section>
      </main>

      <ProjectSelectorDialog
        open={projectDialogOpen}
        onClose={() => setProjectDialogOpen(false)}
        activeSceneId={sceneId}
        activePresetId={activePresetId}
        activeMissionId={activeMissionId}
        exportLabel={exportLabel}
        locale={locale}
        t={t}
        rungs={rungs}
        badges={badges}
        onSelectScene={handleSelectScene}
        onSelectDemo={handleSelectDemo}
        onSelectMission={handleSelectMission}
        onImportProject={handleImportProject}
      />

      <ArduinoExportDialog
        open={arduinoDialogOpen}
        onClose={() => setArduinoDialogOpen(false)}
        rungs={rungs}
        projectName={exportLabel}
        sceneId={sceneId}
        t={t}
      />
    </div>
  );
}
