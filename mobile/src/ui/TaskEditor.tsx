import React, { useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { DateTime } from "luxon";
import { store, validateTask } from "../services/store";
import { ongoingStart, starts, wallTime } from "../domain/recurrence";
import { eligible } from "../domain/lifecycle";
import { readReminderStatus } from "../services/reminder-status";
import { taskAlertSummary } from "../domain/alert-summary";
import { Schedule, TaskVersion } from "../domain/types";
import {
  Button,
  Choice,
  Disclosure,
  FormSection,
  Field,
  Screen,
  Toggle,
  useApp,
} from "./components";
import DateTimeField from "./DateTimeField";
import { scheduleSummary, windowSummary } from "../domain/schedule-summary";
import { color, styles as s } from "./theme";
export default function TaskEditor() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, now: clock } = useApp();
  const existing = data.tasks.find((t) => t.id === id)?.versions.at(-1);
  const now = DateTime.now()
    .setZone(data.settings.zone)
    .plus({ minutes: 2 })
    .startOf("minute");
  const initial: TaskVersion = existing ?? {
    version: 1,
    effectiveFrom: clock,
    title: "",
    description: "",
    evidence: "",
    proof: false,
    retention: data.settings.retention,
    duration: 30,
    expiry: "open",
    grace: 30,
    schedule: {
      kind: "days",
      date: now.toISODate()!,
      time: now.toFormat("HH:mm"),
      zone: data.settings.zone,
      interval: 1,
      weekdays: [now.weekday],
    },
    reminder: {
      method: data.settings.defaultMethod,
      at: "start",
      lead: data.settings.defaultLead,
      repeat: data.settings.defaultRepeat,
      snooze: data.settings.defaultSnooze,
    },
  };
  const [v, setV] = useState(initial);
  const initialStart = wallTime(
    initial.schedule.date,
    initial.schedule.time,
    initial.schedule.zone,
  );
  const initialDue = initialStart.plus({ minutes: initial.duration });
  const [dueTime, setDueTime] = useState(initialDue.toFormat("HH:mm"));
  const [dueDays, setDueDays] = useState(
    String(
      Math.round(
        initialDue.startOf("day").diff(initialStart.startOf("day"), "days")
          .days,
      ),
    ),
  );
  const [dueDayMode, setDueDayMode] = useState(
    Number(dueDays) > 1 ? "more" : dueDays,
  );
  const [frequency, setFrequency] = useState(
    existing?.schedule.kind === "elapsed"
      ? existing.schedule.interval % 60 === 0
        ? "hours"
        : "minutes"
      : (existing?.schedule.kind ?? "days"),
  );
  const [interval, setInterval] = useState(
    String(
      existing?.schedule.kind === "elapsed" &&
        existing.schedule.interval % 60 === 0
        ? existing.schedule.interval / 60
        : initial.schedule.interval,
    ),
  );
  const [until, setUntil] = useState(initial.schedule.until ?? "");
  const [count, setCount] = useState(
    initial.schedule.count ? String(initial.schedule.count) : "",
  );
  const [error, setError] = useState("");
  const [customRepeat, setCustomRepeat] = useState(
    ![0, 15, 30, 60].includes(initial.reminder.repeat),
  );
  const [customSchedule, setCustomSchedule] = useState(
    initial.schedule.kind === "elapsed" ||
      (initial.schedule.kind !== "once" && initial.schedule.interval !== 1),
  );
  const patch = (update: Partial<TaskVersion>) =>
    setV((x) => ({ ...x, ...update }));
  const schedule = (update: Partial<Schedule>) =>
    setV((x) => ({ ...x, schedule: { ...x.schedule, ...update } }));
  const reminder = (update: Partial<TaskVersion["reminder"]>) =>
    setV((x) => ({ ...x, reminder: { ...x.reminder, ...update } }));
  function build(): TaskVersion {
    const kind = (
      frequency === "hours" || frequency === "minutes" ? "elapsed" : frequency
    ) as Schedule["kind"];
    const rule = {
      ...v.schedule,
      kind,
      interval:
        kind === "once"
          ? 1
          : Number(interval) * (frequency === "hours" ? 60 : 1),
      until: until || undefined,
      count: count ? Number(count) : undefined,
    };
    const start = wallTime(rule.date, rule.time, rule.zone);
    if (
      !dueDays.trim() ||
      !Number.isInteger(Number(dueDays)) ||
      Number(dueDays) < 0 ||
      Number(dueDays) > 7 ||
      (dueDayMode === "more" && Number(dueDays) < 2)
    )
      throw new Error(
        "Choose a due day between the same day and seven days later.",
      );
    const end = wallTime(
      start.plus({ days: Number(dueDays) }).toISODate()!,
      dueTime,
      rule.zone,
    );
    if (end.toMillis() <= start.toMillis())
      throw new Error(
        "Due time must follow start time. Choose Next day for an overnight habit.",
      );
    return {
      ...v,
      schedule: rule,
      duration: Math.round((end.toMillis() - start.toMillis()) / 60000),
    };
  }
  let preview: number[] = [];
  let previewError = "";
  let draft: TaskVersion | undefined;
  try {
    draft = build();
    validateTask(draft);
    preview = starts(draft.schedule, clock, clock + 366 * 86400000, 5);
    const current = !id ? ongoingStart(draft, clock) : undefined;
    if (current !== undefined) preview = [current, ...preview].slice(0, 5);
  } catch (e) {
    previewError = e instanceof Error ? e.message : "Check schedule fields.";
  }
  return (
    <Screen compact>
      <View style={{ gap: 4 }}>
        <Text style={s.eyebrow}>{id ? "YOUR ROUTINE" : "ONE SMALL STEP"}</Text>
        <Text
          style={{
            fontSize: 28,
            fontWeight: "800",
            letterSpacing: -0.8,
            color: color.ink,
          }}
        >
          {id ? "Edit habit" : "New habit"}
        </Text>
        <Text style={s.small}>A clear plan. A little room to grow.</Text>
      </View>
      <FormSection number="01" title="Habit">
        <Field
          label="Habit name"
          placeholder="e.g. Drink a glass of water"
          value={v.title}
          onChangeText={(title) => patch({ title })}
          maxLength={120}
        />
        <Toggle
          label="Require photo proof"
          detail="Verify a photo to complete this habit."
          value={v.proof}
          onChange={(proof) => patch({ proof })}
        />
        {v.proof ? (
          <Field
            label="What should the photo show?"
            placeholder="e.g. A glass or bottle containing water"
            value={v.evidence}
            onChangeText={(evidence) => patch({ evidence })}
            multiline
          />
        ) : null}
        <Disclosure
          title="Description & photo preferences"
          summary={
            [
              v.description ? "Description added" : "",
              v.proof
                ? v.retention === "keep"
                  ? "Keep photos"
                  : "Delete verified photos"
                : "",
            ]
              .filter(Boolean)
              .join(" · ") || "Optional"
          }
          initiallyOpen={
            Boolean(initial.description) ||
            (initial.proof && initial.retention !== data.settings.retention)
          }
        >
          <Field
            label="Description"
            placeholder="A little context for your routine"
            value={v.description}
            onChangeText={(description) => patch({ description })}
            multiline
            maxLength={2000}
          />
          {v.proof ? (
            <>
              <Choice
                label="Save proof photos"
                value={v.retention}
                onChange={(retention) => patch({ retention })}
                options={[
                  { value: "delete", label: "Delete after verification" },
                  { value: "keep", label: "Keep on my phone" },
                ]}
              />
              <Text style={s.small}>
                AI checks what the photo shows. Add your own provider key and
                consent in Settings.
              </Text>
            </>
          ) : null}
        </Disclosure>
      </FormSection>
      <FormSection number="02" title="Schedule">
        <DateTimeField
          compact
          mode="date"
          zone={v.schedule.zone}
          label="Start date"
          value={v.schedule.date}
          onChangeText={(date) => schedule({ date })}
        />
        <DateTimeField
          compact
          mode="time"
          zone={v.schedule.zone}
          date={v.schedule.date}
          label="Start time"
          value={v.schedule.time}
          onChangeText={(time) => schedule({ time })}
        />
        <DateTimeField
          compact
          mode="time"
          zone={v.schedule.zone}
          date={
            wallTime(v.schedule.date, v.schedule.time, v.schedule.zone)
              .plus({ days: Number(dueDays) || 0 })
              .toISODate() ?? undefined
          }
          label="Due time"
          value={dueTime}
          onChangeText={setDueTime}
        />
        <Choice
          label="Due day"
          value={dueDayMode}
          onChange={(day) => {
            setDueDayMode(day);
            setDueDays(day === "more" ? "2" : day);
          }}
          options={[
            { value: "0", label: "Same day" },
            { value: "1", label: "Next day" },
            { value: "more", label: "More days" },
          ]}
        />
        {dueDayMode === "more" ? (
          <Field
            label="Days after start · 2–7"
            value={dueDays}
            keyboardType="number-pad"
            onChangeText={setDueDays}
          />
        ) : null}
        <Choice
          label="Repeat"
          value={
            customSchedule
              ? "custom"
              : frequency === "days"
                ? "daily"
                : frequency === "weeks"
                  ? "weekly"
                  : "once"
          }
          onChange={(value) => {
            setCustomSchedule(value === "custom");
            setFrequency(
              value === "daily"
                ? "days"
                : value === "weekly"
                  ? "weeks"
                  : value === "custom"
                    ? "hours"
                    : "once",
            );
            setInterval(value === "custom" ? "2" : "1");
          }}
          options={[
            { value: "daily", label: "Daily" },
            { value: "weekly", label: "Selected days" },
            { value: "once", label: "One time" },
            { value: "custom", label: "Custom" },
          ]}
        />
        {customSchedule ? (
          <>
            <Choice
              label="Interval unit"
              value={frequency}
              onChange={(value) => {
                setFrequency(value);
                setInterval(value === "hours" ? "2" : "1");
              }}
              options={[
                { value: "minutes", label: "Minutes" },
                { value: "hours", label: "Hours" },
                { value: "days", label: "Days" },
                { value: "weeks", label: "Weeks" },
              ]}
            />
            <Field
              label={
                "Every N " +
                (frequency === "hours"
                  ? "hours"
                  : frequency === "minutes"
                    ? "minutes"
                    : frequency === "days"
                      ? "days"
                      : "weeks")
              }
              value={interval}
              keyboardType="number-pad"
              onChangeText={setInterval}
            />
          </>
        ) : null}
        {frequency === "weeks" ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(
              (label, i) => (
                <Pressable
                  key={label}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{
                    selected: v.schedule.weekdays.includes(i + 1),
                  }}
                  style={[
                    s.chip,
                    {
                      minHeight: 44,
                      justifyContent: "center",
                      paddingHorizontal: 11,
                    },
                    v.schedule.weekdays.includes(i + 1) && s.chipActive,
                  ]}
                  onPress={() =>
                    schedule({
                      weekdays: v.schedule.weekdays.includes(i + 1)
                        ? v.schedule.weekdays.filter((x) => x !== i + 1)
                        : [...v.schedule.weekdays, i + 1].sort(),
                    })
                  }
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "600",
                      color: v.schedule.weekdays.includes(i + 1)
                        ? "white"
                        : color.muted,
                    }}
                  >
                    {label}
                  </Text>
                </Pressable>
              ),
            )}
          </View>
        ) : null}
        <Disclosure
          title="Advanced schedule"
          summary={
            v.schedule.zone +
            (until ? " · End date set" : "") +
            (count ? " · Limit " + count : "")
          }
          initiallyOpen={Boolean(
            initial.schedule.until ||
            initial.schedule.count ||
            initial.schedule.zone !== data.settings.zone,
          )}
        >
          <Field
            label="Schedule time zone"
            value={v.schedule.zone}
            onChangeText={(zone) => schedule({ zone })}
            autoCapitalize="none"
          />
          {frequency !== "once" ? (
            <>
              <DateTimeField
                compact
                mode="date"
                zone={v.schedule.zone}
                optional
                label="End date · optional"
                value={until}
                onChangeText={setUntil}
              />
              <Field
                label="Occurrence limit · optional"
                value={count}
                keyboardType="number-pad"
                onChangeText={setCount}
              />
            </>
          ) : null}
          <Text style={s.small}>
            Calendar habits keep this time zone. Hour and minute intervals
            continue overnight.
          </Text>
        </Disclosure>
      </FormSection>
      <FormSection number="03" title="Reminder">
        <Choice
          value={v.reminder.method}
          onChange={(method) => reminder({ method })}
          options={[
            { value: "none", label: "None" },
            { value: "notification", label: "Notification" },
            { value: "alarm", label: "Alarm" },
          ]}
        />
        {v.reminder.method !== "none" ? (
          <>
            <Choice
              label="First alert"
              value={v.reminder.at}
              onChange={(at) => reminder({ at })}
              options={[
                { value: "start", label: "At start" },
                { value: "due", label: "Before due" },
              ]}
            />
            {v.reminder.at === "due" ? (
              <Field
                label="Minutes before due"
                value={
                  Number.isFinite(v.reminder.lead)
                    ? String(v.reminder.lead)
                    : ""
                }
                keyboardType="number-pad"
                onChangeText={(lead) =>
                  reminder({ lead: lead.trim() ? Number(lead) : NaN })
                }
              />
            ) : null}
            <Choice
              label="Repeat until completed"
              value={customRepeat ? "custom" : String(v.reminder.repeat)}
              onChange={(value) => {
                setCustomRepeat(value === "custom");
                reminder({
                  repeat:
                    value === "custom"
                      ? v.reminder.repeat || 20
                      : Number(value),
                });
              }}
              options={[
                { value: "0", label: "Off" },
                { value: "15", label: "15 min" },
                { value: "30", label: "30 min" },
                { value: "60", label: "1 hour" },
                { value: "custom", label: "Custom" },
              ]}
            />
            {customRepeat ? (
              <Field
                label="Repeat every · minutes"
                value={
                  Number.isFinite(v.reminder.repeat)
                    ? String(v.reminder.repeat)
                    : ""
                }
                keyboardType="number-pad"
                onChangeText={(repeat) =>
                  reminder({ repeat: repeat.trim() ? Number(repeat) : NaN })
                }
              />
            ) : null}
            <Text style={s.small}>
              {v.reminder.repeat > 0
                ? "Repeats continue after the due time, until completed."
                : "One alert for each scheduled occurrence."}
              {v.reminder.method === "alarm"
                ? " Alarm sound rings until dismissed or snoozed."
                : ""}
            </Text>
          </>
        ) : null}
        <Disclosure
          title="More reminder options"
          summary={
            v.reminder.method !== "none"
              ? "Snooze " + v.reminder.snooze + " min"
              : "Completion deadline"
          }
          initiallyOpen={
            initial.expiry !== "open" ||
            initial.reminder.snooze !== data.settings.defaultSnooze
          }
        >
          {v.reminder.method !== "none" ? (
            <Field
              label="Snooze · minutes"
              value={String(v.reminder.snooze)}
              keyboardType="number-pad"
              onChangeText={(snooze) => reminder({ snooze: Number(snooze) })}
            />
          ) : null}
          {v.reminder.method !== "none" && v.reminder.repeat > 0 ? (
            <Text style={s.small}>
              This habit stays open until completed and is marked late after its
              deadline.
            </Text>
          ) : (
            <>
              <Choice
                label="After the due time"
                value={v.expiry}
                onChange={(expiry) => patch({ expiry })}
                options={[
                  { value: "open", label: "Keep open" },
                  { value: "due", label: "Expire at due" },
                  { value: "grace", label: "Grace period" },
                ]}
              />
              {v.expiry === "grace" ? (
                <Field
                  label="Grace period · minutes"
                  value={String(v.grace)}
                  keyboardType="number-pad"
                  onChangeText={(grace) => patch({ grace: Number(grace) })}
                />
              ) : null}
            </>
          )}
          {v.reminder.method === "alarm" ? (
            <Text style={s.small}>
              Enable alarm timing and screen access in Settings. Alarm volume,
              Do Not Disturb and quiet hours apply.
            </Text>
          ) : null}
        </Disclosure>
      </FormSection>
      <View
        style={{
          backgroundColor: color.mint,
          padding: 16,
          borderRadius: 16,
          gap: 8,
        }}
      >
        <Text style={s.section}>Your plan</Text>
        {draft && !previewError ? (
          <Text style={[s.body, { fontSize: 13, lineHeight: 21 }]}>
            {scheduleSummary(draft)}
          </Text>
        ) : (
          <Text style={s.small}>
            {v.title.trim()
              ? previewError
              : "Give your habit a name to see its schedule."}
          </Text>
        )}
        {!id && preview[0] !== undefined && preview[0] < clock ? (
          <Text style={s.small}>
            Available immediately. At-start alerts begin shortly after saving.
          </Text>
        ) : null}
        <Disclosure
          title="Preview next dates"
          summary={
            preview.length
              ? preview.length + " completion windows"
              : "Check your schedule"
          }
        >
          {preview.map((at) => (
            <Text key={at} style={s.small}>
              {windowSummary(at, draft?.duration ?? 30, v.schedule.zone)}
            </Text>
          ))}
        </Disclosure>
        {draft?.schedule.kind === "elapsed" &&
        draft.schedule.interval < draft.duration ? (
          <Text style={s.small}>
            Completion windows overlap. Each occurrence needs its own
            completion.
          </Text>
        ) : null}
        {id ? (
          <Text style={s.small}>
            Reminder edits apply to unfinished occurrences. Started habits keep
            their deadlines and proof rules.
          </Text>
        ) : null}
      </View>
      {error ? (
        <View style={s.error}>
          <Text style={s.body}>{error}</Text>
        </View>
      ) : null}
      <Button
        title={id ? "Save changes" : "Create habit"}
        icon="checkmark"
        onPress={async () => {
          setError("");
          try {
            const next = build();
            validateTask(next);
            if (
              !preview.length &&
              (id
                ? !data.occurrences.some(
                    (o) => o.taskId === id && eligible(o, Date.now()),
                  )
                : ongoingStart(next, Date.now()) === undefined)
            )
              throw new Error(
                "Choose a schedule with an open window now or a future occurrence.",
              );
            const taskId = await store.saveTask(next, id);
            if (next.reminder.method !== "none")
              await store.enableNotifications();
            let confirmation =
              next.reminder.method === "none"
                ? "Habit saved. Reminders are off."
                : "Habit saved. Open Reminder status to check the next alert.";
            if (Platform.OS !== "web") {
              try {
                const result = taskAlertSummary(
                  store.getSnapshot().data,
                  taskId,
                  await readReminderStatus(),
                  Platform.OS,
                );
                confirmation = `Habit saved. ${result.message}${id && result.verified ? " Reminder schedules checked against your saved changes." : ""}`;
              } catch {
                /* Saving succeeded; a status read failure must not report a failed save. */
              }
            }
            store.setNotice(confirmation);
            router.replace({ pathname: "/task/[id]", params: { id: taskId } });
          } catch (e) {
            setError(
              e instanceof Error ? e.message : "Could not save the task.",
            );
          }
        }}
      />
    </Screen>
  );
}
