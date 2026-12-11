import React from "react";
import { Tabs } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { color } from "../../ui/theme";
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: color.teal,
        tabBarInactiveTintColor: color.muted,
        tabBarStyle: {
          backgroundColor: color.paper,
          borderTopColor: color.line,
          height: 78,
          paddingTop: 10,
          paddingBottom: 17,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Today",
          tabBarIcon: ({ color: c, size }) => (
            <Ionicons name="grid-outline" size={size} color={c} />
          ),
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: "History",
          tabBarIcon: ({ color: c, size }) => (
            <Ionicons name="time-outline" size={size} color={c} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Settings",
          tabBarIcon: ({ color: c, size }) => (
            <Ionicons name="options-outline" size={size} color={c} />
          ),
        }}
      />
    </Tabs>
  );
}
