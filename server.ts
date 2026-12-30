import 'dotenv/config';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import express from 'express';
import { GoogleGenAI } from '@google/genai';
import {
  isValidIpv4Port,
  isValidPairCode,
  validateAdbCommand,
} from './src/shared/commandValidator.ts';
import { getManufacturerProfile } from './src/shared/deviceKnowledge.ts';
import { parseDiagnosticOutput } from './src/shared/diagnosticParser.ts';
import type { AdbDeviceInfo, DiagnosticFinding } from './src/shared/types.ts';

const execFileAsync = promisify(execFile);

const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Shared server-side Gemini client
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// In-memory session authorization tokens for ADB mutations (never persisted to disk)
const authorizedTokens = new Map<string, { createdAt: number; label: string }>();

function issueSessionToken(label: string): string {
  const token = crypto.randomBytes(24).toString('hex');
  authorizedTokens.set(token, { createdAt: Date.now(), label });
  return token;
}

function isTokenValid(authHeader: string | undefined): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice('Bearer '.length).trim();
  const entry = authorizedTokens.get(token);
  if (!entry) return false;
  // 4-hour TTL
  if (Date.now() - entry.createdAt > 4 * 60 * 60 * 1000) {
    authorizedTokens.delete(token);
    return false;
  }
  return true;
}

async function runAdb(args: string[], timeoutMs = 15000): Promise<{ stdout: string; stderr: string }> {
  const result = await execFileAsync('adb', args, {
    timeout: timeoutMs,
    maxBuffer: 2 * 1024 * 1024,
    windowsHide: true,
  });
  return {
    stdout: String(result.stdout ?? ''),
    stderr: String(result.stderr ?? ''),
  };
}

async function checkAdbAvailability(): Promise<{ available: boolean; version: string | null }> {
  try {
    const { stdout } = await runAdb(['version'], 4000);
    const firstLine = stdout.split(/\r?\n/)[0]?.trim() || 'adb available';
    return { available: true, version: firstLine };
  } catch {
    return { available: false, version: null };
  }
}

