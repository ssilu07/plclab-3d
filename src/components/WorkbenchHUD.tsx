import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  Code2,
  Copy,
  Download,
  FileJson,
  HelpCircle,
  Maximize2,
  Minimize2,
  MoreVertical,
  Play,
  RotateCcw,
  Share2,
  Shuffle,
  Sliders,
  Square,
  Star,
  StepForward,
  Trophy,
  Upload,
  Usb,
  Volume2,
  VolumeX,
  Wifi,
  Wrench,
  X,
} from 'lucide-react';
import {
  FAULT_DEFINITIONS,
  type FaultId,
  type ForceMode,
  type LadderRung,
  type PLCSnapshot,
} from '../engine/PLCScanEngine';
import { FAULT_MISSION_ID, MISSION_FAULT_POOL } from '../engine/missionProgress';
import type { FactorySceneId } from '../three/FactoryScenes3D';
import { FACTORY_SCENE_DESCRIPTORS } from '../three/FactoryScenes3D';
import {
  CHALLENGE_MISSIONS,
  DEMO_PROJECTS,
  buildTagCatalog,
  type PLCChallengeMission,
} from '../data/PLCProjects';
import { exportLadderToArduinoCpp } from '../engine/ArduinoCodeExporter';
import { exportLadderToStructuredText } from '../engine/StructuredTextExporter';
import { WebSerialBridge } from '../engine/WebSerialBridge';
import { exportProjectJsonFile, parseProjectJsonText, type SharedProjectPayload } from '../engine/ProjectShare';
import { HapticsBridge } from '../engine/HapticsBridge';
import { NativeModalDialog } from './LadderEditor';
import { DiagramPrintView } from './DiagramPrintView';
import { TRANSLATIONS, type Locale, type Translations } from '../i18n/translations';

export const ConfettiOverlay: React.FC<{ active: boolean; onDone: () => void }> = ({
  active,
  onDone,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ['#22c55e', '#38bdf8', '#f59e0b', '#ec4899', '#a855f7', '#eab308'];
    const particles = Array.from({ length: 95 }, () => ({
      x: canvas.width * (0.2 + Math.random() * 0.6),
      y: canvas.height * 0.35,
      vx: (Math.random() - 0.5) * 14,
      vy: -Math.random() * 14 - 4,
      size: 5 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.25,
      color: colors[Math.floor(Math.random() * colors.length)],
    }));

    let frame = 0;
    let raf = 0;
    const tick = () => {
      frame++;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.35;
        p.rot += p.vRot;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        ctx.restore();
      }
      if (frame < 130) {
        raf = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        onDone();
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, onDone]);

  if (!active) return null;
  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-50"
      aria-hidden="true"
    />
  );
};

interface TopControlBarProps {
  running: boolean;
  scanTimeMs: number;
  scanRateMs: number;
  sceneId: FactorySceneId;
  activeLabel: string;
  muted: boolean;
  earnedStars: number;
  activeFaultCount: number;
  faultLabOpen: boolean;
  serialConnected: boolean;
  wsConnected?: boolean;
  locale?: Locale;
  t?: Translations;
  onToggleRun: () => void;
  onStepOnce?: () => void;
  onResetAll: () => void;
  onToggleMute: () => void;
  onToggleFaultLab: () => void;
  onToggleSerial: () => void;
  onToggleWs?: () => void;
  onToggleLocale?: () => void;
  onShareLink: () => void;
  onOpenProjectDrawer: () => void;
  onOpenArduinoModal: () => void;
  onStartTour: () => void;
}

