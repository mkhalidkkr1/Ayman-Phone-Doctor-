import type { CapabilityRequirement, RiskLevel } from '../shared/types';

export const REQUIREMENT_LABELS: Record<CapabilityRequirement, { label: string; colorClass: string }> = {
  WIRELESS_ADB: { label: 'Wireless ADB', colorClass: 'text-[#4ADE80]' },
  USB_ONLY: { label: 'USB Only', colorClass: 'text-amber-400' },
  ROOT_REQUIRED: { label: 'Root Required', colorClass: 'text-orange-400' },
  OEM_TOOL: { label: 'OEM Tool', colorClass: 'text-amber-300' },
  MANUAL_STEP: { label: 'Manual Step', colorClass: 'text-[#9AB0A3]' },
  BLOCKED: { label: 'Blocked', colorClass: 'text-rose-400' },
};

export const RISK_LABELS: Record<RiskLevel, { label: string; colorClass: string }> = {
  safe: { label: 'Safe Read-Only', colorClass: 'text-[#4ADE80]' },
  confirm: { label: 'Confirm Required', colorClass: 'text-amber-400' },
  restricted: { label: 'Restricted', colorClass: 'text-orange-400' },
  blocked: { label: 'Blocked by Policy', colorClass: 'text-rose-400' },
};

export function RequirementText({ requirement }: { requirement: CapabilityRequirement }) {
  const info = REQUIREMENT_LABELS[requirement] ?? REQUIREMENT_LABELS.MANUAL_STEP;
  return (
    <span className={`font-mono text-xs font-medium tracking-wide ${info.colorClass}`}>
      {info.label}
    </span>
  );
}

export function RiskText({ risk }: { risk: RiskLevel }) {
  const info = RISK_LABELS[risk] ?? RISK_LABELS.safe;
  return (
    <span className={`font-mono text-xs font-medium ${info.colorClass}`}>
      {info.label}
    </span>
  );
}
