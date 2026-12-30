import { useState } from 'react';
import { ArrowDown, ArrowUp, Minus, RefreshCw } from 'lucide-react';
import { compareSnapshots, parseDiagnosticOutput } from '../shared/diagnosticParser';
import { getManufacturerProfile } from '../shared/deviceKnowledge';
import type { BridgeStatus, DeviceSnapshot, ManufacturerId } from '../shared/types';

interface VerificationViewProps {
  manufacturerId: ManufacturerId;
  bridgeStatus: BridgeStatus | null;
  beforeSnapshot: DeviceSnapshot | null;
  afterSnapshot: DeviceSnapshot | null;
  onSetBefore: (snap: DeviceSnapshot) => void;
  onSetAfter: (snap: DeviceSnapshot) => void;
  onRunLiveScan: () => Promise<{ ok: boolean; snapshot?: DeviceSnapshot; error?: string }>;
}

export function VerificationView({
  manufacturerId,
  bridgeStatus,
  beforeSnapshot,
  afterSnapshot,
  onSetBefore,
  onSetAfter,
  onRunLiveScan,
}: VerificationViewProps) {
  const [beforeText, setBeforeText] = useState('');
  const [afterText, setAfterText] = useState('');
  const [scanningSlot, setScanningSlot] = useState<'before' | 'after' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const profile = getManufacturerProfile(manufacturerId);
  const diffs = compareSnapshots(beforeSnapshot, afterSnapshot);

  const handleParse = (slot: 'before' | 'after') => {
    const text = slot === 'before' ? beforeText : afterText;
    if (!text.trim()) {
      setError(`Paste real ADB diagnostic output for the ${slot} snapshot first.`);
      return;
    }
    setError(null);
    const snap = parseDiagnosticOutput(text, 'pasted-output', profile.name);
    if (slot === 'before') onSetBefore(snap);
    else onSetAfter(snap);
  };

  const handleLiveCapture = async (slot: 'before' | 'after') => {
    setScanningSlot(slot);
    setError(null);
    const res = await onRunLiveScan();
    setScanningSlot(null);
    if (!res.ok || !res.snapshot) {
      setError(res.error || 'Could not capture live snapshot.');
      return;
    }
    if (slot === 'before') onSetBefore(res.snapshot);
    else onSetAfter(res.snapshot);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-white/10 bg-[#0A120E] p-6">
        <h2 className="font-display text-xl font-semibold text-[#ECFDF5]">
          Repair Verification Comparison
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[#9AB0A3]">
          After executing any repair, capture or paste a fresh diagnostic snapshot to compare real numeric changes in temperature, RAM headroom, storage, crash events, ANRs, and Wi-Fi signal.
        </p>

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          {/* Before */}
          <div className="space-y-3 rounded-lg border border-white/[0.08] bg-[#060B09] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="font-display text-sm font-semibold text-[#ECFDF5]">
                Before Repair Snapshot
              </div>
              <button
                type="button"
                disabled={!bridgeStatus?.adbAvailable || scanningSlot !== null}
                onClick={() => handleLiveCapture('before')}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/12 px-2.5 py-1 text-xs text-[#A7F3D0] hover:border-[#22FF66]/40 disabled:opacity-40"
              >
                <RefreshCw className={`h-3 w-3 ${scanningSlot === 'before' ? 'animate-spin' : ''}`} />
                Live Scan
              </button>
            </div>
            <div className="font-mono text-[11px] text-[#7B9486]">
              {beforeSnapshot
                ? `${beforeSnapshot.rawSummary} (${new Date(beforeSnapshot.capturedAt).toLocaleTimeString()})`
                : 'No baseline snapshot loaded yet.'}
            </div>
            <textarea
              value={beforeText}
              onChange={(e) => setBeforeText(e.target.value)}
              rows={4}
              placeholder="Paste baseline dumpsys battery / meminfo / df / logcat output..."
              className="w-full rounded-lg border border-white/10 bg-[#030605] p-2.5 font-mono text-xs text-[#A7F3D0] placeholder-[#52695E] focus:border-[#22FF66] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => handleParse('before')}
              className="rounded-lg border border-[#22FF66]/35 px-3 py-1.5 text-xs font-medium text-[#4ADE80] hover:bg-[#22FF66]/10"
            >
              Load Before Snapshot
            </button>
          </div>

          {/* After */}
          <div className="space-y-3 rounded-lg border border-white/[0.08] bg-[#060B09] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="font-display text-sm font-semibold text-[#ECFDF5]">
                After Repair Snapshot
              </div>
              <button
                type="button"
                disabled={!bridgeStatus?.adbAvailable || scanningSlot !== null}
                onClick={() => handleLiveCapture('after')}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/12 px-2.5 py-1 text-xs text-[#A7F3D0] hover:border-[#22FF66]/40 disabled:opacity-40"
              >
                <RefreshCw className={`h-3 w-3 ${scanningSlot === 'after' ? 'animate-spin' : ''}`} />
                Re-Scan Device
              </button>
            </div>
            <div className="font-mono text-[11px] text-[#7B9486]">
              {afterSnapshot
                ? `${afterSnapshot.rawSummary} (${new Date(afterSnapshot.capturedAt).toLocaleTimeString()})`
                : 'Run a fresh scan or paste post-repair output.'}
            </div>
            <textarea
              value={afterText}
              onChange={(e) => setAfterText(e.target.value)}
              rows={4}
              placeholder="Paste post-repair dumpsys battery / meminfo / df / logcat output..."
              className="w-full rounded-lg border border-white/10 bg-[#030605] p-2.5 font-mono text-xs text-[#A7F3D0] placeholder-[#52695E] focus:border-[#22FF66] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => handleParse('after')}
              className="rounded-lg bg-[#22FF66] px-3 py-1.5 text-xs font-semibold text-[#031107] hover:bg-[#4ADE80]"
            >
              Load After Snapshot
            </button>
          </div>
        </div>

        {error && <div className="mt-4 text-xs text-rose-300">{error}</div>}
      </div>

      {/* Comparison Table */}
      <section className="overflow-hidden rounded-xl border border-white/10 bg-[#0A120E]">
        <div className="border-b border-white/[0.06] px-6 py-4">
          <h3 className="font-display text-lg font-semibold text-[#ECFDF5]">
            Metric Delta Table
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/[0.06] text-xs text-[#9AB0A3]">
                <th className="px-6 py-3 font-medium">Metric</th>
                <th className="px-6 py-3 text-right font-medium">Before</th>
                <th className="px-6 py-3 text-right font-medium">After</th>
                <th className="px-6 py-3 text-right font-medium">Change</th>
                <th className="px-6 py-3 font-medium">Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {diffs.map((row) => (
                <tr key={row.label} className="hover:bg-white/[0.02]">
                  <td className="px-6 py-3.5 text-[#ECFDF5]">{row.label}</td>
                  <td className="px-6 py-3.5 text-right font-mono tabular-nums text-[#A3BCB0]">
                    {row.before !== null ? `${row.before} ${row.unit}` : '—'}
                  </td>
                  <td className="px-6 py-3.5 text-right font-mono tabular-nums text-[#ECFDF5]">
                    {row.after !== null ? `${row.after} ${row.unit}` : '—'}
                  </td>
                  <td className="px-6 py-3.5 text-right font-mono tabular-nums text-[#A7F3D0]">
                    {row.delta !== null
                      ? `${row.delta > 0 ? '+' : ''}${row.delta} ${row.unit}`
                      : '—'}
                  </td>
                  <td className="px-6 py-3.5 text-xs">
                    {row.outcome === 'improved' && (
                      <span className="inline-flex items-center gap-1 font-mono text-[#4ADE80]">
                        <ArrowUp className="h-3.5 w-3.5" /> Improved
                      </span>
                    )}
                    {row.outcome === 'worsened' && (
                      <span className="inline-flex items-center gap-1 font-mono text-rose-400">
                        <ArrowDown className="h-3.5 w-3.5" /> Worsened
                      </span>
                    )}
                    {row.outcome === 'unchanged' && (
                      <span className="inline-flex items-center gap-1 font-mono text-[#9AB0A3]">
                        <Minus className="h-3.5 w-3.5" /> Unchanged
                      </span>
                    )}
                    {row.outcome === 'unavailable' && (
                      <span className="font-mono text-[#6D8578]">Needs both snapshots</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
