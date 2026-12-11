# ProofHabit — Local Phone / BYOK MVP

Version 2.0 · 2026-10-04. This replaces the original server-based design, preserved in `docs/SPECS-original-backend-reference.md`. User-approved changes: complete mobile MVP, both Gemini and OpenRouter selectable, each user brings their own key, all application data local, no Supabase/account/backend. Photos still travel to the selected AI provider for assessment. Original shared developer secrets must never be embedded in builds; user-entered personal keys necessarily exist on that user's device.

## 1. Product overview
React Native/TypeScript Android/iOS habit app with independent scheduled occurrences, optional photo evidence, and reminders. An image match does not prove ingestion, elapsed duration, freshness or identity. Brand: teal lens/checkmark, dark ink, warm off-white, clear typography, text/icon statuses.

## 2. Goals
Offline management/history, durable queue, no false evidence rejection for service errors, secure local credentials, explicit provider consent, understandable recurrence, and truthful reminder capabilities.

## 3. Platforms
Expo SDK 57 development builds / React Native 0.86 / React 19.2. Android 7+ / iOS 16.4+ per selected SDK; native physical-device tests required. Windows supports Android tooling/EAS initiation; local iOS build needs macOS/Xcode. Web is a secondary preview with browser persistence, session-only keys, and no native notification/encryption claims.

## 4. Core features
Task CRUD/pause/archive/delete; one-time/minute/hour/day/weekday/week/custom recurrence; deadlines/expiry/grace; bounded reminders/snooze; camera/gallery preview; structured AI proof; both provider adapters; BYOK/model configuration; retained photo history; offline retries/settings/onboarding/data deletion.

## 5. MVP scope
All core features. Alarm preference is a clearly labeled high-importance/sound notification fallback, approximate and system-controlled; no continuous ringing/full-screen takeover/silent override. Proof tasks cannot manually complete. No cloud storage or task sync.

## 6. Future scope
AlarmKit/native ringing, accounts/sync, widgets, calendar/statistics/gamification/social are excluded. No hidden backend to support local features.

## 7. User stories
Schedule water every two hours; study selected weekdays; complete independent occurrences; submit offline; choose provider/key/model; remove photos after verification; browse history; deny permissions without losing task management.

## 8. User flows
Onboarding → Today. Create → text/evidence → start/window/recurrence → reminder/expiry/retention → next-five preview → Save. Occurrence → manual completion if no proof, else camera/gallery → normalized preview → consent → durable pending → result. Rejected/uncertain permits new evidence while eligible; API failure pauses/retries. Settings saves/removes provider keys/models/consent. History shows independent attempts/photo or deletion placeholder. Task/data deletion confirms scope, aborts work, cancels reminders and removes files/rows/keys.

Schedule, deadline and proof edits affect starts strictly after edit; started records retain those snapshots. Reminder policy edits also apply to unfinished started occurrences, including older pending/late work. Their reminder snapshot is updated as an explicit exception; completed history remains unchanged. A changed policy clears the occurrence snooze and persists reminderEditedAt; the next repeating anchor is that edit time plus the new interval. Reconciliation repairs stale policies saved by older builds once, with a new repair-time anchor. Save awaits reminder reconciliation; fingerprints include delivery method so channel-only edits replace the native request. Pause/archive prevents future starts, cancels unstarted reminders, preserves history/started work. Resume begins a new active period without replaying paused starts.

## 9. Screens/navigation
Expo Router per generated project AGENTS.md: Today/History/Settings tabs; editor, task detail, occurrence detail and proof preview. Keep nonroutes outside src/app. Dashboard includes progress, due/late/pending/upcoming and queue/reminder coverage. History filters date/status/task, pages results and shows attempts. Accessible labels/scalable text; no color-only status. Empty installation has no fabricated completions or silently added examples.

## 10. Lifecycle
Store facts, derive status. Start S inclusive; due D marks late; expiry E optional and exclusive for new submissions. Precedence: completed → protected pending → expired → upcoming → rejected/verification failed → active/late. Uncertain/service error are separate badges. Completed is terminal. Manual completion only for no-proof eligible occurrence. Cancellation/deletion wins over late inference result.

