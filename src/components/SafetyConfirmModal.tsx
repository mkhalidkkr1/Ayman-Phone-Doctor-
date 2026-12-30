import { useState, useEffect } from 'react';
import { ShieldAlert, X, Lock, CheckSquare, Square } from 'lucide-react';
import type { CommandValidationResult } from '../shared/types';
import { RequirementText, RiskText } from './RequirementLabel';

interface SafetyConfirmModalProps {
  open: boolean;
  title: string;
  validation: CommandValidationResult | null;
  isAuthorized: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function SafetyConfirmModal({
  open,
  title,
  validation,
  isAuthorized,
  busy = false,
  onCancel,
  onConfirm,
}: SafetyConfirmModalProps) {
  const [acknowledged, setAcknowledged] = useState(false);

  useEffect(() => {
    if (open) setAcknowledged(false);
  }, [open, validation?.raw]);

  if (!open || !validation) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="safety-confirm-title"
    >
      <div className="w-full max-w-xl rounded-xl border border-[#22FF66]/25 bg-[#09110E] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-amber-400/30 bg-amber-400/10 text-amber-300">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h2 id="safety-confirm-title" className="font-display text-xl font-semibold text-[#ECFDF5]">
                {title}
              </h2>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-[#9AB0A3]">
                <RiskText risk={validation.riskLevel} />
                <span aria-hidden="true">·</span>
                <RequirementText requirement={validation.requirement} />
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="rounded-lg p-1.5 text-[#9AB0A3] transition-colors hover:bg-white/5 hover:text-[#ECFDF5]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-5 text-sm leading-relaxed text-[#D1FAE5]/90">
          {validation.plainExplanation}
        </p>

        <div className="mt-4 rounded-lg border border-white/10 bg-[#040806] p-3.5">
          <div className="text-xs font-medium text-[#9AB0A3]">Validated ADB Command</div>
          <code className="mt-1.5 block break-all font-mono text-sm text-[#4ADE80]">
            adb {validation.argv.join(' ')}
          </code>
          <div className="mt-2 text-xs text-[#9AB0A3]">{validation.reason}</div>
        </div>

        {!isAuthorized && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-[#22FF66]/20 bg-[#22FF66]/5 p-3 text-xs text-[#A7F3D0]">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#4ADE80]" />
            <span>
              Confirming will also grant an explicit 4-hour in-memory operator authorization token for this session.
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={() => setAcknowledged((v) => !v)}
          className="mt-5 flex w-full items-start gap-3 rounded-lg border border-white/10 bg-white/[0.02] p-3 text-left text-sm text-[#ECFDF5] transition-colors hover:border-[#22FF66]/30"
        >
          {acknowledged ? (
            <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#22FF66]" />
          ) : (
            <Square className="mt-0.5 h-4 w-4 shrink-0 text-[#9AB0A3]" />
          )}
          <span>
            I have verified this targets the intended Android device and authorize running this exact command.
          </span>
        </button>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="whitespace-nowrap shrink-0 rounded-lg border border-white/15 px-4 py-2 text-sm font-medium text-[#D1FAE5] transition-colors hover:bg-white/5 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={!acknowledged || busy}
            className="whitespace-nowrap shrink-0 rounded-lg bg-[#22FF66] px-4 py-2 text-sm font-semibold text-[#031107] transition-colors hover:bg-[#4ADE80] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? 'Authorizing...' : 'Authorize & Run'}
          </button>
        </div>
      </div>
    </div>
  );
}
