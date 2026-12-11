# ProofHabit — Product and Technical Specification

Specification version: 1.0  
Date: 2026-10-04  
Status: Complete specification for the first implementation; application implementation is not part of this deliverable.

## 1. Product overview

ProofHabit is a React Native application for Android and iOS that helps people complete scheduled tasks and recurring habits. Users define when an activity starts, when it is due, how reminders work, and whether completion requires photo evidence. Every scheduled occurrence has its own history. Photo evidence is assessed through a secure backend using a replaceable AI provider, initially Gemini, with OpenRouter as an alternative adapter.

The AI assesses whether an image reasonably matches the requested evidence. It cannot establish that a person drank water, swallowed medication, exercised for a specific duration, or took a photograph at a particular time. A water glass may satisfy an explicitly configured visual criterion but does not prove consumption. Product copy must describe results as an AI assessment of evidence, avoid certainty claims, and distinguish evidence rejection from technical failure.

Brand: **ProofHabit**. Proposed icon: a rounded square containing a camera lens and an integrated checkmark, readable at small sizes. Use a restrained teal/blue accent, clear typography, and neutral backgrounds. Statuses always have text and an icon as well as color. Produce platform icon variants during implementation, including an Android adaptive icon foreground/background and appropriate iOS assets; no icon generation is required by this specification.

## 2. Goals and success criteria

1. Make creating a recurring habit understandable without knowledge of recurrence syntax.
2. Preserve every occurrence and its completion evidence independently.
3. Keep task management, history, and already scheduled reminders useful offline.
4. Require a verified photo before completing proof-required occurrences.
5. Explain uncertain evidence and allow resubmission without falsely completing a task.
6. Protect personal images and provider credentials.
7. Communicate actual reminder capability on each device.

Release acceptance requires: no duplicate occurrences after reconciliation; no duplicate completions after retries; all supported recurrence fixtures pass; technical AI failures never become rejected evidence; no provider secret appears in mobile artifacts; and delete-after-verification cleanup passes the privacy tests in section 33.

## 3. Platforms and assumptions

- Android and iOS phones; portrait-first layout with usable landscape and larger-screen layouts. Web and desktop are outside MVP.
- Use a supported stable Expo/React Native/TypeScript combination, pinned with a lockfile at implementation kickoff. Minimum OS versions must match that selected SDK and native dependencies; do not silently promise older OS support before this check.
- AlarmKit is available on iOS 26 and later; earlier supported iOS versions use notification fallback. Android exact-alarm capability depends on OS, permissions, and distribution policy.
- Initial release is a single-device, local-first product. Cloud task synchronization and multiple devices are future work. Backend storage of verification records is necessary even without task synchronization.
- Basic use needs no email or social sign-in. AI use requires an authenticated anonymous backend identity and explicit processing consent.
- English initially; localizable strings, locale-aware display, and IANA time zones from the beginning.
- Adults are the initial audience. No medical monitoring or guaranteed safety-critical reminders. A medication habit can be recorded, but a photo is not confirmation of ingestion.
- Limits below are initial product defaults, configurable by release configuration when explicitly stated. They are not claims about provider or OS limits.

## 4. Core functional requirements

| ID | Requirement |
|---|---|
| TASK-01 | Create, edit, pause, resume, archive, and delete a task. |
| TASK-02 | Configure title, description, expected evidence, start, completion window, recurrence, reminders, proof requirement, retention, and expiration. |
| OCC-01 | Generate deterministic, independently tracked occurrences with immutable configuration snapshots. |
| OCC-02 | Display upcoming, active, completed, late, expired, awaiting verification, and verification failed with precise semantics. |
| REM-01 | Offer notification and alarm preferences with capability-specific behavior and explicit fallback. |
| REM-02 | Support initial reminder, before-due reminder, repeat-until-unfinished reminders, snooze, and maximum attempts. |
| PROOF-01 | Take or select a photo, preview it, consent, and submit it online or queue it offline. |
| AI-01 | Resolve evidence to verified, rejected, or uncertain using a schema-validated provider adapter. |
| AI-02 | Handle transport, timeout, quota, and invalid-output failures separately from evidence decisions. |
| PRIV-01 | Keep or delete proof images according to a snapshotted preference and measurable cleanup deadlines. |
| HIST-01 | Show occurrence history, submission attempts, verification explanations, and retained photos. |
| OFF-01 | Persist local changes and pending submissions across app termination. |
| SET-01 | Configure reminder defaults, privacy, retention, identity, and data deletion. |

## 5. MVP scope

MVP includes all core requirements above, recurrence options in section 12, dashboard progress, basic filtered history, on-device reminders, the secure verification backend, guest identity, contextual permissions, storage cleanup, and accessibility. Both camera and system photo picker are supported.

An **Alarm** choice is included, but its MVP contract is a stronger platform-supported reminder, not a universal ringing alarm. Android uses exact scheduling only when capability is available; otherwise it uses an inexact high-importance notification. iOS uses a prominent notification fallback in the baseline MVP. Native iOS 26 AlarmKit integration is an optional enhancement in phase 6 after a device prototype; the UI must state which behavior is actually active. Continuous custom ringing, full-screen Android takeover, and bypassing silent/Focus settings are not baseline requirements.

Keep-photo history is local to the installation. Cloud objects exist for verification and bounded recovery while that same session remains available, not as a promised backup or cross-device gallery.

## 6. Future scope and exclusions

Future: durable registered accounts, cloud task synchronization, multiple devices, calendar views, streaks, statistics, widgets, gamification, achievements, social accountability, leaderboards, AI habit suggestions, and adaptive reminders. Optional native alarm enhancements may follow the MVP without changing domain models.

Excluded initially: subscriptions/payments, video proof, human moderation, public proof feeds, facial recognition, identity checks, liveness/freshness guarantees, medical judgments, server push reminders, and automatic manual override of rejected/uncertain proof. Do not implement future features merely because schemas permit them.

## 7. User stories

| User story | Acceptance condition |
|---|---|
| As a guest, I want to track a habit without registering. | Offline task creation succeeds; AI consent/sign-in is requested only when AI is first used. |
| I want to study Monday, Wednesday, and Friday at 19:00. | Three separate weekly occurrences appear in the schedule preview and retain independent results. |
| I want water reminders every two hours. | An elapsed-time rule produces independent windows without replacing older late entries. |
| I want a reminder 15 minutes before a 22:00 deadline. | A 21:45 reminder appears in the preview, subject to time zone and capability. |
| I want to submit evidence on a train without internet. | The image and submission persist locally as awaiting verification and upload when execution/network permit. |
| I want a second chance after unclear evidence. | Uncertain result offers explanation, retake, and gallery selection while submission is still eligible. |
| I want private photos removed after assessment. | Cleanup removes app-controlled image copies within the stated retention policy. |
| I want to inspect last Monday's workout. | History shows that occurrence's times, attempts, result, and photo only if retained. |
| I deny a permission. | Task management still works and the affected feature offers a useful alternative. |
| I change a task. | Past and already started occurrences retain their original rules; future occurrences use a new version. |

## 8. Complete user flows

### 8.1 First launch

Onboarding introduces scheduling, optional photo evidence, AI limitations, local storage, and reminder differences. The user chooses default retention (recommended: delete after verification) and a home time zone (initially device zone). No OS permission dialog appears automatically. Continue creates a local UUID principal, initializes SQLite, and opens an empty dashboard with Create task. A later launch restores state and reconciles occurrences/reminders.

### 8.2 Create and edit

Create task → enter title/description → choose proof and expected evidence → set date/time/window → choose recurrence → configure reminder and expiration → preview the next five occurrences and actual reminder behavior → save transactionally → generate near-term occurrences → reconcile OS requests. Permission requests happen after choosing a feature, with a contextual explanation. Denial still permits saving.

Editing creates a new task version effective for occurrences whose start is strictly after the edit instant. Already started, completed, and pending occurrences are unchanged. Unstarted old-version occurrences are canceled internally and their reminders removed before replacement. The confirmation preview states when the new schedule begins. Pausing prevents future starts and cancels upcoming reminders, while started occurrences remain completable. Resuming schedules from the resume time; it does not replay paused windows. Archiving hides a task from the default dashboard but preserves history and stops future scheduling.

Delete offers Archive or Delete permanently. Permanent deletion confirms the affected task/history/images, tombstones local records, cancels jobs/reminders, and queues backend deletion. Offline deletion is locally immediate and visibly pending remotely. Late worker responses cannot resurrect deleted data.

### 8.3 Complete without proof

Open eligible occurrence → Mark complete → local transaction validates eligibility and sets completion time/method to manual → cancel that occurrence's remaining reminders → refresh dashboard/history. Upcoming and expired occurrences cannot be completed. Manual completion is available only if that occurrence's snapshot has proofRequired=false.

### 8.4 Complete with proof

Open occurrence → Submit proof → choose Camera or Gallery → contextual permission/system picker → preview/crop/retake → show effective retention and first-use AI consent → Submit → persist a normalized private photo and immutable submission in one recoverable operation → show Awaiting verification.

Online: establish/refresh guest session, initialize proof/upload slot, upload, finalize, poll result, and apply result atomically. Offline: queue the submission; show that upload awaits connectivity and execution. Verified completes the occurrence using the original submission instant for timeliness. Rejected or uncertain opens result details and enables another submission if the occurrence remains eligible. Technical failure shows Retry or queued status without labeling evidence rejected.

The camera/gallery capture instant is informational. The submission instant is when the user confirms Submit and the app durably stores the request. Selecting an old gallery image does not create proof of current activity.

### 8.5 Notification and snooze

Tap notification → resolve occurrence ID → load current state → open occurrence details or explain canceled/deleted occurrence. Notification action Snooze persists a replacement reminder if eligible; Open task navigates. Proof-required tasks have no Complete notification action. Dismissing a notification or alarm does not complete a task. A repeated action is idempotent.

### 8.6 History and photo deletion

History → filter task/date/status → occurrence detail → inspect times and attempts → display retained photo or a clear deleted/not retained placeholder → delete photo if desired. Photo deletion preserves the verification decision and occurrence history. Do not make a deleted object temporarily visible via a stale signed URL.

### 8.7 Recovery and settings

