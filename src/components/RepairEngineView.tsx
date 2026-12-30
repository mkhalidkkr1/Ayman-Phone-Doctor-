import { useState } from 'react';
import {
  CheckCircle2,
  GitCompare,
  Play,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { validateAdbCommand } from '../shared/commandValidator';
import type { NavigationTab, RepairQueueItem } from '../shared/types';
import { RequirementText, RiskText } from './RequirementLabel';

interface RepairEngineViewProps {
  queue: RepairQueueItem[];
  onAddCustom: (title: string, command: string) => void;
  onRemoveItem: (id: string) => void;
  onExecuteItem: (item: RepairQueueItem) => void;
  onNavigate: (tab: NavigationTab) => void;
}

export function RepairEngineView({
  queue,
  onAddCustom,
  onRemoveItem,
  onExecuteItem,
  onNavigate,
}: RepairEngineViewProps) {
  const [customTitle, setCustomTitle] = useState('');
  const [customCommand, setCustomCommand] = useState('');

  const liveValidation = customCommand.trim() ? validateAdbCommand(customCommand) : null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customCommand.trim()) return;
    onAddCustom(customTitle.trim() || 'Custom ADB Action', customCommand.trim());
    setCustomTitle('');
    setCustomCommand('');
  };

  return (
    <div className="space-y-6">
      {/* Add & Validate Custom Repair Command */}
      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-white/10 bg-[#0A120E] p-6"
      >
        <h2 className="font-display text-xl font-semibold text-[#ECFDF5]">
          Validate & Queue Repair Action
        </h2>
        <p className="mt-1 text-xs text-[#9AB0A3]">
          Every command is inspected before entering the queue. Destructive commands, shell chaining, and automatic factory wipes are permanently blocked.
        </p>

        <div className="mt-4 grid gap-4 md:grid-cols-12">
          <label className="block text-xs md:col-span-4">
            <span className="text-[#9AB0A3]">Action Name</span>
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="Trim disposable app caches"
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#040806] px-3 py-2.5 text-sm text-[#ECFDF5] placeholder-[#52695E] focus:border-[#22FF66] focus:outline-none"
            />
          </label>
          <label className="block text-xs md:col-span-6">
            <span className="text-[#9AB0A3]">ADB Command</span>
            <input
              type="text"
              value={customCommand}
              onChange={(e) => setCustomCommand(e.target.value)}
              placeholder="adb shell pm trim-caches 1G"
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#040806] px-3 py-2.5 font-mono text-sm text-[#4ADE80] placeholder-[#52695E] focus:border-[#22FF66] focus:outline-none"
            />
          </label>
          <div className="flex items-end md:col-span-2">
            <button
              type="submit"
              disabled={!customCommand.trim()}
              className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#22FF66] px-4 py-2.5 text-xs font-semibold text-[#031107] transition-colors hover:bg-[#4ADE80] disabled:opacity-45"
            >
              <Plus className="h-3.5 w-3.5" />
              Queue
            </button>
          </div>
        </div>

        {liveValidation && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#040806] px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <RiskText risk={liveValidation.riskLevel} />
              <span aria-hidden="true" className="text-[#52695E]">·</span>
              <RequirementText requirement={liveValidation.requirement} />
              <span aria-hidden="true" className="text-[#52695E]">·</span>
              <span className="text-[#A3BCB0]">{liveValidation.plainExplanation}</span>
            </div>
          </div>
        )}
      </form>

      {/* Queue list */}
      <section className="rounded-xl border border-white/10 bg-[#0A120E]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-6 py-4">
          <div className="flex items-baseline gap-3">
            <h3 className="font-display text-lg font-semibold text-[#ECFDF5]">
              Repair Queue
            </h3>
            <span className="font-mono text-xs tabular-nums text-[#9AB0A3]">
              {queue.length} queued
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('verification')}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-white/12 px-3 py-1.5 text-xs font-medium text-[#ECFDF5] transition-colors hover:border-[#22FF66]/40"
          >
            <GitCompare className="h-3.5 w-3.5 text-[#4ADE80]" />
            Open Verification Diff
          </button>
        </div>

        {queue.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-[#A3BCB0]">
              No repair commands queued yet. Run an AI Auto Diagnostic and send recommended actions here, or validate a custom command above.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('diagnostic')}
              className="mt-4 rounded-lg border border-[#22FF66]/35 px-4 py-2 text-xs font-medium text-[#4ADE80] hover:bg-[#22FF66]/10"
            >
              Go to AI Diagnostic
            </button>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {queue.map((item) => (
              <div key={item.id} className="p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <RiskText risk={item.validation.riskLevel} />
                      <span aria-hidden="true" className="text-[#52695E]">·</span>
                      <RequirementText requirement={item.validation.requirement} />
                      <span aria-hidden="true" className="text-[#52695E]">·</span>
                      <span className="text-[#9AB0A3]">{item.category}</span>
                      <span aria-hidden="true" className="text-[#52695E]">·</span>
                      <span className="font-mono text-[#A7F3D0] capitalize">{item.status}</span>
                    </div>
                    <h4 className="mt-1.5 font-display text-base font-semibold text-[#ECFDF5]">
                      {item.title}
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-[#A3BCB0]">
                      {item.plainExplanation}
                    </p>
                    <code className="mt-3 block break-all rounded-lg border border-white/[0.08] bg-[#040806] px-3 py-2 font-mono text-xs text-[#4ADE80]">
                      {item.command}
                    </code>
                    {!item.validation.allowed && (
                      <div className="mt-2 flex items-center gap-2 text-xs text-rose-300">
                        <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                        <span>{item.validation.reason}</span>
                      </div>
                    )}
                    {item.output && (
                      <pre className="mt-3 max-h-44 overflow-auto whitespace-pre-wrap rounded-lg border border-white/[0.08] bg-[#030605] p-3 font-mono text-[11px] text-[#A7F3D0]">
                        {item.output}
                      </pre>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onExecuteItem(item)}
                      disabled={!item.validation.allowed}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#22FF66] px-3.5 py-2 text-xs font-semibold text-[#031107] transition-colors hover:bg-[#4ADE80] disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-[#7B9486]"
                    >
                      {item.status === 'executed' ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                      {item.validation.requiresConfirmation ? 'Authorize & Run' : 'Run Check'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.id)}
                      aria-label={`Remove ${item.title}`}
                      className="rounded-lg border border-white/10 p-2 text-[#9AB0A3] hover:border-rose-400/40 hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