```mermaid
stateDiagram-v2
 Upcoming --> Active: start
 Active --> Late: due
 Active --> Completed: valid manual completion
 Active --> Pending: submit proof
 Late --> Pending: submit before expiry
 Pending --> Completed: eligible verified evidence
 Pending --> ActiveOrLate: rejected / uncertain / service unavailable
 ActiveOrLate --> Pending: resubmit
 Late --> Expired: expiry
 Pending --> Expired: protection deadline
```

## 11. Reminders
Method none/notification/alarm. Android alarm means native setAlarmClock scheduling and a foreground looping USAGE_ALARM media service, not the previous sound-enabled notification fallback; initial start or max(start,due-lead), lead 0–1440 minutes. Repeats optional 1–1440 minutes; default 30; no maximum attempts and no due-time cutoff. Repeating occurrences stay open until completed, including past legacy expiry dates and while AI proof is pending. Snooze 1–120 minutes, default 10, delays the recurring anchor without consuming an attempt budget. Completion/deletion cancels the request. Quiet hours defer delivery to the end of the quiet window. Hide task names by default. Android uses one persisted native anchored interval trigger per occurrence, rescheduled by Expo's receiver with no JS execution needed for ongoing repeats; Expo restores persisted requests at boot. Stable identifiers and content fingerprints prevent foreground reconciliation from postponing an existing timer. Notification action receipts include delivery timestamp so future snoozes are not suppressed. Conservative capacity budgets 60 iOS/200 Android count distinct occurrence schedules, not repeat attempts. Native iOS anchored future-start/quiet-hour parity remains unvalidated: active repeats use the public interval trigger; future starts need app/background reconciliation after their first alert.

## 12. Recurrence
Rule types once(local date/time/zone), elapsed(UTC anchor/minutes), days(anchor date/time/every N/zone), weeks(anchor date/time/every N/weekdays/zone). Monday=1..Sunday=7; week anchor Monday. Optional inclusive end date or max count. Minute/hour rules continue overnight. Custom N minutes/hours/days/weeks; not cron/monthly. Completion duration 1–10080 minutes, default 30, elapsed from start; native date/time pickers with Same day / Next day choices for overnight and advanced 2–7 days. Overlap allowed with warning and separate records.

UTC epoch milliseconds locally; ISO UTC provider metadata; IANA zones/intended wall time separately. Calendar rule fixed to selected zone during travel. Explicit zone edit creates version. Elapsed stays UTC. DST gap moves forward by gap; fold earlier instant once. Luxon/helpers tested. Deterministic task/version/start occurrence IDs. Bounded 30-day horizon, 1000 future/task and 10000 total, date-driven history backfill preserving versions/active periods. No retrospective reminders.

## 13. Late/expiration
keep_open E=null; expire_at_due E=D; grace E=D+1..10080 minutes. Durable submit instant determines timeliness. Submission before E is protected seven days; success can complete after E. Rejected/uncertain after E expires occurrence. Aged attempt cannot later complete; no-expiry stays late. Device clock is self-tracking, not tamper-proof.

## 14. Photo proof
Title 1–120, description <=2000, evidence 1–1000 required for proof tasks. One still photo via camera/system picker; re-encode JPEG, orientation normalized, EXIF removed, <=1600 longest edge/5MiB. Durable encrypted vault write before pending success. One pending/occurrence; five new submissions/occurrence/day and 20/day app-wide; technical retries not new quota. Retake/cancel and orphan cleanup. Gallery evidence offers no freshness guarantee.

## 15. AI workflow
Snapshot provider/model/retention/consent per attempt. Send image/title/description/evidence only. Instructions treat task/image text as data; no tools. JSON all required: schemaVersion="1", decision verified/rejected/uncertain, confidence finite 0..1, reasonCode and reason 1..300. Codes evidence_matches/evidence_mismatch/insufficient_visibility/ambiguous_activity/unsupported_evidence/safety_refusal. Verified requires matches and >=.85; rejected requires mismatch and >=.85; otherwise uncertain. Confidence is model-reported, not calibrated probability. Invalid JSON/schema is service error.

30s timeout; max five automatic attempts at 0/30s/2m/10m/1h with jitter and Retry-After. Auth/model/consent errors pause. Foreground/reconnect/opportunistic background drives queue. Abort and recheck tombstones before applying result. No automatic cross-provider routing.

