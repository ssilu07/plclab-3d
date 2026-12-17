import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Pause, Play, Plus, X, Crosshair } from 'lucide-react';
import type { PLCSnapshot } from '../engine/PLCScanEngine';

export interface ScopeSample {
  tMs: number;
  inputs: boolean[];
  outputs: boolean[];
  memory: boolean[];
  analogInputs: number[];
  analogOutputs: number[];
  dataRegisters: number[];
  timersEt: number[];
}

export type ScopeChannelId =
  | `I0.${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7}`
  | `Q0.${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7}`
  | `M0.${0 | 1 | 2 | 3}`
  | 'T0.ET'
  | 'T1.ET'
  | 'IW0'
  | 'IW1'
  | 'QW0'
  | 'D0';

const ALL_CHANNELS: { id: ScopeChannelId; label: string; kind: 'input' | 'output' | 'memory' | 'analog' }[] = [
  { id: 'I0.0', label: 'I0.0', kind: 'input' },
  { id: 'I0.1', label: 'I0.1', kind: 'input' },
  { id: 'I0.2', label: 'I0.2', kind: 'input' },
  { id: 'I0.3', label: 'I0.3', kind: 'input' },
  { id: 'I0.4', label: 'I0.4', kind: 'input' },
  { id: 'I0.5', label: 'I0.5', kind: 'input' },
  { id: 'Q0.0', label: 'Q0.0', kind: 'output' },
  { id: 'Q0.1', label: 'Q0.1', kind: 'output' },
  { id: 'Q0.2', label: 'Q0.2', kind: 'output' },
  { id: 'Q0.3', label: 'Q0.3', kind: 'output' },
  { id: 'Q0.4', label: 'Q0.4', kind: 'output' },
  { id: 'Q0.5', label: 'Q0.5', kind: 'output' },
  { id: 'M0.0', label: 'M0.0', kind: 'memory' },
  { id: 'M0.1', label: 'M0.1', kind: 'memory' },
  { id: 'T0.ET', label: 'T0.ET', kind: 'analog' },
  { id: 'T1.ET', label: 'T1.ET', kind: 'analog' },
  { id: 'IW0', label: 'IW0', kind: 'analog' },
  { id: 'IW1', label: 'IW1', kind: 'analog' },
  { id: 'QW0', label: 'QW0', kind: 'analog' },
  { id: 'D0', label: 'D0', kind: 'analog' },
];

export function extractSample(snap: PLCSnapshot, tMs: number): ScopeSample {
  return {
    tMs,
    inputs: [...snap.inputs],
    outputs: [...snap.outputs],
    memory: [...snap.memory.slice(0, 4)],
    analogInputs: [...snap.analogInputs],
    analogOutputs: [...snap.analogOutputs],
    dataRegisters: [...snap.dataRegisters.slice(0, 4)],
    timersEt: [snap.timers.T0.et, snap.timers.T1.et],
  };
}

function readChannelValue(sample: ScopeSample, ch: ScopeChannelId): { isDigital: boolean; val: number; display: string } {
  if (ch.startsWith('I0.')) {
    const v = sample.inputs[Number(ch.slice(3))] ? 1 : 0;
    return { isDigital: true, val: v, display: v ? 'HIGH' : 'LOW' };
  }
  if (ch.startsWith('Q0.')) {
    const v = sample.outputs[Number(ch.slice(3))] ? 1 : 0;
    return { isDigital: true, val: v, display: v ? 'ON' : 'OFF' };
  }
  if (ch.startsWith('M0.')) {
    const v = sample.memory[Number(ch.slice(3))] ? 1 : 0;
    return { isDigital: true, val: v, display: v ? '1' : '0' };
  }
  if (ch === 'T0.ET') {
    const v = sample.timersEt[0] ?? 0;
    return { isDigital: false, val: Math.min(1, v / 5000), display: `${(v / 1000).toFixed(2)}s` };
  }
  if (ch === 'T1.ET') {
    const v = sample.timersEt[1] ?? 0;
    return { isDigital: false, val: Math.min(1, v / 5000), display: `${(v / 1000).toFixed(2)}s` };
  }
  if (ch === 'IW0') {
    const v = sample.analogInputs[0] ?? 0;
    return { isDigital: false, val: Math.min(1, v / 1000), display: `${(v / 10).toFixed(1)}%` };
  }
  if (ch === 'IW1') {
    const v = sample.analogInputs[1] ?? 0;
    return { isDigital: false, val: Math.min(1, v / 1000), display: `${(v / 10).toFixed(1)}%` };
  }
  if (ch === 'QW0') {
    const v = sample.analogOutputs[0] ?? 0;
    return { isDigital: false, val: Math.min(1, v / 100), display: `${v.toFixed(1)}%` };
  }
  if (ch === 'D0') {
    const v = sample.dataRegisters[0] ?? 0;
    return { isDigital: false, val: Math.min(1, Math.max(0, v / 100)), display: v.toFixed(1) };
  }
  return { isDigital: true, val: 0, display: '0' };
}

