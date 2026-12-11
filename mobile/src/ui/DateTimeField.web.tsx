import React from "react";
import { Text, View } from "react-native";
import type { DateTimeFieldProps } from "./DateTimeField";
import { styles as s } from "./theme";
export default function DateTimeField({
  label,
  value,
  mode,
  compact = false,
  onChangeText,
}: DateTimeFieldProps) {
  return (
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
      <input
        aria-label={label}
        type={mode}
        value={value}
        onInput={(event) => onChangeText(event.currentTarget.value)}
        onChange={(event) => onChangeText(event.target.value)}
        style={{
          font: "inherit",
          fontSize: 16,
          padding: compact ? 10 : 14,
          border: "1px solid #e2e5df",
          borderRadius: 14,
          background: "white",
          color: "#193633",
          minWidth: 0,
          width: compact ? "58%" : "100%",
          boxSizing: "border-box",
        }}
      />
    </View>
  );
}
