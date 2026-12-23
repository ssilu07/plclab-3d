import React, { useMemo, useRef } from 'react';
import { Download, Printer } from 'lucide-react';
import type { LadderNode, LadderRung, OutputInstruction } from '../engine/PLCScanEngine';
import { buildCrossReference } from '../engine/ladderDiagnostics';
import type { FactorySceneId } from '../three/FactoryScenes3D';
import { FACTORY_SCENE_DESCRIPTORS } from '../three/FactoryScenes3D';
import type { Translations } from '../i18n/translations';

interface DiagramPrintViewProps {
  rungs: LadderRung[];
  projectName: string;
  sceneId: FactorySceneId;
  tagLabels: Record<string, string>;
  t: Translations;
}

function formatNodeText(node: LadderNode): string {
  if (node.kind === 'element') {
    if (node.type === 'NO') return `[ ${node.tag} ]`;
    if (node.type === 'NC') return `[/${node.tag}]`;
    if (node.type === 'P_TRIG') return `[P ${node.tag}]`;
    if (node.type === 'N_TRIG') return `[N ${node.tag}]`;
    const rhs = node.cmpRightTag ?? String(node.cmpRight ?? 0);
    return `[${node.cmpLeft ?? 'C0.CV'} ${node.cmpOp ?? '>='} ${rhs}]`;
  }
  const legs = node.branches.map((leg) =>
    leg.length > 0 ? leg.map(formatNodeText).join('—') : '—'
  );
  return `(${legs.join(' || ')})`;
}

function formatOutputText(out: OutputInstruction): string {
  if (out.type === 'OTE') return `( ${out.target} )`;
  if (out.type === 'SET') return `(S ${out.target})`;
  if (out.type === 'RESET') return `(R ${out.target})`;
  if (out.type === 'TON' || out.type === 'TOF' || out.type === 'TP' || out.type === 'RTO') {
    return `[${out.type} ${out.target} PT=${out.preset ?? 3000}ms]`;
  }
  if (out.type === 'CTU' || out.type === 'CTD') {
    return `[${out.type} ${out.target} PV=${out.preset ?? 3}]`;
  }
  if (out.type === 'RES') return `[RES ${out.target}]`;
  if (out.type === 'MOVE') return `[MOVE ${out.srcA ?? 'IW0'} -> ${out.target}]`;
  if (out.type === 'MATH') {
    return `[${out.mathOp ?? 'ADD'} ${out.srcA ?? 'D0'}, ${out.srcB ?? '1'} -> ${out.target}]`;
  }
  if (out.type === 'SCALE') {
    return `[SCALE ${out.srcA ?? 'IW0'} -> ${out.target}]`;
  }
  if (out.type === 'LIMIT') {
    return `[LIMIT ${out.limitMin ?? 0}..${out.limitMax ?? 100} ${out.srcA ?? 'D0'} -> ${out.target}]`;
  }
  return `[PID SP=${out.pidSp ?? 65} PV=${out.srcA ?? 'D0'} -> ${out.target}]`;
}

