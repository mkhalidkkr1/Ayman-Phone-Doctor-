import { Menu, RefreshCw } from 'lucide-react';
import { MANUFACTURER_PROFILES } from '../shared/deviceKnowledge';
import type { BridgeStatus, ManufacturerId, NavigationTab } from '../shared/types';

interface TopBarProps {
  activeTab: NavigationTab;
  manufacturerId: ManufacturerId;
  onChangeManufacturer: (id: ManufacturerId) => void;
  bridgeStatus: BridgeStatus | null;
  scanning: boolean;
  onPrimaryAction: () => void;
  onOpenMobile: () => void;
}

const TAB_TITLES: Record<NavigationTab, string> = {
  overview: 'Overview',
  diagnostic: 'AI Auto Diagnostic',
  repair: 'Intelligent Repair Engine',
  system: 'System & Remote Control',
  recovery: 'System Recovery Assistant',
  terminal: 'Validated ADB Terminal',
  verification: 'Repair Verification',
  assistant: 'AI Repair Assistant',
  kotlin: 'Native Android Kotlin Source',
};

export function TopBar({
  activeTab,
  manufacturerId,
  onChangeManufacturer,
  bridgeStatus,
  scanning,
  onPrimaryAction,
  onOpenMobile,
}: TopBarProps) {
  const hasDevice = Boolean(bridgeStatus?.activeSerial);

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-white/[0.06] bg-[#060B09]/95 px-4 sm:px-6 backdrop-blur-sm">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobile}
          aria-label="Open navigation menu"
          className="rounded-lg p-2 text-[#9AB0A3] hover:bg-white/5 hover:text-[#ECFDF5] lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="truncate font-display text-lg font-semibold tracking-wide text-[#ECFDF5] sm:text-xl">
          {TAB_TITLES[activeTab]}
        </h1>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <label className="hidden items-center gap-2 text-xs text-[#9AB0A3] sm:flex">
          <span className="whitespace-nowrap">Device Brand</span>
          <select
            value={manufacturerId}
            onChange={(e) => onChangeManufacturer(e.target.value as ManufacturerId)}
            aria-label="Select Android manufacturer"
            className="rounded-lg border border-white/12 bg-[#0B120F] px-2.5 py-1.5 text-xs font-medium text-[#ECFDF5] focus:border-[#22FF66] focus:outline-none"
          >
            {MANUFACTURER_PROFILES.map((m) => (
              <option key={m.id} value={m.id} className="bg-[#0B120F] text-[#ECFDF5]">
                {m.name}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={onPrimaryAction}
          disabled={scanning}
          className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#22FF66] px-4 py-2 text-xs font-semibold text-[#031107] transition-colors hover:bg-[#4ADE80] disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
          {hasDevice ? 'Run Live Scan' : 'Start Diagnostic'}
        </button>
      </div>
    </header>
  );
}
