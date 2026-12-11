import React, { useEffect } from "react";
import {
  AppState as NativeAppState,
  ActivityIndicator,
  Pressable,
  Text,
  View,
} from "react-native";
import { Stack, router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Network from "expo-network";
import { store } from "../services/store";
import { registerBackground } from "../services/background";
import { subscribeNotifications } from "../services/notifications";
import { processAlarmActions } from "../services/alarm-actions";
import { Icon, useApp } from "../ui/components";
import Onboarding from "../ui/Onboarding";
import { color, styles as s } from "../ui/theme";
export const unstable_settings = { anchor: "(tabs)" };
export default function RootLayout() {
  const snapshot = useApp();
  useEffect(() => {
    const handleAlarms = () =>
      processAlarmActions((id) =>
        router.push({ pathname: "/occurrence/[id]", params: { id } }),
      );
    void store.init().then(() => {
      void handleAlarms();
      void store.processQueue();
      void registerBackground();
    });
    const foreground = NativeAppState.addEventListener("change", (state) => {
      if (state === "active") {
        void handleAlarms().then(async () => {
          await store.reconcile();
          await store.refreshReminders();
          await store.processQueue();
        });
      }
    });
    const network = Network.addNetworkStateListener((event) => {
      if (event.isConnected && event.isInternetReachable !== false)
        void store.processQueue();
    });
    const timer = setInterval(() => {
      if (
        NativeAppState.currentState === "active" ||
        typeof window !== "undefined"
      )
        void store.processQueue();
    }, 30_000);
    const alarmTimer = setInterval(() => {
      if (NativeAppState.currentState === "active") void handleAlarms();
    }, 1000);
    const stop = subscribeNotifications((id, action, receipt) => {
      void store.init().then(() => {
        if (action === "snooze")
          void store
            .snoozeFromNotification(id, receipt)
            .catch((e) => store.setNotice(e.message));
        else if (action === "complete")
          void store
            .applyAlarmAction({
              token: receipt,
              occurrenceId: id,
              action: "complete",
              at: Date.now(),
            })
            .catch((e) => store.setNotice(e.message));
        else if (store.occurrence(id))
          router.push({ pathname: "/occurrence/[id]", params: { id } });
      });
    });
    return () => {
      foreground.remove();
      network.remove();
      clearInterval(timer);
      clearInterval(alarmTimer);
      stop();
    };
  }, []);
  if (snapshot.error)
    return (
      <View
        style={[s.page, { justifyContent: "center", padding: 30, gap: 15 }]}
      >
        <Icon name="lock-closed-outline" size={40} />
        <Text style={s.section}>Your data stays protected</Text>
        <Text style={s.body}>{snapshot.error}</Text>
        <Text style={s.small}>
          Local storage could not be opened. Encryption remains enabled, and
          your data has not been reset.
        </Text>
      </View>
    );
  if (!snapshot.ready)
    return (
      <View style={[s.page, { justifyContent: "center" }]}>
        <ActivityIndicator color={color.teal} />
      </View>
    );
  return (
    <View style={{ flex: 1 }}>
      <StatusBar style="dark" />
      {snapshot.notice ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss message"
          onPress={() => store.setNotice()}
          style={{ backgroundColor: "#FFF0DB", padding: 14, paddingTop: 22 }}
        >
          <Text style={s.small}>{snapshot.notice} ×</Text>
        </Pressable>
      ) : null}
      {!snapshot.data.settings.onboarded ? (
        <Onboarding />
      ) : (
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: color.bg },
            headerTintColor: color.ink,
            headerShadowVisible: false,
            contentStyle: { backgroundColor: color.bg },
            headerTitleStyle: { fontSize: 16, fontWeight: "700" },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="task/edit"
            options={{ title: "Your habit", presentation: "modal" }}
          />
          <Stack.Screen name="task/[id]" options={{ title: "Habit details" }} />
          <Stack.Screen
            name="reminder-status"
            options={{ title: "Reminder status" }}
          />
          <Stack.Screen
            name="occurrence/[id]"
            options={{ title: "This occurrence" }}
          />
          <Stack.Screen
            name="proof/[id]"
            options={{ title: "Photo proof", presentation: "modal" }}
          />
        </Stack>
      )}
    </View>
  );
}
