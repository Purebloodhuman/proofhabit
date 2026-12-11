import React from "react";
import { Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { store } from "../services/store";
import { scheduleLabel } from "../domain/recurrence";
import {
  Button,
  Card,
  Note,
  OccurrenceCard,
  Screen,
  confirm,
  datetime,
  useApp,
} from "./components";
import { styles as s } from "./theme";
import TaskReminder from "./TaskReminder";
export default function TaskDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, now: clock } = useApp();
  const task = data.tasks.find((t) => t.id === id);
  if (!task)
    return (
      <Screen>
        <Text style={s.section}>This habit is no longer available.</Text>
        <Button title="Back to Today" onPress={() => router.replace("/")} />
      </Screen>
    );
  const v = task.versions.at(-1)!;
  const all = data.occurrences
    .filter((o) => o.taskId === id)
    .sort((a, b) => a.start - b.start);
  const next = all.find((o) => o.start > clock);
  const recent = all
    .filter((o) => o.start <= clock)
    .reverse()
    .slice(0, 10);
  return (
    <Screen>
      <Text style={s.eyebrow}>{task.state.toUpperCase()} HABIT</Text>
      <Text style={s.title}>{v.title}</Text>
      {v.description ? <Text style={s.subtitle}>{v.description}</Text> : null}
      <Card>
        <Text style={s.section}>Your rhythm</Text>
        <Text style={s.body}>
          {scheduleLabel(v.schedule)} · {v.schedule.time}
        </Text>
        <Text style={s.small}>
          {v.schedule.zone} · {v.duration}-minute completion window
        </Text>
        <Text style={s.body}>
          {v.proof ? "Photo proof required" : "Complete with a tap"}
        </Text>
        {v.proof ? <Text style={s.small}>Expected: {v.evidence}</Text> : null}
        <Text style={s.small}>
          {v.reminder.method !== "none" && v.reminder.repeat > 0
            ? `Repeats every ${v.reminder.repeat} minutes until completed; remains open after due`
            : v.expiry === "open"
              ? "Remains open after due"
              : v.expiry === "due"
                ? "Expires at due"
                : `${v.grace} minutes of grace after due`}{" "}
          ·{" "}
          {v.retention === "keep"
            ? "Keep proof photos"
            : "Delete photos after verification"}
        </Text>
        <Text style={s.small}>
          Reminder: {v.reminder.method}
          {v.reminder.method === "alarm" ? " (ringing alarm)" : ""}
        </Text>
        {next ? (
          <Text style={s.body}>Next: {datetime(next.start)}</Text>
        ) : (
          <Text style={s.small}>
            {task.state === "active"
              ? "No next occurrence in the current horizon."
              : "Future occurrences are paused."}
          </Text>
        )}
      </Card>
      <TaskReminder taskId={id} />
      <Button
        title="Edit habit"
        icon="create-outline"
        onPress={() => router.push({ pathname: "/task/edit", params: { id } })}
      />
      <Button
        title={task.state === "active" ? "Pause habit" : "Resume habit"}
        secondary
        onPress={() =>
          store.taskState(id, task.state === "active" ? "paused" : "active")
        }
      />
      {task.state !== "archived" ? (
        <Button
          title="Archive habit"
          secondary
          onPress={async () => {
            if (
              await confirm(
                "Archive this habit?",
                "Future occurrences stop; existing history remains.",
              )
            ) {
              await store.taskState(id, "archived");
              router.replace("/");
            }
          }}
        />
      ) : null}
      <Text style={s.section}>Recent occurrences</Text>
      {recent.map((o) => (
        <OccurrenceCard
          key={o.id}
          o={o}
          onPress={() =>
            router.push({ pathname: "/occurrence/[id]", params: { id: o.id } })
          }
        />
      ))}
      {!recent.length ? (
        <Note>Your history will appear as scheduled occurrences begin.</Note>
      ) : null}
      <View style={s.divider} />
      <Button
        title="Delete habit permanently"
        secondary
        danger
        onPress={async () => {
          if (
            await confirm(
              "Delete this habit?",
              "All of its occurrences, history and app-controlled proof photos will be removed. Pending verification is canceled.",
            )
          ) {
            await store.deleteTask(id);
            router.replace("/");
          }
        }}
      />
    </Screen>
  );
}
