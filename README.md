# ProofHabit

React Native habit builder for Android/iOS. Tasks, occurrence history and saved proof photos stay on the phone. Users supply their own **Gemini or OpenRouter API key**. There is no Supabase project, backend or login.

The app implements recurring tasks, independent deadlines/history, notifications and native Android ringing alarms, photo proof, structured AI assessment, offline queue/retry, retention/deletion, and provider settings. See [SPECS.md](SPECS.md) for the current architecture; the earlier backend proposal is archived under docs and does not apply.

## Install the Android app

The standalone signed APK is [ProofHabit-1.0.10.apk](https://github.com/Purebloodhuman/proofhabit/releases/download/v1.0.10/ProofHabit-1.0.10.apk) (65.7 MB). Copy it to an Android 7.0+ ARM phone, open it in Files, allow installation from that Files app when Android asks, and install. Expo Go and a development server are not required. Enter your own Gemini/OpenRouter key in the app's Settings. Settings includes separate notification and ringing-alarm test buttons; each starts about five seconds later. Enable alarm timing and alarm screen access in Settings, and check the phone’s alarm volume.

Version 1.0.8 adds native date/time pickers, Same day / Next day deadline choices, a schedule summary in the habit’s time zone, and Settings → Reminder status & next alert. The status page reads saved native schedules, tracks alarm triggers/restores, and offers permission, volume, battery and schedule-repair controls. Foreground resume reconciles unfinished occurrences and schedules.

See [phone installation instructions](releases/INSTALL.md). Signature, APK alignment, embedded app code, SQLCipher libraries, and release permissions were checked. No phone was connected for a device smoke test.

## Run from source

```sh
cd mobile
npm install
npm run web                 # browser UI preview
```

For the real phone app, use a **development build**. Expo Go cannot open the SQLCipher-encrypted database.

```sh
npm run build:android       # requires Android SDK/JDK locally
npm run build:ios           # requires macOS/Xcode
npm start                  # connect your installed development client
```

Alternatively, use EAS with your own Expo account/signing setup:

```sh
npx eas-cli@latest build --platform android --profile preview
npx eas-cli@latest build --platform ios --profile development
```

The example app identifiers `com.proofhabit.app` should be replaced with identifiers you own before distribution. EAS builds may require account/signing setup and can incur service costs; no cloud build or store publication is started automatically.

On this Windows machine the default npm launcher pointed to a missing roaming installation. The working invocation is:

```powershell
$env:npm_config_prefix = 'C:\Program Files\nodejs'
& 'C:\Program Files\nodejs\node.exe' 'C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js' run web
```

## AI setup

Open **Settings → Photo verification**, choose a provider, enter a vision-capable model ID and your own API key, save it, and enable the provider's processing consent. Keys are stored in SecureStore on Android/iOS and are never bundled. Each queued submission keeps its original provider/model; changing the selector affects new submissions. Calls use your account and may incur provider charges.

Suggested model IDs are editable; model availability is controlled by the provider. OpenRouter requests schema-capable endpoints with data collection denied and no automatic route fallback. If no eligible route exists, the app shows a configuration error. Gemini unpaid/paid data-use terms differ; review your account before submitting personal photos.

No live inference was performed without a user's key. Tests mock the provider transport; mock responses are not used in the running app.

## Storage and reminders

- Native: SQLCipher database and AES-GCM private photo files, with generated encryption material in SecureStore. No application cloud backup. Android backup is disabled; an iOS config plugin excludes application private directories from backup.
- Web preview: unencrypted browser data and session-only credentials, with no native reminders. It is a UI development aid.
- Delete-retention photos: verified copies removed on result application; rejected/uncertain copies expire after 24 hours; queued/service-error copies after seven days. Cleanup needs app execution. Original gallery photos remain untouched. Provider retention is outside the app's control.
- Android alarms use the native ringing service and continue until dismissed, snoozed or completed. System sound, Focus, permissions, battery restrictions, force-stop, and finite scheduling capacity affect delivery. On Android, repeating reminders use a persistent native schedule with no attempt cap and continue until the occurrence is completed, even after due/legacy expiry. Reopen to generate future occurrences.

## Checks

```sh
cd mobile
npm run typecheck
npm run lint
npm test
npm run export             # bundles Android, iOS and web JavaScript/assets
node scripts/preview.cjs   # serves exported web preview at localhost:8081
```

An Expo export is not an APK/IPA. A signed Android release APK has now been compiled using project-local Java/Android tools; macOS/Xcode is still required for iOS compilation. Native device testing is required for camera/gallery permissions, SecureStore, background refresh, reboot handling and reminder delivery.

To rebuild the Android APK on this computer, run `mobile/scripts/build-apk.ps1` in PowerShell. It uses an isolated short-path build copy to avoid Windows native compiler path limits and writes the APK into `releases/`. Keep the private signing files in `.build-tools/` so subsequent APKs can update the installed app.

See [validation results and remaining release checks](docs/VALIDATION.md), including the 24 passing tests and outstanding upstream dependency advisories.



Version 1.0.9 improves habit notifications with names, dated deadlines and Complete/Snooze/Open actions. Photo-proof notifications offer Open/Snooze and keep proof required. Android lock-screen privacy now uses a private preview, separately from the new hide-names-in-all-alerts preference; phone privacy controls take precedence. The native alarm screen lists every ringing habit with independent actions and grouped notifications. One shared alarm tone continues while any habit remains ringing. Settings adds Test two alarms together. Saving/editing and habit details display the next saved phone alert; fingerprints check changed schedules and avoid confirming stale or blocked requests. Completed/deleted and stale edited messages are removed from the notification tray during reconciliation.


Version 1.0.10 redesigns Today and the habit editor. Today uses a compact progress header, readable deadlines and direct Complete/Add proof actions; completed and missed entries and the habit library are expandable. The editor groups Habit, Schedule and Reminder, offers common recurrence/reminder choices, and collapses advanced options while retaining existing values. Date/time controls use compact rows. Text contrast is stronger, and the existing alarm/notification behavior remains in place. Example browser previews are under artifacts/ui-1.0.10; they use isolated test data, not bundled sample habits.
