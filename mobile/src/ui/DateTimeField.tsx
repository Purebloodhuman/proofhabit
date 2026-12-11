import React, { useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import Picker from "@react-native-community/datetimepicker";
import { DateTime } from "luxon";
import { Button, Icon } from "./components";
import { styles as s } from "./theme";

export interface DateTimeFieldProps {
  label: string;
  value: string;
  mode: "date" | "time";
  zone: string;
  date?: string;
  optional?: boolean;
  compact?: boolean;
  onChangeText(value: string): void;
}
export default function DateTimeField({
  label,
  value,
  mode,
  zone,
  date,
  optional,
  compact = false,
  onChangeText,
}: DateTimeFieldProps) {
  const [open, setOpen] = useState(false);
  const validZone = DateTime.now().setZone(zone).isValid
    ? zone
    : DateTime.local().zoneName;
  const base = DateTime.now().setZone(validZone);
  const selected =
    mode === "date"
      ? DateTime.fromISO(value || base.toISODate()!, { zone: validZone }).set({
          hour: 12,
        })
      : DateTime.fromISO(`${date || base.toISODate()}T${value || "09:00"}`, {
          zone: validZone,
        });
  const safe = selected.isValid ? selected : base;
  return (
    <View style={{ gap: 8 }}>
      <View
        style={
          compact
            ? {
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                minHeight: 48,
              }
            : { gap: 8 }
        }
      >
        <Text
          style={[
            s.label,
            compact && { flex: 1, marginBottom: 0, color: "#596E68" },
          ]}
        >
          {label}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${value || "Not set"}`}
          style={[
            s.field,
            { flexDirection: "row", alignItems: "center", gap: 8 },
            compact && {
              flex: 1.4,
              paddingVertical: 9,
              paddingHorizontal: 10,
              minHeight: 44,
              borderRadius: 10,
            },
          ]}
          onPress={() => setOpen(true)}
        >
          <Icon
            name={mode === "date" ? "calendar-outline" : "time-outline"}
            size={20}
          />
          <Text style={[s.body, { flex: 1 }]}>
            {value
              ? mode === "date"
                ? safe.toFormat("d LLL yyyy")
                : value
              : mode === "date"
                ? "No end date"
                : "Not set"}
          </Text>
        </Pressable>
      </View>
      {optional && value ? (
        <Button
          title="Clear end date"
          secondary
          onPress={() => onChangeText("")}
        />
      ) : null}
      {open ? (
        <>
          <Picker
            value={safe.toJSDate()}
            mode={mode}
            is24Hour
            timeZoneName={validZone}
            display={Platform.OS === "ios" ? "spinner" : "default"}
            onDismiss={() => setOpen(false)}
            onValueChange={(_event, picked) => {
              if (Platform.OS === "android") setOpen(false);
              onChangeText(
                DateTime.fromJSDate(picked)
                  .setZone(validZone)
                  .toFormat(mode === "date" ? "yyyy-MM-dd" : "HH:mm"),
              );
            }}
          />
          {Platform.OS === "ios" ? (
            <Button title="Done" secondary onPress={() => setOpen(false)} />
          ) : null}
        </>
      ) : null}
    </View>
  );
}
