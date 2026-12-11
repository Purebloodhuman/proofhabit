# Install ProofHabit on Android

1. Copy `ProofHabit-1.0.10.apk` to your phone by USB, Quick Share, or another file transfer method you use.
2. On the phone, open the APK in your Files app. If Android asks, allow that Files app to install unknown apps, then choose Install.
3. Open ProofHabit. In Settings, choose Gemini or OpenRouter, enter your own API key, save it, and enable photo-processing consent if you want AI proof verification.
4. Allow notifications when creating a habit with reminders. Manual habits need no AI key.

This is a standalone personal-use release build: Expo Go, a PC, and a running development server are not needed after installation. Local habit data and proof photos remain on the phone. AI verification requires internet and sends the selected proof photo to the provider you choose.

The APK targets physical Android phones with ARM64 or ARMv7 processors and Android 7.0 or later. It is not a Play Store publication.

To rebuild on this computer after editing the app, run `mobile/scripts/build-apk.ps1` from PowerShell. Keep `.build-tools/proofhabit-release.keystore` and `.build-tools/signing.json` private and backed up: future updates need the same signing key. These files are excluded from Git and are not included in the APK. Uninstalling the app deletes its local data.


Version 1.0.2 removes the reminder-attempt limit. Repeating reminders continue every configured N minutes until completion; quiet hours and Android delivery restrictions still apply. Install over your existing app to preserve local habits and provider keys. Open the app once after updating so existing reminder requests are replaced. Do not uninstall or clear data.

Version 1.0.3 fixes the Today screen showing first-habit instructions when habits already exist but the selected date is empty. Install over the existing app.

Version 1.0.4 starts a new habit in its already-open completion window. For a daily 00:00–23:59 habit created during that window, choose First reminder → At start: the initial alert is scheduled shortly after saving, followed by every N minutes until completed. Quiet hours and Android restrictions can delay delivery. Install over the existing app and open once; an initial skipped window from earlier builds is recovered only if it is still open.

Version 1.0.5 adds **Test notification** and **Test alarm-style alert** in Settings → Reminders that fit your day → Try your alerts. Tap one, then switch to your home screen or lock your phone. A one-time alert is scheduled about five seconds later using the same Android notification channel as that reminder mode. Tests ignore app quiet hours, but follow phone sound, Do Not Disturb and delivery restrictions. Alarm-style is a sound-enabled notification. Tests do not complete or change habits. Install over the existing app to preserve your data.

Version 1.0.6 fixes reminder edits continuing at the old interval. Reminder changes apply to unfinished occurrences, clear their previous snooze, and replace the native timer before Save finishes. A changed repeat interval starts from the edit (30 minutes means the next repeat is scheduled 30 minutes later). Deadlines, proof rules, pending submissions and completed history are preserved. Opening this update also repairs old saved edits that left a stale timer; the new interval starts when repaired. Install over the existing app and open once.

Version 1.0.7 replaces Alarm-style with a native Android ringing alarm. Install over the current app, open it, then visit Settings → Alarm setup. Tap Allow alarm timing and enable Alarms & reminders access. Tap Allow alarm screen and enable full-screen alarms if your phone offers that switch. Use Open alarm volume settings to check that alarm volume is above zero. Return to ProofHabit and tap Test alarm; lock the phone and wait about five seconds. The alarm uses the system alarm tone (with a bundled fallback tone) and loops until stopped. The screen or alarm notification provides Dismiss and Snooze; normal manual habits also offer Complete habit. Photo-proof habits offer Open proof and still require verification. Dismiss stops the current ring, while configured repeats continue until completion. The screen may appear as a heads-up alert while the phone is unlocked; tap it to open the alarm controls. Do Not Disturb, audio focus and manufacturer restrictions can affect presentation or sound. Existing stored alarm habits are moved off the old notification channel into the native scheduler. No phone was connected for a physical audio/lock-screen smoke test.


Version 1.0.8 adds phone date/time pickers and Same day / Next day due-day buttons. More days preserves longer existing completion windows. Before saving, review the plain-language schedule and dated completion windows in the habit’s time zone. Quiet-hour times also use pickers. Install over the existing app and open once; do not uninstall or clear data.

In Settings → Reminder status & next alert, check saved phone schedules, alarm timing/screen access, alarm volume, notification access, quiet hours and battery optimization. Check & repair reminders rechecks schedules without resetting unchanged repeat anchors. Native alarm activity records the last actual trigger and schedule restore. A saved schedule confirms setup, not audible delivery.

For a phone reliability check: enable permissions, tap Test alarm and lock the phone; dismiss or snooze when it rings. Create a manual habit with one-minute repeats, leave the app, then confirm delivery. Edit to 30 minutes and check that the next alert changes; mark complete and confirm the native request disappears. Reboot while an upcoming habit is scheduled, open Reminder status afterward and check its restore timestamp. Do Not Disturb, force-stop and manufacturer battery/auto-start restrictions still apply. These physical checks were not run here because no phone/emulator is connected.


Version 1.0.9: install over the existing app and open once to replace old notification messages. Android notifications now show the habit name and deadline when details are allowed. In Settings, Hide task names on the lock screen uses the phone’s private preview controls; Hide task names in all alerts keeps every alert generic. Phone lock-screen privacy settings take precedence. Ringing alarms hide details in the native screen while locked when that preference is on; unlock to identify the habits. Native alarm metadata stores titles/deadline text locally for unlocked display unless all-alert hiding is enabled; provider keys/photos are not included.

Use Settings → Test two alarms together, then wait five seconds. The alarm screen should list Test habit 1 and Test habit 2, each with its own Dismiss and Snooze. Dismiss one: the other should keep ringing. Dismiss the remaining one to stop sound. These tests do not create or complete habits. Normal manual habits also offer Complete; proof habits offer Open proof. One shared tone plays while any habit remains ringing. The notification shade has individual alarm entries plus a summary when several ring together; your phone may still show only one popup.

After creating or editing, read the confirmation and the Your next reminder card in habit details. It reads the saved phone schedules, checks them against current policies, and shows permission/stale-schedule problems instead of falsely confirming an update. Check notification actions, simultaneous alarms, locked/unlocked privacy, interval edits and completion on your phone; no physical device was connected for these checks here.


Version 1.0.10 refreshes Today and the habit editor. Install over your current app and open once; do not uninstall or clear data. Today puts your progress and habits first, with quick Complete or Add proof actions. Expand Completed, Missed or Habit library to see additional entries. The editor now has Habit, Schedule and Reminder sections, compact date/time rows, Daily/Selected days/One time/Custom recurrence, and repeat choices including Custom for one-minute or other intervals. Advanced schedule, description/photo preferences, snooze/deadline options and date previews expand when needed. Existing configured limits and custom values are retained when editing. Photos requiring proof still cannot be completed manually.