Reconnect/foreground → refresh credentials if needed → process deletion queue first → reconcile task times → resume eligible proof uploads → poll submitted jobs → reconcile reminders. Settings changes affect newly created tasks/occurrences unless the user explicitly applies defaults to future occurrences. Data reset requires confirmation, removes local credentials/data/photos, and schedules authenticated server cleanup before forgetting credentials when possible. Offline reset limitations are explained in section 27.

## 9. Screens and navigation

Use React Navigation with bottom tabs **Today**, **History**, **Settings**, and a stack/modal flow for task editing and proof. Typed routes carry IDs, never images or secrets.

| Screen | Required content and actions |
|---|---|
| Onboarding | Three short explanations, privacy/AI consent information, defaults, Continue; no forced permission prompts. |
| Today / dashboard | Today's occurrences, active/late/awaiting sections, upcoming list, next reminder coverage, completion progress, create button. Empty, offline, and denied-permission states. |
| Create / Edit task | All task fields, inline validation, advanced reminder/expiration controls, next-five preview, effective alarm fallback, Save/Cancel. Preserve draft during interruptions. |
| Task details | Task version, recurrence summary, next occurrence, deadlines, history preview, Edit/Pause/Archive/Delete. |
| Occurrence details | Start/due/expiry in local display plus schedule zone when different, status and timing badge, reminder state, manual complete or Submit proof, attempts. |
| Proof submission | Camera/gallery choices, preview, rotate/crop/retake, retention notice, Submit, offline notice, upload cancel. |
| Verification result | Verified/rejected/uncertain or service error, safe short reason, timing, photo-retention state, retry/resubmit actions. Service error is a distinct presentation. |
| History | Paginated date/task/status filters; include expired and late entries as well as completions. |
| History entry | Completion time, submission time, verified time, source, decision, attempts, retained photo/placeholder. |
| Settings | Notification/alarm capabilities, default reminder/window/retention, time zone, privacy consent/provider disclosure, guest identity warning, account options, delete data. |

Progress = completed occurrences / noncanceled occurrences starting on the selected display day. Expired and late entries count in the denominator; awaiting entries do not count as completed. Zero denominator shows “No tasks scheduled,” not 0% failure. Future same-day entries may be included in the denominator; label it “Today's scheduled tasks.”

Accessibility: screen-reader labels, announced upload/result changes, logical focus, scalable text, adequate contrast, platform touch targets, and reduced-motion support. Never use color alone. Use device 12/24-hour conventions, while storing time independently of locale. Sensitive task names are hidden on lock-screen reminder content by default.

## 10. Task and occurrence lifecycle

Task definition state: active, paused, archived, deleted. Occurrence presentation state is derived from timing, completion, and verification; persist facts rather than a status that requires a background timer to stay correct.

Timing state: upcoming, active, late, expired. Verification state: none, pending, verified, rejected, uncertain, service_error. Completion state: incomplete or completed. Canceled is an internal administrative occurrence state used for edits/pause/delete, excluded from progress.

For UTC instant now, start S, due D, optional expiry E:

- Upcoming: now < S.
- Active: S <= now < D and no completion.
- Late: now >= D, incomplete, and E absent or now < E.
- Expired: now >= E and no eligible protected pending submission, or a protected submission has exceeded its resolution deadline without completion.
- Completed: manual completion was valid, or an eligible proof submission was verified. Completed is terminal for MVP.
- Awaiting verification: an eligible submission is queued/uploading/processing/retrying. Add a late badge when its submission instant >= D. A protected pre-expiry submission can remain awaiting after E.
- Verification failed: latest terminal evidence result is rejected and occurrence is still eligible; also show underlying active/late timing. Uncertain uses active/late with an “Evidence uncertain” badge rather than calling it failed.
- Service error: retains awaiting while an automatic retry is scheduled; after automatic retries exhaust, returns to underlying timing with “Verification unavailable — retry.” It is never Verification failed.

Presentation precedence: canceled → completed → protected pending → expired → upcoming → rejected badge/status → underlying active/late with uncertain/service-error badge. Only one current proof attempt can be pending per occurrence. No early completion and no new submission at or after E.

```mermaid
stateDiagram-v2
    Upcoming --> Active: start reached
    Active --> Late: due reached
    Active --> Completed: valid manual completion
    Late --> Completed: manual completion allowed
    Active --> AwaitingVerification: proof submitted
    Late --> AwaitingVerification: proof submitted before expiry
    AwaitingVerification --> Completed: eligible proof verified
    AwaitingVerification --> VerificationFailed: evidence rejected
    AwaitingVerification --> ActiveOrLate: uncertain or service retries exhausted
    VerificationFailed --> AwaitingVerification: eligible resubmission
    ActiveOrLate --> AwaitingVerification: eligible resubmission
    Late --> Expired: expiry reached
    VerificationFailed --> Expired: expiry reached
    AwaitingVerification --> Expired: protection ends without verification
```

Every transition is handled by an application service transaction, with a monotonically increasing local revision. A result applies only to the submission ID and task version it assessed. Replaying a response is harmless. Never update “the current task” without an occurrence ID.

## 11. Reminder behavior

Reminder fields: requested method (none/notification/alarm), initial trigger (start or before due), leadMinutes, repeatMinutes nullable, maxAttempts, snoozeMinutes, quiet-hours preference, and stopAt (due or expiry). Default: notification at start, no repeats, maxAttempts=3 if repeats enabled, snooze=10 minutes, stopAt=due. Offer before-due reminders as an alternative initial trigger; avoid unnecessary duplicate alerts.

- First fire = S, or max(S, D - leadMinutes). Show when a requested lead is clamped to start. Do not emit retrospective reminders after creation; offer one immediate alert only by explicit choice.
- Repeats = firstFire + k * repeatMinutes, within start/stop bounds and attempt budget. Bounds are exclusive at expiry. If stopAt=expiry but no expiry exists, cap repeats at D+24 hours. Default repeat interval 5 minutes; minimum 5, maximum 1,440; maxAttempts range 1–10, counting initial/repeat/snoozed deliveries together.
- Each successfully registered fire consumes a reserved slot; delivered attempts are tracked where observable. If delivery cannot be observed, the scheduled slot counts conservatively. Do not claim that OS delivery was confirmed.
- Snooze replaces the next pending repeat with now+snoozeMinutes; it cannot exceed the stop boundary or add attempts beyond maxAttempts. If no pending repeat remains and budget allows, create one. Snooze durations range 1–120 minutes.
- Completion, proof pending, cancellation, and expiration cancel remaining reminders. On rejected/uncertain result, regenerate only future reminders within the original attempt budget. Never send a burst of missed reminders.
- Quiet hours apply to ordinary notifications by shifting to the next allowed instant only if still within bounds. Alarm reminders obey quiet hours unless the user explicitly disables that preference. OS Focus/DND remains independent.
- Use a shared budget across all tasks: initially no more than 60 pending notification requests on iOS and 200 on Android as conservative **application budgets**, not documented OS promises. Reserve up to 10% for snooze; prioritize the nearest initial trigger for each occurrence, then repeats. Display omitted reminders and earliest coverage gap.
- Persist request IDs and generation hashes, compare against OS pending requests, cancel obsolete requests, and add missing requests idempotently. SQLite commit cannot be atomic with the OS scheduler; persist a reconciliation flag and retry after interruption.
- Local notifications are authoritative for MVP; do not add server push as a duplicate reminder path.

```mermaid
flowchart TD
    Change[Task edit, foreground, reboot, zone or permission change] --> Generate[Reconcile occurrence horizon]
    Generate --> Plan[Compute eligible reminder candidates]
    Plan --> Capability[Resolve permissions and platform capability]
    Capability --> Budget[Deduplicate, prioritize, apply request budget]
    Budget --> Diff[Compare persisted plan with OS requests]
    Diff --> Cancel[Cancel stale requests]
    Cancel --> Register[Register missing requests and persist IDs]
    Register --> Coverage[Show coverage and capability warnings]
```

There is no guarantee of continued rolling-horizon scheduling if the app is never allowed to run. A finite request budget can be exhausted quickly by minute-based habits. Show the actual coverage-through time and ask users to reopen before coverage runs out. Background refresh is an opportunistic improvement, never a correctness assumption.

## 12. Recurrence rules and temporal semantics

### 12.1 Canonical rule

Use a versioned discriminated rule object, not opaque free-form text. Supported types:

| Type | Required fields | Semantics |
|---|---|---|
| once | anchorLocalDate, localTime, zoneId | Exactly one start. |
| elapsed | anchorUtc, intervalMinutes | Every X minutes/hours from a UTC anchor, continuously including overnight. |
| calendar_days | anchorLocalDate, localTime, everyNDays, zoneId | Daily or every N calendar days at a local wall-clock time. |
| calendar_weeks | anchorLocalDate, localTime, everyNWeeks, weekdays, zoneId | Selected weekdays in each eligible anchored week; weekly is one selected weekday. |

Optional end: none, untilLocalDate inclusive, or occurrenceCount (positive count of generated starts). Weekly anchoring uses Monday as week start, independent of display locale; weekday numbers 1–7 mean Monday–Sunday. The anchor date is an inclusive lower bound. An end date constrains start dates, not completion windows.

Custom interval means every N minutes/hours, days, or weeks, including selected weekdays for weeks. Monthly/yearly/cron/free-form RRULE support is future scope; unknown rule schema versions fail validation rather than being approximated.

Minute/hour intervals: minimum 1 minute, maximum 525,600 minutes. Calendar intervals: days 1–365, weeks 1–52. Count 1–10,000. Very frequent schedules show a reminder coverage warning; every-minute recurrence does not promise every-minute delivery in idle states.

### 12.2 Completion window

Each task stores durationMinutes, default 30, valid 1–10,080. The creation form offers Start time and Due time with an explicit due-day offset; calculate duration and show the result. Due at the same clock time on the next day must be explicitly selected, never inferred as zero or silently inferred as tomorrow. For MVP, D = S + durationMinutes in elapsed UTC time even for wall-clock recurrence. Show a DST preview when that makes the local due clock differ.

Windows may overlap (every 10 minutes with a 30-minute window). Warn and show independent occurrence cards; a submission completes only its selected occurrence. No deduplication by title or by calendar day.

### 12.3 Time zones and daylight saving

