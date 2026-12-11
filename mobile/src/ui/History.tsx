import React, { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { DateTime } from "luxon";
import { status } from "../domain/lifecycle";
import { store } from "../services/store";
import {
  Button,
  Card,
  Choice,
  Field,
  Icon,
  OccurrenceCard,
  Screen,
  useApp,
} from "./components";
import { styles as s } from "./theme";
export default function History() {
  const { data, now: clock } = useApp();
  const [date, setDate] = useState(DateTime.now().toISODate()!);
  const [filter, setFilter] = useState("all");
  const [task, setTask] = useState("all");
  const [limit, setLimit] = useState(30);
  const [scope, setScope] = useState("day");
  useEffect(() => {
    if (
      scope === "day" &&
      /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      DateTime.fromISO(date).isValid
    )
      void store.ensureDay(date).catch((e) => store.setNotice(e.message));
  }, [date, scope]);
  const list = data.occurrences
    .filter(
      (o) =>
        o.start <= clock &&
        (scope === "all" ||
          DateTime.fromMillis(o.start).toISODate() === date) &&
        (task === "all" || o.taskId === task) &&
        (filter === "all" || status(o, data.submissions, clock) === filter),
    )
    .sort((a, b) => b.start - a.start);
  return (
    <Screen safeTop>
      <View style={{ paddingTop: 24, gap: 8 }}>
        <Text style={s.eyebrow}>YOUR JOURNEY</Text>
        <Text style={s.title}>Little wins, remembered.</Text>
        <Text style={s.subtitle}>Every occurrence has a story of its own.</Text>
      </View>
      <Choice
        value={scope}
        onChange={setScope}
        options={[
          { value: "day", label: "Selected date" },
          { value: "all", label: "Loaded history" },
        ]}
      />
      {scope === "day" ? (
        <Field label="DATE · YYYY-MM-DD" value={date} onChangeText={setDate} />
      ) : null}
      <Choice
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: "All" },
          { value: "completed", label: "Completed" },
          { value: "late", label: "Late" },
          { value: "expired", label: "Expired" },
          { value: "pending", label: "Pending" },
          { value: "rejected", label: "Rejected" },
        ]}
      />
      <Choice
        label="HABIT"
        value={task}
        onChange={setTask}
        options={[
          { value: "all", label: "All habits" },
          ...data.tasks.map((t) => ({
            value: t.id,
            label: t.versions.at(-1)!.title,
          })),
        ]}
      />
      <Text style={s.small}>{list.length} occurrences · local history</Text>
      {list.slice(0, limit).map((o) => (
        <View key={o.id} style={{ gap: 6 }}>
          <Text style={s.small}>
            {DateTime.fromMillis(o.start).toFormat("ccc, d LLL")}
          </Text>
          <OccurrenceCard
            o={o}
            onPress={() =>
              router.push({
                pathname: "/occurrence/[id]",
                params: { id: o.id },
              })
            }
          />
        </View>
      ))}
      {list.length > limit ? (
        <Button
          title="Load more history"
          secondary
          onPress={() => setLimit(limit + 30)}
        />
      ) : null}
      {!list.length ? (
        <Card>
          <Icon name="time-outline" size={34} />
          <Text style={s.section}>Your story is still unfolding</Text>
          <Text style={s.subtitle}>
            No occurrences match these filters. Try another date or create a
            habit to get started.
          </Text>
        </Card>
      ) : null}
      <Text style={s.small}>
        Older dates are generated when selected. Paused periods are excluded.
        Loaded history includes the dates already opened on this device.
      </Text>
    </Screen>
  );
}