export const DiagramPrintView: React.FC<DiagramPrintViewProps> = ({
  rungs,
  projectName,
  sceneId,
  tagLabels,
  t,
}) => {
  const printAreaRef = useRef<HTMLDivElement>(null);
  const sceneName = FACTORY_SCENE_DESCRIPTORS[sceneId].name;

  const usedTags = useMemo(() => {
    const xref = buildCrossReference(rungs);
    return Object.keys(xref).sort();
  }, [rungs]);

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=960,height=720');
    if (!win || !printAreaRef.current) {
      window.print();
      return;
    }
    const html = printAreaRef.current.outerHTML;
    win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${projectName} — PLCLab 3D Lab Report</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 24px; background: #fff; }
    .rung { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 12px; margin-bottom: 10px; page-break-inside: avoid; }
    .rung-dim { opacity: 0.6; border-style: dashed; }
    .wire { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; margin-top: 6px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 8px; text-align: left; }
    th { background: #f1f5f9; }
    h1 { margin: 0 0 4px 0; font-size: 20px; }
    .meta { color: #475569; font-size: 12px; margin-bottom: 16px; }
    .badge { font-family: monospace; background: #e2e8f0; padding: 2px 6px; border-radius: 4px; font-weight: 700; }
    .bypass { background: #fef3c7; color: #92400e; padding: 1px 6px; border-radius: 4px; font-size: 10px; font-weight: 700; }
    @media print { body { margin: 12px; } }
  </style>
</head>
<body>${html}</body>
</html>`);
    win.document.close();
    win.focus();
    win.setTimeout(() => win.print(), 250);
  };

  const handleDownloadPng = () => {
    const width = 1024;
    const headerH = 92;
    const rungH = 74;
    const tableRowH = 24;
    const tableHeaderH = 44;
    const totalH =
      headerH +
      Math.max(1, rungs.length) * rungH +
      tableHeaderH +
      Math.max(1, usedTags.length) * tableRowH +
      48;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = totalH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, totalH);

    // Header
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(projectName || 'PLCLab 3D Project', 32, 42);
    ctx.fillStyle = '#475569';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(
      `Scene: ${sceneName}  •  Rungs: ${rungs.length}  •  Generated: ${new Date().toLocaleString()}`,
      32,
      66
    );
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(32, 80);
    ctx.lineTo(width - 32, 80);
    ctx.stroke();

    // Rungs
    let y = headerH + 8;
    rungs.forEach((rung, idx) => {
      ctx.fillStyle = rung.disabled ? '#f8fafc' : '#ffffff';
      ctx.strokeStyle = rung.disabled ? '#f59e0b' : '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.fillRect(32, y, width - 64, rungH - 12);
      ctx.strokeRect(32, y, width - 64, rungH - 12);

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 12px monospace';
      const title = `R${String(idx + 1).padStart(2, '0')}${rung.disabled ? ' [BYPASSED]' : ''}  ${rung.comment ?? ''}`;
      ctx.fillText(title.slice(0, 100), 46, y + 22);

      ctx.fillStyle = '#0369a1';
      ctx.font = '12px monospace';
      const chainStr =
        rung.inputChain.length > 0
          ? rung.inputChain.map(formatNodeText).join(' — ')
          : '[ALWAYS TRUE]';
      const outStr = rung.outputs.map(formatOutputText).join('  ');
      const fullLine = `L1 ── ${chainStr} ──── ${outStr} ── L2`;
      ctx.fillText(fullLine.slice(0, 118), 46, y + 46);
      y += rungH;
    });

    // I/O Tag Table
    y += 18;
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('I/O & Register Tag Summary', 32, y);
    y += 16;

    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(32, y, width - 64, 24);
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('TAG', 44, y + 16);
    ctx.fillText('DESCRIPTION', 180, y + 16);
    y += 24;

    usedTags.forEach((tag, i) => {
      if (i % 2 === 1) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(32, y, width - 64, tableRowH);
      }
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(tag, 44, y + 16);
      ctx.fillStyle = '#475569';
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillText(tagLabels[tag] ?? 'PLC Address', 180, y + 16);
      y += tableRowH;
    });

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    const slug = (projectName || 'plclab_diagram')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    a.download = `${slug || 'plclab_diagram'}.png`;
    a.click();
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-b border-slate-800 bg-slate-900/70 px-3 py-2">
        <button
          type="button"
          onClick={handleDownloadPng}
          className="flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
        >
          <Download className="h-3.5 w-3.5" />
          {t.downloadPng}
        </button>
        <button
          type="button"
          onClick={handlePrint}
          className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
        >
          <Printer className="h-3.5 w-3.5" />
          {t.printPdf}
        </button>
      </div>

      <div className="scroll-touch min-h-0 flex-1 overflow-auto bg-slate-200 p-4 text-slate-900">
        <div
          ref={printAreaRef}
          className="mx-auto max-w-3xl rounded-xl border border-slate-300 bg-white p-5 shadow-md"
        >
          <h1 className="text-lg font-extrabold text-slate-900">{projectName}</h1>
          <div className="meta mt-0.5 mb-4 text-xs text-slate-600">
            Scene: <strong>{sceneName}</strong> • {rungs.length} Rungs • Exported from PLCLab 3D
          </div>

          <div className="space-y-2.5">
            {rungs.map((rung, idx) => (
              <div
                key={rung.id}
                className={`rung rounded-lg border p-3 ${
                  rung.disabled
                    ? 'rung-dim border-dashed border-amber-400 bg-amber-50/40 opacity-70'
                    : 'border-slate-300 bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                  <span className="badge rounded bg-slate-200 px-1.5 py-0.5 font-mono font-bold">
                    R{String(idx + 1).padStart(2, '0')}
                  </span>
                  {rung.disabled && (
                    <span className="bypass rounded bg-amber-200 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-900">
                      BYPASSED
                    </span>
                  )}
                  <span>{rung.comment || '—'}</span>
                </div>
                <div className="wire mt-2 overflow-x-auto font-mono text-[11px] text-sky-900">
                  L1 ──{' '}
                  {rung.inputChain.length > 0
                    ? rung.inputChain.map(formatNodeText).join(' — ')
                    : '[ALWAYS TRUE]'}{' '}
                  ──── {rung.outputs.map(formatOutputText).join('  ')} ── L2
                </div>
              </div>
            ))}
          </div>

          {usedTags.length > 0 && (
            <div className="mt-5">
              <h2 className="mb-1.5 text-sm font-bold text-slate-900">
                I/O & Register Tag Table
              </h2>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-300 px-2.5 py-1.5 text-left font-mono">
                      Address
                    </th>
                    <th className="border border-slate-300 px-2.5 py-1.5 text-left">
                      Description
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {usedTags.map((tag) => (
                    <tr key={tag}>
                      <td className="border border-slate-300 px-2.5 py-1 font-mono font-bold text-slate-900">
                        {tag}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1 text-slate-700">
                        {tagLabels[tag] ?? 'PLC Address'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
