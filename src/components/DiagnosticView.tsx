import { useState, useRef } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  FileUp,
  Plus,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { getManufacturerProfile } from '../shared/deviceKnowledge';
import type {
  BridgeStatus,
  DeviceSnapshot,
  DiagnosticFinding,
  DiagnosticReport,
  IssueCategory,
  ManufacturerId,
} from '../shared/types';
import { RequirementText } from './RequirementLabel';

interface DiagnosticViewProps {
  manufacturerId: ManufacturerId;
  bridgeStatus: BridgeStatus | null;
  report: DiagnosticReport | null;
  onReportGenerated: (report: DiagnosticReport, snapshot: DeviceSnapshot | null) => void;
  onQueueRepair: (finding: DiagnosticFinding) => void;
  onRunLiveScan: () => Promise<{ ok: boolean; rawOutput?: string; error?: string }>;
}

const CATEGORIES: Array<'All' | IssueCategory> = [
  'All',
  'Hardware',
  'Software',
  'Application',
  'Performance',
  'Network',
  'Operating System',
];

const SEVERITY_STYLE = {
  critical: 'text-rose-400',
  warning: 'text-amber-400',
  info: 'text-[#A7F3D0]',
  nominal: 'text-[#4ADE80]',
};

export function DiagnosticView({
  manufacturerId,
  bridgeStatus,
  report,
  onReportGenerated,
  onQueueRepair,
  onRunLiveScan,
}: DiagnosticViewProps) {
  const [symptoms, setSymptoms] = useState('');
  const [rawOutput, setRawOutput] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | IssueCategory>('All');
  const [loading, setLoading] = useState(false);
  const [scanningLive, setScanningLive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queuedIds, setQueuedIds] = useState<Set<string>>(new Set());
  const fileRef = useRef<HTMLInputElement | null>(null);

  const profile = getManufacturerProfile(manufacturerId);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_000_000) {
      setError('Log file must be under 1 MB.');
      return;
    }
    const text = await file.text();
    setRawOutput(text.slice(0, 24000));
    setError(null);
  };

  const handleLivePull = async () => {
    setScanningLive(true);
    setError(null);
    const result = await onRunLiveScan();
    setScanningLive(false);
    if (!result.ok) {
      setError(result.error || 'Could not pull live diagnostic data from ADB.');
      return;
    }
    if (result.rawOutput) {
      setRawOutput(result.rawOutput);
    }
  };

  const handleDiagnose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!symptoms.trim() && !rawOutput.trim()) {
      setError('Describe the phone symptoms or paste real ADB diagnostic output first.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/diagnose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          manufacturerId,
          symptoms,
          rawOutput,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Diagnostic request failed.');
      } else {
        onReportGenerated(data.report, data.snapshot ?? null);
        setQueuedIds(new Set());
      }
    } catch {
      setError('Network error while contacting the AI diagnostic engine.');
    } finally {
      setLoading(false);
    }
  };

  const findings = (report?.findings ?? []).filter(
    (f) => categoryFilter === 'All' || f.category === categoryFilter,
  );

  return (
    <div className="space-y-6">
      {/* Input Panel */}
      <form
        onSubmit={handleDiagnose}
        className="rounded-xl border border-white/10 bg-[#0A120E] p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#ECFDF5]">
              Inspect {profile.name} ({profile.uiSkin})
            </h2>
            <p className="mt-1 text-xs text-[#9AB0A3]">
              Combine user symptoms with real <code className="font-mono text-[#4ADE80]">getprop</code>, <code className="font-mono text-[#4ADE80]">dumpsys</code>, or <code className="font-mono text-[#4ADE80]">logcat</code> output. All AI processing runs server-side.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLivePull}
              disabled={scanningLive || !bridgeStatus?.adbAvailable}
              title={!bridgeStatus?.adbAvailable ? 'Requires local adb binary' : 'Pull live diagnostic snapshot from connected phone'}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-[#ECFDF5] transition-colors hover:border-[#22FF66]/40 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${scanningLive ? 'animate-spin' : ''}`} />
              Pull Live ADB Data
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-[#ECFDF5] transition-colors hover:border-[#22FF66]/40"
            >
              <FileUp className="h-3.5 w-3.5 text-[#4ADE80]" />
              Upload Log File
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".txt,.log"
              onChange={handleFileUpload}
              className="hidden"
            />
          </div>
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <label className="block text-xs">
            <span className="font-medium text-[#A3BCB0]">Observed Symptoms</span>
            <textarea
              value={symptoms}
              onChange={(e) => setSymptoms(e.target.value)}
              rows={6}
              placeholder="Example: Battery drains from 80% to 35% overnight, phone gets warm near camera during Wi-Fi video calls, System UI freezes after latest update..."
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#040806] p-3.5 text-sm leading-relaxed text-[#ECFDF5] placeholder-[#52695E] focus:border-[#22FF66] focus:outline-none"
            />
          </label>
          <label className="block text-xs">
            <span className="flex items-center gap-1.5 font-medium text-[#A3BCB0]">
              <ClipboardPaste className="h-3.5 w-3.5 text-[#4ADE80]" />
              Real ADB Output (getprop / dumpsys / df / logcat)
            </span>
            <textarea
              value={rawOutput}
              onChange={(e) => setRawOutput(e.target.value)}
              rows={6}
              placeholder="Paste real output from:&#10;adb shell dumpsys battery&#10;adb shell dumpsys meminfo&#10;adb shell df -h /data&#10;adb logcat -d -t 100 *:E"
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#040806] p-3.5 font-mono text-xs leading-relaxed text-[#A7F3D0] placeholder-[#52695E] focus:border-[#22FF66] focus:outline-none"
            />
          </label>
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-400/30 bg-rose-400/10 p-3 text-xs text-rose-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#7B9486]">
            Every generated ADB command is automatically checked against the safety allowlist before execution.
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#22FF66] px-5 py-2.5 text-sm font-semibold text-[#031107] transition-colors hover:bg-[#4ADE80] disabled:opacity-60"
          >
            <Activity className={`h-4 w-4 ${loading ? 'animate-pulse' : ''}`} />
            {loading ? 'Analyzing Device...' : 'Run AI Auto Diagnostic'}
          </button>
        </div>
      </form>

      {/* Diagnostic Report */}
      {report && (
        <section className="space-y-5">
          <div className="rounded-xl border border-[#22FF66]/20 bg-[#0A120E] p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-[#9AB0A3]">
                  <span className="font-mono uppercase text-[#4ADE80]">
                    {report.overallStatus === 'healthy'
                      ? 'Healthy'
                      : report.overallStatus === 'critical'
                        ? 'Critical Attention'
                        : 'Needs Attention'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{report.manufacturer}</span>
                  <span aria-hidden="true">·</span>
                  <span>{new Date(report.generatedAt).toLocaleTimeString()}</span>
                </div>
                <h3 className="mt-1.5 font-display text-2xl font-semibold text-[#ECFDF5]">
                  {report.deviceSummary}
                </h3>
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#A3BCB0]">
                  {report.executiveSummary}
                </p>
              </div>
              <div className="font-mono text-sm tabular-nums text-[#ECFDF5]">
                {report.findings.length} findings
              </div>
            </div>

            <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-400/20 bg-amber-400/[0.05] p-3 text-xs text-amber-200/90">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>{report.limitationsNote}</span>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/[0.08] bg-[#060B09] p-1">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  categoryFilter === cat
                    ? 'bg-[#22FF66]/15 text-[#4ADE80]'
                    : 'text-[#9AB0A3] hover:text-[#ECFDF5]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Finding rows */}
          <div className="divide-y divide-white/[0.08] rounded-xl border border-white/10 bg-[#0A120E]">
            {findings.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#9AB0A3]">
                No findings in the {categoryFilter} category.
              </div>
            ) : (
              findings.map((finding) => {
                const queued = queuedIds.has(finding.id);
                return (
                  <article key={finding.id} className="p-6">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className={`font-mono font-medium uppercase ${SEVERITY_STYLE[finding.severity]}`}>
                            {finding.severity}
                          </span>
                          <span aria-hidden="true" className="text-[#52695E]">·</span>
                          <span className="text-[#9AB0A3]">{finding.category}</span>
                          <span aria-hidden="true" className="text-[#52695E]">·</span>
                          <RequirementText requirement={finding.requirement} />
                        </div>
                        <h4 className="mt-1.5 font-display text-lg font-semibold text-[#ECFDF5]">
                          {finding.title}
                        </h4>
                        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#D1FAE5]/90">
                          {finding.plainSummary}
                        </p>
                      </div>

                      {finding.suggestedCommand && (
                        <button
                          type="button"
                          onClick={() => {
                            onQueueRepair(finding);
                            setQueuedIds((prev) => new Set(prev).add(finding.id));
                          }}
                          disabled={queued}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#22FF66]/35 px-3.5 py-2 text-xs font-medium text-[#4ADE80] transition-colors hover:bg-[#22FF66]/10 disabled:border-white/10 disabled:text-[#7B9486]"
                        >
                          {queued ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Sent to Repair
                            </>
                          ) : (
                            <>
                              <Plus className="h-3.5 w-3.5" />
                              Send to Repair Engine
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                      <div>
                        <div className="text-xs font-medium text-[#9AB0A3]">Evidence & Fix</div>
                        <p className="mt-1 text-xs leading-relaxed text-[#A3BCB0]">
                          {finding.technicalEvidence}
                        </p>
                        <p className="mt-2 text-xs leading-relaxed text-[#D1FAE5]">
                          Recommended fix: {finding.possibleFix}
                        </p>
                        {finding.suggestedCommand && (
                          <div className="mt-3 rounded-lg border border-white/[0.08] bg-[#040806] px-3 py-2">
                            <code className="block break-all font-mono text-xs text-[#4ADE80]">
                              {finding.suggestedCommand}
                            </code>
                            {finding.validation && (
                              <div className="mt-1 text-[11px] text-[#7B9486]">
                                Validator: {finding.validation.allowed ? 'Allowed' : 'Blocked/Restricted'} — {finding.validation.reason}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div>
                        <div className="text-xs font-medium text-[#9AB0A3]">Step-by-Step Instructions</div>
                        <ol className="mt-1.5 space-y-1.5 text-xs leading-relaxed text-[#D1FAE5]/90">
                          {finding.stepByStep.map((step, i) => (
                            <li key={i} className="flex gap-2">
                              <span className="font-mono text-[#4ADE80] tabular-nums">{i + 1}.</span>
                              <span>{step}</span>
                            </li>
                          ))}
                        </ol>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>
      )}
    </div>
  );
}
