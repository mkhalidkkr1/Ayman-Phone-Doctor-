export interface KotlinModuleFile {
  path: string;
  filename: string;
  language: 'kotlin' | 'xml' | 'gradle';
  description: string;
  content: string;
}

export const KOTLIN_SOURCE_FILES: KotlinModuleFile[] = [
  {
    path: 'settings.gradle.kts',
    filename: 'settings.gradle.kts',
    language: 'gradle',
    description: 'Modular Android project structure linking core, adb, diagnostics, recovery, and UI layers.',
    content: `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "AymanPhoneDoctorAI"
include(":app")
include(":core:security")
include(":core:adb")
include(":core:diagnostics")
include(":core:recovery")
include(":feature:assistant")`,
  },
  {
    path: 'app/src/main/AndroidManifest.xml',
    filename: 'AndroidManifest.xml',
    language: 'xml',
    description: 'Least-privilege Android manifest enabling local network discovery for Wireless Debugging.',
    content: `<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.ACCESS_WIFI_STATE" />
    <uses-permission android:name="android.permission.CHANGE_WIFI_MULTICAST_STATE" />

    <application
        android:allowBackup="false"
        android:fullBackupContent="false"
        android:label="Ayman Phone Doctor AI"
        android:networkSecurityConfig="@xml/network_security_config"
        android:supportsRtl="true"
        android:theme="@style/Theme.AymanPhoneDoctor">
        <activity
            android:name=".MainActivity"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>`,
  },
  {
    path: 'core/security/CommandSafetyValidator.kt',
    filename: 'CommandSafetyValidator.kt',
    language: 'kotlin',
    description: 'Strict allowlist validator blocking destructive commands, shell chaining, and automatic factory wipes.',
    content: `package com.ayman.phonedoctor.core.security

enum class CapabilityRequirement {
    WIRELESS_ADB,
    USB_ONLY,
    ROOT_REQUIRED,
    OEM_TOOL,
    MANUAL_STEP,
    BLOCKED
}

enum class RiskLevel { SAFE, CONFIRM_REQUIRED, RESTRICTED, BLOCKED }

data class ValidationResult(
    val normalizedCommand: String,
    val argv: List<String>,
    val allowed: Boolean,
    val requiresConfirmation: Boolean,
    val riskLevel: RiskLevel,
    val requirement: CapabilityRequirement,
    val explanation: String
)

object CommandSafetyValidator {
    private val packageRegex = Regex("^[a-zA-Z][a-zA-Z0-9_]*(\\\\.[a-zA-Z0-9_]+)+$")
    private val shellMetaRegex = Regex("[;&|\`\$<>\\\\\\\\\\r\\n]")
    private val blockedPatterns = listOf(
        Regex("\\\\brm\\\\s+-rf?\\\\b", RegexOption.IGNORE_CASE) to "Filesystem deletion is permanently blocked.",
        Regex("\\\\bdd\\\\s+if=", RegexOption.IGNORE_CASE) to "Raw block writes can brick the device.",
        Regex("\\\\bmkfs\\\\b|\\\\bformat\\\\b", RegexOption.IGNORE_CASE) to "Partition formatting is blocked.",
        Regex("--wipe_data\\\\b|\\\\bfactory.?reset\\\\b", RegexOption.IGNORE_CASE) to "Automatic wipes are blocked to protect user data.",
        Regex("\\\\bfastboot\\\\s+(erase|flash|format|oem\\\\s+unlock)", RegexOption.IGNORE_CASE) to "Fastboot flashing requires USB and explicit OEM tools.",
        Regex("\\\\b(su|magisk|setenforce\\\\s+0)\\\\b", RegexOption.IGNORE_CASE) to "Root escalation is not allowed."
    )

    private val allowedDumpsys = setOf(
        "battery", "meminfo", "diskstats", "cpuinfo",
        "thermalservice", "wifi", "connectivity", "netstats",
        "activity", "package", "power", "display", "sensorservice"
    )

    fun validate(rawInput: String): ValidationResult {
        val raw = rawInput.trim().removePrefix("adb ").trim()
        if (raw.isEmpty()) {
            return ValidationResult(raw, emptyList(), false, false, RiskLevel.BLOCKED, CapabilityRequirement.BLOCKED, "Empty command.")
        }
        if (shellMetaRegex.containsMatchIn(raw)) {
            return ValidationResult(raw, emptyList(), false, false, RiskLevel.BLOCKED, CapabilityRequirement.BLOCKED, "Shell chaining and pipes are prohibited.")
        }
        blockedPatterns.firstOrNull { it.first.containsMatchIn(raw) }?.let {
            return ValidationResult(raw, emptyList(), false, false, RiskLevel.BLOCKED, CapabilityRequirement.BLOCKED, it.second)
        }
        if (raw.startsWith("fastboot", ignoreCase = true)) {
            return ValidationResult(raw, emptyList(), false, false, RiskLevel.RESTRICTED, CapabilityRequirement.USB_ONLY, "Fastboot requires USB cable and bootloader mode.")
        }

        val tokens = raw.split(Regex("\\\\s+")).filter { it.isNotBlank() }
        return when (tokens.firstOrNull()?.lowercase()) {
            "reboot" -> {
                val target = tokens.getOrNull(1)?.lowercase()
                val valid = target == null || target in setOf("recovery", "bootloader", "fastboot", "download")
                if (valid) ValidationResult(raw, tokens, true, true, RiskLevel.CONFIRM_REQUIRED, CapabilityRequirement.WIRELESS_ADB, "Requires confirmation; Wireless Debugging disconnects on reboot.")
                else ValidationResult(raw, emptyList(), false, false, RiskLevel.BLOCKED, CapabilityRequirement.BLOCKED, "Unsupported reboot target.")
            }
            "logcat" -> ValidationResult(raw, tokens, true, false, RiskLevel.SAFE, CapabilityRequirement.WIRELESS_ADB, "Read-only diagnostic log dump.")
            "shell" -> validateShell(raw, tokens)
            else -> ValidationResult(raw, emptyList(), false, false, RiskLevel.RESTRICTED, CapabilityRequirement.MANUAL_STEP, "Command is not in the safe ADB allowlist.")
        }
    }

    private fun validateShell(raw: String, tokens: List<String>): ValidationResult {
        val sub = tokens.getOrNull(1)?.lowercase() ?: return ValidationResult(raw, emptyList(), false, false, RiskLevel.BLOCKED, CapabilityRequirement.BLOCKED, "Missing shell subcommand.")
        return when (sub) {
            "getprop", "uptime" -> ValidationResult(raw, tokens, true, false, RiskLevel.SAFE, CapabilityRequirement.WIRELESS_ADB, "Read-only device property inspection.")
            "dumpsys" -> {
                val service = tokens.getOrNull(2)
                if (service in allowedDumpsys) ValidationResult(raw, tokens, true, false, RiskLevel.SAFE, CapabilityRequirement.WIRELESS_ADB, "Read-only dumpsys inspection for \$service.")
                else ValidationResult(raw, emptyList(), false, false, RiskLevel.RESTRICTED, CapabilityRequirement.MANUAL_STEP, "Unsupported dumpsys target.")
            }
            "pm" -> {
                val action = tokens.getOrNull(2)
                val pkg = tokens.lastOrNull().orEmpty()
                when {
                    action == "list" && tokens.getOrNull(3) == "packages" ->
                        ValidationResult(raw, tokens, true, false, RiskLevel.SAFE, CapabilityRequirement.WIRELESS_ADB, "Read-only package inventory.")
                    action == "trim-caches" && tokens.size == 4 ->
                        ValidationResult(raw, tokens, true, true, RiskLevel.CONFIRM_REQUIRED, CapabilityRequirement.WIRELESS_ADB, "Trims disposable caches where OS permits.")
                    action in setOf("clear", "enable", "disable-user") && packageRegex.matches(pkg) ->
                        ValidationResult(raw, tokens, true, true, RiskLevel.CONFIRM_REQUIRED, CapabilityRequirement.WIRELESS_ADB, "Modifies package \$pkg; requires explicit user authorization.")
                    else -> ValidationResult(raw, emptyList(), false, false, RiskLevel.RESTRICTED, CapabilityRequirement.MANUAL_STEP, "Package command not allowlisted.")
                }
            }
            "am" -> {
                val pkg = tokens.getOrNull(3).orEmpty()
                if (tokens.getOrNull(2) == "force-stop" && packageRegex.matches(pkg))
                    ValidationResult(raw, tokens, true, true, RiskLevel.CONFIRM_REQUIRED, CapabilityRequirement.WIRELESS_ADB, "Force-stops \$pkg.")
                else ValidationResult(raw, emptyList(), false, false, RiskLevel.RESTRICTED, CapabilityRequirement.MANUAL_STEP, "Activity Manager command not allowlisted.")
            }
            else -> ValidationResult(raw, emptyList(), false, false, RiskLevel.RESTRICTED, CapabilityRequirement.MANUAL_STEP, "Shell subcommand requires manual review.")
        }
    }
}`,
  },
  {
    path: 'core/adb/AdbConnectionManager.kt',
    filename: 'AdbConnectionManager.kt',
    language: 'kotlin',
    description: 'Handles Wireless Debugging TLS pairing, explicit authorization, and NSD discovery on Android 11+.',
    content: `package com.ayman.phonedoctor.core.adb

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

sealed interface ConnectionState {
    data object Disconnected : ConnectionState
    data class Discovered(val host: String, val port: Int, val serviceName: String) : ConnectionState
    data class Pairing(val host: String, val port: Int) : ConnectionState
    data class Authorized(val serial: String, val model: String, val transport: String) : ConnectionState
    data class Error(val message: String) : ConnectionState
}

class AdbConnectionManager(context: Context) {
    private val nsdManager = context.getSystemService(Context.NSD_SERVICE) as NsdManager
    private val _state = MutableStateFlow<ConnectionState>(ConnectionState.Disconnected)
    val state: StateFlow<ConnectionState> = _state.asStateFlow()

    private val ipv4PortRegex = Regex("^(\\\\d{1,3}\\\\.){3}\\\\d{1,3}:\\\\d{2,5}$")
    private val pairingCodeRegex = Regex("^\\\\d{6}$")

    fun startWirelessDiscovery() {
        val listener = object : NsdManager.DiscoveryListener {
            override fun onStartDiscoveryFailed(serviceType: String?, errorCode: Int) {
                _state.value = ConnectionState.Error("Discovery failed (code \$errorCode)")
            }
            override fun onStopDiscoveryFailed(serviceType: String?, errorCode: Int) = Unit
            override fun onDiscoveryStarted(serviceType: String?) = Unit
            override fun onDiscoveryStopped(serviceType: String?) = Unit
            override fun onServiceLost(serviceInfo: NsdServiceInfo?) = Unit
            override fun onServiceFound(serviceInfo: NsdServiceInfo) {
                nsdManager.resolveService(serviceInfo, object : NsdManager.ResolveListener {
                    override fun onResolveFailed(info: NsdServiceInfo?, code: Int) = Unit
                    override fun onServiceResolved(info: NsdServiceInfo) {
                        val host = info.host?.hostAddress ?: return
                        _state.value = ConnectionState.Discovered(host, info.port, info.serviceName)
                    }
                })
            }
        }
        nsdManager.discoverServices("_adb-tls-pairing._tcp.", NsdManager.PROTOCOL_DNS_SD, listener)
    }

    fun validatePairingInput(endpoint: String, sixDigitCode: String): Result<Pair<String, String>> {
        val cleanEndpoint = endpoint.trim()
        val cleanCode = sixDigitCode.trim()
        if (!ipv4PortRegex.matches(cleanEndpoint)) {
            return Result.failure(IllegalArgumentException("Enter valid IPv4:port from Wireless Debugging."))
        }
        if (!pairingCodeRegex.matches(cleanCode)) {
            return Result.failure(IllegalArgumentException("Pairing code must be exactly 6 digits."))
        }
        return Result.success(cleanEndpoint to cleanCode)
    }
}`,
  },
  {
    path: 'core/diagnostics/RepairVerificationEngine.kt',
    filename: 'RepairVerificationEngine.kt',
    language: 'kotlin',
    description: 'Captures before/after diagnostic snapshots and calculates real improvement deltas after every repair.',
    content: `package com.ayman.phonedoctor.core.diagnostics

data class DeviceSnapshot(
    val capturedAtEpochMs: Long,
    val manufacturer: String,
    val model: String,
    val androidVersion: String,
    val batteryLevelPct: Int?,
    val batteryTempC: Double?,
    val availableRamMb: Int?,
    val freeStorageGb: Double?,
    val crashCount: Int,
    val anrCount: Int
)

enum class DeltaOutcome { IMPROVED, UNCHANGED, WORSENED, UNAVAILABLE }

data class MetricComparison(
    val label: String,
    val unit: String,
    val before: Double?,
    val after: Double?,
    val delta: Double?,
    val outcome: DeltaOutcome
)

object RepairVerificationEngine {
    fun compare(before: DeviceSnapshot, after: DeviceSnapshot): List<MetricComparison> = listOf(
        diff("Battery Temp", "C", before.batteryTempC, after.batteryTempC, higherIsBetter = false),
        diff("Battery Level", "%", before.batteryLevelPct?.toDouble(), after.batteryLevelPct?.toDouble(), higherIsBetter = true),
        diff("Available RAM", "MB", before.availableRamMb?.toDouble(), after.availableRamMb?.toDouble(), higherIsBetter = true),
        diff("Free Storage", "GB", before.freeStorageGb, after.freeStorageGb, higherIsBetter = true),
        diff("Crash Events", "events", before.crashCount.toDouble(), after.crashCount.toDouble(), higherIsBetter = false),
        diff("ANR Freezes", "events", before.anrCount.toDouble(), after.anrCount.toDouble(), higherIsBetter = false)
    )

    private fun diff(label: String, unit: String, b: Double?, a: Double?, higherIsBetter: Boolean): MetricComparison {
        if (b == null || a == null) return MetricComparison(label, unit, b, a, null, DeltaOutcome.UNAVAILABLE)
        val delta = a - b
        val outcome = when {
            delta == 0.0 -> DeltaOutcome.UNCHANGED
            (higherIsBetter && delta > 0) || (!higherIsBetter && delta < 0) -> DeltaOutcome.IMPROVED
            else -> DeltaOutcome.WORSENED
        }
        return MetricComparison(label, unit, b, a, delta, outcome)
    }
}`,
  },
  {
    path: 'app/src/main/java/com/ayman/phonedoctor/ui/theme/DoctorTheme.kt',
    filename: 'DoctorTheme.kt',
    language: 'kotlin',
    description: 'Black and neon-green holographic Jetpack Compose Material 3 theme tokens.',
    content: `package com.ayman.phonedoctor.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val ObsidianBg = Color(0xFF030605)
val PanelSurface = Color(0xFF0A120E)
val NeonGreenPrimary = Color(0xFF22FF66)
val SoftPhosphorText = Color(0xFFECFDF5)
val MutedSageText = Color(0xFF9AB0A3)
val WarningAmber = Color(0xFFFBBF24)
val CriticalRose = Color(0xFFFB7185)

private val DoctorDarkColors = darkColorScheme(
    primary = NeonGreenPrimary,
    onPrimary = Color(0xFF031107),
    background = ObsidianBg,
    onBackground = SoftPhosphorText,
    surface = PanelSurface,
    onSurface = SoftPhosphorText,
    surfaceVariant = Color(0xFF0F1A15),
    onSurfaceVariant = MutedSageText,
    error = CriticalRose
)

@Composable
fun AymanDoctorTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = DoctorDarkColors,
        content = content
    )
}`,
  },
  {
    path: 'app/src/main/java/com/ayman/phonedoctor/MainActivity.kt',
    filename: 'MainActivity.kt',
    language: 'kotlin',
    description: 'Jetpack Compose entry point wiring holographic scan view, pairing prompt, and safe confirmation gate.',
    content: `package com.ayman.phonedoctor

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.ayman.phonedoctor.core.security.CommandSafetyValidator
import com.ayman.phonedoctor.ui.theme.AymanDoctorTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            AymanDoctorTheme {
                Surface(modifier = Modifier.fillMaxSize()) {
                    DoctorHomeScreen()
                }
            }
        }
    }
}

@Composable
fun DoctorHomeScreen() {
    var commandInput by remember { mutableStateOf("adb shell dumpsys battery") }
    val validation = remember(commandInput) { CommandSafetyValidator.validate(commandInput) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Text("Ayman Phone Doctor AI", style = MaterialTheme.typography.headlineSmall)
        Text(
            "Explicit Wireless Debugging pairing and validated repair console.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        OutlinedTextField(
            value = commandInput,
            onValueChange = { commandInput = it },
            label = { Text("ADB Command") },
            modifier = Modifier.fillMaxWidth()
        )
        Text(
            text = "\${validation.requirement} — \${validation.explanation}",
            style = MaterialTheme.typography.bodySmall,
            color = if (validation.allowed) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error
        )
        Button(
            onClick = { /* Route through explicit confirmation dialog before executing via paired ADB transport */ },
            enabled = validation.allowed
        ) {
            Text(if (validation.requiresConfirmation) "Request Authorization" else "Run Read-Only Check")
        }
    }
}`,
  },
];