function channelStroke(ch: ScopeChannelId): string {
  if (ch.startsWith('Q0.')) return '#34d399'; // Emerald outputs
  if (ch.startsWith('I0.')) return '#38bdf8'; // Sky Blue inputs
  if (ch.startsWith('M0.')) return '#a78bfa'; // Violet memory
  return '#fbbf24'; // Amber analog/timer
}

interface LogicAnalyzerProps {
  samplesRef: React.MutableRefObject<ScopeSample[]>;
  snapshot: PLCSnapshot;
}

export const LogicAnalyzer: React.FC<LogicAnalyzerProps> = ({ samplesRef, snapshot }) => {
  const [channels, setChannels] = useState<ScopeChannelId[]>([
    'I0.0',
    'I0.2',
    'I0.4',
    'Q0.0',
    'Q0.2',
    'IW0',
  ]);
  const [paused, setPaused] = useState(false);
  const [triggerArmed, setTriggerArmed] = useState(false);
  const [timebaseSec, setTimebaseSec] = useState<2 | 5 | 15>(5);
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [crosshairNormX, setCrosshairNormX] = useState<number | null>(null);
  const [frozenSamples, setFrozenSamples] = useState<ScopeSample[] | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerTick, setContainerTick] = useState(0);

  // Trigger redraw when container size changes (window resize, expand mode, orientation change)
  useEffect(() => {
    const wrap = containerRef.current;
    if (!wrap || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      setContainerTick((t) => (t + 1) % 100000);
    });
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  // Trigger rising edge capture when armed
  useEffect(() => {
    if (!triggerArmed || paused) return;
    const buf = samplesRef.current;
    if (buf.length < 2) return;
    const ch0 = channels[0] ?? 'I0.0';
    const prev = readChannelValue(buf[buf.length - 2], ch0);
    const curr = readChannelValue(buf[buf.length - 1], ch0);
    if (prev.val < 0.5 && curr.val >= 0.5) {
      setFrozenSamples([...buf]);
      setPaused(true);
      setTriggerArmed(false);
    }
  }, [snapshot.scanCount, triggerArmed, paused, channels, samplesRef]);

  const togglePause = useCallback(() => {
    setPaused((p) => {
      if (!p) {
        setFrozenSamples([...samplesRef.current]);
      } else {
        setFrozenSamples(null);
      }
      return !p;
    });
  }, [samplesRef]);

  const activeBuffer = paused && frozenSamples ? frozenSamples : samplesRef.current;

  const crosshairReadout = useMemo(() => {
    if (crosshairNormX === null || activeBuffer.length === 0) return null;
    const maxSamples = timebaseSec * 40;
    const slice = activeBuffer.slice(-maxSamples);
    if (slice.length === 0) return null;
    const idx = Math.min(
      slice.length - 1,
      Math.max(0, Math.round(crosshairNormX * (slice.length - 1)))
    );
    const s = slice[idx];
    const latestT = slice[slice.length - 1].tMs;
    const dtMs = Math.round(s.tMs - latestT);
    return {
      dtMs,
      values: channels.map((ch) => ({
        ch,
        color: channelStroke(ch),
        text: readChannelValue(s, ch).display,
      })),
    };
  }, [crosshairNormX, activeBuffer, timebaseSec, channels, snapshot.scanCount]);

  // High-DPI Canvas2D Oscilloscope Render
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = containerRef.current;
    if (!canvas || !wrap) return;

    const draw = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(180, Math.floor(rect.width));
      const h = Math.max(80, Math.floor(rect.height));

      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);

      // Dark HMI oscilloscope background
      ctx.fillStyle = '#060a14';
      ctx.fillRect(0, 0, w, h);

      const leftGutter = 58;
      const rightPad = 10;
      const topPad = 18;
      const bottomPad = 20;
      const plotW = Math.max(40, w - leftGutter - rightPad);
      const plotH = Math.max(40, h - topPad - bottomPad);

      // Time grid
      const divisions = 5;
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.45)';
      ctx.lineWidth = 1;
      ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = '#64748b';

      for (let i = 0; i <= divisions; i++) {
        const gx = leftGutter + (plotW * i) / divisions;
        ctx.beginPath();
        ctx.moveTo(gx, topPad);
        ctx.lineTo(gx, topPad + plotH);
        ctx.stroke();

        const secAgo = -timebaseSec + (timebaseSec * i) / divisions;
        const label = secAgo === 0 ? '0s' : `${secAgo.toFixed(1)}s`;
        ctx.fillText(label, Math.max(leftGutter, gx - 12), h - 5);
      }

      const buf = paused && frozenSamples ? frozenSamples : samplesRef.current;
      const maxSamples = timebaseSec * 40;
      const slice = buf.slice(-maxSamples);

      const laneCount = Math.max(1, channels.length);
      const laneH = plotH / laneCount;

      channels.forEach((ch, laneIdx) => {
        const laneTop = topPad + laneIdx * laneH;
        const laneMidBottom = laneTop + laneH - 7;
        const laneMidTop = laneTop + 7;
        const stroke = channelStroke(ch);

        // Lane separator
        ctx.strokeStyle = 'rgba(30, 41, 59, 0.85)';
        ctx.beginPath();
        ctx.moveTo(0, laneTop + laneH);
        ctx.lineTo(w, laneTop + laneH);
        ctx.stroke();

        // Channel label badge in left gutter
        ctx.fillStyle = stroke;
        ctx.font = 'bold 11px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(ch, 8, laneTop + laneH / 2 + 4);

        if (slice.length < 2) return;

        ctx.strokeStyle = stroke;
        ctx.lineWidth = 2;
        ctx.beginPath();

        const xStep = plotW / Math.max(1, maxSamples - 1);
        const startOffset = maxSamples - slice.length;

        let prevY = laneMidBottom;
        for (let sIdx = 0; sIdx < slice.length; sIdx++) {
          const sample = slice[sIdx];
          const reading = readChannelValue(sample, ch);
          const x = leftGutter + (startOffset + sIdx) * xStep;
          const y = laneMidBottom - reading.val * (laneMidBottom - laneMidTop);

          if (sIdx === 0) {
            ctx.moveTo(x, y);
          } else if (reading.isDigital) {
            // Crisp square-wave transition
            ctx.lineTo(x, prevY);
            ctx.lineTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
          prevY = y;
        }
        ctx.stroke();
      });

      // Interactive Crosshair
      if (crosshairNormX !== null) {
        const cx = leftGutter + crosshairNormX * plotW;
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.7)';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx, topPad);
        ctx.lineTo(cx, topPad + plotH);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.restore();
    };

    draw();
  }, [channels, paused, frozenSamples, timebaseSec, crosshairNormX, snapshot.scanCount, samplesRef, containerTick]);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const leftGutter = 58;
    const rightPad = 10;
    const plotW = Math.max(40, rect.width - leftGutter - rightPad);
    const norm = (e.clientX - rect.left - leftGutter) / plotW;
    setCrosshairNormX(Math.max(0, Math.min(1, norm)));
  };

  const toggleChannel = (id: ScopeChannelId) => {
    setChannels((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((c) => c !== id) : prev;
      }
      if (prev.length >= 6) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#080d18]">
      {/* Oscilloscope Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-slate-800 bg-slate-900/90 px-2.5 py-1.5 sm:px-3">
        <div className="flex items-center gap-1.5 min-w-0">
          <Activity className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span className="truncate text-[11px] font-bold tracking-wider text-slate-200 uppercase">
            <span className="hidden sm:inline">40Hz Logic Analyzer</span>
            <span className="sm:hidden">40Hz Scope</span>
          </span>
          <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 tabular-nums">
            {channels.length}/6 CH
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Pause / Live */}
          <button
            type="button"
            onClick={togglePause}
            aria-pressed={paused}
            className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold transition ${
              paused
                ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
            }`}
          >
            {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            {paused ? 'Resume' : 'Live'}
          </button>

          {/* Rising-Edge Trigger */}
          <button
            type="button"
            onClick={() => {
              setPaused(false);
              setFrozenSamples(null);
              setTriggerArmed((a) => !a);
            }}
            aria-pressed={triggerArmed}
            title={`Arm Rising-Edge Trigger on ${channels[0] ?? 'I0.0'}`}
            className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
              triggerArmed
                ? 'animate-pulse border-sky-400 bg-sky-500/25 text-sky-200'
                : 'border-slate-700 bg-slate-800 text-slate-300 hover:border-slate-500'
            }`}
          >
            <Crosshair className="h-3 w-3" />
            {triggerArmed ? `Wait ↑${channels[0]}` : 'Trig ↑'}
          </button>

          {/* Timebase Zoom */}
          <div className="flex items-center rounded-md border border-slate-700 bg-slate-950 p-0.5 font-mono text-[10px]">
            {([2, 5, 15] as const).map((tb) => (
              <button
                key={tb}
                type="button"
                onClick={() => setTimebaseSec(tb)}
                className={`rounded px-1.5 py-0.5 font-bold transition ${
                  timebaseSec === tb
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tb}s
              </button>
            ))}
          </div>

          {/* Pin Channel Picker Toggle */}
          <button
            type="button"
            onClick={() => setShowAddMenu((v) => !v)}
            className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:border-sky-400"
          >
            <Plus className="h-3 w-3" />
            Channels
          </button>
        </div>
      </div>

      {/* Pinned Channels & Selector Drawer */}
      {showAddMenu && (
        <div className="flex flex-wrap gap-1 border-b border-slate-800 bg-slate-900/75 px-3 py-2">
          {ALL_CHANNELS.map((ch) => {
            const active = channels.includes(ch.id);
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => toggleChannel(ch.id)}
                className={`rounded border px-2 py-0.5 font-mono text-[10px] font-bold transition ${
                  active
                    ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                    : 'border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-500'
                }`}
              >
                {ch.label}
              </button>
            );
          })}
          <button
            type="button"
            aria-label="Close channel picker"
            onClick={() => setShowAddMenu(false)}
            className="ml-auto rounded p-0.5 text-slate-400 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Crosshair Readout Strip */}
      {crosshairReadout && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-800/80 bg-slate-950 px-3 py-1 font-mono text-[10px] tabular-nums">
          <span className="font-bold text-slate-300">
            t = {crosshairReadout.dtMs}ms
          </span>
          {crosshairReadout.values.map((v) => (
            <span key={v.ch} style={{ color: v.color }} className="font-bold">
              {v.ch}:{v.text}
            </span>
          ))}
        </div>
      )}

      {/* Waveform Canvas */}
      <div ref={containerRef} className="relative min-h-0 flex-1 overflow-hidden">
        <canvas
          ref={canvasRef}
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerMove}
          onPointerLeave={() => setCrosshairNormX(null)}
          className="block h-full w-full cursor-crosshair touch-pan-y"
        />
      </div>
    </div>
  );
};