function parseDevicesOutput(output: string): AdbDeviceInfo[] {
  const lines = output.split(/\r?\n/).slice(1);
  const devices: AdbDeviceInfo[] = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const parts = line.split(/\s+/);
    const serial = parts[0];
    const state = parts[1] ?? 'unknown';
    if (!serial) continue;
    const modelMatch = line.match(/model:(\S+)/);
    const deviceMatch = line.match(/device:(\S+)/);
    const productMatch = line.match(/product:(\S+)/);
    const transportMatch = line.match(/transport_id:(\S+)/);
    const connectionType: AdbDeviceInfo['connectionType'] =
      serial.includes(':') || serial.includes('_adb-tls-connect')
        ? 'wireless'
        : serial.length > 0
          ? 'usb'
          : 'unknown';
    devices.push({
      serial,
      state,
      model: modelMatch?.[1]?.replace(/_/g, ' '),
      device: deviceMatch?.[1],
      product: productMatch?.[1],
      transportId: transportMatch?.[1],
      connectionType,
    });
  }
  return devices;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const message = err instanceof Error ? err.message : 'AI service request failed.';
  if (/GEMINI_API_KEY is not configured/i.test(message)) {
    return { status: 503, message: 'Server AI key is not configured. Check Settings > Secrets.' };
  }
  if (/403|PERMISSION_DENIED|API_KEY_INVALID/i.test(message)) {
    return { status: 403, message: 'Gemini API authentication failed. Check the key in Settings > Secrets.' };
  }
  if (/429|RESOURCE_EXHAUSTED/i.test(message)) {
    return { status: 429, message: 'AI quota reached. Please wait briefly and try again.' };
  }
  return { status: 500, message };
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // ---------------------------------------------------------------------------
  // ADB BRIDGE ROUTES
  // ---------------------------------------------------------------------------

  app.get('/api/bridge/status', async (req, res) => {
    const adb = await checkAdbAvailability();
    const authorized = isTokenValid(req.headers.authorization);
    if (!adb.available) {
      res.json({
        adbAvailable: false,
        adbVersion: null,
        hostMessage:
          'Local ADB binary not installed on this cloud host. Run this app locally with Android Platform-Tools installed for live Wireless Debugging, or paste real adb dumpsys / logcat output for AI diagnostics.',
        devices: [],
        authorized,
        activeSerial: null,
      });
      return;
    }

    try {
      const { stdout } = await runAdb(['devices', '-l'], 6000);
      const devices = parseDevicesOutput(stdout);
      const online = devices.find((d) => d.state === 'device') ?? null;
      res.json({
        adbAvailable: true,
        adbVersion: adb.version,
        hostMessage: online
          ? `Connected to ${online.model || online.serial} (${online.connectionType}).`
          : 'ADB bridge ready. Pair or connect an Android device over Wi-Fi Wireless Debugging or USB.',
        devices,
        authorized,
        activeSerial: online?.serial ?? null,
      });
    } catch (err) {
      res.json({
        adbAvailable: true,
        adbVersion: adb.version,
        hostMessage: err instanceof Error ? err.message : 'Unable to query ADB daemon.',
        devices: [],
        authorized,
        activeSerial: null,
      });
    }
  });

  app.post('/api/bridge/authorize', (req, res) => {
    const label = typeof req.body?.label === 'string' ? req.body.label.slice(0, 64) : 'operator-session';
    const token = issueSessionToken(label);
    res.json({ authorized: true, token, expiresInMinutes: 240 });
  });

  app.post('/api/bridge/validate', (req, res) => {
    const command = typeof req.body?.command === 'string' ? req.body.command : '';
    const validation = validateAdbCommand(command);
    res.json(validation);
  });

  app.post('/api/bridge/pair', async (req, res) => {
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : '';
    const pairCode = typeof req.body?.pairCode === 'string' ? req.body.pairCode.trim() : '';

    if (!isValidIpv4Port(endpoint)) {
      res.status(400).json({ ok: false, error: 'Enter a valid IPv4 address and pairing port (e.g. 192.168.1.42:37123).' });
      return;
    }
    if (!isValidPairCode(pairCode)) {
      res.status(400).json({ ok: false, error: 'Pairing code must be exactly 6 digits.' });
      return;
    }

    const adb = await checkAdbAvailability();
    if (!adb.available) {
      res.status(503).json({
        ok: false,
        error: 'ADB binary is not installed on this server host. To pair a physical phone, run Ayman Phone Doctor AI on your local PC with Android platform-tools installed.',
      });
      return;
    }

    try {
      const { stdout, stderr } = await runAdb(['pair', endpoint, pairCode], 15000);
      const token = issueSessionToken(`paired:${endpoint}`);
      res.json({
        ok: /successfully paired/i.test(stdout + stderr),
        output: (stdout + stderr).trim(),
        token,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'ADB pairing failed.',
      });
    }
  });

  app.post('/api/bridge/connect', async (req, res) => {
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : '';
    if (!isValidIpv4Port(endpoint)) {
      res.status(400).json({ ok: false, error: 'Enter a valid IPv4 address and Wireless Debugging port (e.g. 192.168.1.42:41289).' });
      return;
    }

    const adb = await checkAdbAvailability();
    if (!adb.available) {
      res.status(503).json({
        ok: false,
        error: 'ADB binary is not installed on this server host. Install Android platform-tools locally and start this server to connect directly over Wi-Fi.',
      });
      return;
    }

    try {
      const { stdout, stderr } = await runAdb(['connect', endpoint], 12000);
      const output = (stdout + stderr).trim();
      const connected = /connected to/i.test(output) && !/cannot connect/i.test(output);
      res.json({ ok: connected, output });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'ADB connect failed.',
      });
    }
  });

  app.post('/api/bridge/disconnect', async (req, res) => {
    const serial = typeof req.body?.serial === 'string' ? req.body.serial.trim() : '';
    if (serial && !isValidIpv4Port(serial) && !/^[a-zA-Z0-9._:-]{3,80}$/.test(serial)) {
      res.status(400).json({ ok: false, error: 'Invalid device identifier.' });
      return;
    }
    const adb = await checkAdbAvailability();
    if (!adb.available) {
      res.status(503).json({ ok: false, error: 'ADB binary is not installed on this host.' });
      return;
    }
    try {
      const args = serial ? ['disconnect', serial] : ['disconnect'];
      const { stdout, stderr } = await runAdb(args, 8000);
      res.json({ ok: true, output: (stdout + stderr).trim() });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Disconnect failed.' });
    }
  });

  app.post('/api/bridge/scan', async (req, res) => {
    const serial = typeof req.body?.serial === 'string' ? req.body.serial.trim() : '';
    const adb = await checkAdbAvailability();
    if (!adb.available) {
      res.status(503).json({
        ok: false,
        error: 'Live ADB scan requires Android platform-tools (adb) on the host running this server. Paste real dumpsys/getprop/logcat output in the Diagnostic tab to analyze immediately.',
      });
      return;
    }

    const prefix = serial && /^[a-zA-Z0-9._:-]{3,80}$/.test(serial) ? ['-s', serial] : [];
    try {
      const commands = [
        ['shell', 'getprop'],
        ['shell', 'dumpsys', 'battery'],
        ['shell', 'dumpsys', 'meminfo'],
        ['shell', 'df', '-h', '/data'],
        ['shell', 'dumpsys', 'wifi'],
        ['shell', 'pm', 'list', 'packages', '-3'],
        ['logcat', '-d', '-t', '120', '-v', 'brief'],
      ];
      const chunks: string[] = [];
      for (const cmd of commands) {
        try {
          const { stdout } = await runAdb([...prefix, ...cmd], 12000);
          chunks.push(`=== ${cmd.join(' ')} ===\n${stdout.slice(0, 12000)}`);
        } catch (subErr) {
          chunks.push(`=== ${cmd.join(' ')} ===\n[Error: ${subErr instanceof Error ? subErr.message : 'failed'}]`);
        }
      }
      const combined = chunks.join('\n\n');
      const snapshot = parseDiagnosticOutput(combined, 'live-adb');
      res.json({ ok: true, snapshot, rawOutput: combined });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Live scan failed.' });
    }
  });

  app.post('/api/bridge/execute', async (req, res) => {
    const command = typeof req.body?.command === 'string' ? req.body.command : '';
    const confirmed = req.body?.confirmed === true;
    const serial = typeof req.body?.serial === 'string' ? req.body.serial.trim() : '';

    const validation = validateAdbCommand(command);
    if (!validation.allowed) {
      res.status(403).json({
        ok: false,
        blocked: true,
        validation,
        error: validation.reason,
      });
      return;
    }

    if (validation.requiresConfirmation) {
      if (!isTokenValid(req.headers.authorization)) {
        res.status(401).json({
          ok: false,
          validation,
          error: 'Explicit session authorization required before executing modifying or power commands.',
        });
        return;
      }
      if (!confirmed) {
        res.status(409).json({
          ok: false,
          requiresConfirmation: true,
          validation,
          error: 'Explicit user confirmation required before executing this command.',
        });
        return;
      }
    }

    const adb = await checkAdbAvailability();
    if (!adb.available) {
      res.status(503).json({
        ok: false,
        validation,
        error: 'Command passed security validation, but live execution requires ADB installed on the local server host.',
      });
      return;
    }

    const prefix =
      serial && /^[a-zA-Z0-9._:-]{3,80}$/.test(serial) && validation.argv[0] !== 'devices' && validation.argv[0] !== 'version'
        ? ['-s', serial]
        : [];

    try {
      const { stdout, stderr } = await runAdb([...prefix, ...validation.argv], 20000);
      res.json({
        ok: true,
        validation,
        output: (stdout || stderr || 'Command completed with no output.').trim().slice(0, 30000),
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        validation,
        error: err instanceof Error ? err.message : 'ADB command execution failed.',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // GEMINI AI ROUTES (server-side only, store: false)
  // ---------------------------------------------------------------------------

  app.post('/api/ai/diagnose', async (req, res) => {
    try {
      const manufacturerId = typeof req.body?.manufacturerId === 'string' ? req.body.manufacturerId : 'samsung';
      const symptoms = typeof req.body?.symptoms === 'string' ? req.body.symptoms.trim().slice(0, 4000) : '';
      const rawOutput = typeof req.body?.rawOutput === 'string' ? req.body.rawOutput.trim().slice(0, 24000) : '';

      if (!symptoms && !rawOutput) {
        res.status(400).json({ error: 'Provide device symptoms or paste real ADB diagnostic output to run analysis.' });
        return;
      }

      const profile = getManufacturerProfile(manufacturerId);
      const snapshot = rawOutput ? parseDiagnosticOutput(rawOutput, 'pasted-output', profile.name) : null;

      const ai = getGeminiClient();
      const prompt = [
        `You are Ayman Phone Doctor AI, an expert Android diagnostic engineer.`,
        `Analyze the following Android device data and/or symptoms for ${profile.name} (${profile.uiSkin}).`,
        `Rules:`,
        `1. Identify real issues across: Hardware, Software, Application, Performance, Network, Operating System.`,
        `2. For EVERY finding, classify requirement honestly as one of: WIRELESS_ADB, USB_ONLY, ROOT_REQUIRED, OEM_TOOL, MANUAL_STEP.`,
        `3. NEVER falsely claim wireless ADB can repair corrupted firmware, dead bootloaders, eMMC/UFS storage failure, cracked screens, or damaged batteries.`,
        `4. Only suggest safe, read-only or reversible standard ADB commands (no rm -rf, no dd, no fastboot erase/flash, no factory wipes).`,
        `5. Explain every issue in clear, plain everyday language with concrete step-by-step instructions.`,
        `Manufacturer specifics: Recovery=${profile.recoveryKeyCombo}. Official tool=${profile.officialOemTool}.`,
        snapshot ? `Parsed snapshot summary: ${snapshot.rawSummary}` : '',
        symptoms ? `User-reported symptoms:\n${symptoms}` : '',
        rawOutput ? `Raw ADB output excerpt:\n${rawOutput.slice(0, 14000)}` : '',
      ].filter(Boolean).join('\n\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              deviceSummary: { type: 'string' },
              overallStatus: { type: 'string', enum: ['healthy', 'attention', 'critical'] },
              executiveSummary: { type: 'string' },
              limitationsNote: { type: 'string' },
              findings: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    category: {
                      type: 'string',
                      enum: ['Hardware', 'Software', 'Application', 'Performance', 'Network', 'Operating System'],
                    },
                    severity: {
                      type: 'string',
                      enum: ['critical', 'warning', 'info', 'nominal'],
                    },
                    title: { type: 'string' },
                    plainSummary: { type: 'string' },
                    technicalEvidence: { type: 'string' },
                    requirement: {
                      type: 'string',
                      enum: ['WIRELESS_ADB', 'USB_ONLY', 'ROOT_REQUIRED', 'OEM_TOOL', 'MANUAL_STEP'],
                    },
                    possibleFix: { type: 'string' },
                    suggestedCommand: { type: 'string' },
                    stepByStep: {
                      type: 'array',
                      items: { type: 'string' },
                    },
                  },
                  required: [
                    'category',
                    'severity',
                    'title',
                    'plainSummary',
                    'technicalEvidence',
                    'requirement',
                    'possibleFix',
                    'suggestedCommand',
                    'stepByStep',
                  ],
                },
              },
            },
            required: ['deviceSummary', 'overallStatus', 'executiveSummary', 'limitationsNote', 'findings'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      const rawFindings: DiagnosticFinding[] = Array.isArray(parsed.findings) ? parsed.findings : [];
      const validatedFindings: DiagnosticFinding[] = rawFindings.map((f, idx) => ({
        ...f,
        id: `finding_${Date.now()}_${idx}`,
        validation: f.suggestedCommand ? validateAdbCommand(f.suggestedCommand) : undefined,
      }));

      res.json({
        snapshot,
        report: {
          id: `rep_${Date.now()}`,
          generatedAt: new Date().toISOString(),
          manufacturer: profile.name,
          deviceSummary: parsed.deviceSummary || `${profile.name} diagnostic inspection`,
          overallStatus: parsed.overallStatus || 'attention',
          executiveSummary: parsed.executiveSummary || 'Diagnostic inspection completed.',
          limitationsNote:
            parsed.limitationsNote ||
            'Wireless ADB cannot flash corrupted firmware, unlock bootloaders, or repair physical hardware damage.',
          findings: validatedFindings,
        },
      });
    } catch (err) {
      const mapped = formatGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/ai/log-analyze', async (req, res) => {
    try {
      const logs = typeof req.body?.logs === 'string' ? req.body.logs.trim().slice(0, 20000) : '';
      const manufacturerId = typeof req.body?.manufacturerId === 'string' ? req.body.manufacturerId : 'samsung';
      if (!logs) {
        res.status(400).json({ error: 'Paste or capture logcat output to analyze.' });
        return;
      }
      const profile = getManufacturerProfile(manufacturerId);
      const ai = getGeminiClient();

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `Analyze this Android logcat excerpt from a ${profile.name} (${profile.uiSkin}) phone. Group errors into plain-language findings, name offending packages if visible, state whether each needs Wireless ADB / USB / OEM tool / Manual step, and avoid inventing logs that are not present.\n\nLOGCAT:\n${logs}`,
        system_instruction:
          'You are a careful Android systems engineer. Write concise, structured plain-language explanations with exact package/component citations only when they appear in the input logs.',
        store: false,
      });

      res.json({ analysis: interaction.output_text || 'No analysis returned.' });
    } catch (err) {
      const mapped = formatGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/ai/recovery-plan', async (req, res) => {
    try {
      const manufacturerId = typeof req.body?.manufacturerId === 'string' ? req.body.manufacturerId : 'samsung';
      const symptom = typeof req.body?.symptom === 'string' ? req.body.symptom.trim().slice(0, 400) : '';
      const extraDetails = typeof req.body?.extraDetails === 'string' ? req.body.extraDetails.trim().slice(0, 1500) : '';

      if (!symptom) {
        res.status(400).json({ error: 'Select or describe a boot or recovery symptom.' });
        return;
      }
      const profile = getManufacturerProfile(manufacturerId);
      const ai = getGeminiClient();

      const prompt = [
        `Create a safe, honest recovery guide for ${profile.name} (${profile.uiSkin}).`,
        `Symptom: ${symptom}`,
        extraDetails ? `Extra context: ${extraDetails}` : '',
        `Verified manufacturer facts:`,
        `- Recovery Mode keys: ${profile.recoveryKeyCombo}`,
        `- Fastboot/Download keys: ${profile.fastbootOrDownloadCombo}`,
        `- Safe Mode: ${profile.safeModeSteps}`,
        `- Official OEM Tool: ${profile.officialOemTool} (${profile.oemToolNote})`,
        `- Bootloader note: ${profile.bootloaderNote}`,
        `Rules: Be 100% honest about whether Wireless ADB can help (usually NO if the device cannot boot or is stuck on logo/fastboot). Never recommend destructive wipes automatically.`,
      ].filter(Boolean).join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              manufacturer: { type: 'string' },
              symptom: { type: 'string' },
              likelyCauses: { type: 'array', items: { type: 'string' } },
              severity: { type: 'string', enum: ['software-recoverable', 'advanced-recovery', 'service-center'] },
              canWirelessAdbHelp: { type: 'boolean' },
              wirelessRealityCheck: { type: 'string' },
              dataSafetyWarning: { type: 'string' },
              whenToVisitServiceCenter: { type: 'string' },
              orderedSteps: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    step: { type: 'integer' },
                    title: { type: 'string' },
                    instruction: { type: 'string' },
                    requirement: {
                      type: 'string',
                      enum: ['WIRELESS_ADB', 'USB_ONLY', 'ROOT_REQUIRED', 'OEM_TOOL', 'MANUAL_STEP'],
                    },
                    warning: { type: 'string' },
                  },
                  required: ['step', 'title', 'instruction', 'requirement'],
                },
              },
            },
            required: [
              'manufacturer',
              'symptom',
              'likelyCauses',
              'severity',
              'canWirelessAdbHelp',
              'wirelessRealityCheck',
              'orderedSteps',
              'dataSafetyWarning',
              'whenToVisitServiceCenter',
            ],
          },
        },
      });

      const plan = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json({ plan });
    } catch (err) {
      const mapped = formatGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/ai/assistant', async (req, res) => {
    try {
      const messages = Array.isArray(req.body?.messages) ? req.body.messages.slice(-12) : [];
      const manufacturerId = typeof req.body?.manufacturerId === 'string' ? req.body.manufacturerId : 'samsung';
      const contextSummary = typeof req.body?.contextSummary === 'string' ? req.body.contextSummary.slice(0, 6000) : '';

      if (messages.length === 0) {
        res.status(400).json({ error: 'Enter a question for the AI assistant.' });
        return;
      }

      const profile = getManufacturerProfile(manufacturerId);
      const ai = getGeminiClient();

      const inputSteps = messages
        .filter((m: { role?: string; content?: string }) => typeof m?.content === 'string' && m.content.trim().length > 0)
        .map((m: { role?: string; content: string }) => ({
          type: m.role === 'assistant' ? 'model_output' : 'user_input',
          content: [{ type: 'text', text: m.content.slice(0, 3000) }],
        }));

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: inputSteps,
        system_instruction: [
          `You are Ayman Phone Doctor AI, a patient and technically accurate Android repair assistant.`,
          `Active device brand: ${profile.name} (${profile.uiSkin}). Official OEM tool: ${profile.officialOemTool}.`,
          contextSummary ? `Current diagnostic context:\n${contextSummary}` : '',
          `Explain every problem in simple language with clear numbered steps.`,
          `Always state clearly when a step needs USB access, root access, an official manufacturer tool, or physical hardware repair.`,
          `Never recommend destructive commands without explicit backup warnings. Never fabricate sensor readings.`,
        ].filter(Boolean).join('\n'),
        store: false,
      });

      res.json({ reply: interaction.output_text || 'I could not generate a reply for that question.' });
    } catch (err) {
      const mapped = formatGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'ayman-phone-doctor-ai' });
  });

  // Static / Vite middleware
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const srcAssetsDir = path.resolve(distDir, 'src/assets');
    if (fs.existsSync(srcAssetsDir)) {
      app.use('/src/assets', express.static(srcAssetsDir));
    }
    app.use(express.static(distDir));
    app.use((req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ayman Phone Doctor AI listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
