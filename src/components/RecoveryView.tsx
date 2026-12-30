import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  LifeBuoy,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import {
  MANUFACTURER_PROFILES,
  RECOVERY_SYMPTOMS,
  getManufacturerProfile,
} from '../shared/deviceKnowledge';
import type { ManufacturerId, RecoveryPlanResult } from '../shared/types';
import { RequirementText } from './RequirementLabel';

interface RecoveryViewProps {
  manufacturerId: ManufacturerId;
  onChangeManufacturer: (id: ManufacturerId) => void;
}

export function RecoveryView({
  manufacturerId,
  onChangeManufacturer,
}: RecoveryViewProps) {
  const [symptom, setSymptom] = useState(RECOVERY_SYMPTOMS[0]);
  const [extraDetails, setExtraDetails] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<RecoveryPlanResult | null>(null);

  const profile = getManufacturerProfile(manufacturerId);

  const handleGeneratePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/recovery-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ manufacturerId, symptom, extraDetails }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not generate recovery plan.');
      } else {
        setPlan(data.plan);
      }
    } catch {
      setError('Network error while contacting recovery assistant.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Honest boundary banner */}
      <div className="flex items-start gap-3 rounded-xl border border-amber-400/30 bg-amber-400/[0.06] p-4 text-xs leading-relaxed text-amber-100">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <div>
          <strong className="text-amber-300">Important technical reality:</strong> Wireless ADB cannot repair corrupted firmware, dead bootloaders, bricked partitions, or damaged hardware. When a phone cannot boot into Android, recovery requires physical button combinations, a data USB cable, official manufacturer tools, or an authorized service center.
        </div>
      </div>

      {/* Manufacturer profile card + motherboard visual */}
      <section className="grid items-stretch gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-white/10 bg-[#0A120E] p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#ECFDF5]">
                {profile.name} Recovery Reference
              </h2>
              <p className="mt-0.5 text-xs text-[#9AB0A3]">
                {profile.uiSkin} · Official tool: {profile.officialOemTool}
              </p>
            </div>
            <select
              value={manufacturerId}
              onChange={(e) => {
                onChangeManufacturer(e.target.value as ManufacturerId);
                setPlan(null);
              }}
              aria-label="Choose manufacturer for recovery instructions"
              className="rounded-lg border border-white/12 bg-[#040806] px-3 py-1.5 text-xs font-medium text-[#ECFDF5] focus:border-[#22FF66] focus:outline-none"
            >
              {MANUFACTURER_PROFILES.map((m) => (
                <option key={m.id} value={m.id} className="bg-[#0B120F]">
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <dl className="mt-5 space-y-4 divide-y divide-white/[0.06] text-xs">
            <div className="pt-0">
              <dt className="font-medium text-[#4ADE80]">Recovery Mode Keys</dt>
              <dd className="mt-1 leading-relaxed text-[#D1FAE5]/90">{profile.recoveryKeyCombo}</dd>
            </div>
            <div className="pt-3.5">
              <dt className="font-medium text-[#4ADE80]">Fastboot / Download Mode</dt>
              <dd className="mt-1 leading-relaxed text-[#D1FAE5]/90">{profile.fastbootOrDownloadCombo}</dd>
            </div>
            <div className="pt-3.5">
              <dt className="font-medium text-[#4ADE80]">Safe Mode Steps</dt>
              <dd className="mt-1 leading-relaxed text-[#D1FAE5]/90">{profile.safeModeSteps}</dd>
            </div>
            <div className="pt-3.5">
              <dt className="font-medium text-amber-300">Official OEM Tool & Bootloader Note</dt>
              <dd className="mt-1 leading-relaxed text-[#A3BCB0]">
                {profile.oemToolNote} {profile.bootloaderNote}
              </dd>
            </div>
          </dl>
        </div>

        <div className="relative min-h-[240px] overflow-hidden rounded-xl border border-[#22FF66]/18 bg-[#050907] lg:col-span-5">
          <img
            src="/src/assets/images/recovery_pcb_detail_1798416939108.jpg"
            alt="Macro technical view of a dark smartphone logic board with neon-green diagnostic trace lines"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050907] via-[#050907]/30 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-5">
            <div className="text-xs font-medium text-[#4ADE80]">Brand-Specific Notes</div>
            <ul className="mt-2 space-y-1 text-xs leading-relaxed text-[#D1FAE5]/90">
              {profile.commonQuirks.map((q, i) => (
                <li key={i}>• {q}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* AI Recovery Plan Builder */}
      <form
        onSubmit={handleGeneratePlan}
        className="rounded-xl border border-white/10 bg-[#0A120E] p-6"
      >
        <h3 className="font-display text-xl font-semibold text-[#ECFDF5]">
          Build Guided Recovery Plan
        </h3>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="block text-xs">
            <span className="text-[#9AB0A3]">Boot / System Symptom</span>
            <select
              value={symptom}
              onChange={(e) => setSymptom(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#040806] px-3 py-2.5 text-sm text-[#ECFDF5] focus:border-[#22FF66] focus:outline-none"
            >
              {RECOVERY_SYMPTOMS.map((s) => (
                <option key={s} value={s} className="bg-[#0B120F]">
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs">
            <span className="text-[#9AB0A3]">What happened right before this? (Optional)</span>
            <input
              type="text"
              value={extraDetails}
              onChange={(e) => setExtraDetails(e.target.value)}
              placeholder="e.g. Dropped on floor, interrupted update at 64%, battery ran out..."
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#040806] px-3 py-2.5 text-sm text-[#ECFDF5] placeholder-[#52695E] focus:border-[#22FF66] focus:outline-none"
            />
          </label>
        </div>

        {error && (
          <div className="mt-4 flex items-center gap-2 text-xs text-rose-300">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#22FF66] px-5 py-2.5 text-sm font-semibold text-[#031107] transition-colors hover:bg-[#4ADE80] disabled:opacity-60"
          >
            <LifeBuoy className="h-4 w-4" />
            {loading ? 'Generating Plan...' : 'Generate Recovery Steps'}
          </button>
        </div>
      </form>

      {/* Recovery Plan Output */}
      {plan && (
        <section className="rounded-xl border border-[#22FF66]/20 bg-[#0A120E] p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs">
                <span className="font-mono text-[#4ADE80]">
                  {plan.canWirelessAdbHelp ? 'Partial Wireless ADB Support' : 'Physical / USB Recovery Required'}
                </span>
                <span aria-hidden="true" className="text-[#52695E]">·</span>
                <span className="text-[#9AB0A3] capitalize">{plan.severity.replace('-', ' ')}</span>
              </div>
              <h3 className="mt-1 font-display text-2xl font-semibold text-[#ECFDF5]">
                {plan.manufacturer} — {plan.symptom}
              </h3>
            </div>
            {plan.canWirelessAdbHelp ? (
              <CheckCircle2 className="h-5 w-5 text-[#4ADE80]" />
            ) : (
              <Wrench className="h-5 w-5 text-amber-400" />
            )}
          </div>

          <p className="text-sm leading-relaxed text-[#D1FAE5]/90">
            {plan.wirelessRealityCheck}
          </p>

          <div>
            <div className="text-xs font-medium text-[#9AB0A3]">Likely Causes</div>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2 text-xs text-[#A3BCB0]">
              {plan.likelyCauses.map((c, i) => (
                <li key={i} className="rounded-lg border border-white/[0.06] bg-[#060B09] px-3 py-2">
                  {c}
                </li>
              ))}
            </ul>
          </div>

          <div className="divide-y divide-white/[0.06] rounded-lg border border-white/[0.08] bg-[#060B09]">
            {plan.orderedSteps.map((s) => (
              <div key={s.step} className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-semibold text-[#22FF66] tabular-nums">
                      {String(s.step).padStart(2, '0')}
                    </span>
                    <span className="font-display text-sm font-semibold text-[#ECFDF5]">
                      {s.title}
                    </span>
                  </div>
                  <RequirementText requirement={s.requirement} />
                </div>
                <p className="mt-2 pl-7 text-xs leading-relaxed text-[#D1FAE5]/90">
                  {s.instruction}
                </p>
                {s.warning && (
                  <p className="mt-1.5 pl-7 text-xs text-amber-300">{s.warning}</p>
                )}
              </div>
            ))}
          </div>

          <div className="grid gap-4 md:grid-cols-2 text-xs">
            <div className="rounded-lg border border-amber-400/20 bg-amber-400/[0.05] p-3.5 text-amber-100">
              <strong className="text-amber-300">Data Safety Warning:</strong> {plan.dataSafetyWarning}
            </div>
            <div className="rounded-lg border border-white/[0.08] bg-[#060B09] p-3.5 text-[#A3BCB0]">
              <strong className="text-[#ECFDF5]">When to Visit a Service Center:</strong> {plan.whenToVisitServiceCenter}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
