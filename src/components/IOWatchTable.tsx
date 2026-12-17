import React from 'react';
import { Gauge, Sliders, Cpu } from 'lucide-react';
import type { ForceMode, PLCSnapshot } from '../engine/PLCScanEngine';
import { FACTORY_SCENE_DESCRIPTORS, type FactorySceneId } from '../three/FactoryScenes3D';

interface IOWatchTableProps {
  sceneId: FactorySceneId;
  snapshot: PLCSnapshot;
  onCycleForceMode: (index: number) => void;
  onManualAnalogChange: (index: number, value: number | null) => void;
}

export const IOWatchTable: React.FC<IOWatchTableProps> = ({
  sceneId,
  snapshot,
  onCycleForceMode,
  onManualAnalogChange,
}) => {
  const desc = FACTORY_SCENE_DESCRIPTORS[sceneId];
  const inLabelMap = new Map(desc.inputs.map((i) => [i.address, i.label]));
  const outLabelMap = new Map(desc.outputs.map((o) => [o.address, o.label]));

  const forceBadge = (mode: ForceMode) => {
    if (mode === 'FORCE_ON') return 'F:1';
    if (mode === 'FORCE_OFF') return 'F:0';
    return 'AUTO';
  };

  const pidEntries = Object.entries(snapshot.pidStates);

  return (
    <div className="scroll-touch h-full min-h-0 space-y-3 overflow-y-auto bg-[#080d18] p-2.5 pb-12 text-xs sm:space-y-4 sm:p-3 sm:pb-12">
      {/* Analog Process Image & PID Telemetry */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5 sm:p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
          <h3 className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-amber-400 uppercase">
            <Gauge className="h-3.5 w-3.5 shrink-0" /> Analog Process Image (IW0–IW3 / QW0–QW1)
          </h3>
          {desc.analogSummary && (
            <span className="font-mono text-[10px] text-slate-400">{desc.analogSummary}</span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {[0, 1, 2, 3].map((idx) => {
            const raw = snapshot.analogInputs[idx] ?? 0;
            const pct = (raw / 10).toFixed(1);
            return (
              <div
                key={`iw-${idx}`}
                className="rounded-lg border border-slate-800 bg-slate-950/80 px-2.5 py-2"
              >
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="font-bold text-sky-300">IW{idx}</span>
                  <span className="font-bold text-slate-100 tabular-nums">
                    {Math.round(raw)} ({pct}%)
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-sky-400 transition-all"
                    style={{ width: `${Math.min(100, raw / 10)}%` }}
                  />
                </div>
              </div>
            );
          })}

          {[0, 1].map((idx) => {
            const val = snapshot.analogOutputs[idx] ?? 0;
            return (
              <div
                key={`qw-${idx}`}
                className="rounded-lg border border-slate-800 bg-slate-950/80 px-2.5 py-2"
              >
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="font-bold text-emerald-300">QW{idx}</span>
                  <span className="font-bold text-emerald-200 tabular-nums">
                    {val.toFixed(1)}%
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-emerald-400 transition-all"
                    style={{ width: `${Math.min(100, val)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Manual IW1 Potentiometer / Override Slider */}
        <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-800/80 pt-2.5">
          <label
            htmlFor="watch-iw1-slider"
            className="font-mono text-[11px] font-bold text-sky-300"
          >
            IW1 Override:
          </label>
          <input
            id="watch-iw1-slider"
            type="range"
            min={0}
            max={1000}
            step={10}
            value={Math.round(snapshot.analogInputs[1] ?? 0)}
            aria-valuetext={`${((snapshot.analogInputs[1] ?? 0) / 10).toFixed(1)} percent`}
            onChange={(e) => onManualAnalogChange(1, Number(e.target.value))}
            className="hmi-slider flex-1 min-w-[140px]"
          />
          <span className="w-16 text-right font-mono text-[11px] font-bold text-slate-200 tabular-nums">
            {((snapshot.analogInputs[1] ?? 0) / 10).toFixed(1)}%
          </span>
          <button
            type="button"
            onClick={() => onManualAnalogChange(1, null)}
            className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300 hover:border-sky-400"
          >
            Auto Scene
          </button>
        </div>

        {pidEntries.length > 0 && (
          <div className="mt-2.5 grid grid-cols-1 gap-1.5 border-t border-slate-800/80 pt-2 sm:grid-cols-2">
            {pidEntries.map(([id, st]) => (
              <div
                key={id}
                className="flex items-center justify-between rounded border border-amber-500/30 bg-amber-950/20 px-2.5 py-1.5 font-mono text-[10px] tabular-nums"
              >
                <span className="font-bold text-amber-300">PID Loop</span>
                <span className="text-slate-300">
                  ERR:{st.lastError.toFixed(1)} | P:{st.pTerm.toFixed(1)} I:{st.iTerm.toFixed(1)} D:{st.dTerm.toFixed(1)} →{' '}
                  <strong className="text-emerald-300">{st.output.toFixed(1)}%</strong>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Digital I/O Live Watch & Force Table */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
          <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-sky-400 uppercase">
            <Sliders className="h-3.5 w-3.5" /> Digital Inputs (Click to Cycle Force)
          </h3>
          <div className="space-y-1">
            {Array.from({ length: 8 }, (_, idx) => {
              const addr = `I0.${idx}`;
              const on = snapshot.inputs[idx];
              const mode = snapshot.forceModes[idx];
              return (
                <button
                  key={addr}
                  type="button"
                  onClick={() => onCycleForceMode(idx)}
                  className="touch-target flex w-full items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 text-left transition hover:border-slate-600"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        on ? 'bg-sky-400 shadow-[0_0_7px_#38bdf8]' : 'bg-slate-700'
                      }`}
                    />
                    <span className="font-mono font-bold text-sky-300">{addr}</span>
                    <span className="truncate text-[11px] text-slate-400">
                      {inLabelMap.get(addr) || `Spare Input ${idx}`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[10px]">
                    <span
                      className={`rounded px-1.5 py-0.5 font-bold ${
                        mode === 'FORCE_ON'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : mode === 'FORCE_OFF'
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {forceBadge(mode)}
                    </span>
                    <span className={`w-8 text-right font-bold ${on ? 'text-sky-300' : 'text-slate-600'}`}>
                      {on ? 'TRUE' : 'FALSE'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
          <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-emerald-400 uppercase">
            <Cpu className="h-3.5 w-3.5" /> Digital Outputs & Data Registers (D0–D7)
          </h3>
          <div className="space-y-1">
            {Array.from({ length: 8 }, (_, idx) => {
              const addr = `Q0.${idx}`;
              const on = snapshot.outputs[idx];
              return (
                <div
                  key={addr}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1.5"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        on ? 'bg-emerald-400 shadow-[0_0_7px_#4ade80]' : 'bg-slate-700'
                      }`}
                    />
                    <span className="font-mono font-bold text-emerald-300">{addr}</span>
                    <span className="truncate text-[11px] text-slate-400">
                      {outLabelMap.get(addr) || `Spare Output ${idx}`}
                    </span>
                  </div>
                  <span className={`font-mono text-[10px] font-bold ${on ? 'text-emerald-300' : 'text-slate-600'}`}>
                    {on ? 'ENERGIZED' : 'OFF'}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-3 grid grid-cols-4 gap-1.5 border-t border-slate-800 pt-2.5 font-mono text-[10px] tabular-nums">
            {Array.from({ length: 8 }, (_, idx) => (
              <div
                key={`d-${idx}`}
                className="flex items-center justify-between rounded border border-slate-800 bg-slate-950 px-2 py-1"
              >
                <span className="font-bold text-violet-300">D{idx}</span>
                <span className="text-slate-200">{snapshot.dataRegisters[idx]?.toFixed(1) ?? '0.0'}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