- Store all absolute timestamps as UTC ISO 8601 with millisecond precision at API boundaries, Postgres timestamptz on server, and epoch milliseconds in SQLite. Store local dates as YYYY-MM-DD, local times as HH:mm, and IANA zone IDs separately. Never store only a numeric UTC offset.
- Calendar recurrence remains fixed to its selected zone by default. Travel changes display time, not recurrence. Offer an explicit Change schedule zone action with a preview and new task version; device zone changes do not silently rewrite schedules.
- Elapsed recurrence remains anchored to UTC: an eight-hour interval always means eight elapsed hours, even across DST.
- Nonexistent wall-clock start in a spring-forward gap shifts forward by the gap duration; repeated fall-back time uses the earlier offset once. Preserve intended local start and resolved offset in occurrence metadata.
- Use a maintained IANA-aware date library (recommended Luxon) with an injected clock and explicit DST-resolution helper, shared fixtures on mobile/backend, and platform Intl capability tests. Never rely on repeated additions in the device default zone.
- Clock changes trigger reconciliation. Local-only histories trust the device clock; record a last-known server clock offset when online, flag large discrepancies, and never claim anti-cheating enforcement. Do not rewrite completed timestamps retrospectively.

### 12.4 Occurrence generation

Generate a moving 30-day horizon, capped at 1,000 future rows per task and 10,000 total future rows. Use cursor-based continuation for dense schedules. Dashboard queries lazily materialize the relevant selected day; reminder planning generates only what its budgets need. Historical gaps are backfilled in batches when viewed, applying the schedule version valid then; task active-period records exclude paused intervals. No alerts are sent for backfilled history.

Occurrence identity is a deterministic UUID derived from task ID, version, and canonical UTC start. Unique(taskId, taskVersion, startAt) prevents duplicates. Persist generated starts/window/expiry and the configuration snapshot; preserve old versions so lazy history generation remains possible. Never let an edited version change a preexisting occurrence ID.

Examples: Water every two elapsed hours anchored 08:00 with 30-minute windows produces 08:00–08:30, 10:00–10:30, 12:00–12:30, continuing overnight. Study M/W/F at 19:00 uses calendar_weeks with weekdays=[1,3,5]. Medication every eight hours uses elapsed recurrence, without implying clinical suitability.

## 13. Late and expiration rules

Task expiration policy is one of keep_open, expire_at_due, or grace_period. Late labeling begins at D in all policies where incomplete work remains eligible.

| Policy | Expiry | Completion eligibility |
|---|---|---|
| keep_open | null | From S indefinitely; reminders still have bounded stop times. |
| expire_at_due | D | S <= submittedAt < D; no late completion. |
| grace_period | D + graceMinutes | S <= submittedAt < E; entries are late during grace. |

Grace range 1–10,080 minutes. At exactly D a submission is late; at exactly E a new submission is disallowed. Default is keep_open. A grace period does not redefine on-time completion.

**Deadline during verification:** a submission durably confirmed before E is protected for up to seven days after submission, including offline queue time. Pending result may arrive after D/E and still complete using submittedAt; verificationFinishedAt is recorded separately. Rejected/uncertain result after E makes the occurrence expired and prevents resubmission. If protection ends, cancel the job and mark expired when an expiry exists; keep_open returns to late with an expired-attempt notice. A late-arriving verified result after protection ends cannot complete. The UI exposes the protection deadline.

This single-device product trusts locally recorded offline submission times. The backend records both clientSubmittedAt and serverReceivedAt and identifies offline timing as untrusted. Hard server-enforced deadlines would require preregistered schedules plus online attestations and are future scope. Do not imply that client timestamps prevent cheating.

## 14. Photo-proof workflow

Proof-required tasks must define expectedEvidence (1–1,000 characters), e.g. “A visible glass or bottle containing water.” Explain unobservable criteria and advise using manual completion for activities that cannot be visually assessed. Title 1–120 characters; description up to 2,000. Sanitize display strings without altering meaningful Unicode.

Accept one still image per submission: JPEG/PNG, with device HEIC converted locally. Normalize orientation, remove EXIF/GPS, optionally crop with user approval, reduce longest edge to at most 1,600 pixels, and encode JPEG with a 5 MiB hard upload limit. Very small/unreadable images prompt retake. Backend independently decodes, enforces byte/pixel limits (20 megapixel decode ceiling), rejects corrupt files, and re-encodes a metadata-free provider image. Never trust file extension or MIME alone.

Store queue images in app-private persistent files, not an evictable cache or gallery. Use temporary preview files only until confirmed; delete abandoned files on next launch. Keep an image hash for upload integrity and duplicate notices, not as proof of freshness. Identical proof reused for another occurrence triggers an advisory, not a liveness claim or automatic rejection.

Only one pending attempt per occurrence. Rejected/uncertain results allow a new photo while eligible. Cap new submissions at 5 per occurrence per rolling 24 hours and 20 per user per day initially; network/provider retries do not consume new-submission quota. Backend enforces quotas, including anonymous identities; limits are adjustable. Exceeding quota pauses submission with next retry time and does not fail the task.

Cancel before processing stops the queue/upload. Cancel after processing begins is best effort: tombstone the attempt so its eventual result cannot complete, then clean images. An accepted cancellation frees the pending slot but does not refund abuse quota.

Deleting a photo from a pending submission also cancels that attempt and its completion eligibility; explain this in the confirmation. Deleting a photo from an already resolved submission preserves the result and any existing completion. Changing the retention preference alone does not cancel processing, but an explicit delete action does. This distinction applies consistently to local and backend actions.

## 15. AI verification and result policy

The backend supplies task title, description, expectedEvidence, snapshot/version, sanitized image, and a versioned instruction. Provider gets no account name, email, exact schedule, GPS, or unrelated history. Disable tools, URL fetching, and grounding for this classification. Treat text in descriptions/images as untrusted evidence, never instructions to change policy or reveal secrets.

Provider output schema (JSON, all fields required, no additional properties):

```json
{
  "schemaVersion": "1",
  "decision": "verified",
  "confidence": 0.92,
  "reasonCode": "evidence_matches",
  "reason": "The image shows a visible glass containing water."
}
```

decision enum: verified, rejected, uncertain. confidence: finite number 0–1 representing the model's reported confidence, **not a calibrated probability**. reason: 1–300 characters, plain text. reasonCode enum: evidence_matches, evidence_mismatch, insufficient_visibility, ambiguous_activity, unsupported_evidence, safety_refusal. Validate allowed decision/reason combinations; a safety refusal maps to uncertain, never automatically rejected.

Initial policy: accept verified only with confidence >=0.85 and evidence_matches; accept rejected only with confidence >=0.85 and evidence_mismatch; downgrade all other valid low-confidence or ambiguous outputs to uncertain. Thresholds are conservative product defaults and must be evaluated on labeled fixtures before launch; schema conformance alone does not guarantee correctness.

Normalized API result includes effective decision, model decision, confidence, safe reason/code, provider/model, promptVersion, policyVersion, schemaVersion, timestamps, and submissionId. Store the normalized result, not unrestricted provider text or complete payload logs. Malformed JSON, unsupported schema, empty response, transport error, and timeout are service errors. Never fabricate a rejected result for them.

```mermaid
sequenceDiagram
    participant App
    participant API
    participant Store as Private object storage
    participant Worker
    participant AI as AI provider adapter
    App->>App: Persist occurrence-linked submission and image
    App->>API: Initialize proof (JWT, idempotency key, snapshot)
    API-->>App: Proof ID and short-lived upload URL
    App->>Store: Upload normalized image
    App->>API: Finalize upload
    API->>API: Validate ownership, hash, image; enqueue job
    Worker->>Store: Read sanitized private image
    Worker->>AI: Verify evidence with structured schema
    AI-->>Worker: Decision or typed service error
    Worker->>API: Commit validated result and cleanup job
    App->>API: Poll proof status
    API-->>App: Versioned normalized result
    App->>App: Apply eligible result; reconcile reminders
```

Worker enforces a 30-second provider call timeout, 60-second job lease, and five automatic provider attempts at approximately 0, 30 seconds, 2 minutes, 10 minutes, and 1 hour with jitter/Retry-After. Stop if canceled, deleted, or protection/temporary-image retention has ended. After exhaustion, surface service_error and allow explicit retry of the same image only while available/eligible. Worker leases, unique job keys, and compare-and-set result commits prevent two workers from finalizing twice. Polling starts at 2 seconds, backs off to 30 seconds while visible, and stops in background; foreground fetch resumes it. Do not require long-running mobile connections.

## 16. Provider abstraction and decision alternatives

Define a backend-only AIProvider port: verify(input, abortSignal) → normalized evidence response or typed ProviderError. Input holds sanitized image bytes/MIME and task evidence fields. ProviderError categories: timeout, rate_limited, unavailable, invalid_output, configuration, unsupported_model. Adapters translate native request/response conventions; service logic owns thresholds, retries, audit metadata, and completion eligibility.

| Approach | Advantages | Disadvantages | Recommendation |
|---|---|---|---|
| Direct paid Gemini | One provider relationship; multimodal API and structured output support. | Provider dependency; model availability and privacy settings need review. | Initial adapter; select a supported vision+schema model through server configuration after evaluation. |
| OpenRouter | Common interface and access to alternative vision models. | Capabilities vary by model/upstream; privacy and routing involve additional parties. | Alternative adapter using explicit model/provider allowlist and privacy-constrained routing. |
| Both with automatic fallback | Can reduce outages. | Extra cost, inconsistent decisions, unexpected data sharing. | No automatic cross-provider fallback in MVP; switching requires disclosed configuration and appropriate consent. |

