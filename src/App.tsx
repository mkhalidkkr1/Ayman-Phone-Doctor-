/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { AssistantView } from './components/AssistantView';
import { DiagnosticView } from './components/DiagnosticView';
import { KotlinSourceView } from './components/KotlinSourceView';
import { OverviewView } from './components/OverviewView';
import { RecoveryView } from './components/RecoveryView';
import { RepairEngineView } from './components/RepairEngineView';
import { SafetyConfirmModal } from './components/SafetyConfirmModal';
import { Sidebar } from './components/Sidebar';
import { SystemControlView } from './components/SystemControlView';
import { TerminalView } from './components/TerminalView';
import { TopBar } from './components/TopBar';
import { VerificationView } from './components/VerificationView';
import { validateAdbCommand } from './shared/commandValidator';
import type {
  BridgeStatus,
  CommandValidationResult,
  DeviceSnapshot,
  DiagnosticFinding,
  DiagnosticReport,
  ManufacturerId,
  NavigationTab,
  RepairQueueItem,
  TerminalEntry,
} from './shared/types';

interface PendingConfirmation {
  title: string;
  command: string;
  validation: CommandValidationResult;
  queueItemId?: string;
}

const STORAGE_BRAND_KEY = 'ayman_doctor_brand';
const STORAGE_REPORT_KEY = 'ayman_doctor_last_report';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavigationTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [manufacturerId, setManufacturerId] = useState<ManufacturerId>(() => {
    const saved = localStorage.getItem(STORAGE_BRAND_KEY);
    return (saved as ManufacturerId) || 'samsung';
  });

  // Authorization token stays strictly in React memory (never persisted to localStorage)
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus | null>(null);
  const [scanning, setScanning] = useState(false);

  const [latestSnapshot, setLatestSnapshot] = useState<DeviceSnapshot | null>(null);
  const [beforeSnapshot, setBeforeSnapshot] = useState<DeviceSnapshot | null>(null);
  const [afterSnapshot, setAfterSnapshot] = useState<DeviceSnapshot | null>(null);

  const [report, setReport] = useState<DiagnosticReport | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_REPORT_KEY);
      return saved ? (JSON.parse(saved) as DiagnosticReport) : null;
    } catch {
      return null;
    }
  });

  const [repairQueue, setRepairQueue] = useState<RepairQueueItem[]>([]);
  const [terminalEntries, setTerminalEntries] = useState<TerminalEntry[]>([]);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    localStorage.setItem(STORAGE_BRAND_KEY, manufacturerId);
  }, [manufacturerId]);

  useEffect(() => {
    if (report) {
      localStorage.setItem(STORAGE_REPORT_KEY, JSON.stringify(report));
    }
  }, [report]);

  const appendTerminal = useCallback(
    (
      command: string,
      output: string,
      status: TerminalEntry['status'],
      requirement?: TerminalEntry['requirement'],
    ) => {
      setTerminalEntries((prev) => [
        ...prev.slice(-149),
        {
          id: `term_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          timestamp: new Date().toLocaleTimeString(),
          command,
          output,
          status,
          requirement,
        },
      ]);
    },
    [],
  );

  const refreshBridge = useCallback(async () => {
    try {
      const headers: HeadersInit = sessionToken
        ? { Authorization: `Bearer ${sessionToken}` }
        : {};
      const res = await fetch('/api/bridge/status', { headers });
      if (res.ok) {
        const data = (await res.json()) as BridgeStatus;
        setBridgeStatus(data);
      }
    } catch {
      setBridgeStatus({
        adbAvailable: false,
        adbVersion: null,
        hostMessage: 'Unable to reach local server bridge.',
        devices: [],
        authorized: false,
        activeSerial: null,
      });
    }
  }, [sessionToken]);

  useEffect(() => {
    void refreshBridge();
  }, [refreshBridge]);

  const ensureSessionToken = useCallback(async (): Promise<string | null> => {
    if (sessionToken) return sessionToken;
    const res = await fetch('/api/bridge/authorize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: `brand:${manufacturerId}` }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data.token) {
      setSessionToken(data.token);
      return data.token;
    }
    return null;
  }, [manufacturerId, sessionToken]);

  const handlePair = async (endpoint: string, pairCode: string) => {
    try {
      const res = await fetch('/api/bridge/pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint, pairCode }),
      });
      const data = await res.json();
      if (data.token) setSessionToken(data.token);
      if (!res.ok || !data.ok) {
        return { ok: false, message: data.error || data.output || 'Pairing failed.' };
      }
      return { ok: true, message: data.output || 'Device paired successfully.' };
    } catch {
      return { ok: false, message: 'Network error during ADB pairing.' };
    }
  };

  const handleConnect = async (endpoint: string) => {
    try {
      const res = await fetch('/api/bridge/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        return { ok: false, message: data.error || data.output || 'Connection failed.' };
      }
      return { ok: true, message: data.output || 'Connected to Android device.' };
    } catch {
      return { ok: false, message: 'Network error during ADB connect.' };
    }
  };

  const handleDisconnect = async () => {
    await fetch('/api/bridge/disconnect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ serial: bridgeStatus?.activeSerial || '' }),
    });
    await refreshBridge();
  };

  const handleRunLiveScan = async () => {
    setScanning(true);
    try {
      const res = await fetch('/api/bridge/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serial: bridgeStatus?.activeSerial || '' }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.error || 'Live ADB scan unavailable.' };
      }
      setLatestSnapshot(data.snapshot);
      if (!beforeSnapshot) setBeforeSnapshot(data.snapshot);
      return { ok: true, snapshot: data.snapshot as DeviceSnapshot, rawOutput: data.rawOutput as string };
    } catch {
      return { ok: false, error: 'Network error while running live scan.' };
    } finally {
      setScanning(false);
    }
  };

  const executeValidatedCommand = useCallback(
    async (
      command: string,
      confirmed: boolean,
      queueItemId?: string,
      authOverride?: string | null,
    ) => {
      const tokenToUse = authOverride ?? sessionToken;
      const headers: HeadersInit = { 'Content-Type': 'application/json' };
      if (tokenToUse) headers.Authorization = `Bearer ${tokenToUse}`;

      try {
        const res = await fetch('/api/bridge/execute', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            command,
            confirmed,
            serial: bridgeStatus?.activeSerial || '',
          }),
        });
        const data = await res.json();
        const validation: CommandValidationResult = data.validation ?? validateAdbCommand(command);

        if (!res.ok) {
          const status: TerminalEntry['status'] = data.blocked ? 'blocked' : 'error';
          appendTerminal(command, data.error || 'Command rejected.', status, validation.requirement);
          if (queueItemId) {
            setRepairQueue((prev) =>
              prev.map((q) =>
                q.id === queueItemId
                  ? {
                      ...q,
                      status: data.blocked ? 'blocked' : 'failed',
                      output: data.error || 'Execution unavailable.',
                      executedAt: new Date().toISOString(),
                    }
                  : q,
              ),
            );
          }
          return;
        }

        appendTerminal(command, data.output || 'Done.', 'ok', validation.requirement);
        if (queueItemId) {
          setRepairQueue((prev) =>
            prev.map((q) =>
              q.id === queueItemId
                ? {
                    ...q,
                    status: 'executed',
                    output: data.output || 'Done.',
                    executedAt: new Date().toISOString(),
                  }
                : q,
            ),
          );
        }
      } catch {
        appendTerminal(command, 'Network error while contacting ADB bridge.', 'error');
      }
    },
    [appendTerminal, bridgeStatus?.activeSerial, sessionToken],
  );

  const requestCommandExecution = (title: string, command: string, queueItemId?: string) => {
    const validation = validateAdbCommand(command);
    if (!validation.allowed) {
      appendTerminal(command, validation.reason, 'blocked', validation.requirement);
      if (activeTab !== 'repair') setActiveTab('terminal');
      return;
    }
    if (validation.requiresConfirmation) {
      setPendingConfirm({ title, command, validation, queueItemId });
      return;
    }
    void executeValidatedCommand(command, false, queueItemId);
    if (activeTab === 'system') setActiveTab('terminal');
  };

  const handleConfirmExecute = async () => {
    if (!pendingConfirm) return;
    setConfirmBusy(true);
    const token = await ensureSessionToken();
    if (!token) {
      appendTerminal(pendingConfirm.command, 'Could not authorize operator session.', 'error');
      setConfirmBusy(false);
      setPendingConfirm(null);
      return;
    }
    if (latestSnapshot && !beforeSnapshot) {
      setBeforeSnapshot(latestSnapshot);
    }
    await executeValidatedCommand(pendingConfirm.command, true, pendingConfirm.queueItemId, token);
    await refreshBridge();
    setConfirmBusy(false);
    const fromSystem = activeTab === 'system';
    setPendingConfirm(null);
    if (fromSystem) setActiveTab('terminal');
  };

  const handleQueueRepair = (finding: DiagnosticFinding) => {
    if (!finding.suggestedCommand) return;
    const validation = validateAdbCommand(finding.suggestedCommand);
    setRepairQueue((prev) => [
      {
        id: `rq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        findingId: finding.id,
        title: finding.title,
        category: finding.category,
        command: finding.suggestedCommand,
        plainExplanation: finding.plainSummary,
        requirement: finding.requirement,
        validation,
        status: validation.allowed ? 'pending' : 'blocked',
      },
      ...prev,
    ]);
  };

  const handleAddCustomRepair = (title: string, command: string) => {
    const validation = validateAdbCommand(command);
    setRepairQueue((prev) => [
      {
        id: `rq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title,
        category: 'Software',
        command,
        plainExplanation: validation.plainExplanation,
        requirement: validation.requirement,
        validation,
        status: validation.allowed ? 'pending' : 'blocked',
      },
      ...prev,
    ]);
  };

  const handleReportGenerated = (nextReport: DiagnosticReport, snap: DeviceSnapshot | null) => {
    setReport(nextReport);
    if (snap) {
      setLatestSnapshot(snap);
      if (!beforeSnapshot) setBeforeSnapshot(snap);
    }
  };

  const pendingRepairs = repairQueue.filter((i) => i.status === 'pending').length;

  return (
    <div className="flex min-h-screen bg-[#030605] text-[#ECFDF5] holo-grid">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        bridgeStatus={bridgeStatus}
        pendingRepairs={pendingRepairs}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          activeTab={activeTab}
          manufacturerId={manufacturerId}
          onChangeManufacturer={setManufacturerId}
          bridgeStatus={bridgeStatus}
          scanning={scanning}
          onOpenMobile={() => setMobileMenuOpen(true)}
          onPrimaryAction={() => {
            if (bridgeStatus?.activeSerial) {
              void handleRunLiveScan().then(() => setActiveTab('diagnostic'));
            } else {
              setActiveTab('diagnostic');
            }
          }}
        />

        <main className="mx-auto w-full max-w-[1320px] flex-1 p-4 sm:p-6 lg:p-8">
          {activeTab === 'overview' && (
            <OverviewView
              bridgeStatus={bridgeStatus}
              manufacturerId={manufacturerId}
              onChangeManufacturer={setManufacturerId}
              snapshot={latestSnapshot}
              onRefreshBridge={refreshBridge}
              onPair={handlePair}
              onConnect={handleConnect}
              onDisconnect={handleDisconnect}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'diagnostic' && (
            <DiagnosticView
              manufacturerId={manufacturerId}
              bridgeStatus={bridgeStatus}
              report={report}
              onReportGenerated={handleReportGenerated}
              onQueueRepair={handleQueueRepair}
              onRunLiveScan={handleRunLiveScan}
            />
          )}

          {activeTab === 'repair' && (
            <RepairEngineView
              queue={repairQueue}
              onAddCustom={handleAddCustomRepair}
              onRemoveItem={(id) => setRepairQueue((prev) => prev.filter((q) => q.id !== id))}
              onExecuteItem={(item) => requestCommandExecution(item.title, item.command, item.id)}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'system' && (
            <SystemControlView
              manufacturerId={manufacturerId}
              bridgeStatus={bridgeStatus}
              onRequestCommand={(title, cmd) => requestCommandExecution(title, cmd)}
            />
          )}

          {activeTab === 'recovery' && (
            <RecoveryView
              manufacturerId={manufacturerId}
              onChangeManufacturer={setManufacturerId}
            />
          )}

          {activeTab === 'terminal' && (
            <TerminalView
              entries={terminalEntries}
              bridgeStatus={bridgeStatus}
              onExecuteCommand={(cmd) => requestCommandExecution('Terminal Command', cmd)}
              onClear={() => setTerminalEntries([])}
            />
          )}

          {activeTab === 'verification' && (
            <VerificationView
              manufacturerId={manufacturerId}
              bridgeStatus={bridgeStatus}
              beforeSnapshot={beforeSnapshot}
              afterSnapshot={afterSnapshot}
              onSetBefore={setBeforeSnapshot}
              onSetAfter={setAfterSnapshot}
              onRunLiveScan={handleRunLiveScan}
            />
          )}

          {activeTab === 'assistant' && (
            <AssistantView manufacturerId={manufacturerId} report={report} />
          )}

          {activeTab === 'kotlin' && <KotlinSourceView />}
        </main>
      </div>

      <SafetyConfirmModal
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title || 'Authorize ADB Command'}
        validation={pendingConfirm?.validation ?? null}
        isAuthorized={Boolean(sessionToken)}
        busy={confirmBusy}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => void handleConfirmExecute()}
      />
    </div>
  );
}
