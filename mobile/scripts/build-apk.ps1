param([string]$OutputRoot)
$ErrorActionPreference = 'Stop'
$taskWorkspace = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
if (!$OutputRoot) { $OutputRoot = $taskWorkspace }
if ($taskWorkspace.Length -gt 35) {
    $taskHash = [Convert]::ToHexString([System.Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($taskWorkspace))).Substring(0,8).ToLowerInvariant()
    $taskShortRoot = "C:\phb-$taskHash"
    $taskMarker = Join-Path $taskShortRoot '.proofhabit-source'
    if (Test-Path -LiteralPath $taskShortRoot) {
        if (!(Test-Path -LiteralPath $taskMarker) -or (Get-Content -LiteralPath $taskMarker -Raw).Trim() -ne $taskWorkspace) {
            throw 'The short build directory belongs to another task; refusing to overwrite it.'
        }
    } else {
        New-Item -ItemType Directory -Path $taskShortRoot | Out-Null
        Set-Content -LiteralPath $taskMarker -Value $taskWorkspace
        New-Item -ItemType Junction -Path (Join-Path $taskShortRoot '.build-tools') -Target (Join-Path $taskWorkspace '.build-tools') | Out-Null
    }
    & robocopy.exe (Join-Path $taskWorkspace 'mobile') (Join-Path $taskShortRoot 'mobile') /E /XD (Join-Path $taskWorkspace 'mobile/android') .git .expo .cxx .gradle /NFL /NDL /NJH /NJS /NP
    if ($LASTEXITCODE -ge 8) { throw 'Could not synchronize the isolated short-path build copy.' }
    & "$taskShortRoot\mobile\scripts\build-apk.ps1" -OutputRoot $OutputRoot
    return
}
$taskMobile = Join-Path $taskWorkspace 'mobile'
$taskTools = Join-Path $taskWorkspace '.build-tools'
$taskJava = Get-ChildItem (Join-Path $taskTools 'java') -Directory | Select-Object -First 1
if (!$taskJava) { throw 'Install the project-local JDK first.' }
$env:JAVA_HOME = $taskJava.FullName
$env:ANDROID_HOME = Join-Path $taskTools 'sdk'
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:GRADLE_USER_HOME = Join-Path $taskTools 'gradle'
$env:PATH = "$env:JAVA_HOME\bin;C:\Program Files\nodejs;$env:PATH"
$env:PROOFHABIT_SIGNING_FILE = Join-Path $taskTools 'signing.json'
if (!(Test-Path -LiteralPath $env:PROOFHABIT_SIGNING_FILE)) {
    $taskPassword = [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
    $taskKeystore = Join-Path $taskTools 'proofhabit-release.keystore'
    & "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -keystore $taskKeystore -alias proofhabit -keyalg RSA -keysize 2048 -validity 10000 -storepass $taskPassword -keypass $taskPassword -dname 'CN=ProofHabit Local, OU=Personal, O=ProofHabit, C=SG'
    if ($LASTEXITCODE -ne 0) { throw 'Signing key generation failed.' }
    @{storeFile=$taskKeystore;storePassword=$taskPassword;keyAlias='proofhabit';keyPassword=$taskPassword} | ConvertTo-Json | Set-Content -LiteralPath $env:PROOFHABIT_SIGNING_FILE
}
Push-Location $taskMobile
try {
    & 'C:\Program Files\nodejs\node.exe' node_modules/expo/bin/cli prebuild --no-install --platform android
    if ($LASTEXITCODE -ne 0) { throw 'Android prebuild failed.' }
    Push-Location android
    try {
        & .\gradlew.bat :app:assembleRelease '-PreactNativeArchitectures=arm64-v8a,armeabi-v7a' '-Dorg.gradle.internal.http.connectionTimeout=30000' '-Dorg.gradle.internal.http.socketTimeout=30000' --no-daemon --console=plain --max-workers=4 --build-cache --info
        if ($LASTEXITCODE -ne 0) { throw 'APK compilation failed.' }
    } finally { Pop-Location }
    $taskOutput = Join-Path $OutputRoot 'releases'
    $taskVersion = (Get-Content app.json -Raw | ConvertFrom-Json).expo.version
    $taskApkOutput = Join-Path $taskOutput "ProofHabit-$taskVersion.apk"
    New-Item -ItemType Directory -Force $taskOutput | Out-Null
    # SDK 57 can link a precompiled Expo library and silently omit local native patches.
    # Verify the custom recurring trigger is in DEX before publishing an APK.
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $taskArchive = [System.IO.Compression.ZipFile]::OpenRead((Join-Path $taskMobile 'android/app/build/outputs/apk/release/app-release.apk'))
    try {
        $taskRecurringTriggerFound = $false
        $taskAlarmServiceFound = $false
        $taskAlarmModuleFound = $false
        $taskAlarmActivityFound = $false
        $taskAlarmLifecycleFound = $false
        $taskAlarmSnoozeHandoffFound = $false
        $taskDatePickerFound = $false
        $taskAlarmStatusFound = $false
        $taskMultiAlarmFound = $false
        $taskPrivatePreviewFound = $false
        foreach ($taskEntry in $taskArchive.Entries) {
            if ($taskEntry.FullName -notmatch '^classes\d*\.dex$') { continue }
            $taskStream = $taskEntry.Open()
            $taskMemory = [System.IO.MemoryStream]::new()
            try {
                $taskStream.CopyTo($taskMemory)
                $taskDexText = [System.Text.Encoding]::UTF8.GetString($taskMemory.ToArray())
                if ($taskDexText.Contains('ProofHabitIntervalTrigger')) {
                    $taskRecurringTriggerFound = $true
                }
                if ($taskDexText.Contains('proofhabitalarm/AlarmService')) { $taskAlarmServiceFound = $true }
                if ($taskDexText.Contains('ProofHabitAlarmModule')) { $taskAlarmModuleFound = $true }
                if ($taskDexText.Contains('proofhabitalarm/AlarmActivity')) { $taskAlarmActivityFound = $true }
                if ($taskDexText.Contains('preserveUnfinishedRing')) { $taskAlarmLifecycleFound = $true }
                if ($taskDexText.Contains('mergeRingState')) { $taskAlarmSnoozeHandoffFound = $true }
                if ($taskDexText.Contains('RNDatePickerDialogFragment')) { $taskDatePickerFound = $true }
                if ($taskDexText.Contains('lastRestoredAt') -and $taskDexText.Contains('batteryUnrestricted')) { $taskAlarmStatusFound = $true }
                if ($taskDexText.Contains('ringingAll')) { $taskMultiAlarmFound = $true }
                if ($taskDexText.Contains('Unlock your phone to view this habit.')) { $taskPrivatePreviewFound = $true }
            } finally { $taskStream.Dispose(); $taskMemory.Dispose() }
        }
        if (-not $taskRecurringTriggerFound) { throw 'Recurring reminder trigger missing from APK. Build expo-notifications from source.' }
        if (-not ($taskAlarmServiceFound -and $taskAlarmModuleFound -and $taskAlarmActivityFound -and $taskAlarmLifecycleFound -and $taskAlarmSnoozeHandoffFound)) { throw 'Ringing alarm module, service, screen or lifecycle handling missing from APK.' }
        if (-not ($taskDatePickerFound -and $taskAlarmStatusFound)) { throw 'Native date picker or reminder diagnostics missing from APK.' }
        if (-not ($taskMultiAlarmFound -and $taskPrivatePreviewFound)) { throw 'Simultaneous alarm controls or private notification previews missing from APK.' }
    } finally { $taskArchive.Dispose() }
    Copy-Item -LiteralPath 'android/app/build/outputs/apk/release/app-release.apk' -Destination $taskApkOutput -Force
    & "$env:ANDROID_HOME\build-tools\36.0.0\apksigner.bat" verify --verbose $taskApkOutput
    if ($LASTEXITCODE -ne 0) { throw 'APK signature verification failed.' }
    Get-FileHash $taskApkOutput -Algorithm SHA256
} finally { Pop-Location }