export const TopControlBar: React.FC<TopControlBarProps> = ({
  running,
  scanTimeMs,
  scanRateMs,
  sceneId,
  activeLabel,
  muted,
  earnedStars,
  activeFaultCount,
  faultLabOpen,
  serialConnected,
  wsConnected = false,
  locale = 'en',
  t = TRANSLATIONS.en,
  onToggleRun,
  onStepOnce,
  onResetAll,
  onToggleMute,
  onToggleFaultLab,
  onToggleSerial,
  onToggleWs,
  onToggleLocale,
  onShareLink,
  onOpenProjectDrawer,
  onOpenArduinoModal,
  onStartTour,
}) => {
  const serialSupported = WebSerialBridge.isSupported();
  const toolsPopoverId = useId();
  const toolsPopoverRef = useRef<HTMLDivElement>(null);

  const closeToolsPopover = () => {
    try {
      (toolsPopoverRef.current as (HTMLDivElement & { hidePopover?: () => void }) | null)?.hidePopover?.();
    } catch {
      // ignore if popover not open
    }
  };

  return (
    <header className="safe-area-top hmi-chrome-bar flex shrink-0 flex-nowrap items-center justify-between gap-1.5 border-b border-slate-800 px-2 py-1 sm:px-3">
      <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
        <div className="hmi-bezel-btn flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-emerald-400/40 bg-gradient-to-br from-emerald-500 to-sky-600 font-mono text-[10px] font-black text-slate-950 sm:h-8 sm:w-8 sm:text-xs">
          PLC
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-xs font-extrabold tracking-tight text-white sm:text-sm">
              PLCLab 3D
            </span>
            <span className="hidden rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[9px] font-bold text-sky-300 sm:inline">
              PRO
            </span>
            <span className="hidden rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 md:inline">
              {FACTORY_SCENE_DESCRIPTORS[sceneId].shortName}
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenProjectDrawer}
            className="flex min-h-[24px] max-w-full items-center gap-1 py-0.5 text-left text-[10px] font-medium text-slate-400 hover:text-sky-300 sm:text-[11px]"
          >
            <span className="truncate">{activeLabel}</span>
            <span className="shrink-0 text-sky-400">▾</span>
          </button>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
        {/* PLC Status LED + Scan Time (readable across mobile >=355px and desktop) */}
        <div className="hidden min-[355px]:flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/80 px-1.5 py-1 font-mono text-[10px] tabular-nums sm:gap-1.5 sm:px-2 sm:text-[11px]">
          <span
            className={`hmi-led-recess h-2 w-2 shrink-0 rounded-full sm:h-2.5 sm:w-2.5 ${
              running
                ? 'animate-pulse bg-emerald-400 shadow-[0_0_8px_#4ade80]'
                : 'bg-rose-500'
            }`}
          />
          <span className={running ? 'font-bold text-emerald-300' : 'text-rose-300'}>
            <span className="hidden sm:inline">PLC </span>
            {running ? 'RUN' : 'STOP'}
          </span>
          <span className="text-slate-600">|</span>
          <span className="text-slate-300">{scanRateMs}ms</span>
          <span className="hidden text-slate-500 xl:inline">({scanTimeMs.toFixed(1)}ms)</span>
        </div>

        {/* RUN / STOP Toggle */}
        <button
          id="tour-run-btn"
          type="button"
          onClick={onToggleRun}
          className={`hmi-bezel-btn flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2 text-[11px] font-extrabold tracking-wide transition sm:gap-1.5 sm:px-3 sm:text-xs ${
            running
              ? 'border-rose-400/50 bg-rose-600 text-white hover:bg-rose-500'
              : 'border-emerald-300/60 bg-emerald-500 text-slate-950 hover:bg-emerald-400'
          }`}
        >
          {running ? (
            <>
              <Square className="h-3 w-3 fill-current sm:h-3.5 sm:w-3.5" />
              <span>{t.stop}</span>
            </>
          ) : (
            <>
              <Play className="h-3 w-3 fill-current sm:h-3.5 sm:w-3.5" />
              <span>{t.run}</span>
            </>
          )}
        </button>

        {/* Single-Step Scan Button (active when paused) */}
        {onStepOnce && (
          <button
            type="button"
            onClick={onStepOnce}
            title={t.stepOnceTitle}
            aria-label={t.stepOnceTitle}
            className={`hmi-bezel-btn flex h-8 shrink-0 items-center gap-1 rounded-lg border px-1.5 text-[10px] font-extrabold tracking-wide transition sm:px-2 sm:text-[11px] ${
              running
                ? 'border-slate-700 bg-slate-900/70 text-slate-400 hover:border-amber-400 hover:text-amber-200'
                : 'border-amber-400/60 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
            }`}
          >
            <StepForward className="h-3.5 w-3.5" />
            <span className="hidden min-[440px]:inline">{t.stepOnce}</span>
          </button>
        )}

        {/* Language Toggle (EN | हिं) */}
        {onToggleLocale && (
          <button
            type="button"
            onClick={onToggleLocale}
            title="Toggle English / Hindi"
            aria-label="Toggle language"
            className="hmi-bezel-btn hidden h-8 shrink-0 items-center rounded-lg border border-slate-700 bg-slate-900 px-2 font-mono text-[10px] font-bold text-slate-200 hover:border-sky-400 sm:flex"
          >
            <span className={locale === 'en' ? 'text-sky-300' : 'text-slate-500'}>EN</span>
            <span className="mx-1 text-slate-600">|</span>
            <span className={locale === 'hi' ? 'text-amber-300' : 'text-slate-500'}>हिं</span>
          </button>
        )}

        {/* Scenes / Demos / Challenges Button */}
        <button
          type="button"
          onClick={onOpenProjectDrawer}
          aria-label="Open Scenes and Missions"
          className="hmi-bezel-btn flex h-8 shrink-0 items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-1.5 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/25 sm:px-2 sm:text-xs"
        >
          <Trophy className="h-3.5 w-3.5" />
          <span className="hidden md:inline">{t.scenesAndMissions}</span>
          <span className="rounded bg-amber-500/20 px-1 font-mono text-[10px] tabular-nums">
            {earnedStars}★
          </span>
        </button>

        {/* Desktop Inline Tool Strip (lg+) */}
        <div className="hidden items-center gap-1.5 lg:flex">
          <button
            type="button"
            onClick={onToggleFaultLab}
            aria-pressed={faultLabOpen}
            title="Industrial Fault Injection & Troubleshooting Lab"
            className={`hmi-bezel-btn flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-semibold transition ${
              activeFaultCount > 0
                ? 'animate-pulse border-rose-400 bg-rose-600/25 text-rose-200'
                : faultLabOpen
                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                  : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-amber-400/60'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
            <span>{t.faultLab}</span>
            {activeFaultCount > 0 && (
              <span className="rounded bg-rose-500 px-1 font-mono text-[10px] font-black text-white tabular-nums">
                {activeFaultCount}
              </span>
            )}
          </button>

          {onToggleWs && (
            <button
              type="button"
              onClick={onToggleWs}
              title={wsConnected ? 'Disconnect ESP32 Wi-Fi WebSocket Bridge' : 'Connect ESP32 Wi-Fi WebSocket Bridge'}
              className={`hmi-bezel-btn flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-semibold ${
                wsConnected
                  ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                  : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-sky-400'
              }`}
            >
              <Wifi className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">{t.wifiBridge}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleSerial}
            title={
              serialSupported
                ? serialConnected
                  ? 'Disconnect Arduino USB Serial'
                  : 'Connect Arduino (USB Web Serial 115200 baud)'
                : 'Web Serial API unsupported in this browser (use Chrome/Edge/Android OTG)'
            }
            className={`hmi-bezel-btn flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-semibold ${
              serialConnected
                ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                : serialSupported
                  ? 'border-slate-700 bg-slate-900 text-slate-300 hover:border-sky-400'
                  : 'border-slate-800 bg-slate-950 text-slate-500'
            }`}
          >
            <Usb className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">
              {serialConnected ? 'USB Sync' : serialSupported ? 'Connect USB' : 'USB N/A'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenArduinoModal}
            title="Export Arduino C++ (.ino), ST (.st) & Printable Diagram"
            className="hmi-bezel-btn flex h-8 items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/25"
          >
            <Code2 className="h-3.5 w-3.5" />
            <span>{t.exportCode}</span>
          </button>

          <button
            type="button"
            aria-label="Share project link"
            title="Copy shareable project URL"
            onClick={onShareLink}
            className="hmi-bezel-btn flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:border-sky-400 hover:text-white"
          >
            <Share2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            aria-label="Reset PLC and 3D scene"
            title="Reset PLC & 3D Scene"
            onClick={onResetAll}
            className="hmi-bezel-btn flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500 hover:text-white"
          >
            <RotateCcw className="h-4 w-4" />
          </button>

          <button
            type="button"
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            onClick={onToggleMute}
            className="hmi-bezel-btn flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500 hover:text-white"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-rose-400" />
            ) : (
              <Volume2 className="h-4 w-4 text-emerald-400" />
            )}
          </button>

          <button
            type="button"
            aria-label="Show guided tour"
            title="Interactive 3-Step Quickstart Tour"
            onClick={onStartTour}
            className="hmi-bezel-btn flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:border-sky-400 hover:text-white"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
        </div>

        {/* Mobile / Tablet Compact Tools Menu Popover Trigger (< lg) */}
        <div className="relative flex items-center lg:hidden">
          <button
            type="button"
            popoverTarget={toolsPopoverId}
            aria-label="More HMI tools"
            className={`hmi-bezel-btn relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition ${
              activeFaultCount > 0
                ? 'border-rose-400 bg-rose-600/25 text-rose-200'
                : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-400'
            }`}
          >
            <MoreVertical className="h-4 w-4" />
            {activeFaultCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 font-mono text-[9px] font-black text-white">
                {activeFaultCount}
              </span>
            )}
          </button>

          <div
            ref={toolsPopoverRef}
            id={toolsPopoverId}
            popover="auto"
            className="hmi-anchored-popover z-50 w-56 rounded-xl border border-slate-700/90 bg-slate-900/95 p-1.5 text-xs text-slate-100 shadow-2xl backdrop-blur"
          >
            <div className="mb-1 flex items-center justify-between border-b border-slate-800 px-2 py-1.5 font-mono text-[10px] text-slate-400">
              <span>{running ? 'PLC RUN' : 'PLC STOP'}</span>
              <span>
                {scanRateMs}ms ({scanTimeMs.toFixed(1)}ms)
              </span>
            </div>

            <div className="flex flex-col gap-0.5">
              <button
                type="button"
                onClick={() => {
                  closeToolsPopover();
                  onToggleFaultLab();
                }}
                className="touch-target flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left font-semibold hover:bg-slate-800"
              >
                <span className="flex items-center gap-2 text-amber-200">
                  <AlertTriangle className="h-4 w-4 text-amber-400" />
                  Fault Lab
                </span>
                {activeFaultCount > 0 && (
                  <span className="rounded bg-rose-500 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                    {activeFaultCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  closeToolsPopover();
                  onOpenArduinoModal();
                }}
                className="touch-target flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left font-semibold text-sky-200 hover:bg-slate-800"
              >
                <Code2 className="h-4 w-4 text-sky-400" />
                Export Code (.ino / .st)
              </button>

              <button
                type="button"
                onClick={() => {
                  closeToolsPopover();
                  onResetAll();
                }}
                className="touch-target flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left font-semibold text-slate-200 hover:bg-slate-800"
              >
                <RotateCcw className="h-4 w-4 text-slate-400" />
                Reset PLC & 3D Scene
              </button>

              <button
                type="button"
                onClick={() => {
                  closeToolsPopover();
                  onShareLink();
                }}
                className="touch-target flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left font-semibold text-slate-200 hover:bg-slate-800"
              >
                <Share2 className="h-4 w-4 text-slate-400" />
                Copy Shareable URL
              </button>

              <button
                type="button"
                onClick={() => {
                  closeToolsPopover();
                  onToggleMute();
                }}
                className="touch-target flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left font-semibold text-slate-200 hover:bg-slate-800"
              >
                {muted ? (
                  <>
                    <VolumeX className="h-4 w-4 text-rose-400" />
                    Unmute Industrial Audio
                  </>
                ) : (
                  <>
                    <Volume2 className="h-4 w-4 text-emerald-400" />
                    Mute Industrial Audio
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  closeToolsPopover();
                  onToggleSerial();
                }}
                className="touch-target flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left font-semibold text-slate-300 hover:bg-slate-800"
              >
                <Usb className={`h-4 w-4 ${serialConnected ? 'text-emerald-400' : 'text-slate-400'}`} />
                {serialConnected
                  ? 'Disconnect USB Serial'
                  : serialSupported
                    ? t.usbSerial
                    : 'USB Serial (OTG/Chrome)'}
              </button>

              {onToggleWs && (
                <button
                  type="button"
                  onClick={() => {
                    closeToolsPopover();
                    onToggleWs();
                  }}
                  className="touch-target flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left font-semibold text-slate-300 hover:bg-slate-800"
                >
                  <Wifi className={`h-4 w-4 ${wsConnected ? 'text-emerald-400' : 'text-slate-400'}`} />
                  {wsConnected ? 'Disconnect ESP32 Wi-Fi' : t.wifiBridge}
                </button>
              )}

              {onToggleLocale && (
                <button
                  type="button"
                  onClick={() => {
                    closeToolsPopover();
                    onToggleLocale();
                  }}
                  className="touch-target flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left font-semibold text-sky-200 hover:bg-slate-800 sm:hidden"
                >
                  <span>Language / भाषा</span>
                  <span className="font-mono text-[10px] text-amber-300">
                    {locale === 'en' ? 'EN → हिं' : 'हिं → EN'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  closeToolsPopover();
                  onStartTour();
                }}
                className="touch-target flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left font-semibold text-slate-300 hover:bg-slate-800"
              >
                <HelpCircle className="h-4 w-4 text-sky-400" />
                Quickstart Tour
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};

interface FaultLabDrawerProps {
  open: boolean;
  activeFaults: FaultId[];
  /** Hide which fault is active so the learner has to diagnose it. */
  concealed?: boolean;
  /** Fault mission running: its fault cannot be replaced, cleared or revealed here. */
  locked?: boolean;
  onReveal: () => void;
  t?: Translations;
  onToggleFault: (id: FaultId) => void;
  onInjectMystery: () => void;
  onClearAll: () => void;
  onClose: () => void;
}

export const FaultLabDrawer: React.FC<FaultLabDrawerProps> = ({
  open,
  activeFaults,
  concealed = false,
  locked = false,
  onReveal,
  t = TRANSLATIONS.en,
  onToggleFault,
  onInjectMystery,
  onClearAll,
  onClose,
}) => {
  if (!open) return null;

  const hidden = concealed && activeFaults.length > 0;
  const activeDefs = FAULT_DEFINITIONS.filter((f) => activeFaults.includes(f.id));

  return (
    <div className="scroll-touch max-h-[42dvh] shrink-0 overflow-y-auto border-b border-amber-500/40 bg-[#0d1322] px-3 py-2 text-xs shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-400" />
          <span className="font-bold tracking-wide text-amber-200 uppercase">
            {t.faultLabTitle}
          </span>
          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 tabular-nums">
            {activeFaults.length} Active
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onInjectMystery}
            disabled={locked}
            className="flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-2 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40"
          >
            <Shuffle className="h-3 w-3" /> {t.randomFault}
          </button>
          {hidden && !locked && (
            <button
              type="button"
              onClick={onReveal}
              className="rounded border border-sky-500/40 bg-sky-500/15 px-2 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25"
            >
              {t.reveal}
            </button>
          )}
          <button
            type="button"
            onClick={onClearAll}
            disabled={locked || activeFaults.length === 0}
            className="rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:border-emerald-400 disabled:opacity-40"
          >
            {t.clearAll}
          </button>
          <button
            type="button"
            aria-label="Close Fault Lab"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
        {FAULT_DEFINITIONS.map((f) => {
          const on = !hidden && activeFaults.includes(f.id);
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={hidden ? undefined : on}
              disabled={hidden || locked}
              onClick={() => {
                HapticsBridge.medium();
                onToggleFault(f.id);
              }}
              className={`flex items-start justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition ${
                on
                  ? 'border-rose-400 bg-rose-950/50 text-rose-100'
                  : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-600'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-semibold">
                  <span className="rounded bg-slate-800 px-1 font-mono text-[10px] text-amber-300">
                    {f.device}
                  </span>
                  <span className="truncate text-[11px]">{t.faultTitles[f.id] ?? f.title}</span>
                </div>
                <div className="mt-0.5 text-[10px] text-slate-400">{f.sceneHint}</div>
              </div>
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-black ${
                  on ? 'bg-rose-500 text-white' : 'bg-slate-800 text-slate-500'
                }`}
              >
                {hidden ? '?' : on ? 'FAULT' : 'OK'}
              </span>
            </button>
          );
        })}
      </div>

      {hidden && (
        <div className="mt-2 rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-[11px] text-amber-100">
          {t.hiddenFaultNote}
        </div>
      )}

      {!hidden && activeDefs.length > 0 && (
        <div className="mt-2 rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-[11px] text-amber-100">
          <strong className="text-amber-300">Diagnostic Challenge:</strong>{' '}
          {activeDefs[0].symptom}{' '}
          <span className="text-sky-200">
            {t.hint}: {t.faultTips[activeDefs[0].id] ?? activeDefs[0].diagnosticTip}
          </span>
        </div>
      )}
    </div>
  );
};

interface QuickIOStripProps {
  sceneId: FactorySceneId;
  snapshot: PLCSnapshot;
  onManualInput: (index: number, state: boolean) => void;
  onCycleForceMode: (index: number) => void;
  onManualAnalogChange: (index: number, value: number | null) => void;
}

export const QuickIOStrip: React.FC<QuickIOStripProps> = ({
  sceneId,
  snapshot,
  onManualInput,
  onCycleForceMode,
  onManualAnalogChange,
}) => {
  const [showForceTable, setShowForceTable] = useState(false);
  const desc = FACTORY_SCENE_DESCRIPTORS[sceneId];

  const forceBadge = (mode: ForceMode) => {
    if (mode === 'FORCE_ON') return 'F:1';
    if (mode === 'FORCE_OFF') return 'F:0';
    return 'AUTO';
  };

  const iw0Pct = ((snapshot.analogInputs[0] ?? 0) / 10).toFixed(1);
  const iw1Raw = Math.round(snapshot.analogInputs[1] ?? 0);
  const iw1Pct = (iw1Raw / 10).toFixed(1);
  const qw0Pct = (snapshot.analogOutputs[0] ?? 0).toFixed(0);

  return (
    <div
      id="tour-io-strip"
      className="hmi-chrome-bar landscape-io-compact shrink-0 border-y border-slate-800 px-2 py-1.5 sm:px-2.5"
    >
      <div className="flex items-center justify-between gap-2 pb-1">
        <span className="truncate text-[10px] font-bold tracking-wider text-slate-400 uppercase">
          HMI I/O • {desc.shortName}
        </span>
        <div className="flex shrink-0 items-center gap-2 font-mono text-[10px] tabular-nums">
          <span className="hidden text-sky-300 sm:inline">IW0:{iw0Pct}%</span>
          <span className="hidden text-emerald-300 sm:inline">QW0:{qw0Pct}%</span>
          <button
            type="button"
            onClick={() => setShowForceTable((v) => !v)}
            className={`flex min-h-[24px] items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold transition ${
              showForceTable
                ? 'bg-amber-500/25 text-amber-300'
                : 'bg-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sliders className="h-3 w-3" />
            <span>Force</span>
            <span className="hidden sm:inline">Debug</span>
          </button>
        </div>
      </div>

      {/* Tactile Input Pushbuttons & Toggle Switches (Compact wrap so every button stays inside viewport width) */}
      <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
        {desc.inputs.map((inp) => {
          const idx = Number(inp.address.slice(3));
          const isOn = snapshot.inputs[idx];
          const isToggle = inp.kind === 'toggle';
          const isSensor = inp.kind === 'sensor';
          const forceMode = snapshot.forceModes[idx];

          if (isSensor) {
            return (
              <button
                key={inp.address}
                type="button"
                onClick={() => {
                  HapticsBridge.light();
                  onCycleForceMode(idx);
                }}
                title="Click to cycle Force ON / Force OFF / Auto for sensor debug"
                className={`touch-target hmi-bezel-btn flex shrink-0 items-center gap-1 rounded-lg border px-1.5 py-1 text-[10px] font-medium transition sm:gap-1.5 sm:px-2 sm:text-[11px] ${
                  isOn
                    ? 'border-emerald-400/70 bg-emerald-950/60 text-emerald-200'
                    : 'border-slate-700 bg-slate-800/80 text-slate-300'
                }`}
              >
                <span
                  className={`hmi-led-recess h-2 w-2 rounded-full ${
                    isOn ? 'bg-emerald-400 shadow-[0_0_6px_#4ade80]' : 'bg-slate-700'
                  }`}
                />
                <span className="font-mono font-bold">{inp.address}</span>
                <span className="hidden sm:inline">{inp.label.split(' ')[0]}</span>
                {forceMode !== 'AUTO' && (
                  <span className="rounded bg-amber-500/30 px-1 font-mono text-[9px] text-amber-300">
                    {forceBadge(forceMode)}
                  </span>
                )}
              </button>
            );
          }

          return (
            <button
              key={inp.address}
              type="button"
              onPointerDown={() => {
                if (!isToggle) {
                  HapticsBridge.light();
                  onManualInput(idx, true);
                }
              }}
              onPointerUp={() => {
                if (!isToggle) onManualInput(idx, false);
              }}
              onPointerLeave={() => {
                if (!isToggle && snapshot.manualInputs[idx]) onManualInput(idx, false);
              }}
              onPointerCancel={() => {
                if (!isToggle && snapshot.manualInputs[idx]) onManualInput(idx, false);
              }}
              onClick={() => {
                if (isToggle) {
                  HapticsBridge.light();
                  onManualInput(idx, !snapshot.manualInputs[idx]);
                }
              }}
              className={`touch-target hmi-bezel-btn flex shrink-0 select-none items-center gap-1 rounded-lg border px-1.5 py-1 text-[11px] font-bold transition sm:gap-1.5 sm:px-2.5 sm:text-xs ${
                isOn
                  ? 'border-sky-400 bg-sky-500/25 text-sky-100 shadow-[0_0_10px_rgba(56,189,248,0.3)]'
                  : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-500'
              }`}
            >
              <span
                className={`hmi-led-recess h-2 w-2 rounded-full ${
                  isOn ? 'bg-sky-400 shadow-[0_0_6px_#38bdf8]' : 'bg-slate-700'
                }`}
              />
              <span className="font-mono">{inp.address}</span>
              <span className="text-[10px] font-medium text-slate-300 sm:text-[11px]">
                {inp.label.split(' ')[0]}
              </span>
            </button>
          );
        })}

        {/* Compact Output LED Strip */}
        <div className="ml-auto flex shrink-0 items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/80 px-1.5 py-1 sm:px-2">
          {desc.outputs.map((out) => {
            const idx = Number(out.address.slice(3));
            const on = snapshot.outputs[idx];
            return (
              <div
                key={out.address}
                title={`${out.address} — ${out.label}`}
                className="flex items-center gap-1 px-0.5"
              >
                <span
                  className={`hmi-led-recess h-2.5 w-2.5 rounded-full ${
                    on
                      ? 'bg-emerald-400 shadow-[0_0_8px_#4ade80]'
                      : 'bg-slate-800'
                  }`}
                />
                <span
                  className={`font-mono text-[10px] font-bold ${
                    on ? 'text-emerald-300' : 'text-slate-500'
                  }`}
                >
                  Q{idx}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Analog Potentiometer IW1 Slider (Cabinet / Gate / General Analog) */}
      {(sceneId === 'cabinet' || showForceTable) && (
        <div className="mt-1.5 flex items-center gap-2 border-t border-slate-800/80 pt-1">
          <label
            htmlFor="hmi-iw1-pot"
            className="font-mono text-[10px] font-bold text-sky-300"
          >
            IW1 Pot:
          </label>
          <input
            id="hmi-iw1-pot"
            type="range"
            min={0}
            max={1000}
            step={10}
            value={iw1Raw}
            aria-valuetext={`${iw1Pct} percent`}
            onChange={(e) => onManualAnalogChange(1, Number(e.target.value))}
            className="hmi-slider flex-1"
          />
          <span className="w-12 text-right font-mono text-[10px] font-bold text-slate-200 tabular-nums">
            {iw1Pct}%
          </span>
        </div>
      )}

      {/* Expandable Force I0.0–I0.7 Override Table */}
      {showForceTable && (
        <div className="mt-2 grid grid-cols-4 gap-1 border-t border-slate-800 pt-2 sm:grid-cols-8">
          {Array.from({ length: 8 }, (_, idx) => {
            const mode = snapshot.forceModes[idx];
            return (
              <button
                key={idx}
                type="button"
                onClick={() => onCycleForceMode(idx)}
                className={`flex flex-col items-center rounded border py-1 font-mono text-[10px] ${
                  mode === 'FORCE_ON'
                    ? 'border-emerald-400 bg-emerald-950/70 text-emerald-300'
                    : mode === 'FORCE_OFF'
                      ? 'border-rose-400 bg-rose-950/70 text-rose-300'
                      : 'border-slate-700 bg-slate-800 text-slate-400'
                }`}
              >
                <span className="font-bold">I0.{idx}</span>
                <span>{forceBadge(mode)}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface ProjectSelectorDialogProps {
  open: boolean;
  onClose: () => void;
  activeSceneId: FactorySceneId;
  activePresetId: string | null;
  activeMissionId: string | null;
  activeLabel: string;
  rungs: LadderRung[];
  badges: Record<string, number>;
  onSelectScene: (id: FactorySceneId) => void;
  onSelectDemo: (id: string) => void;
  onSelectMission: (mission: PLCChallengeMission) => void;
  onImportProject: (payload: SharedProjectPayload) => void;
}

export const ProjectSelectorDialog: React.FC<ProjectSelectorDialogProps> = ({
  open,
  onClose,
  activeSceneId,
  activePresetId,
  activeMissionId,
  activeLabel,
  rungs,
  badges,
  onSelectScene,
  onSelectDemo,
  onSelectMission,
  onImportProject,
}) => {
  const titleId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseProjectJsonText(text, Object.keys(FACTORY_SCENE_DESCRIPTORS));
      if (!parsed) {
        setImportError('Invalid .plclab.json file format.');
        return;
      }
      setImportError(null);
      onImportProject(parsed);
      onClose();
    } catch {
      setImportError('Failed to read project file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <NativeModalDialog open={open} onClose={onClose} titleId={titleId}>
      <div className="flex max-h-[88dvh] flex-col overflow-hidden">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-4 py-3">
          <h1 id={titleId} className="text-sm font-bold text-white">
            3D Factory Scenes, Demos & Challenge Missions
          </h1>
          <button
            type="button"
            aria-label="Close selector"
            onClick={onClose}
            className="touch-target flex items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Save / Load .plclab.json Project Bar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-950/70 px-4 py-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
            <FileJson className="h-3.5 w-3.5 text-sky-400" />
            Project Backup (.plclab.json)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportProjectJsonFile(activeSceneId, rungs, activeLabel)}
              className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-sky-400"
            >
              <Download className="h-3 w-3" /> Export JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25"
            >
              <Upload className="h-3 w-3" /> Import JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.plclab.json"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
          {importError && (
            <p className="w-full text-[11px] text-rose-400">{importError}</p>
          )}
        </div>

        <div className="scroll-touch min-h-0 flex-1 space-y-5 overflow-y-auto p-4 pb-6">
          {/* 5 Switchable 3D Scenes */}
          <section>
            <h2 className="mb-2 text-xs font-bold tracking-wider text-sky-400 uppercase">
              5 Interactive 3D Factory Environments
            </h2>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(Object.keys(FACTORY_SCENE_DESCRIPTORS) as FactorySceneId[]).map((sid) => {
                const s = FACTORY_SCENE_DESCRIPTORS[sid];
                const active = activeSceneId === sid && !activeMissionId;
                return (
                  <button
                    key={sid}
                    type="button"
                    onClick={() => {
                      onSelectScene(sid);
                      onClose();
                    }}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      active
                        ? 'border-sky-400 bg-sky-950/50'
                        : 'border-slate-800 bg-slate-800/50 hover:border-slate-600'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-100">{s.name}</div>
                    <p className="mt-0.5 text-[11px] text-slate-400">{s.description}</p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 7 Pre-Built Demos */}
          <section>
            <h2 className="mb-2 text-xs font-bold tracking-wider text-emerald-400 uppercase">
              7 Pre-Built Industrial Demos
            </h2>
            <div className="space-y-2">
              {DEMO_PROJECTS.map((demo) => {
                const active = activePresetId === demo.id;
                return (
                  <button
                    key={demo.id}
                    type="button"
                    onClick={() => {
                      onSelectDemo(demo.id);
                      onClose();
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border p-3 text-left transition ${
                      active
                        ? 'border-emerald-400 bg-emerald-950/50'
                        : 'border-slate-800 bg-slate-800/50 hover:border-slate-600'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold text-white">{demo.title}</div>
                      <div className="mt-0.5 text-[11px] text-slate-400">{demo.subtitle}</div>
                    </div>
                    <span className="shrink-0 rounded bg-slate-900 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                      {FACTORY_SCENE_DESCRIPTORS[demo.sceneId].shortName}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Challenge Mode Missions */}
          <section>
            <h2 className="mb-2 text-xs font-bold tracking-wider text-amber-400 uppercase">
              Challenge Mode ({CHALLENGE_MISSIONS.length} Engineer Missions)
            </h2>
            <div className="space-y-2">
              {CHALLENGE_MISSIONS.map((m) => {
                const stars = badges[m.id] ?? 0;
                const active = activeMissionId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onSelectMission(m);
                      onClose();
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border p-3 text-left transition ${
                      active
                        ? 'border-amber-400 bg-amber-950/40'
                        : 'border-slate-800 bg-slate-800/50 hover:border-slate-600'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                        <Wrench className="h-3.5 w-3.5 text-amber-400" />
                        <span>
                          Mission {m.number}: {m.title}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-400">{m.goal}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      {[1, 2, 3].map((s) => (
                        <Star
                          key={s}
                          className={`h-4 w-4 ${
                            stars >= s
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </NativeModalDialog>
  );
};

interface ArduinoExportDialogProps {
  open: boolean;
  onClose: () => void;
  rungs: LadderRung[];
  projectName: string;
  sceneId: FactorySceneId;
  t?: Translations;
}

export const ArduinoExportDialog: React.FC<ArduinoExportDialogProps> = ({
  open,
  onClose,
  rungs,
  projectName,
  sceneId,
  t = TRANSLATIONS.en,
}) => {
  const titleId = useId();
  const [format, setFormat] = useState<'ino' | 'st' | 'diagram'>('ino');
  const [copied, setCopied] = useState(false);

  const { flatLabels } = buildTagCatalog(sceneId, FACTORY_SCENE_DESCRIPTORS);
  const code = !open || format === 'diagram'
    ? ''
    : format === 'ino'
      ? exportLadderToArduinoCpp(rungs, projectName, flatLabels)
      : exportLadderToStructuredText(rungs, projectName, flatLabels);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard denial
    }
  };

  const handleDownload = () => {
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = format === 'ino' ? 'plclab_3d_sketch.ino' : 'plclab_3d_program.st';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <NativeModalDialog open={open} onClose={onClose} titleId={titleId}>
      <div className="flex max-h-[88dvh] flex-col overflow-hidden">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <Code2 className="h-4 w-4 text-sky-400" />
            <h1 id={titleId} className="text-sm font-bold text-white">
              Multi-Format PLC Code Export
            </h1>
          </div>
          <button
            type="button"
            aria-label="Close code export"
            onClick={onClose}
            className="touch-target flex items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Accessible Format Tabs */}
        <div
          role="tablist"
          aria-label="Export code format"
          className="flex shrink-0 border-b border-slate-800 bg-slate-950 px-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={format === 'ino'}
            onClick={() => setFormat('ino')}
            className={`hmi-tab px-3 py-2 text-xs font-bold transition ${
              format === 'ino' ? 'text-sky-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Arduino C++ (.ino)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={format === 'st'}
            onClick={() => setFormat('st')}
            className={`hmi-tab px-3 py-2 text-xs font-bold transition ${
              format === 'st' ? 'text-emerald-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            IEC 61131-3 ST (.st)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={format === 'diagram'}
            onClick={() => setFormat('diagram')}
            className={`hmi-tab px-3 py-2 text-xs font-bold transition ${
              format === 'diagram' ? 'text-amber-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.exportDiagramTab}
          </button>
        </div>

        {format === 'diagram' ? (
          <DiagramPrintView
            rungs={rungs}
            projectName={projectName}
            sceneId={sceneId}
            tagLabels={flatLabels}
            t={t}
          />
        ) : (
          <>
            <div className="scroll-touch min-h-0 flex-1 overflow-auto bg-slate-950 p-3">
              <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-emerald-300">
                <code>{code}</code>
              </pre>
            </div>

            <div className="safe-area-bottom flex shrink-0 items-center justify-end gap-2 border-t border-slate-800 px-4 py-2.5">
              <button
                type="button"
                onClick={handleDownload}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-slate-500"
              >
                <Download className="h-3.5 w-3.5" />
                Download {format === 'ino' ? '.ino' : '.st'}
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className="flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-sky-500"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied!' : 'Copy Code'}
              </button>
            </div>
          </>
        )}
      </div>
    </NativeModalDialog>
  );
};

interface OnboardingTourProps {
  step: number | null; // 0, 1, 2 or null
  t?: Translations;
  onNext: () => void;
  onSkip: () => void;
}

export const OnboardingTour: React.FC<OnboardingTourProps> = ({
  step,
  t = TRANSLATIONS.en,
  onNext,
  onSkip,
}) => {
  if (step === null) return null;

  const steps = [
    {
      title: t.tourStep1Title,
      body: t.tourStep1Body,
      posClass: 'top-14 right-2 sm:right-24',
    },
    {
      title: t.tourStep2Title,
      body: t.tourStep2Body,
      posClass: 'bottom-3 left-1/2 -translate-x-1/2 sm:left-6 sm:translate-x-0 sm:bottom-6',
    },
    {
      title: t.tourStep3Title,
      body: t.tourStep3Body,
      posClass: 'bottom-3 left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-6 sm:bottom-6',
    },
  ];

  const current = steps[step];
  if (!current) return null;

  return (
    <div
      role="dialog"
      aria-labelledby="onboarding-tour-title"
      className={`fixed z-40 w-[min(92vw,340px)] rounded-2xl border border-sky-400/70 bg-slate-900/95 p-3.5 text-slate-100 shadow-2xl backdrop-blur ${current.posClass}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-300">
          STEP {step + 1} / 3
        </span>
        <button
          type="button"
          onClick={onSkip}
          className="text-[11px] font-semibold text-slate-400 hover:text-white"
        >
          {t.skip}
        </button>
      </div>
      <h2 id="onboarding-tour-title" className="mt-1.5 text-sm font-bold text-white">
        {current.title}
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-slate-300">{current.body}</p>
      <div className="mt-3 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onNext}
          className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-500"
        >
          {step < 2 ? t.next : t.gotIt}
        </button>
      </div>
    </div>
  );
};

interface MissionBannerProps {
  mission: PLCChallengeMission;
  statusText: string;
  passed: boolean;
  stars: number;
  t?: Translations;
  onDiagnoseFault?: (faultId: FaultId) => void;
  onHintUsed: () => void;
  onExitMission: () => void;
}

export const MissionBanner: React.FC<MissionBannerProps> = ({
  mission,
  statusText,
  passed,
  stars,
  t = TRANSLATIONS.en,
  onDiagnoseFault,
  onHintUsed,
  onExitMission,
}) => {
  const [showHint, setShowHint] = useState(false);

  return (
    <div
      className={`border-b px-3 py-2 text-xs ${
        passed
          ? 'border-emerald-500/50 bg-emerald-950/50'
          : 'border-amber-500/40 bg-amber-950/30'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold text-white">
          <Award className={`h-4 w-4 ${passed ? 'text-emerald-400' : 'text-amber-400'}`} />
          <span>
            Mission {mission.number}: {mission.title}
          </span>
          {passed && (
            <span className="rounded bg-emerald-500 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
              {t.passed} {stars}★
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (!showHint) onHintUsed();
              setShowHint((h) => !h);
            }}
            className="flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] text-sky-300 hover:border-sky-400"
          >
            <HelpCircle className="h-3 w-3" />
            {t.hint}
          </button>
          <button
            type="button"
            onClick={onExitMission}
            className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-300 hover:text-white"
          >
            {t.exit}
          </button>
        </div>
      </div>
      <p className="mt-1 text-[11px] text-slate-300">{mission.goal}</p>
      <div
        className={`mt-1 font-mono text-[11px] font-semibold tabular-nums ${
          passed ? 'text-emerald-300' : 'text-amber-300'
        }`}
      >
        Status: {statusText}
      </div>
      <div className="mt-0.5 text-[10px] text-slate-400">{t.starRules(mission.maxRungs)}</div>
      {mission.id === FAULT_MISSION_ID && !passed && onDiagnoseFault && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-bold text-amber-300 uppercase">Diagnose Fault:</span>
          {MISSION_FAULT_POOL.map((fid) => (
            <button
              key={fid}
              type="button"
              onClick={() => onDiagnoseFault(fid)}
              className="rounded border border-amber-500/40 bg-slate-900/90 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-200 hover:border-amber-400 hover:bg-amber-500/20"
            >
              {t.faultTitles[fid] ?? fid}
            </button>
          ))}
        </div>
      )}
      {showHint && (
        <div className="mt-1.5 rounded-lg border border-sky-500/30 bg-slate-900/90 px-2.5 py-1.5 text-[11px] text-sky-200">
          💡 {mission.hint}
        </div>
      )}
    </div>
  );
};

export const ViewportExpandButton: React.FC<{
  expanded: boolean;
  onToggle: () => void;
  label: string;
}> = ({ expanded, onToggle, label }) => (
  <button
    type="button"
    aria-label={label}
    onClick={onToggle}
    className="hmi-bezel-btn flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900/85 text-slate-200 backdrop-blur transition hover:border-sky-400 hover:text-white"
  >
    {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
  </button>
);
