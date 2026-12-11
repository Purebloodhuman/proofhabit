import React, { useEffect, useState } from "react";
import { AppState, Platform, Text } from "react-native";
import { router } from "expo-router";
import { readReminderStatus } from "../services/reminder-status";
import { taskAlertSummary } from "../domain/alert-summary";
import { store } from "../services/store";
import { Button, Card, useApp } from "./components";
import { styles as s } from "./theme";
export default function TaskReminder({ taskId }: { taskId: string }) {
  const { data } = useApp();
  const task = data.tasks.find((t) => t.id === taskId);
  const revision = task?.versions.at(-1)?.version;
  const [message, setMessage] = useState("Checking saved phone schedules…");
  useEffect(() => {
    let alive = true;
    const read = async () => {
      if (Platform.OS === "web") {
        setMessage("Phone reminders are available in the installed app.");
        return;
      }
      try {
        const report = await readReminderStatus();
        const result = taskAlertSummary(
          store.getSnapshot().data,
          taskId,
          report,
          Platform.OS,
        );
        if (alive) setMessage(result.message);
      } catch {
        if (alive)
          setMessage(
            "Could not read the next reminder. Open Reminder status to check.",
          );
      }
    };
    void read();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void read();
    });
    const timer = setInterval(() => {
      if (AppState.currentState === "active") void read();
    }, 15000);
    return () => {
      alive = false;
      subscription.remove();
      clearInterval(timer);
    };
  }, [taskId, revision, task?.state]);
  return (
    <Card>
      <Text style={s.section}>Your next reminder</Text>
      <Text style={s.body}>{message}</Text>
      <Button
        title="View reminder status"
        secondary
        disabled={Platform.OS === "web"}
        onPress={() => router.push("/reminder-status")}
      />
    </Card>
  );
}
