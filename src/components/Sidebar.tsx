import {
  Activity,
  Bot,
  Code2,
  Cpu,
  GitCompare,
  LayoutDashboard,
  LifeBuoy,
  ShieldCheck,
  Terminal,
  Wrench,
  X,
} from 'lucide-react';
import type { BridgeStatus, NavigationTab } from '../shared/types';

interface SidebarProps {
  activeTab: NavigationTab;
  onSelectTab: (tab: NavigationTab) => void;
  bridgeStatus: BridgeStatus | null;
  pendingRepairs: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{ id: NavigationTab; label: string; icon: typeof Activity }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'diagnostic', label: 'AI Diagnostic', icon: Activity },
  { id: 'repair', label: 'Repair Engine', icon: Wrench },
  { id: 'system', label: 'System & Control', icon: Cpu },
  { id: 'recovery', label: 'Recovery Guide', icon: LifeBuoy },
  { id: 'terminal', label: 'ADB Terminal', icon: Terminal },
  { id: 'verification', label: 'Verification', icon: GitCompare },
  { id: 'assistant', label: 'AI Assistant', icon: Bot },
  { id: 'kotlin', label: 'Kotlin Source', icon: Code2 },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  bridgeStatus,
  pendingRepairs,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const connected = (bridgeStatus?.devices.filter((d) => d.state === 'device').length ?? 0) > 0;

  const content = (
    <div className="flex h-full flex-col bg-[#060B09] border-r border-[#22FF66]/12">
      {/* Brand */}
      <div className="flex h-16 items-center justify-between border-b border-white/[0.06] px-5">
        <button
          type="button"
          onClick={() => {
            onSelectTab('overview');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <path
              d="M14 2L24 6V13.5C24 19.6 19.7 24.6 14 26C8.3 24.6 4 19.6 4 13.5V6L14 2Z"
              stroke="#22FF66"
              strokeWidth="1.6"
              fill="rgba(34,255,102,0.08)"
            />
            <path
              d="M14 8.5V19.5M8.5 14H19.5"
              stroke="#22FF66"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
          <span className="font-display text-base font-semibold tracking-wide text-[#ECFDF5]">
            Ayman Phone Doctor
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-md p-1 text-[#9AB0A3] hover:bg-white/5 hover:text-[#ECFDF5] lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Primary modules">
        <div className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  onCloseMobile();
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#22FF66]/12 text-[#4ADE80]'
                    : 'text-[#9AB0A3] hover:bg-white/[0.04] hover:text-[#ECFDF5]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#22FF66]' : 'text-[#6D8578]'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'repair' && pendingRepairs > 0 && (
                  <span className="font-mono text-xs tabular-nums text-[#22FF66]">
                    {pendingRepairs}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Honest runtime bridge footer */}
      <div className="border-t border-white/[0.06] px-5 py-4 text-xs">
        <div className="flex items-center gap-2 text-[#ECFDF5]">
          <ShieldCheck className={`h-4 w-4 shrink-0 ${connected ? 'text-[#22FF66]' : 'text-[#6D8578]'}`} />
          <span className="font-medium truncate">
            {connected
              ? 'Device Connected'
              : bridgeStatus?.adbAvailable
                ? 'ADB Bridge Ready'
                : 'Log & AI Mode'}
          </span>
        </div>
        <div className="mt-1 font-mono text-[11px] text-[#7B9486] tabular-nums">
          {connected
            ? bridgeStatus?.activeSerial
            : bridgeStatus?.adbAvailable
              ? 'No phone paired yet'
              : 'Host adb unavailable'}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-[248px] shrink-0 lg:block">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-black/70" onClick={onCloseMobile} />
          <aside className="relative z-10 w-[260px] max-w-[85vw]">{content}</aside>
        </div>
      )}
    </>
  );
}
