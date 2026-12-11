import React, { useEffect, useState } from "react";
import {
  AppState as PhoneAppState,
  Linking,
  Platform,
  Text,
  View,
} from "react-native";
import {
  alarmPermissions,
  openAlarmPermission,
  AlarmPermissions,
  testAlarmPair,
} from "../services/alarms";
import { router } from "expo-router";
import { store } from "../services/store";
import {
  scheduleTestNotification,
  subscribeTestNotifications,
  notificationPermission,
} from "../services/notifications";
import { getKey, keyStorageDescription, saveKey } from "../data/keys";
import { storageDescription } from "../data/repository";
import {
  Button,
  Card,
  Choice,
  Field,
  Icon,
  Note,
  Screen,
  Toggle,
  confirm,
  useApp,
} from "./components";
import { Provider } from "../domain/types";
import { styles as s } from "./theme";
import DateTimeField from "./DateTimeField";
export default function Settings() {
  const snapshot = useApp();
  const { settings } = snapshot.data;
  const provider = settings.provider;
  const [key, setKey] = useState("");
  const [present, setPresent] = useState(false);
  const [model, setModel] = useState(settings.models[provider]);
  const [zone, setZone] = useState(settings.zone);
  const [quietStart, setQuietStart] = useState(settings.quietStart);
  const [quietEnd, setQuietEnd] = useState(settings.quietEnd);
  const [testStatus, setTestStatus] = useState("");
  const [alarmAccess, setAlarmAccess] = useState<AlarmPermissions>();
  useEffect(() => {
    const refresh = () => {
      void alarmPermissions()
        .then(setAlarmAccess)
        .catch(() => {});
    };
    refresh();
    const subscription = PhoneAppState.addEventListener("change", (state) => {
      if (state === "active") {
        refresh();
        void store.refreshReminders();
      }
    });
    return () => subscription.remove();
  }, []);
  useEffect(
    () =>
      subscribeTestNotifications((method, at) => {
        setTestStatus(
          `${method === "alarm" ? "Alarm" : "Notification"} test received at ${new Date(at).toLocaleTimeString()}. Check whether you heard the sound.`,
        );
      }),
    [],
  );
  const testAlert = async (method: "notification" | "alarm") => {
    setTestStatus("");
    const fireAt = await scheduleTestNotification(method);
    setTestStatus(
      `${method === "alarm" ? "Alarm" : "Notification"} test scheduled for ${new Date(fireAt).toLocaleTimeString()} (about 5 seconds). Switch to your home screen or lock your phone and look for the alert.`,
    );
    void store.refreshReminders();
  };
  const [defaults, setDefaults] = useState({
    lead: String(settings.defaultLead),
    repeat: String(settings.defaultRepeat),
    snooze: String(settings.defaultSnooze),
  });
  useEffect(() => {
    let alive = true;
    void getKey(provider).then((k) => {
      if (alive) setPresent(Boolean(k));
    });
    return () => {
      alive = false;
    };
  }, [provider]);
  const label = provider === "gemini" ? "Gemini" : "OpenRouter";
  const select = async (p: Provider) => {
    setKey("");
    setPresent(false);
    setModel(settings.models[p]);
    await store.updateSettings({ provider: p });
  };
  return (
    <Screen safeTop>
      <View style={{ paddingTop: 24, gap: 8 }}>
        <Text style={s.eyebrow}>MAKE IT YOURS</Text>
        <Text style={s.title}>A little more personal.</Text>
        <Text style={s.subtitle}>
          Your routines, your privacy, your choice.
        </Text>
      </View>
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
          <Icon name="sparkles-outline" />
          <Text style={s.section}>Photo verification</Text>
        </View>
        <Choice
          label="PROVIDER FOR NEW SUBMISSIONS"
          value={provider}
          onChange={(p) => void select(p)}
          options={[
            { value: "gemini", label: "Gemini" },
            { value: "openrouter", label: "OpenRouter" },
          ]}
        />
        <Note>
          Queued photos keep the provider and model selected when submitted.
          Switching here affects new submissions only. There is no automatic
          fallback to another provider.
        </Note>
        <Field
          label={`${label.toUpperCase()} MODEL ID`}
          value={model}
          onChangeText={setModel}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Button
          title="Save model"
          secondary
          onPress={async () => {
            if (!/^[\w./:-]+$/.test(model.trim()))
              throw new Error("Enter a valid model ID.");
            await store.updateSettings({
              models: { ...settings.models, [provider]: model.trim() },
            });
            store.setNotice(`${label} model saved.`);
          }}
        />
        <Text style={s.small}>
          Use a vision model supporting structured JSON. Model availability and
          provider policies can change. OpenRouter requires a route that denies
          data collection.
        </Text>
        <Field
          label={`${label.toUpperCase()} API KEY`}
          placeholder={
            present
              ? "A key is saved. Enter a replacement."
              : "Paste your personal API key"
          }
          value={key}
          onChangeText={setKey}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="none"
        />
        <Text style={s.small}>
          {present
            ? "✓ Key saved for this provider."
            : "No key saved for this provider."}{" "}
          {keyStorageDescription}
        </Text>
        <Button
          title={present ? "Replace key" : "Save key"}
          disabled={!key.trim()}
          icon="key-outline"
          onPress={async () => {
            store.abortProvider(provider);
            await saveKey(provider, key);
            setKey("");
            setPresent(true);
            store.setNotice(
              `${label} key saved. Retry paused photos from their occurrence details.`,
            );
          }}
        />
        {present ? (
          <Button
            title="Remove this provider’s key"
            secondary
            danger
            onPress={async () => {
              if (
                await confirm(
                  "Remove API key?",
                  `Queued ${label} photos will pause until a key is supplied.`,
                )
              ) {
                store.abortProvider(provider);
                await store.updateSettings({
                  consents: { ...settings.consents, [provider]: false },
                });
                await saveKey(provider, "");
                setPresent(false);
                setKey("");
              }
            }}
          />
        ) : null}
        <View style={s.divider} />
        <Text style={s.body}>
          Photo processing uses your provider account and may incur charges. The
          selected provider receives your normalized photo and task title,
          description, and expected evidence. ProofHabit has no server and
          cannot delete provider-side records.
        </Text>
        <Text style={s.small}>
          {provider === "gemini"
            ? "Gemini unpaid and paid accounts have different data-use terms. Review your account before sending personal photos."
            : "OpenRouter can route to third-party providers. The app requests no data collection, but this does not guarantee zero retention."}{" "}
          AI assesses visual similarity; it cannot prove physical completion,
          identity or freshness.
        </Text>
        <Toggle
          label={`Allow photo processing with ${label}`}
          detail="Required before any photo is transmitted to this provider."
          value={settings.consents[provider]}
          onChange={(allow) =>
            void store.updateSettings({
              consents: { ...settings.consents, [provider]: allow },
            })
          }
        />
        <Button
          title="Read provider privacy terms"
          secondary
          onPress={() =>
            Linking.openURL(
              provider === "gemini"
                ? "https://ai.google.dev/gemini-api/terms"
                : "https://openrouter.ai/docs/guides/privacy/data-collection",
            )
          }
        />
      </Card>
      <Card>
        <Text style={s.section}>Reminders that fit your day</Text>
        <Text style={s.small}>
          {Platform.OS === "web"
            ? "Native reminders are unavailable in this browser preview."
            : snapshot.notifications
              ? `${snapshot.scheduled} reminders currently scheduled. Delivery follows system sound, Focus and battery settings.`
              : "Notifications are currently off or unavailable."}
        </Text>
        <Button
          title="Reminder status & next alert"
          secondary
          icon="time-outline"
          disabled={Platform.OS === "web"}
          onPress={() => router.push("/reminder-status")}
        />
        <Button
          title="Enable notifications"
          secondary
          icon="notifications-outline"
          onPress={async () => {
            const granted = await store.enableNotifications();
            store.setNotice(
              granted
                ? "Notifications are enabled."
                : "Notifications are unavailable or denied. You can enable them in your phone settings.",
            );
          }}
        />
        {Platform.OS !== "web" ? (
          <Button
            title="Open phone notification settings"
            secondary
            onPress={() => Linking.openSettings()}
          />
        ) : null}
        <View style={s.divider} />
        <Text style={s.body}>Try your alerts</Text>
        <Text style={s.small}>
          Each test starts after about 5 seconds. The alarm keeps ringing until
          you dismiss or snooze it. Tests ignore app quiet hours. Notification
          sound and alarm volume follow their separate phone settings.
        </Text>
        <Button
          title="Test notification"
          secondary
          icon="notifications-outline"
          disabled={Platform.OS === "web"}
          onPress={() => testAlert("notification")}
        />
        <Button
          title="Test alarm"
          secondary
          icon="alarm-outline"
          disabled={Platform.OS !== "android"}
          onPress={() => testAlert("alarm")}
        />
        {testStatus ? <Note>{testStatus}</Note> : null}
        <Button
          title="Test two alarms together"
          secondary
          icon="alarm-outline"
          disabled={Platform.OS !== "android"}
          onPress={async () => {
            if (!(await notificationPermission(true)))
              throw new Error("Enable notifications before testing alarms.");
            const at = await testAlarmPair();
            setTestStatus(
              `Two test habits will ring together at ${new Date(at).toLocaleTimeString()}. Each has its own Dismiss and Snooze controls. Tests do not change your habits.`,
            );
          }}
        />
        {Platform.OS === "android" ? (
          <>
            <Text style={s.body}>Alarm setup</Text>
            <Note>
              Alarm timing: {alarmAccess?.exact ? "Allowed" : "Needs access"}.
              Alarm screen:{" "}
              {alarmAccess?.fullScreen ? "Allowed" : "Needs access"}.
              {alarmAccess?.volume === 0
                ? " Alarm volume is muted — raise it in your phone's sound settings."
                : " Alarms use your phone's alarm volume."}
            </Note>
            <Button
              title="Allow alarm timing"
              secondary
              onPress={() => openAlarmPermission("exact")}
            />
            <Button
              title="Allow alarm screen"
              secondary
              onPress={() => openAlarmPermission("screen")}
            />
            <Button
              title="Open alarm volume settings"
              secondary
              onPress={() => openAlarmPermission("sound")}
            />
          </>
        ) : null}
        <View style={s.divider} />
        <Choice
          label="DEFAULT METHOD FOR NEW TASKS"
          value={settings.defaultMethod}
          onChange={(defaultMethod) =>
            void store.updateSettings({ defaultMethod })
          }
          options={[
            { value: "none", label: "None" },
            { value: "notification", label: "Notification" },
            { value: "alarm", label: "Alarm" },
          ]}
        />
        <Note>
          Android alarms loop your alarm tone until dismissed, snoozed or
          completed. Dismiss stops the current ring; repeats continue until
          completion. Photo-proof habits open proof instead of completing from
          the alarm. Alarm timing and screen access are configured above; alarm
          volume and Do Not Disturb settings still apply.
        </Note>
        <Toggle
          label="Hide task names on the lock screen"
          detail="Use private Android lock-screen previews. Your phone’s lock-screen settings take precedence. Other platforms hide names in all alerts when enabled."
          value={settings.hideContent}
          onChange={(hideContent) => void store.updateSettings({ hideContent })}
        />
        <Toggle
          label="Hide task names in all alerts"
          detail="Keep notifications and alarm screens generic even when unlocked."
          value={Boolean(settings.hideAllContent)}
          onChange={(hideAllContent) =>
            void store.updateSettings({ hideAllContent })
          }
        />
        <Field
          label="DEFAULT LEAD MINUTES"
          value={defaults.lead}
          keyboardType="number-pad"
          onChangeText={(lead) => setDefaults({ ...defaults, lead })}
        />
        <Field
          label="DEFAULT REPEAT MINUTES · 0 = NONE"
          value={defaults.repeat}
          keyboardType="number-pad"
          onChangeText={(repeat) => setDefaults({ ...defaults, repeat })}
        />
        <Field
          label="DEFAULT SNOOZE MINUTES"
          value={defaults.snooze}
          keyboardType="number-pad"
          onChangeText={(snooze) => setDefaults({ ...defaults, snooze })}
        />
        <DateTimeField
          mode="time"
          zone={settings.zone}
          label="QUIET HOURS START"
          value={quietStart}
          onChangeText={setQuietStart}
        />
        <DateTimeField
          mode="time"
          zone={settings.zone}
          label="QUIET HOURS END"
          value={quietEnd}
          onChangeText={setQuietEnd}
        />
        {quietStart || quietEnd ? (
          <Button
            title="Turn off quiet hours"
            secondary
            onPress={() => {
              setQuietStart("");
              setQuietEnd("");
            }}
          />
        ) : null}
        <Button
          title="Save reminder preferences"
          secondary
          onPress={async () => {
            const lead = Number(defaults.lead),
              repeat = Number(defaults.repeat),
              snooze = Number(defaults.snooze);
            if (
              !Number.isInteger(lead) ||
              lead < 0 ||
              lead > 1440 ||
              !Number.isInteger(repeat) ||
              (repeat !== 0 && (repeat < 1 || repeat > 1440)) ||
              !Number.isInteger(snooze) ||
              snooze < 1 ||
              snooze > 120
            )
              throw new Error(
                "Check reminder limits: lead 0–1440, repeat 0 or 1–1440, snooze 1–120.",
              );
            if (Boolean(quietStart) !== Boolean(quietEnd))
              throw new Error("Supply both quiet-hour times, or clear both.");
            await store.updateSettings({
              defaultLead: lead,
              defaultRepeat: repeat,
              defaultSnooze: snooze,
              quietStart,
              quietEnd,
            });
            store.setNotice(
              "Reminder defaults saved. Existing task settings are unchanged.",
            );
          }}
        />
      </Card>
      <Card>
        <Text style={s.section}>Your time & privacy</Text>
        <Field
          label="DEFAULT IANA TIME ZONE"
          value={zone}
          onChangeText={setZone}
        />
        <Button
          title="Save time zone"
          secondary
          onPress={async () => {
            await store.updateSettings({ zone });
            store.setNotice(
              "Default time zone saved for new tasks. Existing schedules keep their own zone.",
            );
          }}
        />
        <Choice
          label="DEFAULT PHOTO RETENTION"
          value={settings.retention}
          onChange={(retention) => void store.updateSettings({ retention })}
          options={[
            { value: "delete", label: "Delete after verification" },
            { value: "keep", label: "Keep on my phone" },
          ]}
        />
        <Text style={s.small}>
          Verified delete-policy photos are removed after the result is applied.
          Rejected/uncertain photos are kept up to 24 hours; queued/error photos
          up to seven days. Cleanup runs while the app is allowed to execute.
          Original gallery photos are untouched.
        </Text>
        <Note>{storageDescription}</Note>
        <Button
          title="Delete all saved proof photos"
          secondary
          danger
          onPress={async () => {
            if (
              await confirm(
                "Delete all proof photos?",
                "Resolved results stay in history. Pending photo attempts will be canceled. Original gallery photos are untouched.",
              )
            ) {
              await store.deleteAllPhotos();
              store.setNotice("All app-controlled proof photos were removed.");
            }
          }}
        />
        <Button
          title="Delete all local app data"
          secondary
          danger
          onPress={async () => {
            if (
              await confirm(
                "Delete all ProofHabit data?",
                "This permanently removes habits, history, proof photos and saved provider keys, and cancels reminders. There is no cloud backup.",
              )
            ) {
              await store.clearData();
              router.replace("/");
            }
          }}
        />
      </Card>
      <Text style={[s.small, { textAlign: "center" }]}>
        ProofHabit 1.0 · Local-first · Bring your own key
      </Text>
    </Screen>
  );
}
