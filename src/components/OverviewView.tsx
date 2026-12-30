import { useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Cpu,
  HardDrive,
  LifeBuoy,
  Link2,
  ShieldAlert,
  Terminal,
  Wifi,
} from 'lucide-react';
import { MANUFACTURER_PROFILES, getManufacturerProfile } from '../shared/deviceKnowledge';
import type {
  BridgeStatus,
  DeviceSnapshot,
  ManufacturerId,
  NavigationTab,
} from '../shared/types';

interface OverviewViewProps {
  bridgeStatus: BridgeStatus | null;
  manufacturerId: ManufacturerId;
  onChangeManufacturer: (id: ManufacturerId) => void;
  snapshot: DeviceSnapshot | null;
  onRefreshBridge: () => Promise<void>;
  onPair: (endpoint: string, pairCode: string) => Promise<{ ok: boolean; message: string }>;
  onConnect: (endpoint: string) => Promise<{ ok: boolean; message: string }>;
  onDisconnect: () => Promise<void>;
  onNavigate: (tab: NavigationTab) => void;
}

export function OverviewView({
  bridgeStatus,
  manufacturerId,
  onChangeManufacturer,
  snapshot,
  onRefreshBridge,
  onPair,
  onConnect,
  onDisconnect,
  onNavigate,
}: OverviewViewProps) {
  const [pairEndpoint, setPairEndpoint] = useState('');
  const [pairCode, setPairCode] = useState('');
  const [connectEndpoint, setConnectEndpoint] = useState('');
  const [connectionMode, setConnectionMode] = useState<'pair' | 'connect'>('pair');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const profile = getManufacturerProfile(manufacturerId);
  const connectedDevice = bridgeStatus?.devices.find((d) => d.state === 'device') ?? null;

  const handlePairSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    const res = await onPair(pairEndpoint, pairCode);
    setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message });
    setBusy(false);
    if (res.ok) {
      setPairCode('');
      await onRefreshBridge();
    }
  };

  const handleConnectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    const res = await onConnect(connectEndpoint);
    setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message });
    setBusy(false);
    if (res.ok) await onRefreshBridge();
  };

  return (
    <div className="space-y-8">
      {/* Hero holographic split */}
      <section className="grid items-stretch gap-6 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-xl border border-[#22FF66]/15 bg-[#0A120E] p-6 sm:p-8 lg:col-span-6">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#9AB0A3]">
              <span className="font-mono text-[#4ADE80]">
                {connectedDevice
                  ? `Connected · ${connectedDevice.model || connectedDevice.serial}`
                  : bridgeStatus?.adbAvailable
                    ? 'ADB Host Ready'
                    : 'Local AI & Log Analysis Mode'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{profile.name} ({profile.uiSkin})</span>
            </div>

            <h2 className="mt-4 font-display text-3xl font-bold leading-tight text-[#ECFDF5] sm:text-4xl">
              Remote Android diagnostics built around safety first
            </h2>

            <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#A3BCB0]">
              Connect over Wi-Fi hotspot, local Wi-Fi, or Android Wireless Debugging with explicit pairing — or paste real <code className="font-mono text-xs text-[#4ADE80]">getprop</code>, <code className="font-mono text-xs text-[#4ADE80]">dumpsys</code>, and <code className="font-mono text-xs text-[#4ADE80]">logcat</code> output for immediate Gemini AI diagnostics and verified repair plans.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('diagnostic')}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#22FF66] px-5 py-2.5 text-sm font-semibold text-[#031107] transition-colors hover:bg-[#4ADE80]"
            >
              <Activity className="h-4 w-4" />
              Open AI Diagnostic
            </button>
            <button
              type="button"
              onClick={() => onNavigate('recovery')}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-white/15 px-4 py-2.5 text-sm font-medium text-[#ECFDF5] transition-colors hover:border-[#22FF66]/40 hover:bg-white/[0.03]"
            >
              <LifeBuoy className="h-4 w-4 text-[#4ADE80]" />
              Recovery Guide
            </button>
          </div>
        </div>

        {/* Holographic render viewport */}
        <div className="relative min-h-[260px] overflow-hidden rounded-xl border border-[#22FF66]/20 bg-[#030605] lg:col-span-6">
          <img
            src="/src/assets/images/hero_holo_android_1798416938793.jpg"
            alt="Holographic neon-green wireframe rendering of an Android smartphone with internal battery, processor, and diagnostic scan grid"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#030605] via-transparent to-[#030605]/25" />
          <div
            aria-hidden="true"
            className="holo-scan-line pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-transparent via-[#22FF66]/20 to-transparent"
          />
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-4 px-5 py-4 text-xs">
            <span className="font-mono text-[#A7F3D0]">
              {snapshot ? snapshot.rawSummary : `Target profile: ${profile.name} · ${profile.uiSkin}`}
            </span>
            <span className="shrink-0 font-mono text-[#4ADE80]">
              {bridgeStatus?.authorized ? 'Session Authorized' : 'Read-Only Safe'}
            </span>
          </div>
        </div>
      </section>

      {/* Live Snapshot Summary (only shown when real data has been scanned or pasted) */}
      {snapshot && (
        <section className="rounded-xl border border-white/10 bg-[#0A120E] p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-lg font-semibold text-[#ECFDF5]">
              Latest Device Snapshot
            </h3>
            <div className="flex items-center gap-2 font-mono text-xs text-[#9AB0A3]">
              <span>{snapshot.source === 'live-adb' ? 'Live ADB' : 'Imported Output'}</span>
              <span aria-hidden="true">·</span>
              <span>{new Date(snapshot.capturedAt).toLocaleTimeString()}</span>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-6 border-t border-white/[0.06] pt-5 md:grid-cols-4">
            <div>
              <div className="text-xs text-[#9AB0A3]">Device Model</div>
              <div className="mt-1 font-mono text-base font-semibold text-[#ECFDF5] tabular-nums">
                {snapshot.model}
              </div>
              <div className="mt-0.5 text-xs text-[#7B9486]">Android {snapshot.androidVersion}</div>
            </div>
            <div>
              <div className="text-xs text-[#9AB0A3]">Battery</div>
              <div className="mt-1 font-mono text-base font-semibold text-[#ECFDF5] tabular-nums">
                {snapshot.batteryLevel !== null ? `${snapshot.batteryLevel}%` : '—'}
                {snapshot.batteryTempC !== null ? ` · ${snapshot.batteryTempC}°C` : ''}
              </div>
              <div className="mt-0.5 text-xs text-[#7B9486]">{snapshot.batteryHealth}</div>
            </div>
            <div>
              <div className="text-xs text-[#9AB0A3]">Memory & Storage</div>
              <div className="mt-1 font-mono text-base font-semibold text-[#ECFDF5] tabular-nums">
                {snapshot.ramAvailableMb !== null ? `${snapshot.ramAvailableMb} MB free` : '—'}
              </div>
              <div className="mt-0.5 text-xs text-[#7B9486]">
                {snapshot.storageFreeGb !== null ? `${snapshot.storageFreeGb} GB storage free` : 'Storage not included'}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#9AB0A3]">Crashes & ANRs</div>
              <div className="mt-1 font-mono text-base font-semibold text-[#ECFDF5] tabular-nums">
                {snapshot.crashCount} crashes · {snapshot.anrCount} ANRs
              </div>
              <div className="mt-0.5 text-xs text-[#7B9486]">Parsed from captured logs</div>
            </div>
          </div>
        </section>
      )}

      {/* Wireless Debugging Pairing & Bridge Status */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-white/10 bg-[#0A120E] p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-xl font-semibold text-[#ECFDF5]">
                Wireless Debugging Pairing
              </h3>
              <p className="mt-1 text-xs text-[#9AB0A3]">
                Explicit authorization over Wi-Fi hotspot, local Wi-Fi, or USB.
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#050907] p-1">
              <button
                type="button"
                onClick={() => setConnectionMode('pair')}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  connectionMode === 'pair'
                    ? 'bg-[#22FF66]/15 text-[#4ADE80]'
                    : 'text-[#9AB0A3] hover:text-[#ECFDF5]'
                }`}
              >
                Pair New
              </button>
              <button
                type="button"
                onClick={() => setConnectionMode('connect')}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  connectionMode === 'connect'
                    ? 'bg-[#22FF66]/15 text-[#4ADE80]'
                    : 'text-[#9AB0A3] hover:text-[#ECFDF5]'
                }`}
              >
                Connect Paired
              </button>
            </div>
          </div>

          {!bridgeStatus?.adbAvailable && (
            <div className="mt-5 flex items-start gap-3 rounded-lg border border-amber-400/25 bg-amber-400/[0.06] p-3.5 text-xs leading-relaxed text-amber-100">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                <div className="font-semibold text-amber-300">Host ADB binary not detected on this server</div>
                <p className="mt-1 text-amber-100/80">
                  Wireless Debugging commands require <code className="font-mono">adb</code> (Android Platform-Tools) on the machine running the Express server on the same Wi-Fi network as the phone. You can still run full AI diagnostics on pasted logs, validate ADB commands, inspect manufacturer recovery guides, and export the native Kotlin/Jetpack Compose source suite right here.
                </p>
              </div>
            </div>
          )}

          {connectionMode === 'pair' ? (
            <form onSubmit={handlePairSubmit} className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="block text-xs">
                <span className="text-[#9AB0A3]">Pairing IP & Port</span>
                <input
                  type="text"
                  value={pairEndpoint}
                  onChange={(e) => setPairEndpoint(e.target.value)}
                  placeholder="192.168.1.42:37123"
                  className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#040806] px-3 py-2.5 font-mono text-sm text-[#ECFDF5] placeholder-[#52695E] focus:border-[#22FF66] focus:outline-none"
                />
              </label>
              <label className="block text-xs">
                <span className="text-[#9AB0A3]">6-Digit Pairing Code</span>
                <input
                  type="text"
                  value={pairCode}
                  onChange={(e) => setPairCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="482910"
                  maxLength={6}
                  className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#040806] px-3 py-2.5 font-mono text-sm text-[#ECFDF5] placeholder-[#52695E] focus:border-[#22FF66] focus:outline-none tabular-nums"
                />
              </label>
              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-[#7B9486]">
                  Path on {profile.name}: {profile.wirelessDebugPath}
                </span>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#22FF66] px-4 py-2 text-xs font-semibold text-[#031107] transition-colors hover:bg-[#4ADE80] disabled:opacity-50"
                >
                  <Wifi className="h-3.5 w-3.5" />
                  {busy ? 'Pairing...' : 'Pair Device'}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleConnectSubmit} className="mt-5 space-y-4">
              <label className="block text-xs">
                <span className="text-[#9AB0A3]">Wireless Debugging IP & Connect Port</span>
                <input
                  type="text"
                  value={connectEndpoint}
                  onChange={(e) => setConnectEndpoint(e.target.value)}
                  placeholder="192.168.1.42:41289"
                  className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#040806] px-3 py-2.5 font-mono text-sm text-[#ECFDF5] placeholder-[#52695E] focus:border-[#22FF66] focus:outline-none"
                />
              </label>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {connectedDevice && (
                    <button
                      type="button"
                      onClick={onDisconnect}
                      className="rounded-lg border border-rose-400/30 px-3 py-2 text-xs font-medium text-rose-300 transition-colors hover:bg-rose-400/10"
                    >
                      Disconnect
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#22FF66] px-4 py-2 text-xs font-semibold text-[#031107] transition-colors hover:bg-[#4ADE80] disabled:opacity-50"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  {busy ? 'Connecting...' : 'Connect Device'}
                </button>
              </div>
            </form>
          )}

          {feedback && (
            <div
              className={`mt-4 flex items-start gap-2.5 rounded-lg border p-3 text-xs ${
                feedback.kind === 'ok'
                  ? 'border-[#22FF66]/30 bg-[#22FF66]/10 text-[#A7F3D0]'
                  : 'border-rose-400/30 bg-rose-400/10 text-rose-200'
              }`}
            >
              {feedback.kind === 'ok' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#22FF66]" />
              ) : (
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}
        </div>

        {/* Quick module launcher */}
        <div className="rounded-xl border border-white/10 bg-[#0A120E] p-6 lg:col-span-5">
          <h3 className="font-display text-xl font-semibold text-[#ECFDF5]">
            Core Capabilities
          </h3>
          <p className="mt-1 text-xs text-[#9AB0A3]">
            Every module enforces explicit capability transparency.
          </p>
          <div className="mt-5 divide-y divide-white/[0.06]">
            {[
              {
                tab: 'repair' as NavigationTab,
                title: 'Intelligent Repair Engine',
                desc: 'Validates every AI command and blocks destructive ops.',
                icon: Cpu,
              },
              {
                tab: 'terminal' as NavigationTab,
                title: 'Validated ADB Terminal',
                desc: 'Live policy linter with explicit authorization gates.',
                icon: Terminal,
              },
              {
                tab: 'verification' as NavigationTab,
                title: 'Before / After Verification',
                desc: 'Compares real diagnostic snapshots after every fix.',
                icon: HardDrive,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.tab}
                  type="button"
                  onClick={() => onNavigate(item.tab)}
                  className="group flex w-full items-center justify-between gap-4 py-3.5 text-left transition-colors hover:text-[#4ADE80]"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#4ADE80]" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#ECFDF5] group-hover:text-[#4ADE80]">
                        {item.title}
                      </div>
                      <div className="mt-0.5 text-xs text-[#7B9486]">{item.desc}</div>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[#6D8578] transition-transform group-hover:translate-x-0.5 group-hover:text-[#22FF66]" />
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Supported Manufacturers */}
      <section className="rounded-xl border border-white/10 bg-[#0A120E] p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-lg font-semibold text-[#ECFDF5]">
            Supported Android Manufacturers
          </h3>
          <span className="text-xs text-[#9AB0A3]">
            Select a brand to load verified recovery keys and OEM tools
          </span>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
          {MANUFACTURER_PROFILES.map((m) => {
            const active = m.id === manufacturerId;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangeManufacturer(m.id)}
                className={`rounded-lg border px-2 py-2.5 text-center text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#22FF66]/60 bg-[#22FF66]/12 text-[#4ADE80]'
                    : 'border-white/[0.08] bg-[#060B09] text-[#A3BCB0] hover:border-[#22FF66]/30 hover:text-[#ECFDF5]'
                }`}
              >
                {m.name}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