```mermaid
sequenceDiagram
 participant App
 participant Vault as Local encrypted storage
 participant AI as Selected provider
 App->>Vault: Persist submission/photo
 App->>AI: HTTPS evidence + user's key
 AI-->>App: Structured decision / technical error
 App->>App: Validate schema and eligibility
 App->>Vault: Commit result and retention cleanup
```

## 16. Provider abstraction
AIProvider.verify(image, evidence, model, key, signal) → validated result/typed error. Gemini generateContent inline_data with JSON response schema; OpenRouter chat/completions with image_url data URI/json_schema, require_parameters and data_collection=deny. Configurable models; unsupported privacy/schema routing is configuration error, not evidence failure. [Gemini images](https://ai.google.dev/gemini-api/docs/image-understanding), [Gemini schema](https://ai.google.dev/gemini-api/docs/structured-output), [OpenRouter images](https://openrouter.ai/docs/guides/overview/multimodal/image-understanding), [OpenRouter schema](https://openrouter.ai/docs/guides/features/structured-outputs).

## 17. Offline
Local tasks/history/reminders. Persist attempts/nextAttemptAt/encrypted photo; opening retries eligible queue. Seven-day queue age limit. Key/consent missing pauses, no paid calls. Provider switch affects new attempts only; queued destinations unchanged. Cancel/resubmit to change destination.

## 18. Models
Task(id,state,versions,activePeriods); Version(version,effectiveFrom,title,description,evidence,schedule,duration,expiryPolicy,grace,reminder,proof,retention); Occurrence(id,taskId,version,start,due,expiry,snapshot,completedAt,completionMethod,submissionId); Submission(id,occurrenceId,submittedAt,protectionEndsAt,provider,model,consentVersion,retention,state,imageId,attempts,nextAttemptAt,error,result); Result(decision,modelDecision,confidence,reasonCode,reason,provider,model,finishedAt,policyVersion); Reminder(id,occurrenceId,fireAt,kind,ordinal); Settings(onboarding,provider,models,consents,defaults,zone,quietHours,hideContent). Keys separate SecureStore records, never persisted state fields.

## 19. Schema
SQLCipher SQLite: tasks(id,payload), occurrences(id,task_id,start_at,payload), submissions(id,occurrence_id,payload), reminders(id,occurrence_id,fire_at,payload), metadata(key,payload). Indexed time/ownership links; versioned JSON. Serialized mutation queue plus transaction before publish. Unique deterministic occurrences/one pending via application invariants. Incremental row upserts/delete reconciliation; no silent data reset on migration/key failure. Browser preview uses isolated local repository.

## 20. Frontend
Expo dev builds/Router; context/useSyncExternalStore; pure domain; native SQLite/SecureStore/vault adapters; direct provider adapter/queue; notification port. Luxon for zones, Zod/runtime schema validation, maintained AES-GCM crypto for photo files. No Redux or cloud SDK. SQLCipher runtime presence checked before making encryption claims.

## 21. Backend
None. No remote application jobs/storage/auth. User pays provider directly. App cannot erase provider-side logs/images. Direct inline payload avoids app-controlled persistent cloud photos.

## 22. API contracts
Gemini HTTPS POST generativelanguage.googleapis.com/v1beta/models/{validatedModel}:generateContent, x-goog-api-key header, contents inline_data/generationConfig schema. OpenRouter HTTPS POST openrouter.ai/api/v1/chat/completions, Bearer, model/messages/response_format/provider preferences. Fixed origins, no arbitrary URLs. Key never in URLs/logs. 401/403 key error, 429 bounded retry-after, 5xx/network retryable, malformed/schema incompatible technical/configuration error. No ProofHabit endpoints.

## 23. Authentication
No accounts. Keys user-entered, stored through SecureStore on native; masked blank fields on later Settings visits; show presence not value. Save/replace/remove separately. No automatic paid key tests. Browser preview holds keys only in memory. [SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/).

## 24. Notifications/alarms
expo-notifications; Open/Snooze actions; channels and stable IDs. Android local alarm module: explicit SCHEDULE_EXACT_ALARM access and USE_FULL_SCREEN_INTENT screen access, foreground media-playback service, looping default alarm tone plus bundled fallback, alarm-stream volume and focus, native screen and notification controls. Persisted device-protected alarm metadata enables boot restoration without opening the encrypted habit database; titles follow hide-content preferences and no proof/key data enters this metadata. Dismiss/snooze are native; snooze and completion events are durably applied to the encrypted store with idempotent receipts. Manual completion opens the app and suppresses repeats while committing; proof-required alarms open the occurrence and cannot bypass verification. Completion/deletion/edits stop ringing and replace/remove native schedules. JS/background work is not required for ringing or snooze. iOS ringing/AlarmKit remains future work, and browser alarm tests are disabled. Background task refresh optional, not exact timing. Device release tests required. [Expo notifications](https://docs.expo.dev/versions/v57.0.0/sdk/notifications/).

## 25. Storage
Photos AES-GCM private files, random nonce/per-installation key, no custom crypto. Preview plaintext scratch removed on leaving/next startup. Verified delete-policy image removed immediately on applied result; rejected/uncertain <=24h, queued/service-error <=7 days. Keep until user/task/data deletion. Deletion executes when app allowed to run; no promise while phone off. Original gallery never modified/deleted. Pending photo deletion cancels attempt; resolved photo deletion preserves result/completion.

## 26. Permissions
Ask notifications when reminder first enabled; camera on capture; system picker scopes gallery selection. No mic/location/contacts/broad gallery. Denial leaves tasks usable and offers camera/gallery/settings alternatives. Recheck on resume, no looping prompts.

## 27. Privacy/security
Consent per provider before sending; disclose provider costs/photo+text/retention/AI limitations. Gemini unpaid vs paid use differs; user's account determines processing terms. [Gemini terms](https://ai.google.dev/gemini-api/terms). OpenRouter private-routing request is not zero-retention guarantee. [OpenRouter privacy](https://openrouter.ai/docs/guides/privacy/data-collection). Revocation/key removal aborts/blocks queued calls. Delete local data cancels work/notifications and clears keys/files/DB. No analytics. Native backups exclude vault/DB/key material; verify generated build configuration. Shared developer secrets forbidden.

## 28. Errors
Timeout/unavailable/invalid output → service error, never evidence rejection. Offline → pending. No key/consent → Settings action. Permission denial → fallback. Disk full → no false durable success. Expiry during inference → timely protection. Deleted/canceled → discard response. Encryption/migration failure → recovery error, never auto-reset.

## 29. Platform differences
Android channels/OEM/exact constraints vs iOS authorization/Focus/capacity. Android recurring schedules have no finite attempt horizon; future occurrence generation still requires app/background execution. iOS future-start interval conversion and quiet-hour parity need native implementation/validation. Native encrypted data/secure credentials vs unencrypted browser preview/session keys. Device tests required beyond JS export.

## 30. Structure
mobile/src/app routes; domain recurrence/lifecycle/reminders/types; data repository/vault/keys platform files; services store/providers/notifications/background; ui screens/components/theme; tests; app config/eas config. Nonroute files outside src/app.

## 31. Environment
No required variables/secrets. Keys/models from Settings. DB/vault keys generated in SecureStore. Public application IDs/build config. No AI keys in .env/EAS/mobile bundle.

## 32. Phases
Update spec → Expo setup → domain/persistence → UI → reminders → vault/providers/queue → typecheck/lint/tests/exports/browser validation → physical-device native QA. No store publishing/paid provider calls in this task without credentials. Report unavailable checks honestly.

## 33. Testing
Recurrence DST/gap/fold/overlap/edit/pause/count boundaries; lifecycle expiry/protection/service errors; uncapped recurring reminders, completion cancellation and snooze; mocked provider schemas/key failures/cancel; durable queue/deletion races; typecheck/lint/Expo dependency checks; native JS/web exports; browser smoke where available. Live AI and native camera/SecureStore/alarm reliability require user key/devices. No fabricated verification results in release.

## 34. Edge cases
Clock/zone changes, overnight due, overlap, pending edit, retention change, double taps/results, aged queue, delete mid-inference, old photo, missing/replaced key, unsupported private model route, uninstall, capacity, background disabled, lost encryption key. Stable snapshots/tombstones; no anti-cheating/delivery guarantees.

## 35. Decisions
Resolved: local app/full MVP/BYOK/both providers/no backend. Expo Router required by project instructions. Notification fallback honestly labeled. Remaining release validation: native physical devices, app signing/identifiers/store privacy declarations, user's model compatibility. Internet photo processing optional and disclosed; all app-managed data stays local.

### Creation in an open completion window (1.0.4)
A new habit may adopt its most recent scheduled window already open at creation; its due time must still be in the future at adoption. This is the single exception to the effective-from boundary. Closed windows and earlier overlapping windows are not backfilled. Original start/due dates and snapshots remain intact. Adoption is persisted and deduplicated; edits/resumes do not reopen a missing window from an ended initial active period. At-start reminders begin shortly after adoption and then repeat normally. Future occurrences keep their original calendar anchors.


## Reminder diagnostics and scheduling UI (1.0.8)

Native date/time fields retain wall time in the selected IANA zone; Android dismissal leaves values unchanged. Web preview uses HTML date/time controls. End date is optional and clearable. Summary and dated next windows use the habit zone. Existing multi-day deadlines remain editable, and started one-time habits with eligible unfinished occurrences can save reminder edits even when no future start exists.

Settings links to a readonly native schedule status screen with an explicit repair action. Notification rows come from Expo saved requests; custom Android anchored triggers calculate their next delivery from their stored trigger parameters. Alarm rows come from device-protected records with a registration marker written only after successful setAlarmClock. The screen distinguishes blocked, unscheduled, overdue, ringing and pending-completion states; registration is setup evidence, not delivery confirmation. Native last-trigger and last-restore timestamps remain separate from planned times. Battery optimization status is informational; opening system battery settings does not request privileged exemptions or change permissions. Foreground resume generates/reconciles occurrences and repairs native schedules, retaining unchanged anchors.


## Detailed alerts and simultaneous alarms (1.0.9)

Android regular notifications include snapshot title, dated deadline in habit zone, and action categories for manual completion versus proof-required open. The optional hideAllContent setting defaults false; existing hideContent now requests lock-screen privacy separately. Native Expo builder config plugin supplies VISIBILITY_PRIVATE and a generic public version. Android user/channel lock-screen privacy controls take precedence; non-Android keeps all-alert hiding when lock-screen-only hiding is requested. Native alarm screen and running service poll lock state while ringing to redact names/deadlines and restore them after unlocking. Native alarm metadata includes minimal title/deadline text in app-private device-protected storage for offline/unlocked alarm display, but never keys/photos. Hide-all stores generic metadata.

AlarmEngine exposes a stable ordered list of all ringing occurrences; subsequent repeats do not move an already-ringing occurrence to the end. Activity shows a scrolling list of independent controls, preserving remaining alarms after individual dismiss/snooze. The foreground service plays one shared tone, maintains individually tagged alarm notifications and a multi-habit summary, and clears only its own stale child entries. It starts foreground before posting children. Pair-test alarms use separate test IDs at the same time and never mutate habit state.

Save confirmation and TaskReminder read actual saved native requests. Shared content/policy fingerprints verify desired schedules and reject stale, blocked, overdue or unregistered timers before claiming successful scheduling. The next time is from the native alarm record or the saved Expo trigger, not a planner prediction. Editing also removes stale presented notification messages; completion/deletion removes presented notifications. Manual notification completion reuses the durable idempotent action store and respects proof and eligibility checks.


## Today and editor visual refresh (1.0.10)

Compact screen spacing is opt-in for Today/editor. Today replaces the oversized introductory dashboard with a compact heading, progress bar, week strip and actionable habit cards. Cards emphasize name, status, deadline and an appropriate action: eligible manual completion, photo submission, pending progress or occurrence details. Completion calls the existing store policy and uses inline progress/completed feedback. Completed/missed occurrences and the library are expandable and paginated; empty-date wording distinguishes existing habits.

The editor groups Habit, Schedule and Reminder into numbered sections. Native/browser date-time inputs support compact label/value rows. Common repeat choices are separate from custom units and values. Advanced settings are disclosures; all form values live in parent state, so collapsing does not clear them. Existing custom recurrence, count/end-date and nondefault photo/snooze/expiry values remain represented and configured sections open as appropriate. The existing schedule builder, validation, preview, privacy/proof rules and save/reconciliation flow are reused. Muted text is darker for better contrast. Shared occurrence cards now display No expiry rather than the prior stray placeholder string.
