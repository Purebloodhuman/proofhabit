import React, { useEffect, useState } from "react";
import { Image, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { store } from "../services/store";
import { eligible, latest, status, effectiveExpiry } from "../domain/lifecycle";
import { PENDING, Submission } from "../domain/types";
import { previewImage, removePreview } from "../data/vault";
import {
  Button,
  Card,
  Note,
  Screen,
  StatusBadge,
  confirm,
  datetime,
  useApp,
} from "./components";
import { color, styles as s } from "./theme";
function Photo({ id }: { id: string }) {
  const [uri, setUri] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let disposed = false;
    let path = "";
    void previewImage(id)
      .then((u) => {
        path = u;
        if (disposed) void removePreview(u);
        else setUri(u);
      })
      .catch(() => setError("Photo unavailable."));
    return () => {
      disposed = true;
      if (path) void removePreview(path);
    };
  }, [id]);
  return uri ? (
    <Image
      source={{ uri }}
      style={{ width: "100%", height: 220, borderRadius: 14 }}
      resizeMode="cover"
      accessibilityLabel="Submitted proof photo"
    />
  ) : (
    <Text style={s.small}>{error || "Loading private photo…"}</Text>
  );
}
function Attempt({ attempt }: { attempt: Submission }) {
  const { now: clock } = useApp();
  const result = attempt.result;
  return (
    <Card>
      <View style={s.between}>
        <Text style={[s.body, { fontWeight: "700" }]}>
          {result
            ? result.decision === "verified"
              ? "Evidence verified"
              : result.decision === "rejected"
                ? "Evidence rejected"
                : "Evidence uncertain"
            : attempt.state === "processing"
              ? "Checking your photo…"
              : attempt.state === "queued"
                ? "Awaiting verification"
                : attempt.state === "error"
                  ? "Verification unavailable"
                  : attempt.state === "expired"
                    ? "Attempt expired"
                    : "Attempt canceled"}
        </Text>
        <Text style={s.small}>
          {attempt.provider === "gemini" ? "Gemini" : "OpenRouter"}
        </Text>
      </View>
      <Text style={s.small}>
        Submitted {datetime(attempt.submittedAt)} · {attempt.source}
      </Text>
      {result ? (
        <>
          <Text style={s.body}>{result.reason}</Text>
          <Text style={s.small}>
            Assessed {datetime(result.finishedAt)} · Model {result.model}
          </Text>
          <Text style={s.small}>
            Model-reported confidence {Math.round(result.confidence * 100)}% ·
            Not a calibrated probability.
          </Text>
        </>
      ) : null}
      {attempt.error ? (
        <Text style={{ color: color.amber, fontSize: 13, lineHeight: 21 }}>
          {attempt.error}
        </Text>
      ) : null}
      {PENDING.has(attempt.state) ? (
        <Note>
          Protected until {datetime(attempt.protectionEndsAt)}. Technical errors
          never count as rejected evidence.
          {attempt.nextAttemptAt > clock
            ? " Next retry: " + datetime(attempt.nextAttemptAt)
            : ""}
        </Note>
      ) : null}
      {attempt.imageId ? (
        <>
          <Photo id={attempt.imageId} />
          <Text style={s.small}>
            {attempt.retention === "keep"
              ? "Kept privately on this device."
              : "Temporary photo awaiting retention cleanup."}
          </Text>
          <Button
            title={
              PENDING.has(attempt.state)
                ? "Cancel attempt and delete photo"
                : "Delete this proof photo"
            }
            secondary
            danger
            onPress={async () => {
              if (
                await confirm(
                  "Delete this photo?",
                  PENDING.has(attempt.state)
                    ? "The pending attempt is canceled and cannot complete the occurrence."
                    : "The verification result and completion remain in history.",
                )
              )
                await store.cancelSubmission(attempt.id);
            }}
          />
        </>
      ) : (
        <Text style={s.small}>Photo deleted or not retained.</Text>
      )}
      {attempt.state === "error" && attempt.imageId ? (
        <Button
          title="Retry this photo"
          secondary
          onPress={() => store.retry(attempt.id)}
        />
      ) : null}
      {attempt.state === "queued" ? (
        <Button
          title="Retry now"
          secondary
          onPress={() => store.retry(attempt.id)}
        />
      ) : null}
    </Card>
  );
}
export default function OccurrenceDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, now: clock } = useApp();
  const o = data.occurrences.find((o) => o.id === id);
  if (!o)
    return (
      <Screen>
        <Text style={s.section}>This occurrence is no longer available.</Text>
        <Button title="Back to Today" onPress={() => router.replace("/")} />
      </Screen>
    );
  const st = status(o, data.submissions, clock);
  const last = latest(o, data.submissions);
  const can = eligible(o, clock) && !["pending", "completed"].includes(st);
  const attempts = data.submissions
    .filter((x) => x.occurrenceId === id)
    .sort((a, b) => b.submittedAt - a.submittedAt);
  return (
    <Screen>
      <Text style={s.eyebrow}>ONE SMALL PROMISE</Text>
      <Text style={s.title}>{o.snapshot.title}</Text>
      <StatusBadge value={st} />
      {o.snapshot.description ? (
        <Text style={s.subtitle}>{o.snapshot.description}</Text>
      ) : null}
      <Card>
        <View style={s.between}>
          <Text style={s.small}>START</Text>
          <Text style={s.body}>{datetime(o.start)}</Text>
        </View>
        <View style={s.between}>
          <Text style={s.small}>DUE</Text>
          <Text style={s.body}>{datetime(o.due)}</Text>
        </View>
        <View style={s.between}>
          <Text style={s.small}>EXPIRY</Text>
          <Text style={s.body}>
            {effectiveExpiry(o) ? datetime(effectiveExpiry(o)!) : "Stays open"}
          </Text>
        </View>
        <Text style={s.small}>
          Displayed in device time · schedule zone {o.snapshot.schedule.zone}
        </Text>
        {o.completedAt !== undefined ? (
          <Text style={[s.body, { color: color.teal }]}>
            Completed {datetime(o.completedAt)} ·{" "}
            {o.completedAt < o.due ? "On time" : "Late"} ·{" "}
            {o.method === "ai" ? "AI-assessed evidence" : "Manual"}
          </Text>
        ) : null}
      </Card>
      {st === "upcoming" ? (
        <Note>
          This occurrence opens at its start time. Completion is not available
          early.
        </Note>
      ) : null}
      {st === "expired" ? (
        <Note>
          The completion window has ended. This occurrence stays in history.
        </Note>
      ) : null}
      {last?.result?.decision === "uncertain" && can ? (
        <Note>
          The evidence was uncertain. Try a clearer photo showing the expected
          evidence.
        </Note>
      ) : null}
      {can ? (
        <>
          {o.snapshot.proof ? (
            <>
              <Note>Expected evidence: {o.snapshot.evidence}</Note>
              <Button
                title="Submit photo proof"
                icon="camera-outline"
                onPress={() =>
                  router.push({ pathname: "/proof/[id]", params: { id } })
                }
              />
            </>
          ) : (
            <Button
              title="Mark as complete"
              icon="checkmark"
              onPress={() => store.complete(id)}
            />
          )}{" "}
          {o.snapshot.reminder.method !== "none" ? (
            <Button
              title={`Snooze ${o.snapshot.reminder.snooze} minutes`}
              secondary
              onPress={() => store.snooze(id)}
            />
          ) : null}
        </>
      ) : null}
      {st === "pending" ? (
        <Button
          title="Check pending verification"
          secondary
          onPress={() => store.processQueue()}
        />
      ) : null}
      <Button
        title="View habit details"
        secondary
        onPress={() =>
          router.push({ pathname: "/task/[id]", params: { id: o.taskId } })
        }
      />
      <Text style={s.section}>Proof history</Text>
      {attempts.map((a) => (
        <Attempt key={a.id} attempt={a} />
      ))}
      {!attempts.length ? (
        <Text style={s.small}>
          {o.snapshot.proof
            ? "No proof submitted for this occurrence yet."
            : "This occurrence does not require photo proof."}
        </Text>
      ) : null}
    </Screen>
  );
}
