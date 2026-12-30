import { useState, useRef, useEffect } from 'react';
import { Copy, Check, CornerDownLeft, Download, Trash2 } from 'lucide-react';
import { validateAdbCommand } from '../shared/commandValidator';
import type { BridgeStatus, TerminalEntry } from '../shared/types';
import { RequirementText, RiskText } from './RequirementLabel';

interface TerminalViewProps {
  entries: TerminalEntry[];
  bridgeStatus: BridgeStatus | null;
  onExecuteCommand: (command: string) => void;
  onClear: () => void;
}

const QUICK_COMMANDS = [
  { label: 'Devices', cmd: 'adb devices -l' },
  { label: 'Battery', cmd: 'adb shell dumpsys battery' },
  { label: 'Memory', cmd: 'adb shell dumpsys meminfo' },
  { label: 'Storage', cmd: 'adb shell df -h /data' },
  { label: 'Android Info', cmd: 'adb shell getprop ro.build.version.release' },
  { label: 'Error Logs', cmd: 'adb logcat -d -t 80 *:E' },
  { label: 'User Apps', cmd: 'adb shell pm list packages -3' },
  { label: 'Reboot', cmd: 'adb reboot' },
];

export function TerminalView({
  entries,
  bridgeStatus,
  onExecuteCommand,
  onClear,
}: TerminalViewProps) {
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [histIdx, setHistIdx] = useState(-1);
  const [copied, setCopied] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const validation = input.trim() ? validateAdbCommand(input) : null;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [entries.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = input.trim();
    if (!cmd) return;
    setHistory((prev) => [cmd, ...prev.slice(0, 39)]);
    setHistIdx(-1);
    onExecuteCommand(cmd);
    setInput('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp' && history.length > 0) {
      e.preventDefault();
      const next = Math.min(histIdx + 1, history.length - 1);
      setHistIdx(next);
      setInput(history[next]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (histIdx <= 0) {
        setHistIdx(-1);
        setInput('');
      } else {
        const next = histIdx - 1;
        setHistIdx(next);
        setInput(history[next]);
      }
    }
  };

  const handleCopyLog = async () => {
    const text = entries.map((e) => `[${e.timestamp}] $ ${e.command}\n${e.output}`).join('\n\n');
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadLog = () => {
    const text = entries.map((e) => `[${e.timestamp}] $ ${e.command}\n${e.output}`).join('\n\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ayman-phone-doctor-session-${Date.now()}.log`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col space-y-4">
      {/* Quick commands toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0A120E] px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_COMMANDS.map((q) => (
            <button
              key={q.cmd}
              type="button"
              onClick={() => setInput(q.cmd)}
              className="whitespace-nowrap rounded-md border border-white/10 bg-[#050907] px-2.5 py-1.5 font-mono text-xs text-[#A7F3D0] transition-colors hover:border-[#22FF66]/45 hover:text-[#4ADE80]"
            >
              {q.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyLog}
            disabled={entries.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 px-2.5 py-1.5 text-xs text-[#A3BCB0] hover:text-[#ECFDF5] disabled:opacity-40"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#22FF66]" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={handleDownloadLog}
            disabled={entries.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 px-2.5 py-1.5 text-xs text-[#A3BCB0] hover:text-[#ECFDF5] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </button>
          <button
            type="button"
            onClick={onClear}
            disabled={entries.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 px-2.5 py-1.5 text-xs text-[#A3BCB0] hover:text-rose-300 disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>
      </div>

      {/* Terminal viewport */}
      <div className="overflow-hidden rounded-xl border border-[#22FF66]/20 bg-[#030605]">
        <div className="flex items-center justify-between border-b border-white/[0.06] bg-[#060B09] px-4 py-2.5 font-mono text-xs text-[#7B9486]">
          <span>Ayman ADB Policy Terminal</span>
          <span>
            {bridgeStatus?.activeSerial
              ? `Target: ${bridgeStatus.activeSerial}`
              : bridgeStatus?.adbAvailable
                ? 'No device selected'
                : 'Validation Mode (no host adb)'}
          </span>
        </div>

        <div className="h-[420px] overflow-y-auto p-4 font-mono text-xs leading-relaxed">
          {entries.length === 0 ? (
            <div className="text-[#6D8578]">
              Type any ADB command below to inspect its safety classification and execute validated commands. Try <span className="text-[#4ADE80]">adb shell dumpsys battery</span> or test a blocked command like <span className="text-rose-400">adb shell rm -rf /data</span> to see the policy gate in action.
            </div>
          ) : (
            <div className="space-y-4">
              {entries.map((entry) => (
                <div key={entry.id} className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-[#4ADE80]">
                    <span className="text-[#52695E] tabular-nums">[{entry.timestamp}]</span>
                    <span className="text-[#22FF66]">$</span>
                    <span className="break-all text-[#ECFDF5]">{entry.command}</span>
                    {entry.requirement && (
                      <span className="ml-auto">
                        <RequirementText requirement={entry.requirement} />
                      </span>
                    )}
                  </div>
                  <pre
                    className={`whitespace-pre-wrap break-words pl-4 ${
                      entry.status === 'blocked'
                        ? 'text-rose-300'
                        : entry.status === 'error'
                          ? 'text-amber-300'
                          : 'text-[#A7F3D0]/90'
                    }`}
                  >
                    {entry.output}
                  </pre>
                </div>
              ))}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input bar */}
        <form onSubmit={handleSubmit} className="border-t border-white/[0.08] bg-[#060B09] p-3">
          <div className="flex items-center gap-2">
            <span className="pl-1 font-mono text-sm font-semibold text-[#22FF66]">$</span>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="adb shell getprop ro.product.model"
              aria-label="ADB terminal command input"
              className="flex-1 bg-transparent px-1 py-1.5 font-mono text-sm text-[#ECFDF5] placeholder-[#52695E] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim()}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#22FF66] px-3.5 py-1.5 text-xs font-semibold text-[#031107] hover:bg-[#4ADE80] disabled:opacity-40"
            >
              <CornerDownLeft className="h-3.5 w-3.5" />
              Validate / Run
            </button>
          </div>
          {validation && (
            <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-white/[0.05] pt-2 text-[11px]">
              <RiskText risk={validation.riskLevel} />
              <span aria-hidden="true" className="text-[#52695E]">·</span>
              <RequirementText requirement={validation.requirement} />
              <span aria-hidden="true" className="text-[#52695E]">·</span>
              <span className="text-[#9AB0A3]">{validation.reason}</span>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