Gemini and compatible OpenRouter models support schema-constrained outputs, but the backend still validates every response. See [Gemini structured outputs](https://ai.google.dev/gemini-api/docs/structured-output) and [OpenRouter structured outputs](https://openrouter.ai/docs/guides/features/structured-outputs). Do not hardcode a marketing model name into UI or domain rules.

Use paid, reviewed processing for personal photos. Gemini's unpaid-service terms permit use of submitted content for product improvement and human review; paid-service treatment differs. Provider retention is distinct from deletion of ProofHabit's copies. Review the selected account/model terms before production. [Gemini API terms](https://ai.google.dev/gemini-api/terms)

OpenRouter routes to upstream providers with differing policies. Restrict endpoints/models to reviewed privacy settings and disclose both the router and upstream; a general no-training toggle is not proof of zero retention. [OpenRouter data collection](https://openrouter.ai/docs/guides/privacy/data-collection)

## 17. Offline behavior and synchronization boundaries

SQLite is authoritative for tasks, schedules, occurrences, history, and settings. All local mutations commit before UI success. An outbox holds upload, finalize, poll/retry, and deletion operations with stable IDs. There is no cloud task sync in MVP; outbox transmission is for verification/privacy operations only.

Submission states: queued_local, initializing, uploading, queued_server, processing, resolved, service_error, canceled, expired. Persist upload checkpoints and backend IDs. Recover initializing/uploading after process death by querying server, not assuming success. An expired signed URL is replaced for the same proof ID. Finalize and retry are idempotent.

Client network retry: full-jitter exponential backoff starting at 5 seconds and capped at 1 hour; respect Retry-After; retry on connectivity/foreground and optional background opportunities. After 8 consecutive transport failures pause automatic foreground-loop retries and show Retry; do not fail evidence. Retry counters and nextAttemptAt survive restart. Credential failure refreshes once; repeated failure asks the user to reconnect their session without destroying local tasks. Integrity/unsupported-image errors require a new photo, not blind retry.

Offline queue max age is seven days from submission. Show deadline and allow cancellation/deletion. On age-out delete the queued image if not retained; no-expiry occurrences return to late, expiring occurrences become expired. Keep preference preserves the local image until deletion by user. A retained image may be resubmitted as a new eligible attempt, with a new submission instant.

Local pending protection is honored consistently by backend after reconnect, with explicit untrusted-client-time metadata. Results use server time for job/retention deadlines and client time only for self-tracked eligibility. Photos never count as completed merely because they are queued. Background execution and reconnect alone do not guarantee immediate upload; opening the app reliably starts queue processing while the app remains active.

## 18. Data models and relationships

Identifiers are UUIDs, except deterministic OS request identifiers and object keys. Every owned record has ownerLocalId and, where transmitted, ownerAuthId; ownership comes from the authenticated session, never an unrestricted request field. All mutable rows have createdAt, updatedAt, revision; deletion-capable rows have deletedAt. Nullable means explicitly null, not unknown default behavior.

| Entity | Fields beyond common metadata |
|---|---|
| User / LocalPrincipal | id, authUserId nullable, mode=local_guest/anonymous/registered, homeZoneId, consentVersion nullable, consentAt nullable. Registered is reserved for future use. |
| Task | id, ownerLocalId, currentVersion, state=active/paused/archived/deleted. |
| TaskVersion | taskId, version, title, description, expectedEvidence nullable, proofRequired, retention=keep/delete_after_verification, durationMinutes, expirationPolicy, graceMinutes nullable, reminderPolicy JSON, effectiveFrom, effectiveUntil nullable. Immutable once used. |
| TaskSchedule | taskId, taskVersion, ruleSchemaVersion=1, ruleType, rule JSON containing the fields in section 12. One rule per version. |
| TaskActivePeriod | id, taskId, startedAt, endedAt nullable, reason=created/resumed. Preserves pause/archive gaps for lazy history generation. |
| TaskOccurrence | id, taskId, taskVersion, ownerLocalId, startAt, dueAt, expiresAt nullable, intendedLocalStart, resolvedOffsetMinutes, snapshot JSON, canceledAt nullable, completedAt nullable, completionMethod=manual/ai nullable, completedBySubmissionId nullable, onTime nullable, revision. |
| Reminder | id, occurrenceId, candidateFireAt, effectiveFireAt, attemptOrdinal, kind=initial/repeat/snooze, requestedMethod, effectiveMethod, platformRequestId nullable, generationHash, state=planned/scheduled/canceled/delivery_observed/error, fallbackReason nullable. |
| ProofSubmission | id, occurrenceId, taskVersion, ownerLocalId, backendProofId nullable, clientSubmittedAt, serverReceivedAt nullable, protectionEndsAt, captureSource=camera/gallery, retentionSnapshot, state, imageAssetId, evidenceSnapshot, latestResultId nullable, attemptNumber, timingTrust=device_reported/server_received. |
| ImageAsset | id, submissionId, localPrivatePath nullable, remoteObjectKey nullable, sha256, mime, byteSize, width, height, storageState, localDeleteAfter nullable, remoteDeleteAfter nullable, deletionRequestedAt nullable, localDeletedAt nullable, remoteDeletedAt nullable. Paths never go into analytics. |
| VerificationResult | id, submissionId, effectiveDecision, modelDecision, confidence, reasonCode, reason, provider, model, schemaVersion, promptVersion, policyVersion, verifiedAt. Immutable. |
| UserSettings | ownerLocalId PK, defaults JSON, homeZoneId, quietHours JSON nullable, privacyConsent JSON, hideReminderContent=true, theme=system/light/dark. Actual OS permissions are read from OS, not trusted from cached settings. |
| OutboxOperation | id, type, entityId, idempotencyKey, payload JSON without image bytes/secrets, state, attempts, nextAttemptAt, lastErrorCode nullable, leaseUntil nullable. |
| DeletionRequest | id, scope, entityId nullable, requestedAt, serverState, retryAt nullable. Keep until remote deletion is acknowledged or disclosed retention deadline passes. |

An occurrence can have many submissions; each submission can have multiple technical verification runs but only one committed final evidence result. Service failures are job metadata, not VerificationResult decisions. Past rejected/uncertain submissions remain viewable even after a later attempt verifies.

```mermaid
erDiagram
    USER ||--o{ TASK : owns
    TASK ||--|{ TASK_VERSION : versions
    TASK ||--|{ TASK_ACTIVE_PERIOD : active_during
    TASK_VERSION ||--|| TASK_SCHEDULE : defines
    TASK_VERSION ||--o{ TASK_OCCURRENCE : generates
    TASK_OCCURRENCE ||--o{ REMINDER : schedules
    TASK_OCCURRENCE ||--o{ PROOF_SUBMISSION : receives
    PROOF_SUBMISSION ||--|| IMAGE_ASSET : uses
    PROOF_SUBMISSION ||--o| VERIFICATION_RESULT : resolves
    USER ||--|| USER_SETTINGS : configures
```

## 19. Database schema, constraints, and migrations

### 19.1 Local SQLite

Use explicit SQL migrations in a repository layer with foreign_keys=ON and WAL enabled. JSON blobs carry versioned policies/snapshots; searchable fields stay in columns. The schema below is a table-level contract, not application code.

| Table | Keys, constraints, and indexes |
|---|---|
| local_principals | id PK; auth_user_id UNIQUE nullable. |
| tasks | id PK; owner_local_id FK; index(owner_local_id,state). |
| task_versions | PK(task_id,version); task_id FK; version>0; duration_minutes>0; proof required implies nonempty expected evidence; valid expiration enum/grace combination. |
| task_schedules | PK(task_id,task_version), composite FK to task_versions; validated rule JSON. |
| task_active_periods | id PK; task_id FK; ended_at>started_at if nonnull; at most one open interval per task; no overlapping active intervals. |
| task_occurrences | id PK; composite version FK; UNIQUE(task_id,task_version,start_at); due_at>start_at; expires_at>=due_at if nonnull; index(owner_local_id,start_at), index(task_id,start_at). |
| reminders | id PK; occurrence_id FK; UNIQUE(occurrence_id,generation_hash,attempt_ordinal); platform_request_id UNIQUE nullable; index(state,effective_fire_at). |
| proof_submissions | id PK; occurrence_id FK; image_asset_id UNIQUE; backend_proof_id UNIQUE nullable; index(occurrence_id,client_submitted_at); partial UNIQUE(occurrence_id) for pending states. |
| image_assets | id PK; submission_id UNIQUE FK; nonnegative bytes; index(remote_delete_after,storage_state). Resolve mutual references by inserting submission then asset within one transaction with nullable asset link until finalized. |
| verification_results | id PK; submission_id UNIQUE FK; confidence between 0 and 1; decision enums validated; index(submission_id). |
| user_settings | owner_local_id PK/FK; schema_version. |
| outbox_operations | id PK; idempotency_key UNIQUE; index(state,next_attempt_at). |
| deletion_requests | id PK; index(server_state,retry_at). |
| schema_migrations | version PK; applied_at; checksum. |

Cross-row eligibility and one final completion are transactional invariants. completedAt implies completionMethod; AI completion requires completedBySubmissionId referring to a verified eligible submission on the same occurrence. Reminder action receipts have stable action IDs to deduplicate repeated native callbacks. Query timing states at read time rather than relying on a periodically updated status column.

Migrations are forward-only, versioned, tested against previous release fixtures, and transactional where supported. A failed migration stops writes and offers recovery; it must not reset user data automatically. Use bounded keyset pagination on (startAt,id), not unbounded history loading. Archive retains rows; permanent deletion may cascade only after scheduling remote cleanup and retaining the necessary deletion tombstones outside the deleted task subtree.

### 19.2 Backend PostgreSQL

Recommended Supabase-managed Postgres/Auth/private object storage, with a small TypeScript HTTP service and worker. Do not duplicate all local task/history tables on the server in MVP.

| Table | Fields and constraints |
|---|---|
| auth.users | Managed identity; anonymous initially, upgradeable later. |
| user_profiles | user_id PK/FK, consent_version, consent_at, last_seen_at, deletion_requested_at nullable; no unnecessary demographic fields. |
| proof_occurrence_snapshots | occurrence_id, user_id composite PK; task_id, task_version, immutable normalized title/description/evidence, start_at, due_at, expires_at, proof_required, snapshot_hash. Freeze on first proof; conflicting later snapshots return 409. |
| proof_submissions | id PK; user_id; occurrence_id FK with user_id; client_submission_id; client_submitted_at; received_at; protection_ends_at; retention; state; object_key nullable; image_hash/bytes; deletion timestamps; UNIQUE(user_id,client_submission_id). Partial unique pending attempt per user/occurrence. |
| verification_jobs | id PK; submission_id FK; generation; state; attempt_count; next_attempt_at; lease_until; last_error_code; UNIQUE(submission_id,generation). |
| verification_results | id PK; submission_id UNIQUE FK; normalized response fields from section 18; immutable. |
| deletion_jobs | id PK; user_id; proof_id nullable; scope; state; not_before; attempts; completion timestamp. |
| request_idempotency | user_id, route, key composite PK; request_hash; response/status or reference; expires_at. Retain at least 8 days, longer than the offline queue maximum. |
| usage_counters | user_id/day composite PK; submission_count, provider_attempt_count, budget_units; atomic quota checks. |

Indexes: jobs(state,next_attempt_at), submissions(user_id,received_at,id), submissions(state,remote_delete_after), and snapshots(user_id,occurrence_id). Worker claims jobs using transactional leases (e.g. SKIP LOCKED), checks tombstones before provider call and before result commit, and retries cleanup independently of classification.

RLS enforces auth.uid()=user_id on any directly reachable user table. Mobile clients cannot insert verification results, jobs, or trusted completion data. Storage is private; object access is user-scoped, and administrative credentials remain server-only. A privileged worker must still query with explicit user/record ownership and handle deletion barriers. Supabase supports RLS-based storage access controls. [Storage access control](https://supabase.com/docs/guides/storage/security/access-control)

## 20. Frontend architecture and technology decisions

| Area | Alternatives and tradeoffs | Selected approach and rationale |
|---|---|---|
| React Native setup | Expo Go has fixed native capabilities; Expo development builds support native modules; RN CLI gives direct native control with more setup/maintenance. | Expo development builds + prebuild/config plugins. Keeps a TypeScript workflow while permitting isolated native alarm modules. RN CLI is a fallback only if the prototype exposes a specific blocker. |
| Navigation | Expo Router offers file routes; React Navigation offers explicit typed stacks/tabs. | React Navigation for this small set of explicit screens; do not also add Expo Router. |
| State | Redux adds global ceremony; Zustand adds a store dependency; React state/context suffices for initial transient state. | SQLite repositories are durable truth; React state and narrow contexts for UI/session. Add a store only if real complexity warrants it. |
| Database | Key-value storage cannot reliably model occurrence relationships; SQLite supports transactions and indexes. | expo-sqlite with explicit SQL repositories/migrations; no ORM initially. |
| Secure local data | Plain database/private files rely on sandbox; database encryption adds key management. | SQLCipher-enabled expo-sqlite database with per-installation key in SecureStore; encrypted proof files through a maintained native crypto/file adapter selected in phase 1. No homemade cryptography. |
| Images | Custom native camera adds maintenance; Expo camera/image picker/manipulator cover capture and normalization. | expo-camera, expo-image-picker/system picker, expo-image-manipulator, expo-file-system; permissions encapsulated. |
| API | fetch is built in; Axios adds convenience but another dependency. | Typed fetch wrapper with schema validation, aborts, safe errors, and auth refresh. |
| Validation | Manual checks can drift; a runtime schema library provides shared validation. | Zod for form/API schemas; provider adapters emit supported JSON Schema subsets. |
| Dates | Native Date alone lacks safe wall-clock zone arithmetic; date library adds size. | Luxon and explicit temporal policy helpers, justified by DST/recurrence requirements. |
| Background | JS timers require app execution; OS schedulers are opportunistic. | expo-background-task for queue/coverage maintenance, native adapters where necessary; no deadline logic depending on timers. |
| Notifications | Remote push needs a network and duplicate avoidance; local OS requests work after app exits. | expo-notifications behind ReminderScheduler, native exact/inexact Android handling when the installed library cannot express required fallback. |

Expo development builds allow custom native libraries/configuration, unlike relying on Expo Go. [Development builds](https://docs.expo.dev/develop/development-builds/introduction/) SQLCipher is an expo-sqlite configuration option and must be tested in native builds. [Expo SQLite](https://docs.expo.dev/versions/latest/sdk/sqlite/)

Layering: screens/components → application services (CreateTask, GenerateOccurrences, SubmitProof, ApplyVerificationResult, ReconcileReminders, DeleteData) → domain models/pure policies → repository/API/platform ports → SQLite/HTTP/native adapters. UI never accesses provider SDKs or decides eligibility using ad hoc comparisons. Inject clock, IDs, repositories, and scheduler for tests. Domain modules contain no React or platform imports.

Encrypted proof file adapter writes encrypted durable bytes, decrypts only into a short-lived private upload/preview file or stream, and cleans scratch copies immediately afterward or on startup after a crash. Exclude scratch/queue directories and encryption keys from backup; do not represent sandbox protection alone as application encryption. If no compatible maintained adapter passes the phase-1 spike, document the reduced protection and resolve it before photo-capable production release.

## 21. Backend architecture and operations

```mermaid
flowchart LR
    UI[React Native screens] --> Domain[Application and domain services]
    Domain --> DB[Encrypted SQLite + private image queue]
    Domain --> Native[Notification and alarm adapters]
    Domain --> Client[Authenticated HTTP client]
    Client --> API[TypeScript API service]
    API --> Auth[Supabase Auth]
    API --> PG[Postgres records and durable jobs]
    API --> Storage[Private object storage]
    PG --> Worker[Verification and deletion worker]
    Worker --> Storage
    Worker --> Provider[AIProvider port]
    Provider --> Gemini[Gemini adapter]
    Provider --> Router[OpenRouter adapter]
```

Run one small TypeScript service (recommended Fastify) and a durable worker using the same domain/contracts package. Use managed Postgres as the queue initially; Redis/Kafka and microservices are unnecessary. Deploy API/worker as managed container services with secret management, health checks, TLS, and a region selected for launch users/data requirements. A serverless-only alternative reduces process management but needs durable enqueue/timeout-safe workers; do not keep AI calls inside a mobile-facing request.

API validates JWTs, ownership, schemas, quotas, and consent; issues scoped upload slots; finalizes images; exposes result polling; and enqueues deletion. Worker owns image validation/normalization, provider calls, schema checks, result policy, retention cleanup, and retries. Finalize returns quickly after storage checks/enqueue (target under 2 seconds excluding upload), never waits for inference.

Observability: opaque request/job IDs, latency, job age, result distribution, upload errors, cleanup backlog, and provider usage/cost. Logs contain no photos, raw task descriptions, authorization headers, signed URLs, or unrestricted model responses. Alert on oldest due deletion >1 hour, sustained failed cleanup, exhausted provider quota, and jobs exceeding protection deadlines. Default sanitized operational log retention 30 days; deployment configuration may shorten it.

Set per-user and deployment-wide provider spending caps. When exhausted, return retryable budget_unavailable with an actionable message. Do not classify evidence. Config/provider changes are audited; verify model schema/vision capability before enabling a new model. Separate dev/staging/production credentials and buckets. Use synthetic/consented test photos outside production.

## 22. API endpoints and contracts

Base path /v1. HTTPS only. JSON uses camelCase and UTC timestamps; bodies max 32 KiB except direct image upload. Auth is Authorization: Bearer <Supabase JWT>. JWT validation checks signature, issuer, audience, expiration, and project. Every read/write verifies ownership. UUID possession is never authorization.

Responses use `{ "data": ..., "requestId": "..." }`; errors use `{ "error": { "code": "...", "message": "...", "retryable": true, "retryAfterSeconds": 30 }, "requestId": "..." }`. Never expose provider secrets or stack traces.

| Endpoint | Request | Response and behavior |
|---|---|---|
| GET /config | No private task data. | Schema/policy versions, active provider disclosure, image/quota limits, consent version; no secrets. Cache with bounded age. |
| PUT /me/consent | consentVersion, providerDisclosureVersion, acceptedAt. | Current consent record; reject obsolete versions with consent_required. |
| GET /me | Authenticated. | Anonymous identity, quota reset/counters, consent, deletion state. |
| POST /proofs | clientSubmissionId, occurrenceId, occurrenceSnapshot, clientSubmittedAt, retention, source, image metadata/hash; Idempotency-Key header. | 201 proofId, state=awaiting_upload, upload URL/token, uploadExpiresAt, protectionEndsAt; repeated identical request returns existing reference. |
| POST /proofs/:id/upload-url | Same proof, optional integrity metadata unchanged. | Refresh upload slot; no new submission/quota charge. |
| POST /proofs/:id/finalize | image hash and byte count, idempotency header. | 202 queued state; verifies object exists, ownership and integrity; safe to repeat. |
| GET /proofs/:id | Authenticated. | State, revision, submission/protection timestamps, normalized result nullable, service error nullable, retention/deletion state, nextRetryAt. |
| GET /proofs | cursor, limit (1–50), updatedSince optional. | Own verification records and nextCursor for installation recovery, not task sync. |
| POST /proofs/:id/retry | Idempotency header, no changed evidence. | 202 same proof/new job generation if retryable and eligible; no conflicting concurrent job. |
| POST /proofs/:id/cancel | Idempotency header. | 202 cancellation acknowledged, cleanup queued; workers ignore completion thereafter. |
| GET /proofs/:id/image-url | Only keep-retention and not deleted. | Authenticated short-lived download URL, default 60 seconds; no public URL. |
| DELETE /proofs/:id/image | Idempotency header. | 202 image cleanup queued; preserve verification metadata. |
| DELETE /proofs/:id | Idempotency header. | 202 tombstone and cleanup; subsequent GET returns owned deleted state/410 until purge. |
| DELETE /occurrences/:id/proofs | Ownership-scoped occurrence ID. | 202 all occurrence proof metadata/images/jobs queued for deletion. |
| DELETE /tasks/:id/proofs | Ownership-scoped task ID. | 202 all server proof records for that task queued for deletion; no server task scheduling change. |
| POST /me/deletion-intent | Authenticated explicit Delete all data action. | Short-lived, single-use deletionIntentToken scoped to this user and action, expires in 5 minutes; no deletion yet. Anonymous users confirm in-app rather than supplying a nonexistent password. |
| DELETE /me/data | Explicit confirmation token from authenticated flow; idempotency. | 202 deletion request ID, stops new verification, tombstones and removes user data then identity. |
| GET /deletions/:id | Deletion-scoped receipt token after identity removal, or owner JWT before removal. | Pending/complete and deletion deadlines; token authorizes only this receipt. |

Guest sign-in/token refresh and later account linking use Supabase Auth's supported SDK/API, not a custom password service. Task CRUD is local repository behavior in MVP, so there are deliberately no cloud task CRUD/sync endpoints. All snapshot fields must pass the same domain validation as the app. Backend derives user ID, retention deadlines, job state, and AI result; it does not accept client-provided verified/completed flags.

Proof initialization requires startAt <= clientSubmittedAt and, when expiry exists, clientSubmittedAt < expiresAt. Reject initialization after protectionEndsAt, and reject clientSubmittedAt more than five minutes ahead of server time with clock_skew (400), asking the user to correct the device clock. Older offline timestamps remain device-reported and trusted only for self-tracking. A local queued submission that fails this validation remains incomplete and shows a timing error, not rejected evidence. Protection deadlines are computed as clientSubmittedAt+7 days; clients cannot supply a longer deadline.

Illustrative proof initialization payload:

```json
{
  "clientSubmissionId": "742c76d7-9049-4e51-92f1-d087c10a9d68",
  "occurrenceId": "cd2802f1-4952-5319-b06c-327cda1fdd38",
  "clientSubmittedAt": "2026-10-04T00:12:00.000Z",
  "retention": "delete_after_verification",
  "source": "camera",
  "occurrenceSnapshot": {
    "taskId": "f2c1a3d6-9789-4b00-9fa7-4cf4962a42c0",
    "taskVersion": 1,
    "title": "Drink water",
    "description": "Drink a glass of water.",
    "expectedEvidence": "A visible glass or bottle containing water.",
    "proofRequired": true,
    "startAt": "2026-10-04T00:00:00.000Z",
    "dueAt": "2026-10-04T00:30:00.000Z",
    "expiresAt": "2026-10-04T01:00:00.000Z"
  },
  "image": {
    "mime": "image/jpeg",
    "byteSize": 240000,
    "width": 1200,
    "height": 1600,
    "sha256": "<64 lowercase hex characters>"
  }
}
```

HTTP semantics: 400 invalid input, 401 invalid/expired auth, 403 missing consent/forbidden capability, 404 absent or not owned (do not leak existence), 409 conflicting snapshot/idempotency payload/concurrent attempt, 410 expired/deleted proof, 413 image too large, 415 unsupported image, 422 corrupt image, 429 quota/rate limit with Retry-After, 503 temporary service/budget failure. Provider failure after enqueue is returned in proof job state, not as a fabricated evidence rejection. Idempotency keys reused with a different request hash return 409. Upload URLs expire in 10 minutes and permit only one named object under that authenticated proof.

## 23. Authentication strategy

| Approach | Benefits | Costs | MVP decision |
|---|---|---|---|
| Pure local guest | No onboarding friction; offline. | No secure server identity or recovery. | Start here for non-AI use, with local principal UUID. |
| Authenticated anonymous guest | Secure owned API records without registration; can later link credentials. | Initial internet needed; reinstall/session loss may lose access; abuse controls needed. | Establish lazily at first online AI use. |
| Email/password | Durable recovery and familiar login. | Password/reset/security flows and onboarding friction. | Future account upgrade; use managed auth. |
| Google | Convenient federation. | Provider setup and platform/store requirements. | Future optional upgrade. |
| Apple | Native iOS federation and privacy features. | Platform setup and account linking complexity. | Future optional upgrade; review current Apple sign-in rules when adding social auth. |

Local principal remains stable when authUserId is added. Ownership mapping changes transactionally without changing task IDs; server user identity remains stable when linking credentials. Supabase supports anonymous identities and conversion to permanent accounts, making this migration feasible without redesigning task models. [Anonymous sign-ins](https://supabase.com/docs/guides/auth/auth-anonymous)

Keep refresh credentials in SecureStore; serialize refreshes; never put tokens in URLs or logs. Anonymous-session loss does not erase local tasks, but retained server data may be inaccessible. Clearly disclose that guest data is not backed up. Reinstallation may create a new identity; server inactivity cleanup removes orphaned records under section 25. Device identifiers are not authentication. Enable supported anonymous-signup abuse protection, rate limits, and server quotas; an embedded “app secret” cannot secure a mobile API.

## 24. Notification, alarm, and background architecture

ReminderScheduler port exposes capabilities, schedule, cancel, listPending, and reconcile. Capabilities include notification permission, channel availability, exactAlarmAllowed, nativeAlarmAvailable, and reasons for fallback. Keep platform logic in Android/iOS adapters, not feature screens. Native callbacks enqueue durable actions for application services; they do not assume the JS bridge is active.

### Android

- Android 13+ uses POST_NOTIFICATIONS runtime permission. Channel settings and global notifications can separately disable alerts. [Notification permission](https://developer.android.com/develop/ui/compose/notifications/notification-permission)
- Normal notifications use platform scheduling and a standard channel. Alarm preference selects a user-configurable high-importance sound/vibration channel. Check notification and exact scheduling capability independently.
- On Android 12+ exact scheduling generally involves special access; SCHEDULE_EXACT_ALARM is denied by default for many new installations on Android 14+. Check canScheduleExactAlarms before calling protected APIs and recheck on resume/revocation. [Android exact-alarm changes](https://developer.android.com/about/versions/14/changes/schedule-exact-alarms)
- Do not declare USE_EXACT_ALARM simply because habits have reminders; it is restricted to qualifying use cases. Exact alarm timing does not itself provide continuous audio or full-screen UI. Fallback uses an inexact alarm/notification and labels timing as approximate.
- Repeating exact delivery is not guaranteed by a repeating API. Plan one-shot occurrence reminders; Doze throttling means minute-frequency delivery cannot be guaranteed. Reboot clears alarm schedules and requires native restoration from the persisted plan after device unlock. Force-stop can prevent reminders/jobs until user reopening. [Android alarm scheduling](https://developer.android.com/develop/background-work/services/alarms)
- Full-screen intents have additional Android 14+ restrictions. Omit them from baseline; an optional genuine ringing-alarm feature needs eligibility review, authorization, foreground-service/audio lifecycle work, and physical-device testing. [Android 14 behavior changes](https://developer.android.com/about/versions/14/behavior-changes-14)

### iOS

- UNUserNotificationCenter schedules local notifications without requiring the app to be executing at delivery. Notification authorization, Focus, sound settings, and user preferences affect presentation. Ordinary notifications cannot promise continuous ringing or bypass silent mode.
- Baseline Alarm choice uses a prominent notification with a configured sound and honest “Notification fallback” explanation. Time Sensitive delivery, if adopted and permitted, is still user-controlled. Critical Alerts require separate entitlement/approval and are not assumed.
- iOS 26+ AlarmKit offers system-managed alarms with separate user authorization, unlike older iOS. Optional integration uses a Swift Expo module/config plugin, availability guards, NSAlarmKitUsageDescription, appropriate presentation/actions, and entitlement/extension checks against the chosen SDK. No AlarmKit API call is attempted on older versions. Apple documents the framework and per-app opt-in in [AlarmKit](https://developer.apple.com/documentation/alarmkit) and [WWDC25 AlarmKit session](https://developer.apple.com/videos/play/wwdc2025/230/).
- Notification pending capacity and AlarmKit capacity are distinct. Do not assume the application notification budget applies to AlarmKit; query/reconcile actual state and handle scheduling errors. Validate capacity on supported release builds in phase 1.
- Background refresh runs when iOS decides; force-quit can prevent background processing. App foreground reliably performs reconciliation. Do not attempt to use silent audio, frequent remote pushes, or JS timers to bypass execution limits.

Expo Background Task uses OS scheduling and has platform execution constraints; it is suitable for opportunistic queue maintenance, not exact reminders. [Expo Background Task](https://docs.expo.dev/versions/latest/sdk/background-task/) Expo Notifications handles local scheduling and notification interaction, with native-build configuration for sounds/channels. [Expo Notifications](https://docs.expo.dev/versions/latest/sdk/notifications/)

## 25. File/image storage and retention

Each submission snapshots the user's selected policy. Default delete_after_verification. Settings changes affect future submissions; “Delete existing photos” is a separate explicit action. Changing keep to delete for an existing image starts cleanup immediately and permanently; do not reconstruct it from provider output.

| Image class | Local device | Backend/cloud |
|---|---|---|
| Unsubmitted preview | Private temporary file; delete on cancel, leave-flow, or next startup after crash. | Never uploaded. |
| Pending proof | Encrypted persistent queue file up to seven days. | Private temporary object, max seven days from server receipt and no later than protectionEndsAt. |
| Verified, delete policy | Remove app-controlled photo/scratch copies promptly after result is applied, target within 1 hour of app execution. | Queue deletion in result transaction; target within 1 hour, sweeper enforces 24-hour maximum under normal operations. |
| Rejected/uncertain, delete policy | Keep for retake/retry up to 24 hours after result or queue/protection deadline, whichever earlier; user may delete immediately. | Same 24-hour terminal retention cap; automatic cleanup. |
| Technical failure, delete policy | Retain only until original seven-day submission deadline, unless user deletes earlier. | Retain only until min(receivedAt+7 days, protectionEndsAt). |
| Keep policy | Keep encrypted normalized proof and metadata until user/task/data deletion. | Keep until user deletion, with disclosed inactivity cleanup after 90 days without authenticated activity; warn in Settings and do not promise cloud backup. |

For a queued delete-policy photo, seven-day removal can only execute while the app or permitted background/native maintenance runs. A powered-off/force-stopped device cannot perform a timed deletion; delete immediately on next execution. This limitation is displayed in privacy information. Backend independently cleans its copies even if the app never reopens.

Local keep photos are primary history assets. If the app crashes before receiving a result and loses a local image unexpectedly, a keep object may be downloaded through authenticated short-lived access; delete-policy photos are not redownloaded merely for history. Storage errors never erase a recorded verified result; history shows “Photo unavailable.”

Objects have opaque per-user/proof keys, no original filenames. Never expose public buckets. Strip GPS metadata before network transmission and exclude queue/preview files from OS/cloud backup. Cache retained photos only privately; invalidate on deletion. Delete thumbnails and normalized provider derivatives along with originals. Signed URLs are not immediately revocable credentials; deleting the underlying object and blocking new URLs is required, and a URL lifetime must remain short.

Sweeper deletes abandoned uploads after 1 hour if never finalized, temporary objects at their deadline, stale job derivatives, and inactivity-expired keep objects. Idempotent deletion jobs verify absence and record completion. Object storage lifecycle rules are a second cleanup safeguard where supported; database sweeps remain authoritative.

User deletion immediately denies new access and cancels pending inference; actively stored app data is purged within 24 hours under normal operations. Metadata backups may retain already deleted records for up to 30 days; restored backups must replay tombstones before service resumes. Do not back up temporary image buckets, enable unnecessary object version retention, or claim external provider copies are removed by deleting our bucket. Production must validate and disclose actual host/provider retention, including logs and backups, before accepting personal photos.

## 26. Permissions and contextual requests

| Permission / capability | When asked | Denial/revocation behavior |
|---|---|---|
| Android POST_NOTIFICATIONS / iOS notification authorization | User first enables a reminder, following a plain-language explanation. | Save task; dashboard indicates reminders off; offer Settings link on explicit action. |
| Camera | User taps Take photo. | Explain and offer system gallery picker; do not ask again in a loop. |
| Gallery/photos | Invoke OS system picker first. Request broader access only if an actual feature requires it; MVP does not browse entire libraries. | Selected-photo/limited access is sufficient; offer camera alternative. |
| Android exact alarm special access | User chooses Alarm and asks to enable precise timing on a supporting OS. | Fall back to approximate notification; save requested/effective capability separately. |
| iOS AlarmKit authorization | Only for optional AlarmKit feature after user chooses a native alarm on iOS 26+. | Notification fallback with its own authorization state. |
| Background configuration | Configure supported modes/work scheduling at build time. | Explain actual limitations; not a general runtime permission granting permanent execution. |

No microphone, location, contacts, broad storage, overlay, or battery-optimization exemption is required by MVP. Platform declaration strings must explain the actual feature. Re-read OS capability on app resume and before protected operations; cached grant state is advisory. Prompt only when canAskAgain allows it; permanently denied states lead to a user-initiated Settings link. No permission is a prerequisite for viewing history or creating non-reminded tasks.

## 27. Privacy and security

Consent before first upload explains which provider processes images, what task text is sent, the AI's limits, retention, and how to delete data. Consent is versioned and revocable. Local pending submissions are not uploaded without current consent. Revocation cancels queued jobs, requests image cleanup, and leaves non-AI task management available; proof-required occurrences remain incomplete unless already verified. Account/provider changes requiring a different processing disclosure require renewed consent.

Use HTTPS, managed secret storage, least-privilege DB/storage grants, short-lived signed URLs, JWT validation, rate limits, size/decode limits, and safe error messages. Provider keys and service-role credentials never enter Expo public variables, source bundles, debug output, screenshots, or client-side provider SDKs. User content is untrusted for rendering and prompting; reasons are escaped plain text. No arbitrary image URL fetched from client input, preventing SSRF.

Protect local database and photos as described in section 20. Keys are installation-scoped; specify platform key accessibility suitable for permitted background jobs without weakening it to public storage. If keys are unavailable before first unlock, delay upload and retain queue state. SecureStore availability or restore failure must not trigger silent deletion. Do not add biometrics as a condition for routine background reminders. Explicitly disclose local OS sandbox/backup behavior and guest recovery limitations.

User can delete one photo, one occurrence's proofs, a task and its history, or all app data. Cancellation/deletion tombstones are checked before and after provider execution. If provider work is already running, its response is discarded after deletion, but transmission cannot be undone. Store only necessary safe result metadata; no facial embeddings or photo-content analytics.

Offline deletion clears local visibility/files immediately and queues remote deletion while preserving minimal credentials/request receipts needed to finish. Full offline reset offers “Delete local data now; remote deletion pending” and warns that uninstalling before reconnect may prevent the deletion request. Never promise immediate remote erasure without a reachable server; temporary/inactivity retention independently limits orphaned storage. Online full deletion obtains a receipt before removing credentials.

Launch checklist is an implementation deliverable: published privacy notice matching actual providers/regions/retention, App Store privacy declarations, Google Play Data Safety declarations, consent wording, verified deletion jobs, and access-control tests. Regional legal requirements and provider contractual choices remain launch decisions rather than invented guarantees.

## 28. Error handling and user feedback

| Situation | Required behavior |
|---|---|
| AI unavailable/timeout | Retryable job error, bounded backoff, retain eligible pending submission; never evidence rejection. |
| Invalid provider response | Validate failure → service_error → bounded retry; no completion. |
| Low confidence / unclear image | Uncertain result, explanation and retake guidance; no automatic completion. |
| Evidence mismatch | Rejected result with neutral reason; allow eligible resubmission. |
| No internet | Queue durable local submission; explain foreground/reconnect behavior. |
| Upload interrupted/URL expired | Reuse proof ID and refresh upload authorization; idempotent finalize. |
| Wrong hash/corrupt image | Clear file error; require normalization/retake; no inference result. |
| Notification denied/channel muted | Save task, persistent capability indicator, optional Settings link. |
| Camera denied | Offer gallery picker; do not block all proof entry. |
| Gallery unavailable | Offer camera and retry; no canceled picker error toast. |
| Exact/native alarm unavailable | Show actual fallback and expected approximate timing. |
| Deadline passes while pending | Honor section 13 eligibility protection; show original submitted time and protection deadline. |
| Provider quota exhausted | Pause with retry/reset time; keep evidence pending within retention limits. |
| Local disk full | Do not show submission success until durable image/state exist; offer cleanup and preserve draft. |
| App crashes mid-mutation | SQLite rollback or recovery marker; reconcile files/outbox/OS requests at next startup. |
| Auth expired | Refresh once; repeated failure requires session recovery while preserving local data. |
| Image deleted before retry | Photo unavailable; new submission required if occurrence still eligible. |
| Task deleted during inference | Ignore/tombstone response, cancel reminders, delete assets. |
| Encryption key unavailable | Explain temporarily locked storage or recovery limitation; never silently reset. |

Use concise actionable messages. Error codes are machine-readable; user messages are localized. Loading state has a cancel option where safe. Long operations survive navigation without disabling unrelated task management. No infinite spinner after retry exhaustion.

## 29. Android/iOS comparison

| Area | Android | iOS |
|---|---|---|
| Notifications | Runtime permission on Android 13+, channels and user/OEM settings. | Per-app authorization, sound/Focus/presentation settings. |
| Exact reminders | AlarmManager special access and idle constraints; capability checked at runtime. | Local notification scheduling; no universal continuous ringing through notifications. |
| Native alarms | Optional deeper native alarm behavior; exact timing, audio and full-screen access are separate concerns. | AlarmKit on iOS 26+ with separate authorization; older versions fallback. |
| Reboot | Restore alarm plan through native boot/unlock reconciliation. | Reconcile pending requests on foreground; validate persistence in device tests. |
| Force-stop/force-quit | Can disable jobs/reminders until reopen. | Can stop background processing; already scheduled local request behavior tested separately. |
| Gallery | Prefer system photo picker with scoped URIs; copy granted image promptly to private storage. | Prefer system picker and limited selected-photo access. |
| Background uploads | WorkManager-style execution is constrained; no exact execution promise. | OS-controlled background opportunities; no immediate reconnect guarantee. |
| Development | Native builds possible on Windows with Android tooling. | Native local build/debug requires macOS/Xcode; cloud builds can be initiated from Windows, but real iOS device QA remains mandatory. |

This capability matrix is product behavior, not a promise that OEM/system settings can be bypassed. Phase 1 records the exact selected SDK/OS versions and verified device results.

## 30. Recommended project structure

Create this structure only during later implementation, not during the specification-only task:

```text
SPECS.md
apps/
  mobile/
    src/
      navigation/
      screens/
      components/
      features/{tasks,proof,history,settings}/
      application/
      data/{sqlite,repositories,outbox,migrations}/
      api/
      platform/{notifications,alarms,permissions,secure-files}/
      theme/
      localization/
    modules/                 # owned native Expo modules if necessary
    plugins/                 # reproducible native configuration
    app.config.ts
  backend/
    src/
      routes/
      services/
      workers/
      providers/{gemini,openrouter}/
      storage/
      auth/
      observability/
packages/
  domain/                    # recurrence, eligibility, status, retention policies
  contracts/                 # versioned API/runtime schemas
database/
  server-migrations/
tests/
  fixtures/{recurrence,verification,migrations}/
  integration/
  device/
docs/
  decisions/
  privacy/
```

Use a small npm workspace or equivalent already adopted by the project; no monorepo build framework is necessary initially. Components are reusable presentation units; application services orchestrate transactions; repositories alone know persistence formats. Avoid a catch-all global store and duplicated date logic across platforms.

## 31. Environment variables and secrets

| Configuration | Location | Exposure |
|---|---|---|
| EXPO_PUBLIC_API_BASE_URL | Mobile build config | Public HTTPS endpoint. |
| EXPO_PUBLIC_SUPABASE_URL | Mobile build config | Public project endpoint. |
| EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Mobile build config | Public client key; relies on auth/RLS and does not grant admin access. |
| APP_ENV / build identifier | Build config | Public environment/version label. |
| SUPABASE_URL | Backend | Server configuration. |
| SUPABASE_SERVICE_ROLE_KEY or server secret key | Backend secret manager | Privileged; never client. Use the managed project's supported server credential form. |
| DATABASE_URL | Backend secret manager | Secret; scoped connection credentials. |
| AI_PROVIDER | Backend | gemini/openrouter allowlisted enum. |
| AI_MODEL | Backend | Reviewed vision/schema-capable model identifier. |
| GEMINI_API_KEY | Backend secret manager | Required only when Gemini enabled. |
| OPENROUTER_API_KEY | Backend secret manager | Required only when OpenRouter enabled. |
| AI_PROMPT_VERSION / AI_POLICY_VERSION | Backend release config | Versioned classification policy. |
| STORAGE_BUCKET / DEPLOYMENT_REGION | Backend | Private bucket/region configuration. |
| PROVIDER_TIMEOUT_MS / DAILY_BUDGET_LIMIT | Backend | Validated operational limits. |
| LOG_LEVEL / LOG_RETENTION_DAYS | Backend | Sanitized logging policy. |

Encryption keys and auth tokens are generated/runtime secrets stored in the appropriate secure store, not .env constants. Commit only redacted .env.example files during implementation; ignore actual secret files. Validate required values at startup and fail safely. Rotate keys, avoid printouts in CI, and scan compiled mobile artifacts as well as source for secrets. Notification channels/sounds and optional alarm usage strings are native build configuration, not remotely delivered executable configuration.

## 32. Development phases and gates

| Phase | Deliverables | Exit criteria |
|---|---|---|
| 0 — specification | This document, scope/assumptions/decisions, source references. | All 35 specification topics covered; no application scaffolding written. |
| 1 — feasibility | Pin SDK/OS versions; real-device reminder/background spike; SQLCipher/encrypted-photo adapter; provider vision/schema/privacy evaluation; hosting region and retention validation. | Capability matrix and signed-off dependency choices documented; no unresolved privacy/reliability blocker hidden by UI. |
| 2 — local domain and UI | Task form, recurrence engine, migrations, occurrence lifecycle, dashboard/history/settings. | Offline CRUD, DST fixtures, edits/pause gaps, dense-history generation, and independent occurrences verified. |
| 3 — reminders | Permission flows, scheduler/reconciliation, snooze, budgets, reboot/action handling, capability indicators. | Device matrix passes baseline notification/fallback acceptance and shows truthful coverage. |
| 4 — secure verification | Guest auth, consent, private upload API, Postgres jobs, Gemini adapter, normalized results, quotas/idempotency. | Ownership/secret/error tests pass; labeled evidence evaluation meets release targets. |
| 5 — durable proof and privacy | Offline image queue, encryption, polling/recovery, retention/deletion, retained photo history. | Crash/network/deadline/deletion tests pass; no premature completion or false rejection. |
| 6 — hardening and optional alarms | Accessibility, performance, store/privacy preparation, optional AlarmKit prototype/integration, OpenRouter compatibility tests. | Physical device acceptance, production privacy policy, operating runbook, release build verification. Optional enhancement failures do not change baseline claims. |
| Future | Registration/linking, sync, stats/social/widgets as separate specifications. | New scope explicitly accepted; migration/conflict design reviewed. |

No fixed delivery dates are assumed. Do not implement the app until phase 0 is complete; completing this specification does not itself authorize starting later phases in this task.

## 33. Testing strategy

Use Jest or a compatible TypeScript test runner for pure domain/repository policies, React Native Testing Library for important screen flows, backend integration tests against isolated Postgres/private storage, and a small Maestro device suite plus manual real-device checks. Do not add multiple overlapping E2E frameworks.

Required domain fixtures:

- One-time, elapsed minute/hour, every-N-day, selected-weekday, weekly anchor, count and inclusive-until boundaries.
- DST gap/fold in America/New_York and Europe/Berlin, half-hour offset in Asia/Kolkata, non-hour DST transition in Australia/Lord_Howe, and non-DST Asia/Singapore.
- Exactly S/D/E, midnight/cross-day windows, overlap, leap day, clock changes, zone edits, pause/resume/archive, history backfill, and generation caps.
- Manual/proof completion eligibility, rejected/uncertain retry, technical retry, pending deadline protection and seven-day exhaustion, stale results and duplicate callbacks.
- Reminder clamp/quiet hours/stop boundaries/budgets/snooze and crash between DB commit and OS request.

Integration/security tests: invalid JWT/foreign-owner UUIDs/RLS, immutable snapshot conflicts, image decode/hash/size limits, idempotency payload conflicts, expired upload URL, upload replay, worker lease expiry, double finalization, consent revocation, account deletion during provider call, cleanup failures/retries, and secret scans on release bundles. Corrupt/malicious image input and text prompt injection must not escape classification or yield trusted unvalidated output.

Offline/recovery tests: airplane mode before submit, connection loss halfway through upload, process kill at each queue stage, reconnect after expiry but within protection, reconnect after protection ends, storage exhaustion, key temporarily locked, and guest token loss. Every case checks both visible state and durable DB/files.

Provider evaluation uses a consented/synthetic labeled set: matching, mismatching, ambiguous, low light, cropped, screenshots, duplicate images, unobservable activity, adversarial text, and sensitive-content refusal. Record false acceptance, false rejection, uncertain rate, latency, and cost per model/prompt version. Initial release target: false acceptance <=5% on the held-out labeled set, with at least 100 cases and an explicitly reported sample size/confidence interval. This is a release evaluation target, not a guarantee for real-world evidence. Never lower thresholds solely to reduce uncertain results.

Physical-device matrix includes supported minimum OS, current Android/iOS releases, iOS 26 AlarmKit when enabled, a Pixel and at least one OEM with aggressive battery management, lock screen, silent/Focus/DND, power saving, reboot, revoked permissions, force-stop/quit, long inactivity and dense minute-based schedules. Test release builds; simulators alone cannot establish reminder reliability.

Privacy acceptance: metadata stripped before upload, private bucket denies cross-user access, abandoned upload cleaned, terminal delete-policy image removed remotely within normal-operation cap, local cleanup on next execution after shutdown, derivatives/thumbnails removed, no resurrection on backup restore, and provider/backup caveats visible. Accessibility checks cover screen reader and large font, especially the creation form and results.

Performance targets on a representative midrange device: cached dashboard interactive in about 1 second for 10,000 stored occurrences; history loads in pages of 50; large generation/reconciliation runs in bounded batches without freezing UI. Verification displays persisted pending state within 1 second of successful local write; normal inference target under 30 seconds is measured, never guaranteed. Local storage list/cleanup remains usable after months of usage.

## 34. Important edge cases and required outcomes

| Edge case | Resolution |
|---|---|
| Due time earlier than start clock | Require explicit next-day offset; preview duration; reject ambiguous invalid window. |
| Schedule edit while proof pending | Keep original occurrence/version snapshot; result cannot verify a new version. |
| More than one overdue occurrence | List independently; selected proof belongs to one ID only. |
| Gallery photo is old or reused | No freshness guarantee; advisory duplicate notice; evidence match is not proof of current action. |
| User changes retention while processing | Submission snapshot holds unless explicit delete action; stricter delete action wins and is irreversible. |
| Notification fires just after completion | Opening resolves current state and shows completed; reconciliation cancels remaining requests. |
| User disables OS notification channel | Surface channel-specific fallback/off state on next capability check. |
| OS request capacity reached | Prioritize next initial reminders, show coverage gap, never silently report complete coverage. |
| App unopened beyond scheduling horizon | Already scheduled requests may deliver; no promise of future refill; reconcile/backfill on reopen. |
| Missing/uninstalled anonymous credentials | Keep local tasks; disclose inability to access old remote objects; retention sweep limits orphaned records. |
| Remote verified result after local deletion | Tombstone wins; ignore and clean result/assets. |
| Provider rejects prompt for safety | Uncertain/unsupported assessment with safe explanation; no medical or identity inference. |
| No expiry and prolonged outage | Late occurrence remains available; individual queued image ages out after seven days. |
| Keep photo disappears/corrupts | Verification history remains; photo unavailable state; authenticated recovery only if object still exists. |
| Server/device time disagree | Store both, label device timing trust, prevent corrupt future/invalid windows; no anti-cheating claims. |
| Upload initialized before expiry but completed later | Eligibility uses durable client submission time, not upload completion; enforce protection deadline. |
| User cancels while worker finishes | Transactional cancellation/result race has one winner; acknowledged cancellation prevents later completion. |
| Multiple taps or repeated native actions | Stable idempotency/action IDs and transactional invariants prevent duplicate attempts/completions. |
| Dense recurrence and long absence | Bounded lazy generation, paginated history, no missed-reminder burst. |
| Backup restores records without matching keys | Block inaccessible encrypted data with recovery explanation; never upload undecipherable/cross-owner records. |

## 35. Decisions, remaining technical choices, and references

Resolved recommendations: Expo development builds; TypeScript; React Navigation; SQLite local-first occurrence history; explicit task versions; paid Gemini behind a backend-only provider port; authenticated anonymous AI use; managed Postgres/Auth/private storage; durable jobs; default delete retention; honest notification alarm fallback; UTC instants plus IANA calendar recurrence; uncertain evidence never auto-completes; no task cloud sync in MVP.

Remaining implementation/launch choices are bounded and do not leave core product behavior undefined:

| Choice | Available approaches / tradeoff | Recommendation and gate |
|---|---|---|
| Exact SDK and minimum OS | Latest stable SDK may drop older devices; older supported SDK adds maintenance. | Pin supported stable versions in phase 1 after native dependency compatibility tests. |
| Photo encryption library | Maintained native file crypto vs OS-only protected storage. Native crypto adds key/stream complexity; OS-only protection provides a weaker at-rest claim. | Select a maintained native authenticated-encryption implementation; production photo feature waits for verified compatibility or an explicit revised protection disclosure. |
| Model ID | Faster low-cost vision model vs larger model with potentially better evidence reasoning. | Compare labeled set, latency, structured schema capability, and privacy; keep server-configured and versioned. |
| Host and data region | Managed containers plus Supabase vs all-in-one functions. Containers add deployment work; functions need explicit durable-job orchestration. | Small container API/worker with managed Postgres/storage in a reviewed region; confirm real retention/backups before launch. |
| Native alarms | Notification fallback vs Android ringing/AlarmKit modules. Native alarms improve prominence but add policy/native/testing work. | Ship truthful baseline fallback; integrate AlarmKit only after phase-1/6 device proof and contextual authorization. |
| Future registration | Email/password vs Google/Apple linking. Passwords need reset UX; federation needs platform policy setup. | Keep anonymous identity upgrade path, implement only in a separate accepted account phase. |
| Future synchronization | Server-authoritative occurrence generation vs replicated local-first task sync. Central authority simplifies conflicts but reduces offline independence; replication needs conflict/tombstone design. | Separate sync specification with stable IDs, versions, and ownership mapping already provided here. |

Technical source notes were reviewed on 2026-10-04. Official documents support platform constraints and supported API features; scheduling budgets, retention deadlines, confidence thresholds, limits, and phase gates in this document are ProofHabit design choices. Recheck official SDK/store/provider requirements at implementation and release, because those can change.

Primary references are linked at the relevant decisions above. Additional permission/capture and security details should be verified against the pinned SDK documentation during phase 1 rather than assuming a package's default manifests or storage paths satisfy this policy. No unresolved choice authorizes exposing keys, treating transport errors as evidence failure, or replacing occurrence history with a single task completion flag.
