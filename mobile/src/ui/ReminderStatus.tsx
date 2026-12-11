import React, { useCallback, useEffect, useState } from "react";
import { AppState, Linking, Platform, Text } from "react-native";
import { DateTime } from "luxon";
import {
  readReminderStatus,
  ReminderStatus as Status,
} from "../services/reminder-status";
import { openAlarmPermission } from "../services/alarms";
import { store } from "../services/store";
import { Button, Card, Note, Screen, useApp } from "./components";
import { styles as s } from "./theme";
const time = (at: number) =>
  DateTime.fromMillis(at).toFormat("ccc d LLL, HH:mm:ss");
export default function ReminderStatus() {
  const { data } = useApp();
  const [status, setStatus] = useState<Status>();
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    try {
      setStatus(await readReminderStatus());
      setError("");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not read reminder status.",
      );
    }
  }, []);
  useEffect(() => {
    let active = true;
    const read = async () => {
      if (active) await refresh();
    };
    void read();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void read();
    });
    const timer = setInterval(() => {
      if (AppState.currentState === "active") void read();
    }, 10000);
    return () => {
      active = false;
      sub.remove();
      clearInterval(timer);
    };
  }, [refresh]);
  const rows = status
    ? [
        ...status.alarms.rows.map((a) => ({
          id: a.id,
          title: a.title,
          next: a.next,
          label: a.pendingComplete
            ? "Completion waiting to save"
            : a.ringing
              ? "Ringing now"
              : !status.access?.exact && a.next > 0
                ? "Blocked · allow alarm timing"
                : a.next > 0 && !a.registered
                  ? "Needs repair"
                  : a.next > 0 && a.next < status.checkedAt
                    ? "Overdue · check delivery"
                    : a.next > 0
                      ? a.snoozed
                        ? "Alarm · snoozed"
                        : "Alarm · registered"
                      : "No next ring",
        })),
        ...status.notifications.map((n) => ({
          ...n,
          label:
            !status.enabled || status.channelBlocked
              ? "Blocked · notification settings"
              : n.error ||
                (n.next && n.next < status.checkedAt
                  ? "Overdue · check delivery"
                  : "Notification · saved"),
        })),
      ].sort((a, b) => (a.next || Infinity) - (b.next || Infinity))
    : [];
  return (
    <Screen>
      <Text style={s.title}>Know what’s next.</Text>
      <Text style={s.small}>
        These are saved phone schedules. Times below use your phone’s current
        time zone: {DateTime.local().zoneName}. A saved schedule confirms setup;
        it does not confirm that you heard the alert.
      </Text>
      {error ? <Note>{error}</Note> : null}
      <Button
        title="Check & repair reminders"
        icon="refresh-outline"
        disabled={Platform.OS === "web"}
        onPress={async () => {
          await store.refreshReminders();
          await refresh();
        }}
      />
      {status ? (
        <>
          <Card>
            <Text style={s.section}>Phone readiness</Text>
            <Text style={s.body}>
              Notifications:{" "}
              {status.enabled && !status.channelBlocked ? "Allowed" : "Blocked"}
            </Text>
            <Button
              title="Open notification settings"
              secondary
              onPress={() => Linking.openSettings()}
            />
            {status.access ? (
              <>
                <Text style={s.body}>
                  Alarm timing:{" "}
                  {status.access.exact ? "Allowed" : "Needs access"}
                  {"\n"}Alarm screen:{" "}
                  {status.access.fullScreen ? "Allowed" : "Needs access"}
                  {"\n"}Alarm volume:{" "}
                  {status.access.volume === 0 ? "Muted" : "On"}
                  {"\n"}Battery optimization:{" "}
                  {status.access.batteryUnrestricted
                    ? "Unrestricted"
                    : "Enabled"}
                </Text>
                {!status.access.exact ? (
                  <Button
                    title="Allow alarm timing"
                    secondary
                    onPress={() => openAlarmPermission("exact")}
                  />
                ) : null}
                {!status.access.fullScreen ? (
                  <Button
                    title="Allow alarm screen"
                    secondary
                    onPress={() => openAlarmPermission("screen")}
                  />
                ) : null}
                <Button
                  title="Open alarm volume settings"
                  secondary
                  onPress={() => openAlarmPermission("sound")}
                />
                <Button
                  title="Open battery settings"
                  secondary
                  onPress={() => openAlarmPermission("battery")}
                />
                <Text style={s.small}>
                  If your phone delays alerts, allow ProofHabit to run without
                  battery restrictions. Some phones also have an auto-start
                  setting. Force-stopping the app prevents alerts until you
                  reopen it.
                </Text>
              </>
            ) : null}
            <Text style={s.body}>
              Quiet hours:{" "}
              {data.settings.quietStart
                ? `${data.settings.quietStart}–${data.settings.quietEnd} (${data.settings.zone})`
                : "Off"}
            </Text>
            <Text style={s.small}>
              Quiet hours postpone alerts. Do Not Disturb and phone sound
              settings may silence them.
            </Text>
          </Card>
          <Card>
            <Text style={s.section}>Next alerts · {rows.length} schedules</Text>
            {rows.length ? (
              rows.slice(0, 20).map((r) => (
                <React.Fragment key={r.id}>
                  <Text style={s.body}>{r.title}</Text>
                  <Text style={s.small}>
                    {r.label}
                    {r.next ? ` · ${time(r.next)}` : ""}
                  </Text>
                </React.Fragment>
              ))
            ) : (
              <Text style={s.body}>
                No alerts are saved. Check your habit’s reminder method and
                schedule, then use Check & repair.
              </Text>
            )}
            {rows.length > 20 ? (
              <Text style={s.small}>
                Showing the next 20 of {rows.length} schedules.
              </Text>
            ) : null}
            <Text style={s.small}>
              Checked {time(status.checkedAt)}. Repeating alerts stop when their
              occurrence is completed.
            </Text>
          </Card>
          <Card>
            <Text style={s.section}>Native alarm activity</Text>
            <Text style={s.body}>
              Last alarm triggered:{" "}
              {status.alarms.lastFiredAt
                ? time(status.alarms.lastFiredAt)
                : "None recorded"}
            </Text>
            <Text style={s.body}>
              Last schedule restore:{" "}
              {status.alarms.lastRestoredAt
                ? time(status.alarms.lastRestoredAt)
                : "None recorded"}
            </Text>
            <Text style={s.small}>
              Restore runs after reboot, app updates, time changes or granting
              alarm access. To check your phone, use Test alarm in Settings,
              lock the screen, then confirm that it rings. Repeat after a
              reboot.
            </Text>
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
