import type { DeviceSnapshot, VerificationMetricDiff } from './types.js';

function matchFirst(text: string, re: RegExp): string {
  const m = text.match(re);
  return m?.[1]?.trim() ?? '';
}

function matchNum(text: string, re: RegExp): number | null {
  const raw = matchFirst(text, re);
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export function parseDiagnosticOutput(
  rawText: string,
  source: 'live-adb' | 'pasted-output',
  fallbackManufacturer = 'Unknown',
): DeviceSnapshot {
  const text = rawText || '';

  const manufacturer =
    matchFirst(text, /\[ro\.product\.manufacturer\]:\s*\[([^\]]+)\]/) ||
    matchFirst(text, /ro\.product\.manufacturer=([^\r\n]+)/) ||
    fallbackManufacturer;

  const model =
    matchFirst(text, /\[ro\.product\.model\]:\s*\[([^\]]+)\]/) ||
    matchFirst(text, /ro\.product\.model=([^\r\n]+)/) ||
    'Not detected in input';

  const androidVersion =
    matchFirst(text, /\[ro\.build\.version\.release\]:\s*\[([^\]]+)\]/) ||
    matchFirst(text, /ro\.build\.version\.release=([^\r\n]+)/) ||
    'Unknown';

  const securityPatch =
    matchFirst(text, /\[ro\.build\.version\.security_patch\]:\s*\[([^\]]+)\]/) ||
    matchFirst(text, /ro\.build\.version\.security_patch=([^\r\n]+)/) ||
    'Unknown';

  const buildId =
    matchFirst(text, /\[ro\.build\.display\.id\]:\s*\[([^\]]+)\]/) ||
    matchFirst(text, /\[ro\.build\.id\]:\s*\[([^\]]+)\]/) ||
    'Unknown';

  // Battery
  const batteryLevel = matchNum(text, /level:\s*(\d{1,3})/i);
  const rawTemp = matchNum(text, /temperature:\s*(\d{2,4})/i);
  const batteryTempC = rawTemp !== null ? Number((rawTemp / 10).toFixed(1)) : null;
  const batteryVoltageMv = matchNum(text, /voltage:\s*(\d{3,5})/i);
  const healthCode = matchNum(text, /health:\s*(\d)/i);
  const healthMap: Record<number, string> = {
    1: 'Unknown',
    2: 'Good',
    3: 'Overheat',
    4: 'Dead',
    5: 'Over Voltage',
    6: 'Unspecified Failure',
    7: 'Cold',
  };
  const batteryHealth = healthCode !== null ? (healthMap[healthCode] ?? `Code ${healthCode}`) : 'Not reported';

  // Memory (kB -> MB)
  const memTotalKb = matchNum(text, /Total RAM:\s*([\d,]+)\s*K/i)
    ?? null;
  const memTotalClean = memTotalKb === null
    ? matchFirst(text, /Total RAM:\s*([\d,]+)\s*K/i).replace(/,/g, '')
    : String(memTotalKb);
  const ramTotalMb = memTotalClean && Number.isFinite(Number(memTotalClean))
    ? Math.round(Number(memTotalClean) / 1024)
    : (() => {
        const alt = matchFirst(text, /MemTotal:\s*(\d+)\s*kB/i);
        return alt ? Math.round(Number(alt) / 1024) : null;
      })();

  const memFreeRaw = matchFirst(text, /Free RAM:\s*([\d,]+)\s*K/i).replace(/,/g, '')
    || matchFirst(text, /MemAvailable:\s*(\d+)\s*kB/i);
  const ramAvailableMb = memFreeRaw && Number.isFinite(Number(memFreeRaw))
    ? Math.round(Number(memFreeRaw) / 1024)
    : null;

  // Storage (df -h /data)
  let storageTotalGb: number | null = null;
  let storageFreeGb: number | null = null;
  let storageUsedPct: number | null = null;
  const dfMatch = text.match(/\/(?:data|storage\/emulated)[^\r\n]*/i)
    || text.match(/\b(\d+(?:\.\d+)?G)\s+\d+(?:\.\d+)?[GM]\s+(\d+(?:\.\d+)?[GM])\s+(\d{1,3})%/i);
  if (dfMatch) {
    const line = dfMatch[0];
    const parts = line.match(/(\d+(?:\.\d+)?)([GTKM])\s+(\d+(?:\.\d+)?)([GTKM])\s+(\d+(?:\.\d+)?)([GTKM])\s+(\d{1,3})%/i);
    if (parts) {
      const toGb = (val: string, unit: string) => {
        const n = Number(val);
        switch (unit.toUpperCase()) {
          case 'T': return n * 1024;
          case 'G': return n;
          case 'M': return n / 1024;
          default: return n / (1024 * 1024);
        }
      };
      storageTotalGb = Number(toGb(parts[1], parts[2]).toFixed(1));
      storageFreeGb = Number(toGb(parts[5], parts[6]).toFixed(1));
      storageUsedPct = Number(parts[7]);
    }
  }

  // Wi-Fi
  const wifiSsid =
    matchFirst(text, /SSID:\s*"?([^",\r\n]+)"?/i) || 'Not reported';
  const wifiRssi = matchNum(text, /RSSI:\s*(-\d{1,3})/i);
  const ipAddress =
    matchFirst(text, /inet\s+(\d{1,3}(?:\.\d{1,3}){3})\//) ||
    matchFirst(text, /ip_address[=:\s]+(\d{1,3}(?:\.\d{1,3}){3})/i) ||
    'Not reported';

  // Packages
  const packageMatches = text.match(/^package:[^\r\n]+/gm);
  const packageCount = packageMatches ? packageMatches.length : null;

  // Crashes & ANRs
  const lines = text.split(/\r?\n/);
  const errorLines = lines
    .filter((l) => /\b(FATAL EXCEPTION|ANR in|E\/AndroidRuntime|E\/ActivityManager|OutOfMemoryError|SIGSEGV|E\s+[A-Za-z0-9._-]+:)/i.test(l))
    .slice(0, 20)
    .map((l) => l.trim().slice(0, 240));

  const crashCount = lines.filter((l) => /FATAL EXCEPTION|AndroidRuntime|SIGSEGV|Process .* has died/i.test(l)).length;
  const anrCount = lines.filter((l) => /ANR in /i.test(l)).length;

  const summaryParts = [
    `${manufacturer} ${model}`.trim(),
    androidVersion !== 'Unknown' ? `Android ${androidVersion}` : null,
    batteryLevel !== null ? `Battery ${batteryLevel}%` : null,
    batteryTempC !== null ? `${batteryTempC}°C` : null,
    ramAvailableMb !== null && ramTotalMb !== null ? `RAM ${ramAvailableMb}/${ramTotalMb} MB free` : null,
    storageFreeGb !== null ? `Storage ${storageFreeGb} GB free` : null,
    crashCount > 0 ? `${crashCount} crashes` : null,
    anrCount > 0 ? `${anrCount} ANRs` : null,
  ].filter(Boolean);

  return {
    id: `snap_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    capturedAt: new Date().toISOString(),
    source,
    manufacturer,
    model,
    androidVersion,
    securityPatch,
    buildId,
    batteryLevel,
    batteryTempC,
    batteryHealth,
    batteryVoltageMv,
    ramTotalMb,
    ramAvailableMb,
    storageTotalGb,
    storageFreeGb,
    storageUsedPct,
    wifiSsid,
    wifiRssi,
    ipAddress,
    packageCount,
    crashCount,
    anrCount,
    errorLines,
    rawSummary: summaryParts.join(' · ') || 'Raw text captured for AI inspection',
  };
}

export function compareSnapshots(
  before: DeviceSnapshot | null,
  after: DeviceSnapshot | null,
): VerificationMetricDiff[] {
  const build = (
    label: string,
    unit: string,
    b: number | null,
    a: number | null,
    higherIsBetter: boolean,
  ): VerificationMetricDiff => {
    if (b === null || a === null) {
      return { label, unit, before: b, after: a, delta: null, outcome: 'unavailable' };
    }
    const delta = Number((a - b).toFixed(2));
    if (delta === 0) {
      return { label, unit, before: b, after: a, delta, outcome: 'unchanged' };
    }
    const improved = higherIsBetter ? delta > 0 : delta < 0;
    return {
      label,
      unit,
      before: b,
      after: a,
      delta,
      outcome: improved ? 'improved' : 'worsened',
    };
  };

  return [
    build('Battery Temperature', '°C', before?.batteryTempC ?? null, after?.batteryTempC ?? null, false),
    build('Battery Charge Level', '%', before?.batteryLevel ?? null, after?.batteryLevel ?? null, true),
    build('Available RAM', 'MB', before?.ramAvailableMb ?? null, after?.ramAvailableMb ?? null, true),
    build('Free Storage', 'GB', before?.storageFreeGb ?? null, after?.storageFreeGb ?? null, true),
    build('Crash Events', 'events', before?.crashCount ?? null, after?.crashCount ?? null, false),
    build('ANR Freezes', 'events', before?.anrCount ?? null, after?.anrCount ?? null, false),
    build('Wi-Fi Signal', 'dBm', before?.wifiRssi ?? null, after?.wifiRssi ?? null, true),
  ];
}
