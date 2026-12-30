import { useState } from 'react';
import { Check, Copy, Download, FileCode2 } from 'lucide-react';
import { KOTLIN_SOURCE_FILES } from '../shared/kotlinSourceSuite';

export function KotlinSourceView() {
  const [selectedPath, setSelectedPath] = useState(KOTLIN_SOURCE_FILES[0].path);
  const [copied, setCopied] = useState(false);

  const activeFile =
    KOTLIN_SOURCE_FILES.find((f) => f.path === selectedPath) ?? KOTLIN_SOURCE_FILES[0];

  const handleCopy = async () => {
    await navigator.clipboard.writeText(activeFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-white/10 bg-[#0A120E] p-6">
        <h2 className="font-display text-xl font-semibold text-[#ECFDF5]">
          Native Android Kotlin & Jetpack Compose Modules
        </h2>
        <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-[#9AB0A3]">
          Copy or download these modular Kotlin, Gradle, and Android SDK files into Android Studio to build the native companion APK mirroring the exact security validator, Wireless Debugging NSD discovery, verification diff engine, and obsidian/neon-green Material 3 theme used in this console.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* File Tree */}
        <aside className="rounded-xl border border-white/10 bg-[#0A120E] p-3 lg:col-span-4">
          <div className="space-y-1">
            {KOTLIN_SOURCE_FILES.map((file) => {
              const active = file.path === selectedPath;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`flex w-full items-start gap-2.5 rounded-lg px-3 py-2.5 text-left transition-colors ${
                    active
                      ? 'bg-[#22FF66]/12 text-[#4ADE80]'
                      : 'text-[#A3BCB0] hover:bg-white/[0.04] hover:text-[#ECFDF5]'
                  }`}
                >
                  <FileCode2 className={`mt-0.5 h-4 w-4 shrink-0 ${active ? 'text-[#22FF66]' : 'text-[#6D8578]'}`} />
                  <div className="min-w-0">
                    <div className="truncate font-mono text-xs font-medium">{file.filename}</div>
                    <div className="truncate text-[11px] text-[#7B9486]">{file.path}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Source Viewer */}
        <section className="overflow-hidden rounded-xl border border-[#22FF66]/18 bg-[#040806] lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] bg-[#070D0B] px-5 py-3.5">
            <div className="min-w-0">
              <div className="truncate font-mono text-xs font-semibold text-[#4ADE80]">
                {activeFile.path}
              </div>
              <div className="mt-0.5 text-[11px] text-[#7B9486]">{activeFile.description}</div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-3 py-1.5 text-xs font-medium text-[#ECFDF5] hover:border-[#22FF66]/40"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#22FF66]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#22FF66] px-3 py-1.5 text-xs font-semibold text-[#031107] hover:bg-[#4ADE80]"
              >
                <Download className="h-3.5 w-3.5" />
                Download
              </button>
            </div>
          </div>
          <pre className="max-h-[540px] overflow-auto p-5 font-mono text-xs leading-relaxed text-[#D1FAE5]">
            <code>{activeFile.content}</code>
          </pre>
        </section>
      </div>
    </div>
  );
}
