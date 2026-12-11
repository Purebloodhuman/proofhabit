import React, { useState, useSyncExternalStore } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  TextInputProps,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DateTime } from "luxon";
import { store } from "../services/store";
import { color, styles as s } from "./theme";
import { Occurrence, Status } from "../domain/types";
import { status, STATUS_LABEL, effectiveExpiry } from "../domain/lifecycle";
export function useApp() {
  return useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );
}
export function Screen({
  children,
  safeTop = false,
  compact = false,
}: {
  children: React.ReactNode;
  safeTop?: boolean;
  compact?: boolean;
}) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      style={s.page}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          s.content,
          compact && { padding: 20, paddingBottom: 110, gap: 16 },
          safeTop && { paddingTop: Math.max(24, insets.top + 12) },
        ]}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
export function Icon({
  name,
  size = 22,
  tint = color.teal,
}: {
  name: React.ComponentProps<typeof Ionicons>["name"];
  size?: number;
  tint?: string;
}) {
  return <Ionicons name={name} size={size} color={tint} />;
}
export function Button({
  title,
  onPress,
  secondary = false,
  danger = false,
  icon,
  disabled = false,
}: {
  title: string;
  onPress: () => void | Promise<unknown>;
  secondary?: boolean;
  danger?: boolean;
  icon?: React.ComponentProps<typeof Ionicons>["name"];
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled || busy}
      style={[
        s.button,
        secondary && s.secondary,
        danger && { backgroundColor: "#FBE8E3" },
        (disabled || busy) && { opacity: 0.5 },
      ]}
      onPress={async () => {
        setBusy(true);
        try {
          await onPress();
        } catch (e) {
          store.setNotice(
            e instanceof Error
              ? e.message
              : "Something went wrong. Please try again.",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? (
        <ActivityIndicator color={secondary ? color.teal : "white"} />
      ) : icon ? (
        <Icon name={icon} size={19} tint={secondary ? color.teal : "white"} />
      ) : null}
      <Text
        style={[
          s.buttonText,
          secondary && s.secondaryText,
          danger && { color: color.red },
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View>
      <Text style={s.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#9AA7A0"
        style={[
          s.field,
          props.multiline && { minHeight: 90, textAlignVertical: "top" },
        ]}
        {...props}
      />
    </View>
  );
}
export function Toggle({
  label,
  detail,
  value,
  onChange,
}: {
  label: string;
  detail?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={s.between}>
      <View style={{ flex: 1 }}>
        <Text style={s.body}>{label}</Text>
        {detail ? <Text style={s.small}>{detail}</Text> : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ false: "#DEE5DE", true: color.teal }}
        thumbColor="white"
      />
    </View>
  );
}
export function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label?: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={{ gap: 7 }}>
      {label ? <Text style={s.label}>{label}</Text> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {options.map((o) => (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityLabel={o.label}
            accessibilityState={{ selected: value === o.value }}
            onPress={() => onChange(o.value)}
            style={[s.chip, value === o.value && s.chipActive]}
          >
            <Text
              style={{
                fontSize: 13,
                fontWeight: "600",
                color: value === o.value ? "white" : color.muted,
              }}
            >
              {o.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
export function Card({ children }: { children: React.ReactNode }) {
  return <View style={s.card}>{children}</View>;
}
export function Disclosure({
  title,
  summary,
  children,
  initiallyOpen = false,
}: {
  title: string;
  summary?: string;
  children: React.ReactNode;
  initiallyOpen?: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <View style={{ gap: open ? 14 : 0 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={[s.between, { minHeight: 44, paddingVertical: 7 }]}
      >
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={{ fontSize: 14, fontWeight: "600", color: color.ink }}>
            {title}
          </Text>
          {summary ? <Text style={s.small}>{summary}</Text> : null}
        </View>
        <Icon name={open ? "chevron-up" : "chevron-down"} size={17} />
      </Pressable>
      {open ? children : null}
    </View>
  );
}
export function FormSection({
  number,
  title,
  children,
}: {
  number: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View style={[s.card, { padding: 16, borderRadius: 18, gap: 14 }]}>
      <View style={s.row}>
        <View
          style={{
            backgroundColor: color.mint,
            width: 28,
            height: 28,
            borderRadius: 9,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: color.teal, fontWeight: "700", fontSize: 12 }}>
            {number}
          </Text>
        </View>
        <Text style={s.section}>{title}</Text>
      </View>
      {children}
    </View>
  );
}
export function Note({ children }: { children: React.ReactNode }) {
  return (
    <View style={s.note}>
      <Text style={[s.small, { color: color.teal }]}>{children}</Text>
    </View>
  );
}
export function time(at: number, zone?: string) {
  return DateTime.fromMillis(at, { zone }).toLocaleString(DateTime.TIME_SIMPLE);
}
export function datetime(at: number) {
  return DateTime.fromMillis(at).toFormat("dd LLL yyyy · HH:mm");
}
export function StatusBadge({ value }: { value: Status }) {
  const tint = ["late", "rejected", "expired"].includes(value)
    ? color.amber
    : color.teal;
  return (
    <View
      style={[
        s.badge,
        {
          backgroundColor: ["late", "rejected", "expired"].includes(value)
            ? "#FBF0DE"
            : color.mint,
        },
      ]}
    >
      <Text style={{ fontSize: 10, fontWeight: "700", color: tint }}>
        {STATUS_LABEL[value]}
      </Text>
    </View>
  );
}
export function OccurrenceCard({
  o,
  onPress,
}: {
  o: Occurrence;
  onPress: () => void;
}) {
  const { data, now: clock } = useApp();
  const value = status(o, data.submissions, clock);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${o.snapshot.title}, ${STATUS_LABEL[value]}, due ${time(o.due)}`}
      onPress={onPress}
      style={[s.card, { padding: 16 }]}
    >
      <View style={s.row}>
        <View style={s.iconBox}>
          <Icon
            name={
              value === "completed"
                ? "checkmark"
                : o.snapshot.proof
                  ? "camera-outline"
                  : "checkmark-circle-outline"
            }
          />
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={[s.body, { fontWeight: "700" }]}>
            {o.snapshot.title}
          </Text>
          <Text style={s.small}>
            {time(o.start)} – {time(o.due)}
            {o.snapshot.proof ? "  ·  Photo proof" : ""}
          </Text>
        </View>
        <Icon name="chevron-forward" size={17} tint={color.muted} />
      </View>
      <View style={s.between}>
        <StatusBadge value={value} />
        <Text style={s.small}>
          {o.completedAt
            ? "Done " + time(o.completedAt)
            : effectiveExpiry(o)
              ? "Expires " + time(effectiveExpiry(o)!)
              : "No expiry"}
        </Text>
      </View>
    </Pressable>
  );
}
export async function confirm(
  title: string,
  message: string,
): Promise<boolean> {
  if (Platform.OS === "web")
    return globalThis.confirm(`${title}\n\n${message}`);
  return new Promise((resolve) =>
    Alert.alert(
      title,
      message,
      [
        { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
        { text: "Confirm", style: "destructive", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );
}
