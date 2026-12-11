import React, { useEffect, useRef, useState } from "react";
import { Image, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { store } from "../services/store";
import {
  choosePhoto,
  normalizePhoto,
  Photo,
  removeScratch,
} from "../services/photos";
import { Button, Card, Icon, Note, Screen, useApp } from "./components";
import { styles as s } from "./theme";
export default function Proof() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useApp();
  const o = data.occurrences.find((o) => o.id === id);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const current = useRef<Photo | null>(null);
  useEffect(
    () => () => {
      if (current.current) void removeScratch(current.current.uri);
    },
    [],
  );
  if (!o)
    return (
      <Screen>
        <Text style={s.section}>This occurrence is no longer available.</Text>
      </Screen>
    );
  const provider = data.settings.provider;
  const consent = data.settings.consents[provider];
  async function choose(source: "camera" | "gallery") {
    const next = await choosePhoto(source);
    if (!next) return;
    if (current.current) await removeScratch(current.current.uri);
    current.current = next;
    setPhoto(next);
  }
  return (
    <Screen>
      <Text style={s.eyebrow}>A LITTLE EVIDENCE</Text>
      <Text style={s.title}>Make your progress visible.</Text>
      <Text style={s.subtitle}>{o.snapshot.title}</Text>
      <Note>Expected: {o.snapshot.evidence}</Note>
      {photo ? (
        <>
          <Image
            source={{ uri: photo.uri }}
            style={{ width: "100%", height: 340, borderRadius: 22 }}
            resizeMode="contain"
            accessibilityLabel="Photo preview before submission"
          />
          <Button
            title="Rotate photo"
            secondary
            onPress={async () => {
              const next = await normalizePhoto(
                photo.uri,
                photo.source,
                1600,
                1600,
                90,
              );
              await removeScratch(photo.uri);
              current.current = next;
              setPhoto(next);
            }}
          />
        </>
      ) : (
        <Card>
          <View style={{ alignItems: "center", paddingVertical: 36, gap: 15 }}>
            <Icon name="camera-outline" size={54} />
            <Text style={s.section}>One photo, one small win</Text>
            <Text style={[s.subtitle, { textAlign: "center" }]}>
              Take a clear photo of the expected evidence, or choose one from
              your gallery.
            </Text>
          </View>
        </Card>
      )}
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Button
            title="Take photo"
            icon="camera-outline"
            secondary
            onPress={() => choose("camera")}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            title="Choose photo"
            icon="images-outline"
            secondary
            onPress={() => choose("gallery")}
          />
        </View>
      </View>
      <Card>
        <Text style={s.section}>Before you submit</Text>
        <Text style={s.body}>
          Provider: {provider === "gemini" ? "Gemini" : "OpenRouter"} ·{" "}
          {data.settings.models[provider]}
        </Text>
        <Text style={s.small}>
          This provider receives the normalized photo and task evidence text.
          Calls use your personal API key and may incur charges. Offline photos
          are queued; opening the app resumes eligible work.
        </Text>
        <Text style={s.small}>
          {o.snapshot.retention === "keep"
            ? "This photo will stay privately on your device."
            : "This app’s copy is deleted after a verified result. Rejected/uncertain copies are removed within 24 hours of app execution; pending copies age out after seven days."}{" "}
          Your original gallery photo is never modified.
        </Text>
        <Text style={s.small}>
          AI cannot prove freshness, physical completion, consumption, or
          identity.
        </Text>
        {!consent ? (
          <>
            <Note>
              Enable this provider’s photo-processing consent in Settings before
              submitting.
            </Note>
            <Button
              title="Open AI settings"
              secondary
              onPress={() => router.push("/(tabs)/settings")}
            />
          </>
        ) : null}
      </Card>
      <Button
        title="Submit for verification"
        icon="sparkles-outline"
        disabled={!photo || !consent}
        onPress={async () => {
          if (!photo) return;
          await store.submit(id, photo.base64, photo.source);
          await removeScratch(photo.uri);
          current.current = null;
          router.replace({ pathname: "/occurrence/[id]", params: { id } });
        }}
      />
    </Screen>
  );
}
