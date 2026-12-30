import { useState } from 'react';
import {
  Activity,
  AppWindow,
  Cpu,
  HardDrive,
  Network,
  Power,
  RotateCcw,
  ScrollText,
  ShieldAlert,
  Sparkles,
  Wifi,
} from 'lucide-react';
import type { BridgeStatus, ManufacturerId } from '../shared/types';
import { RequirementText } from './RequirementLabel';

interface SystemControlViewProps {
  manufacturerId: ManufacturerId;
  bridgeStatus: BridgeStatus | null;
  onRequestCommand: (title: string, command: string) => void;
}

export function SystemControlView({
  manufacturerId,
  bridgeStatus,
  onRequestCommand,
}: SystemControlViewProps) {
  const [packageName, setPackageName] = useState('');
  const [pingHost, setPingHost] = useState('8.8.8.8');
  const [logInput, setLogInput] = useState('');
  const [logAnalysis, setLogAnalysis] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);

  const validPkg = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/.test(packageName.trim());
  const validHost = /^[a-zA-Z0-9][a-zA-Z0-9.-]{0,252}$/.test(pingHost.trim());

  const handleAnalyzeLogs = async () => {
    if (!logInput.trim()) {
      setLogError('Paste logcat text first (or capture logs from the terminal).');
      return;
    }
    setAnalyzing(true);
    setLogError(null);
    setLogAnalysis(null);
    try {
      const res = await fetch('/api/ai/log-analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ logs: logInput, manufacturerId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLogError(data.error || 'Log analysis failed.');
      } else {
        setLogAnalysis(data.analysis);
      }
    } catch {
      setLogError('Network error while contacting AI log analyzer.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6">
      {!bridgeStatus?.adbAvailable && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-400/25 bg-amber-400/[0.05] p-4 text-xs text-amber-100">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <div>
            Live remote controls require <code className="font-mono">adb</code> installed locally on the server host with a paired phone. Every button still validates the exact command policy and lets you preview/authorize safely.
          </div>
        </div>
      )}

      {/* Power & Reboot Operations */}
      <section className="rounded-xl border border-white/10 bg-[#0A120E] p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#ECFDF5]">
              Power & Boot Control
            </h2>
            <p className="mt-1 text-xs text-[#9AB0A3]">
              Every power command requires explicit authorization confirmation before executing.
            </p>
          </div>
          <RequirementText requirement="WIRELESS_ADB" />
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {[
            {
              title: 'Device Reboot',
              desc: 'Safe normal restart of Android OS.',
              command: 'adb reboot',
              req: 'WIRELESS_ADB' as const,
              icon: RotateCcw,
            },
            {
              title: 'Recovery Reboot',
              desc: 'Enters Recovery Mode. Wireless ADB disconnects once Recovery opens.',
              command: 'adb reboot recovery',
              req: 'USB_ONLY' as const,
              icon: Power,
            },
            {
              title: 'Bootloader Reboot',
              desc: 'Enters Fastboot/Download mode. Flashing requires USB and OEM tool.',
              command: 'adb reboot bootloader',
              req: 'OEM_TOOL' as const,
              icon: Cpu,
            },
          ].map((op) => {
            const Icon = op.icon;
            return (
              <div
                key={op.command}
                className="flex flex-col justify-between rounded-lg border border-white/[0.08] bg-[#060B09] p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Icon className="h-4 w-4 text-[#4ADE80]" />
                    <RequirementText requirement={op.req} />
                  </div>
                  <h3 className="mt-3 font-display text-base font-semibold text-[#ECFDF5]">
                    {op.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#9AB0A3]">{op.desc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onRequestCommand(op.title, op.command)}
                  className="mt-4 w-full rounded-lg border border-[#22FF66]/35 px-3 py-2 text-xs font-medium text-[#4ADE80] transition-colors hover:bg-[#22FF66]/10"
                >
                  Request {op.title}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Package, Cache & Optimization */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-[#0A120E] p-6">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-display text-lg font-semibold text-[#ECFDF5]">
              <AppWindow className="h-4 w-4 text-[#4ADE80]" />
              Package & Cache Manager
            </h3>
            <RequirementText requirement="WIRELESS_ADB" />
          </div>
          <p className="mt-1 text-xs text-[#9AB0A3]">
            Inspect installed apps, stop frozen processes, reset specific app data, or request cache trimming where Android permits.
          </p>

          <label className="mt-4 block text-xs">
            <span className="text-[#9AB0A3]">Target Package Name</span>
            <input
              type="text"
              value={packageName}
              onChange={(e) => setPackageName(e.target.value)}
              placeholder="com.example.problemapp"
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#040806] px-3 py-2 font-mono text-sm text-[#ECFDF5] placeholder-[#52695E] focus:border-[#22FF66] focus:outline-none"
            />
          </label>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onRequestCommand('List Third-Party Apps', 'adb shell pm list packages -3')}
              className="rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-[#ECFDF5] hover:border-[#22FF66]/40"
            >
              List User Apps
            </button>
            <button
              type="button"
              onClick={() => onRequestCommand('Trim Disposable Cache', 'adb shell pm trim-caches 1G')}
              className="rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-[#ECFDF5] hover:border-[#22FF66]/40"
            >
              Trim App Cache
            </button>
            <button
              type="button"
              disabled={!validPkg}
              onClick={() => onRequestCommand(`Force Stop ${packageName}`, `adb shell am force-stop ${packageName.trim()}`)}
              className="rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-[#ECFDF5] hover:border-[#22FF66]/40 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Force Stop App
            </button>
            <button
              type="button"
              disabled={!validPkg}
              onClick={() => onRequestCommand(`Clear Data ${packageName}`, `adb shell pm clear ${packageName.trim()}`)}
              className="rounded-lg border border-amber-400/30 px-3 py-2 text-xs font-medium text-amber-300 hover:bg-amber-400/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Clear App Data
            </button>
            <button
              type="button"
              disabled={!validPkg}
              onClick={() => onRequestCommand(`Inspect ${packageName}`, `adb shell dumpsys package ${packageName.trim()}`)}
              className="rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-[#ECFDF5] hover:border-[#22FF66]/40 disabled:cursor-not-allowed disabled:opacity-40"
            >
              App Diagnostics
            </button>
            <button
              type="button"
              onClick={() => onRequestCommand('Optimize ART Bytecode', 'adb shell cmd package bg-dexopt-job')}
              className="rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-[#ECFDF5] hover:border-[#22FF66]/40"
            >
              Run Dex Optimize
            </button>
          </div>
        </div>

        {/* Network & Hardware Checks */}
        <div className="rounded-xl border border-white/10 bg-[#0A120E] p-6">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-display text-lg font-semibold text-[#ECFDF5]">
              <Network className="h-4 w-4 text-[#4ADE80]" />
              Network & Subsystem Checks
            </h3>
            <RequirementText requirement="WIRELESS_ADB" />
          </div>
          <p className="mt-1 text-xs text-[#9AB0A3]">
            Read-only subsystem telemetry and bounded network connectivity tests.
          </p>

          <label className="mt-4 block text-xs">
            <span className="text-[#9AB0A3]">Ping Destination Host (4 packets max)</span>
            <input
              type="text"
              value={pingHost}
              onChange={(e) => setPingHost(e.target.value)}
              placeholder="8.8.8.8"
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#040806] px-3 py-2 font-mono text-sm text-[#ECFDF5] placeholder-[#52695E] focus:border-[#22FF66] focus:outline-none"
            />
          </label>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={!validHost}
              onClick={() => onRequestCommand(`Ping ${pingHost}`, `adb shell ping -c 4 ${pingHost.trim()}`)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-[#ECFDF5] hover:border-[#22FF66]/40 disabled:opacity-40"
            >
              <Wifi className="h-3.5 w-3.5 text-[#4ADE80]" />
              Run Ping Test
            </button>
            <button
              type="button"
              onClick={() => onRequestCommand('Wi-Fi Status', 'adb shell dumpsys wifi')}
              className="rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-[#ECFDF5] hover:border-[#22FF66]/40"
            >
              Wi-Fi Diagnostics
            </button>
            <button
              type="button"
              onClick={() => onRequestCommand('Battery Status', 'adb shell dumpsys battery')}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-[#ECFDF5] hover:border-[#22FF66]/40"
            >
              <Activity className="h-3.5 w-3.5 text-[#4ADE80]" />
              Battery Telemetry
            </button>
            <button
              type="button"
              onClick={() => onRequestCommand('Storage Space', 'adb shell df -h /data')}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-[#ECFDF5] hover:border-[#22FF66]/40"
            >
              <HardDrive className="h-3.5 w-3.5 text-[#4ADE80]" />
              Storage Check
            </button>
            <button
              type="button"
              onClick={() => onRequestCommand('Thermal Status', 'adb shell dumpsys thermalservice')}
              className="rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-[#ECFDF5] hover:border-[#22FF66]/40"
            >
              Thermal Service
            </button>
            <button
              type="button"
              onClick={() => onRequestCommand('Recent Error Logs', 'adb logcat -d -t 100 *:E')}
              className="rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-[#ECFDF5] hover:border-[#22FF66]/40"
            >
              Capture Error Logs
            </button>
          </div>
        </div>
      </section>

      {/* AI Log Analysis */}
      <section className="rounded-xl border border-white/10 bg-[#0A120E] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-display text-lg font-semibold text-[#ECFDF5]">
              <ScrollText className="h-4 w-4 text-[#4ADE80]" />
              System Log Analysis (Logcat)
            </h3>
            <p className="mt-1 text-xs text-[#9AB0A3]">
              Paste real Android <code className="font-mono text-[#4ADE80]">logcat</code> errors to identify crashing packages, ANR freezes, and OS faults.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAnalyzeLogs}
            disabled={analyzing}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#22FF66] px-4 py-2 text-xs font-semibold text-[#031107] transition-colors hover:bg-[#4ADE80] disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {analyzing ? 'Analyzing...' : 'Analyze Logcat'}
          </button>
        </div>

        <textarea
          value={logInput}
          onChange={(e) => setLogInput(e.target.value)}
          rows={6}
          placeholder="Paste output from: adb logcat -d -t 150 -v brief *:E"
          className="mt-4 w-full rounded-lg border border-white/12 bg-[#040806] p-3.5 font-mono text-xs leading-relaxed text-[#A7F3D0] placeholder-[#52695E] focus:border-[#22FF66] focus:outline-none"
        />

        {logError && (
          <div className="mt-3 text-xs text-rose-300">{logError}</div>
        )}

        {logAnalysis && (
          <div className="mt-4 rounded-lg border border-[#22FF66]/20 bg-[#040806] p-4">
            <div className="text-xs font-medium text-[#4ADE80]">AI Log Findings</div>
            <div className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#D1FAE5]/90">
              {logAnalysis}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
