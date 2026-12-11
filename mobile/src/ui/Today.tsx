import React, { useEffect, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { DateTime } from "luxon";
import { store } from "../services/store";
import { eligible, status, STATUS_LABEL } from "../domain/lifecycle";
import { scheduleLabel } from "../domain/recurrence";
import { Occurrence } from "../domain/types";
import {
  Button,
  Card,
  Disclosure,
  Icon,
  Screen,
  StatusBadge,
  useApp,
} from "./components";
import { color, styles as s } from "./theme";

function TodayHabitCard({ o }: { o: Occurrence }) {
  const { data, now } = useApp();
  const value = status(o, data.submissions, now);
  const ready = eligible(o, now) && value !== "pending";
  const open = () =>
    router.push({ pathname: "/occurrence/[id]", params: { id: o.id } });
  const due = DateTime.fromMillis(o.due);
  const sameDay = due.hasSame(DateTime.fromMillis(o.start), "day");
  return (
    <View
      style={[
        s.card,
        {
          padding: 15,
          borderRadius: 17,
          gap: 9,
          borderLeftWidth: value === "late" ? 3 : 1,
          borderLeftColor: value === "late" ? color.amber : color.line,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={o.snapshot.title + ", " + STATUS_LABEL[value]}
        onPress={open}
        style={[s.between, { alignItems: "flex-start" }]}
      >
        <Text
          style={{
            flex: 1,
            fontSize: 17,
            fontWeight: "700",
            color: color.ink,
            lineHeight: 23,
          }}
        >
          {o.snapshot.title}
        </Text>
        <StatusBadge value={value} />
      </Pressable>
      <View style={[s.row, { gap: 6 }]}>
        <Icon
          name={o.snapshot.proof ? "camera-outline" : "time-outline"}
          size={14}
          tint={color.muted}
        />
        <Text style={[s.small, { flex: 1 }]}>
          {value === "completed"
            ? "Completed " +
              DateTime.fromMillis(o.completedAt!).toFormat("HH:mm")
            : (value === "upcoming"
                ? "Starts " +
                  DateTime.fromMillis(o.start).toFormat("HH:mm") +
                  " · "
                : "") +
              "Due " +
              due.toFormat(sameDay ? "HH:mm" : "d LLL, HH:mm")}
          {o.snapshot.proof ? " · Photo proof" : ""}
        </Text>
      </View>
      {value !== "completed" ? (
        <View style={s.between}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={"Details for " + o.snapshot.title}
            onPress={open}
            style={{
              minHeight: 44,
              justifyContent: "center",
              paddingRight: 10,
            }}
          >
            <Text
              style={{ fontSize: 13, color: color.muted, fontWeight: "600" }}
            >
              View details
            </Text>
          </Pressable>
          <Button
            title={
              ready
                ? o.snapshot.proof
                  ? "Add proof"
                  : "Complete"
                : value === "pending"
                  ? "View progress"
                  : "View habit"
            }
            secondary={!ready}
            icon={
              ready
                ? o.snapshot.proof
                  ? "camera-outline"
                  : "checkmark"
                : "chevron-forward"
            }
            onPress={async () => {
              if (ready && !o.snapshot.proof) {
                await store.complete(o.id);
              } else if (ready && o.snapshot.proof)
                router.push({ pathname: "/proof/[id]", params: { id: o.id } });
              else open();
            }}
          />
        </View>
      ) : null}
    </View>
  );
}
export default function Today() {
  const snapshot = useApp();
  const { data, now: clock } = snapshot;
  const [day, setDay] = useState(DateTime.now().toISODate()!);
  const [limit, setLimit] = useState(30);
  const chooseDay = (date: string) => {
    setDay(date);
    setLimit(30);
  };
  useEffect(() => {
    void store.ensureDay(day).catch((e) => store.setNotice(e.message));
  }, [day]);
  const selected = DateTime.fromISO(day),
    week = selected.startOf("week");
  const today = DateTime.now().toISODate()!;
  const list = data.occurrences
    .filter((o) => DateTime.fromMillis(o.start).toISODate() === day)
    .sort((a, b) => a.start - b.start);
  const done = list.filter((o) => o.completedAt !== undefined);
  const missed = list.filter(
    (o) => status(o, data.submissions, clock) === "expired",
  );
  const remaining = list
    .filter(
      (o) =>
        o.completedAt === undefined &&
        status(o, data.submissions, clock) !== "expired",
    )
    .sort(
      (a, b) =>
        Number(status(a, data.submissions, clock) === "upcoming") -
          Number(status(b, data.submissions, clock) === "upcoming") ||
        a.start - b.start,
    );
  const pct = list.length ? Math.round((done.length / list.length) * 100) : 0;
  const tasks = data.tasks.filter((t) => t.state !== "archived");
  const queued = data.submissions.filter(
    (x) => x.state === "queued" || x.state === "processing",
  ).length;
  return (
    <Screen safeTop compact>
      <View style={s.between}>
        <View style={{ gap: 3, flex: 1 }}>
          <Text style={[s.eyebrow, { letterSpacing: 1.5, fontSize: 10 }]}>
            PROOFHABIT
          </Text>
          <Text
            style={{
              fontSize: 30,
              fontWeight: "800",
              letterSpacing: -0.8,
              color: color.ink,
            }}
          >
            {day === today ? "Today" : selected.toFormat("ccc, d LLL")}
          </Text>
          <Text style={s.small}>{selected.toFormat("EEEE, d LLLL")}</Text>
        </View>
        <Button
          title="New habit"
          icon="add"
          onPress={() => router.push("/task/edit")}
        />
      </View>
      <View
        style={{
          backgroundColor: color.navy,
          borderRadius: 17,
          padding: 16,
          gap: 11,
        }}
      >
        <View style={s.between}>
          <Text style={{ color: "white", fontWeight: "600", fontSize: 15 }}>
            {list.length
              ? done.length + " of " + list.length + " completed"
              : "A little space for your routine"}
          </Text>
          <Text style={{ color: "#BDE8D0", fontWeight: "700", fontSize: 15 }}>
            {pct}%
          </Text>
        </View>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Habit progress"
          accessibilityValue={{
            min: 0,
            max: list.length || 1,
            now: done.length,
          }}
          style={{
            height: 5,
            borderRadius: 4,
            overflow: "hidden",
            backgroundColor: "#3C6057",
          }}
        >
          <View
            style={{ height: 5, width: `${pct}%`, backgroundColor: "#9DDDB9" }}
          />
        </View>
      </View>
      <View style={{ gap: 5 }}>
        <View style={s.between}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous week"
            onPress={() => chooseDay(selected.minus({ weeks: 1 }).toISODate()!)}
            style={{ minWidth: 44, minHeight: 44, justifyContent: "center" }}
          >
            <Icon name="chevron-back" size={18} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Return to today"
            onPress={() => chooseDay(today)}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text style={[s.small, { fontWeight: "600" }]}>
              {selected.toFormat("LLLL yyyy")}
              {day !== today ? " · Today" : ""}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next week"
            onPress={() => chooseDay(selected.plus({ weeks: 1 }).toISODate()!)}
            style={{
              minWidth: 44,
              minHeight: 44,
              alignItems: "flex-end",
              justifyContent: "center",
            }}
          >
            <Icon name="chevron-forward" size={18} />
          </Pressable>
        </View>
        <View style={{ flexDirection: "row", gap: 4 }}>
          {Array.from({ length: 7 }, (_, i) => week.plus({ days: i })).map(
            (d) => {
              const active = d.toISODate() === day;
              return (
                <Pressable
                  key={d.toISODate()}
                  accessibilityRole="button"
                  accessibilityLabel={d.toFormat("EEEE d LLL")}
                  accessibilityState={{ selected: active }}
                  onPress={() => chooseDay(d.toISODate()!)}
                  style={{
                    flex: 1,
                    alignItems: "center",
                    paddingVertical: 9,
                    gap: 6,
                    borderRadius: 12,
                    backgroundColor: active ? color.teal : "transparent",
                    borderWidth: 1,
                    borderColor:
                      !active && d.toISODate() === today
                        ? color.teal
                        : "transparent",
                  }}
                >
                  <Text
                    style={{
                      fontSize: 10,
                      color: active ? "#E2F5EB" : color.muted,
                    }}
                  >
                    {d.toFormat("ccc").slice(0, 2)}
                  </Text>
                  <Text
                    style={{
                      fontSize: 16,
                      fontWeight: "700",
                      color: active ? "white" : color.ink,
                    }}
                  >
                    {d.day}
                  </Text>
                </Pressable>
              );
            },
          )}
        </View>
      </View>
      <View style={s.between}>
        <Text style={s.section}>Your habits</Text>
        <Text style={s.small}>{remaining.length} remaining</Text>
      </View>
      {!list.length ? (
        <Card>
          <Text style={s.section}>
            {data.tasks.length
              ? "Nothing scheduled for this date"
              : "Start with one small habit"}
          </Text>
          <Text style={s.subtitle}>
            {data.tasks.length
              ? "Your habits are saved below. Pick another date or check their schedule."
              : "Choose something simple you can come back to each day."}
          </Text>
          {!data.tasks.length ? (
            <Button
              title="Create your first habit"
              icon="add"
              onPress={() => router.push("/task/edit")}
            />
          ) : null}
        </Card>
      ) : remaining.length ? (
        <>
          {remaining.slice(0, limit).map((o) => (
            <TodayHabitCard key={o.id} o={o} />
          ))}
          {remaining.length > limit ? (
            <Button
              title={"Show more (" + (remaining.length - limit) + ")"}
              secondary
              onPress={() => setLimit(limit + 30)}
            />
          ) : null}
        </>
      ) : (
        <View
          style={{
            backgroundColor: color.mint,
            borderRadius: 14,
            padding: 16,
            flexDirection: "row",
            gap: 10,
            alignItems: "center",
          }}
        >
          <Icon name="checkmark-circle" />
          <Text style={[s.body, { flex: 1 }]}>
            {done.length === list.length
              ? "All done for this day. A little progress adds up."
              : "No open habits for this date."}
          </Text>
        </View>
      )}
      {done.length ? (
        <Disclosure
          title={"Completed · " + done.length}
          summary="Your finished habits for this date"
        >
          {done.slice(0, limit).map((o) => (
            <TodayHabitCard key={o.id} o={o} />
          ))}
          {done.length > limit ? (
            <Button
              title="Show more completed"
              secondary
              onPress={() => setLimit(limit + 30)}
            />
          ) : null}
        </Disclosure>
      ) : null}
      {missed.length ? (
        <Disclosure
          title={"Missed · " + missed.length}
          summary="Completion windows that have ended"
        >
          {missed.slice(0, limit).map((o) => (
            <TodayHabitCard key={o.id} o={o} />
          ))}
          {missed.length > limit ? (
            <Button
              title="Show more missed"
              secondary
              onPress={() => setLimit(limit + 30)}
            />
          ) : null}
        </Disclosure>
      ) : null}
      {queued ? (
        <View
          style={[
            s.row,
            { backgroundColor: color.mint, borderRadius: 12, padding: 12 },
          ]}
        >
          <Icon name="cloud-upload-outline" size={18} />
          <Text style={[s.small, { flex: 1 }]}>
            {queued} photo{queued === 1 ? "" : "s"} awaiting verification.
          </Text>
        </View>
      ) : null}
      <View style={s.divider} />
      <Disclosure
        title={"Habit library · " + tasks.length}
        summary="Manage schedules and paused habits"
        initiallyOpen={!list.length && tasks.length > 0}
      >
        {tasks.map((t) => {
          const v = t.versions.at(-1)!;
          return (
            <Pressable
              key={t.id}
              accessibilityRole="button"
              accessibilityLabel={"Manage " + v.title}
              onPress={() =>
                router.push({ pathname: "/task/[id]", params: { id: t.id } })
              }
              style={[
                s.between,
                {
                  paddingVertical: 12,
                  borderBottomWidth: 1,
                  borderBottomColor: color.line,
                },
              ]}
            >
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[s.body, { fontWeight: "600" }]}>{v.title}</Text>
                <Text style={s.small}>
                  {scheduleLabel(v.schedule)} · {v.schedule.time}
                  {t.state !== "active" ? " · Paused" : ""}
                </Text>
              </View>
              <Icon name="chevron-forward" size={16} />
            </Pressable>
          );
        })}
        {!tasks.length ? (
          <Text style={s.small}>Your saved habits will appear here.</Text>
        ) : null}
      </Disclosure>
      {tasks.length ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="View reminder status"
          onPress={() => router.push("/reminder-status")}
          style={[s.row, { minHeight: 44, gap: 8 }]}
        >
          <Icon name="notifications-outline" size={16} tint={color.muted} />
          <Text style={[s.small, { flex: 1 }]}>
            {Platform.OS === "web"
              ? "Phone reminders available in the installed app"
              : snapshot.notifications
                ? "Reminders on · View next alerts"
                : "Reminders need attention · Check settings"}
          </Text>
          <Icon name="chevron-forward" size={14} />
        </Pressable>
      ) : null}
    </Screen>
  );
}
