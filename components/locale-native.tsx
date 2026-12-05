import { Children } from "react";
import { StyleSheet, Text as NativeText, TextInput as NativeTextInput, View as NativeView } from "react-native";
import type { TextInputProps, TextProps, TextStyle, ViewProps, ViewStyle } from "react-native";

import { useLocale } from "@/lib/i18n";

export function Text({ style, children, ...props }: TextProps) {
  const { isRTL, t } = useLocale();
  const original = StyleSheet.flatten(style) as TextStyle | undefined;
  const requestedAlign = original?.textAlign;
  const align = requestedAlign === "right" || requestedAlign === "left"
    ? (isRTL ? "right" : "left")
    : requestedAlign ?? (isRTL ? "right" : "left");
  const directionStyle: TextStyle = {
    writingDirection: isRTL ? "rtl" : "ltr",
    textAlign: align,
  };
  return <NativeText {...props} style={[style, directionStyle]}>{Children.map(children, (child) => typeof child === "string" ? t(child) : child)}</NativeText>;
}

export function TextInput({ style, placeholder, textAlign, accessibilityLabel, ...props }: TextInputProps) {
  const { isRTL, t } = useLocale();
  const styledAlign = (StyleSheet.flatten(style) as TextStyle | undefined)?.textAlign;
  const styledDirection = (StyleSheet.flatten(style) as TextStyle | undefined)?.writingDirection;
  const requestedAlign = textAlign ?? styledAlign;
  const align: TextInputProps["textAlign"] = requestedAlign === "right" || requestedAlign === "left"
    ? (isRTL ? "right" : "left")
    : requestedAlign === "center" ? "center" : (isRTL ? "right" : "left");
  return <NativeTextInput {...props} placeholder={placeholder ? t(placeholder) : undefined} textAlign={align} accessibilityLabel={accessibilityLabel ? t(accessibilityLabel) : undefined} style={[style, { writingDirection: styledDirection ?? (isRTL ? "rtl" : "ltr") }]} />;
}

export function View({ style, ...props }: ViewProps) {
  const { isRTL } = useLocale();
  const original = StyleSheet.flatten(style) as ViewStyle | undefined;
  const direction = original?.flexDirection;
  const directionStyle: ViewStyle = direction === "row" || direction === "row-reverse"
    ? { flexDirection: isRTL ? "row-reverse" : "row" }
    : {};
  return <NativeView {...props} style={[style, directionStyle]} />;
}
