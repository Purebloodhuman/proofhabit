import React from "react";
import { Text, View } from "react-native";
import { Button, Card, Choice, Icon, Note, Screen, useApp } from "./components";
import { color, styles as s } from "./theme";
import { store } from "../services/store";
export default function Onboarding() {
  const { data } = useApp();
  return (
    <Screen safeTop>
      <View style={{ paddingTop: 34, gap: 22 }}>
        <View style={[s.iconBox, { width: 72, height: 72, borderRadius: 23 }]}>
          <Icon name="camera-outline" size={36} />
          <View
            style={{
              position: "absolute",
              right: -5,
              bottom: -5,
              backgroundColor: color.teal,
              borderRadius: 20,
              padding: 5,
            }}
          >
            <Icon name="checkmark" size={17} tint="white" />
          </View>
        </View>
        <Text style={s.eyebrow}>PROOFHABIT</Text>
        <Text style={[s.title, { fontSize: 43, lineHeight: 48 }]}>
          Small promises.{"\n"}Visible progress.
        </Text>
        <Text style={s.subtitle}>
          Build a routine you can see. Plan your habits, get a gentle nudge, and
          capture a little proof along the way.
        </Text>
      </View>
      <Card>
        <View style={s.row}>
          <Icon name="repeat-outline" />
          <Text style={s.section}>A rhythm that fits you</Text>
        </View>
        <Text style={s.subtitle}>
          One-time tasks or recurring habits. Every occurrence keeps its own
          deadline and history.
        </Text>
        <View style={s.divider} />
        <View style={s.row}>
          <Icon name="shield-checkmark-outline" />
          <Text style={s.section}>Your phone. Your data.</Text>
        </View>
        <Text style={s.subtitle}>
          No account or cloud backup. Add your own Gemini or OpenRouter key only
          when you want AI photo verification.
        </Text>
      </Card>
      <Choice
        label="DEFAULT PHOTO RETENTION"
        value={data.settings.retention}
        onChange={(v) => void store.updateSettings({ retention: v })}
        options={[
          { value: "delete", label: "Delete after verification" },
          { value: "keep", label: "Keep on this device" },
        ]}
      />
      <Note>
        AI assesses visual evidence, not whether an activity really happened.
        Photos and task text are sent only to your selected provider, with your
        consent. Reminder delivery depends on your phone’s settings.
      </Note>
      <Button
        title="Start building habits"
        icon="arrow-forward"
        onPress={() => store.updateSettings({ onboarded: true })}
      />
      <Text style={[s.small, { textAlign: "center" }]}>
        Permissions are requested only when you use a feature.
      </Text>
    </Screen>
  );
}
