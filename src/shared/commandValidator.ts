import type { CommandValidationResult } from './types.js';

const PACKAGE_NAME_RE = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/;
const IP_PORT_RE = /^(\d{1,3}\.){3}\d{1,3}:\d{2,5}$/;
const PAIR_CODE_RE = /^\d{6}$/;
const HOST_RE = /^[a-zA-Z0-9][a-zA-Z0-9.-]{0,252}$/;
const PROP_KEY_RE = /^[a-zA-Z0-9._-]+$/;

const SHELL_METACHAR_RE = /[;&|`$<>\\\r\n]/;

const BLOCKED_PATTERNS: Array<{ re: RegExp; reason: string }> = [
  { re: /\brm\s+-rf?\b/i, reason: 'Destructive filesystem deletion is permanently blocked.' },
  { re: /\bdd\s+if=/i, reason: 'Raw block-device writes can permanently brick the device.' },
  { re: /\bmkfs\b|\bformat\b/i, reason: 'Formatting partitions destroys user data and firmware.' },
  { re: /\bfastboot\s+(erase|flash|format|oem\s+unlock|flashing\s+unlock)\b/i, reason: 'Flashing, erasing, or unlocking partitions requires USB/OEM tools and explicit risk handling outside wireless ADB.' },
  { re: /--wipe_data\b|\bwipe\s+data\b|\bfactory.?reset\b/i, reason: 'Automatic factory wipes are permanently blocked to protect personal data.' },
  { re: /\bchmod\s+777\b|\bchown\b/i, reason: 'System permission tampering is blocked.' },
  { re: /\bsettings\s+put\s+global\s+device_provisioned\b/i, reason: 'Modifying provisioning flags can lock the device out of setup.' },
  { re: /\bsu\b|\bmagisk\b|\bsetenforce\s+0\b/i, reason: 'Root escalation and SELinux disabling are not permitted.' },
];

export function isValidIpv4Port(value: string): boolean {
  if (!IP_PORT_RE.test(value.trim())) return false;
  const [ip, portStr] = value.trim().split(':');
  const port = Number(portStr);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return false;
  return ip.split('.').every((octet) => {
    const n = Number(octet);
    return Number.isInteger(n) && n >= 0 && n <= 255;
  });
}

export function isValidPairCode(value: string): boolean {
  return PAIR_CODE_RE.test(value.trim());
}

export function tokenizeCommand(raw: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
    } else if (/\s/.test(ch) && !inSingle && !inDouble) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current.length > 0) {
    tokens.push(current);
  }
  return tokens;
}

export function validateAdbCommand(input: string): CommandValidationResult {
  const raw = input.trim();
  const normalized = raw.replace(/^adb\s+/i, '').trim();

  const reject = (
    reason: string,
    requirement: CommandValidationResult['requirement'] = 'BLOCKED',
    riskLevel: CommandValidationResult['riskLevel'] = 'blocked',
    plainExplanation = reason,
  ): CommandValidationResult => ({
    raw,
    normalized,
    argv: [],
    allowed: false,
    requiresConfirmation: false,
    riskLevel,
    requirement,
    category: 'Security Policy',
    reason,
    plainExplanation,
  });

  if (!normalized) {
    return reject('Enter an ADB command to validate.', 'WIRELESS_ADB', 'safe', 'No command provided yet.');
  }

  if (raw.length > 300) {
    return reject('Command exceeds maximum safe length (300 characters).');
  }

  if (SHELL_METACHAR_RE.test(raw)) {
    return reject(
      'Shell chaining, pipes, redirects, and subshells are blocked.',
      'BLOCKED',
      'blocked',
      'Only single, direct ADB commands are allowed so hidden actions cannot run on your phone.',
    );
  }

  for (const pattern of BLOCKED_PATTERNS) {
    if (pattern.re.test(normalized)) {
      return reject(pattern.reason, 'BLOCKED', 'blocked', pattern.reason);
    }
  }

  if (/^fastboot\b/i.test(raw)) {
    return reject(
      'Fastboot commands require a physical USB cable and bootloader mode.',
      'USB_ONLY',
      'restricted',
      'Fastboot cannot run over Wi-Fi Wireless Debugging. Connect via USB cable and use the official manufacturer tool.',
    );
  }

  if (/^(remount|root|disable-verity|enable-verity)\b/i.test(normalized)) {
    return reject(
      'This operation requires root privileges or an unlocked userdebug build.',
      'ROOT_REQUIRED',
      'restricted',
      'Standard retail Android phones do not permit remounting system partitions or starting adbd as root.',
    );
  }

  if (/^(sideload|backup|restore)\b/i.test(normalized)) {
    return reject(
      'Sideloading firmware requires USB access inside Recovery Mode.',
      'USB_ONLY',
      'restricted',
      'Wireless ADB disconnects when the phone enters Recovery Mode. Use a USB cable for OTA sideloads.',
    );
  }

  const tokens = tokenizeCommand(normalized);
  const head = tokens[0]?.toLowerCase() ?? '';

  // devices / version
  if (head === 'devices' && (tokens.length === 1 || (tokens.length === 2 && tokens[1] === '-l'))) {
    return {
      raw,
      normalized,
      argv: tokens,
      allowed: true,
      requiresConfirmation: false,
      riskLevel: 'safe',
      requirement: 'WIRELESS_ADB',
      category: 'Connection',
      reason: 'Read-only device discovery command.',
      plainExplanation: 'Lists all Android phones currently connected and authorized for ADB.',
    };
  }

  if (head === 'version' && tokens.length === 1) {
    return {
      raw,
      normalized,
      argv: ['version'],
      allowed: true,
      requiresConfirmation: false,
      riskLevel: 'safe',
      requirement: 'WIRELESS_ADB',
      category: 'Connection',
      reason: 'Read-only ADB client version check.',
      plainExplanation: 'Checks the version of the Android Debug Bridge installed on the host.',
    };
  }

  // Reboot modes (require explicit confirmation)
  if (head === 'reboot') {
    const target = tokens[1]?.toLowerCase();
    if (tokens.length === 1) {
      return {
        raw,
        normalized,
        argv: ['reboot'],
        allowed: true,
        requiresConfirmation: true,
        riskLevel: 'confirm',
        requirement: 'WIRELESS_ADB',
        category: 'Power Control',
        reason: 'Reboots the Android device into normal OS mode.',
        plainExplanation: 'Restarts your phone safely. Wireless Debugging will disconnect until the phone boots back up.',
      };
    }
    if (tokens.length === 2 && (target === 'recovery' || target === 'bootloader' || target === 'fastboot' || target === 'download')) {
      const isRecovery = target === 'recovery';
      return {
        raw,
        normalized,
        argv: ['reboot', target],
        allowed: true,
        requiresConfirmation: true,
        riskLevel: 'confirm',
        requirement: 'WIRELESS_ADB',
        category: 'Power Control',
        reason: `Reboots into ${target} mode. Note: wireless ADB disconnects once ${target} starts.`,
        plainExplanation: isRecovery
          ? 'Restarts the phone into Android Recovery Mode. Save unsaved work first — you will need physical buttons or USB inside Recovery.'
          : `Restarts the phone into ${target} mode. Note: flashing or unlocking from ${target} requires a physical USB cable and manufacturer tools.`,
      };
    }
    return reject('Unsupported reboot target.');
  }

  // Logcat read-only
  if (head === 'logcat') {
    const safeArgs = tokens.slice(1);
    const validLogcat =
      safeArgs.length <= 6 &&
      safeArgs.every((arg) => /^(-d|-v|time|brief|threadtime|-t|\d{1,4}|\*:[VDIWEFS]|--pid=\d+)$/.test(arg));
    if (validLogcat) {
      return {
        raw,
        normalized,
        argv: ['logcat', ...(safeArgs.includes('-d') ? [] : ['-d']), ...safeArgs],
        allowed: true,
        requiresConfirmation: false,
        riskLevel: 'safe',
        requirement: 'WIRELESS_ADB',
        category: 'System Logs',
        reason: 'Read-only bounded logcat dump.',
        plainExplanation: 'Reads recent system and app error logs to help diagnose crashes, freezes, or network errors.',
      };
    }
    if (safeArgs.includes('-c')) {
      return {
        raw,
        normalized,
        argv: ['logcat', '-c'],
        allowed: true,
        requiresConfirmation: true,
        riskLevel: 'confirm',
        requirement: 'WIRELESS_ADB',
        category: 'System Logs',
        reason: 'Clears the diagnostic logcat ring buffer.',
        plainExplanation: 'Clears old error logs so fresh errors are easier to isolate after a test or repair.',
      };
    }
    return reject('Logcat arguments restricted to bounded read-only flags (-d, -t N, -v brief/time, *:E).');
  }

  // Shell allowlist
  if (head === 'shell' && tokens.length >= 2) {
    const sub = tokens[1].toLowerCase();
    const rest = tokens.slice(2);

    if (sub === 'getprop' && (rest.length === 0 || (rest.length === 1 && PROP_KEY_RE.test(rest[0])))) {
      return {
        raw,
        normalized,
        argv: tokens,
        allowed: true,
        requiresConfirmation: false,
        riskLevel: 'safe',
        requirement: 'WIRELESS_ADB',
        category: 'Device Info',
        reason: 'Read-only Android system property query.',
        plainExplanation: 'Reads hardware model, Android version, security patch, or build details without changing anything.',
      };
    }

    const allowedDumpsys = new Set([
      'battery',
      'meminfo',
      'diskstats',
      'cpuinfo',
      'thermalservice',
      'wifi',
      'connectivity',
      'netstats',
      'activity',
      'package',
      'power',
      'display',
      'sensorservice',
      'telephony.registry',
    ]);
    if (sub === 'dumpsys' && rest.length >= 1 && rest.length <= 2 && allowedDumpsys.has(rest[0])) {
      if (rest.length === 2 && !/^(recents|processes|top|exit-info|batterystats|--checkin)$/.test(rest[1]) && !PACKAGE_NAME_RE.test(rest[1])) {
        return reject('Unsupported dumpsys sub-argument.');
      }
      return {
        raw,
        normalized,
        argv: tokens,
        allowed: true,
        requiresConfirmation: false,
        riskLevel: 'safe',
        requirement: 'WIRELESS_ADB',
        category: 'Telemetry',
        reason: `Read-only diagnostic dump of ${rest[0]}.`,
        plainExplanation: `Collects official Android diagnostic status for the ${rest[0]} subsystem.`,
      };
    }

    if (sub === 'df' && (rest.length === 0 || rest.every((r) => /^(-h|\/data|\/system|\/storage\/emulated\/0)$/.test(r)))) {
      return {
        raw,
        normalized,
        argv: tokens,
        allowed: true,
        requiresConfirmation: false,
        riskLevel: 'safe',
        requirement: 'WIRELESS_ADB',
        category: 'Storage',
        reason: 'Read-only storage capacity check.',
        plainExplanation: 'Checks free and used storage space on your phone partitions.',
      };
    }

    if (sub === 'uptime' && rest.length === 0) {
      return {
        raw,
        normalized,
        argv: ['shell', 'uptime'],
        allowed: true,
        requiresConfirmation: false,
        riskLevel: 'safe',
        requirement: 'WIRELESS_ADB',
        category: 'Performance',
        reason: 'Read-only uptime and load check.',
        plainExplanation: 'Shows how long the phone has been running since its last reboot.',
      };
    }

    if (sub === 'ping' && rest.length === 3 && rest[0] === '-c' && /^[1-5]$/.test(rest[1]) && HOST_RE.test(rest[2])) {
      return {
        raw,
        normalized,
        argv: tokens,
        allowed: true,
        requiresConfirmation: false,
        riskLevel: 'safe',
        requirement: 'WIRELESS_ADB',
        category: 'Network',
        reason: 'Bounded network reachability test (1–5 packets).',
        plainExplanation: `Tests whether the phone can reach ${rest[2]} and measures round-trip response time.`,
      };
    }

    if (sub === 'ip' && rest.length <= 2 && rest.every((r) => /^(addr|route|show|wlan0)$/.test(r))) {
      return {
        raw,
        normalized,
        argv: tokens,
        allowed: true,
        requiresConfirmation: false,
        riskLevel: 'safe',
        requirement: 'WIRELESS_ADB',
        category: 'Network',
        reason: 'Read-only network interface inspection.',
        plainExplanation: 'Displays the phone IP address and active network routes.',
      };
    }

    if (sub === 'pm') {
      const action = rest[0]?.toLowerCase();
      if (action === 'list' && rest[1] === 'packages' && rest.slice(2).every((f) => /^(-3|-s|-d|-e|-f)$/.test(f))) {
        return {
          raw,
          normalized,
          argv: tokens,
          allowed: true,
          requiresConfirmation: false,
          riskLevel: 'safe',
          requirement: 'WIRELESS_ADB',
          category: 'Packages',
          reason: 'Read-only installed app list.',
          plainExplanation: 'Lists apps installed on the device so you can spot problematic or disabled packages.',
        };
      }
      if (action === 'trim-caches' && rest.length === 2 && /^\d+[KMG]?$/i.test(rest[1])) {
        return {
          raw,
          normalized,
          argv: tokens,
          allowed: true,
          requiresConfirmation: true,
          riskLevel: 'confirm',
          requirement: 'WIRELESS_ADB',
          category: 'Cache',
          reason: 'Requests Android to trim disposable app caches (where permitted by OS version).',
          plainExplanation: 'Asks Android to clear temporary app cache files without deleting your photos, contacts, or logins. Note: some Android versions limit this command.',
        };
      }
      if (action === 'clear' && rest.length === 2 && PACKAGE_NAME_RE.test(rest[1])) {
        return {
          raw,
          normalized,
          argv: tokens,
          allowed: true,
          requiresConfirmation: true,
          riskLevel: 'confirm',
          requirement: 'WIRELESS_ADB',
          category: 'Packages',
          reason: `Resets all app data and cache for ${rest[1]}.`,
          plainExplanation: `Resets ${rest[1]} back to a fresh state. You may need to sign back in to that specific app.`,
        };
      }
      if ((action === 'enable' || action === 'disable-user') && rest.length >= 2) {
        const pkg = rest[rest.length - 1];
        if (PACKAGE_NAME_RE.test(pkg)) {
          return {
            raw,
            normalized,
            argv: tokens,
            allowed: true,
            requiresConfirmation: true,
            riskLevel: 'confirm',
            requirement: 'WIRELESS_ADB',
            category: 'Packages',
            reason: `${action === 'enable' ? 'Enables' : 'Safely disables (for user 0)'} package ${pkg}.`,
            plainExplanation:
              action === 'enable'
                ? `Re-enables ${pkg} so it can run normally again.`
                : `Turns off ${pkg} without uninstalling it, so you can re-enable it anytime if needed.`,
          };
        }
      }
      if (action === 'compile' && rest.includes('-f') && rest.includes('-m') && rest.some((r) => PACKAGE_NAME_RE.test(r))) {
        return {
          raw,
          normalized,
          argv: tokens,
          allowed: true,
          requiresConfirmation: true,
          riskLevel: 'confirm',
          requirement: 'WIRELESS_ADB',
          category: 'Performance',
          reason: 'Re-optimizes app ART bytecode profile for smoother launch speed.',
          plainExplanation: 'Recompiles the selected app bytecode to fix stuttering or slow launches after an Android update.',
        };
      }
    }

    if (sub === 'am' && rest[0] === 'force-stop' && rest.length === 2 && PACKAGE_NAME_RE.test(rest[1])) {
      return {
        raw,
        normalized,
        argv: tokens,
        allowed: true,
        requiresConfirmation: true,
        riskLevel: 'confirm',
        requirement: 'WIRELESS_ADB',
        category: 'Application',
        reason: `Force-stops running processes for ${rest[1]}.`,
        plainExplanation: `Closes ${rest[1]} immediately if it is frozen, draining battery, or stuck in the background.`,
      };
    }

    if (sub === 'settings' && rest[0] === 'get' && rest.length === 3 && /^(system|secure|global)$/.test(rest[1]) && PROP_KEY_RE.test(rest[2])) {
      return {
        raw,
        normalized,
        argv: tokens,
        allowed: true,
        requiresConfirmation: false,
        riskLevel: 'safe',
        requirement: 'WIRELESS_ADB',
        category: 'Settings',
        reason: 'Read-only system setting lookup.',
        plainExplanation: `Reads the current value of ${rest[1]}.${rest[2]} without making any changes.`,
      };
    }

    if (
      sub === 'settings' &&
      rest[0] === 'put' &&
      rest.length === 4 &&
      rest[1] === 'global' &&
      /^(window_animation_scale|transition_animation_scale|animator_duration_scale|private_dns_mode|private_dns_specifier|wifi_sleep_policy)$/.test(rest[2]) &&
      /^[a-zA-Z0-9._-]{1,64}$/.test(rest[3])
    ) {
      return {
        raw,
        normalized,
        argv: tokens,
        allowed: true,
        requiresConfirmation: true,
        riskLevel: 'confirm',
        requirement: 'WIRELESS_ADB',
        category: 'Settings',
        reason: `Updates safe global setting ${rest[2]} to ${rest[3]}.`,
        plainExplanation: `Adjusts ${rest[2]} to improve responsiveness or DNS stability. Reversible at any time.`,
      };
    }

    if (sub === 'svc' && rest.length === 2 && /^(wifi|data)$/.test(rest[0]) && /^(enable|disable)$/.test(rest[1])) {
      return {
        raw,
        normalized,
        argv: tokens,
        allowed: true,
        requiresConfirmation: true,
        riskLevel: 'confirm',
        requirement: 'WIRELESS_ADB',
        category: 'Network',
        reason: `Toggles ${rest[0]} radio ${rest[1]}. Disabling Wi-Fi drops wireless ADB!`,
        plainExplanation: `Turns ${rest[0]} ${rest[1]}. Be careful: turning off Wi-Fi disconnects Wireless Debugging immediately.`,
      };
    }

    if (sub === 'cmd' && rest[0] === 'package' && rest[1] === 'bg-dexopt-job' && rest.length === 2) {
      return {
        raw,
        normalized,
        argv: tokens,
        allowed: true,
        requiresConfirmation: true,
        riskLevel: 'confirm',
        requirement: 'WIRELESS_ADB',
        category: 'Performance',
        reason: 'Runs Android background ART dex optimization.',
        plainExplanation: 'Optimizes installed apps after an OS update to reduce lag and heat. May take several minutes.',
      };
    }

    if (sub === 'wm' && rest.length === 1 && /^(size|density)$/.test(rest[0])) {
      return {
        raw,
        normalized,
        argv: tokens,
        allowed: true,
        requiresConfirmation: false,
        riskLevel: 'safe',
        requirement: 'WIRELESS_ADB',
        category: 'Display',
        reason: 'Read-only display resolution/density inspection.',
        plainExplanation: 'Checks the current screen resolution and DPI scaling.',
      };
    }
  }

  return reject(
    'Command is not in the validated safe ADB allowlist.',
    'MANUAL_STEP',
    'restricted',
    'To protect your device from unintended changes, this console only executes validated, allowlisted ADB commands.',
  );
}
