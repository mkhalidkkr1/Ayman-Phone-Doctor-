import { useState, useRef, useEffect } from 'react';
import { Bot, Send, ShieldAlert, User } from 'lucide-react';
import { getManufacturerProfile } from '../shared/deviceKnowledge';
import type { ChatMessage, DiagnosticReport, ManufacturerId } from '../shared/types';

interface AssistantViewProps {
  manufacturerId: ManufacturerId;
  report: DiagnosticReport | null;
}

const STARTER_PROMPTS = [
  'How do I enable Wireless Debugging safely and pair my phone?',
  'My phone gets hot and drains battery fast — what should I check first?',
  'Explain the difference between clearing app cache and clearing app data.',
  'Can wireless ADB fix a phone stuck on the logo? Be honest.',
];

export function AssistantView({ manufacturerId, report }: AssistantViewProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [attachReport, setAttachReport] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const profile = getManufacturerProfile(manufacturerId);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, loading]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `m_${Date.now()}_u`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toLocaleTimeString(),
    };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);
    setError(null);

    const contextSummary =
      attachReport && report
        ? `${report.deviceSummary} (${report.overallStatus}): ${report.executiveSummary}\nFindings:\n${report.findings
            .map((f) => `- [${f.severity}/${f.requirement}] ${f.title}: ${f.plainSummary}`)
            .join('\n')}`
        : '';

    try {
      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          manufacturerId,
          contextSummary,
          messages: nextMessages.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Assistant request failed.');
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `m_${Date.now()}_a`,
            role: 'assistant',
            content: data.reply,
            timestamp: new Date().toLocaleTimeString(),
          },
        ]);
      }
    } catch {
      setError('Network error while contacting the AI assistant.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-[calc(100vh-140px)] min-h-[520px] flex-col overflow-hidden rounded-xl border border-white/10 bg-[#0A120E]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-6 py-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#ECFDF5]">
            Ayman Doctor Assistant — {profile.name}
          </h2>
          <p className="text-xs text-[#9AB0A3]">
            Simple explanations, step-by-step instructions, and honest hardware limits.
          </p>
        </div>
        {report && (
          <label className="flex cursor-pointer items-center gap-2 text-xs text-[#A7F3D0]">
            <input
              type="checkbox"
              checked={attachReport}
              onChange={(e) => setAttachReport(e.target.checked)}
              className="accent-[#22FF66]"
            />
            Include latest diagnostic report
          </label>
        )}
      </div>

      {/* Transcript */}
      <div className="flex-1 overflow-y-auto p-6 space-y-5">
        {messages.length === 0 ? (
          <div className="mx-auto max-w-2xl py-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#22FF66]/25 bg-[#22FF66]/10 text-[#22FF66]">
              <Bot className="h-6 w-6" />
            </div>
            <h3 className="mt-4 font-display text-xl font-semibold text-[#ECFDF5]">
              Ask anything about your {profile.name} phone
            </h3>
            <p className="mt-2 text-sm text-[#9AB0A3]">
              Get calm, step-by-step troubleshooting advice without confusing jargon.
            </p>
            <div className="mt-6 grid gap-2 sm:grid-cols-2 text-left">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendMessage(prompt)}
                  className="rounded-lg border border-white/10 bg-[#060B09] p-3 text-xs leading-relaxed text-[#D1FAE5]/90 transition-colors hover:border-[#22FF66]/40 hover:text-[#ECFDF5]"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.role === 'assistant' && (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#22FF66]/25 bg-[#22FF66]/10 text-[#22FF66]">
                  <Bot className="h-4 w-4" />
                </div>
              )}
              <div
                className={`max-w-[80%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'border border-[#22FF66]/25 bg-[#22FF66]/12 text-[#ECFDF5]'
                    : 'border border-white/[0.08] bg-[#060B09] text-[#D1FAE5]'
                }`}
              >
                {msg.content}
                <div className="mt-1.5 font-mono text-[10px] text-[#7B9486] tabular-nums">
                  {msg.timestamp}
                </div>
              </div>
              {msg.role === 'user' && (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/[0.04] text-[#ECFDF5]">
                  <User className="h-4 w-4" />
                </div>
              )}
            </div>
          ))
        )}

        {loading && (
          <div className="flex items-center gap-3 text-xs text-[#4ADE80]">
            <Bot className="h-4 w-4" />
            <span>Thinking through safe troubleshooting steps...</span>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-rose-400/30 bg-rose-400/10 p-3 text-xs text-rose-200">
            <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="flex items-center gap-3 border-t border-white/[0.06] bg-[#060B09] p-4"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={`Describe an issue on your ${profile.name} phone...`}
          className="flex-1 rounded-lg border border-white/12 bg-[#040806] px-4 py-2.5 text-sm text-[#ECFDF5] placeholder-[#52695E] focus:border-[#22FF66] focus:outline-none"
        />
        <button
          type="submit"
          disabled={!input.trim() || loading}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#22FF66] px-4 py-2.5 text-xs font-semibold text-[#031107] hover:bg-[#4ADE80] disabled:opacity-45"
        >
          <Send className="h-3.5 w-3.5" />
          Send
        </button>
      </form>
    </div>
  );
}
