import { Image, Platform, Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { Text } from "@/components/locale-native";
type Palette = { card: string; border: string; text: string; muted: string; paleGreen: string; green: string };
type IconName = ComponentProps<typeof Ionicons>["name"];
export function AppHeader({ title, subtitle, palette, dark, onSync, onCalculator, onTheme, onSettings }: { title: string; subtitle: string; palette: Palette; dark: boolean; onSync: () => void; onCalculator: () => void; onTheme: () => void; onSettings: () => void }) {
  const actions: { icon: IconName; label: string; onPress: () => void; color: string }[] = [
    { icon: "cloud-outline", label: "حالة المزامنة", onPress: onSync, color: palette.muted },
    { icon: "calculator-outline", label: "الآلة الحاسبة", onPress: onCalculator, color: palette.green },
    { icon: dark ? "sunny-outline" : "moon-outline", label: "تغيير المظهر", onPress: onTheme, color: palette.text },
    { icon: "settings-outline", label: "الإعدادات", onPress: onSettings, color: palette.text },
  ];
  return <View style={styles.bar}>
    <View style={styles.brand}>
      <View style={[styles.mark, { backgroundColor: palette.paleGreen }]}>{Platform.OS === "web" ? <Image source={{ uri: "/manus-storage/async-images/CqYXUVYYqQ9kB3d9T9LQs0/image-1.webp" }} style={styles.logo} /> : <Image source={require("../assets/images/icon.png")} style={styles.logo} />}</View>
      <View><Text style={[styles.title, { color: palette.text }]}>{title}</Text><Text style={[styles.subtitle, { color: palette.muted }]}>{subtitle}</Text></View>
    </View>
    <View style={styles.actions}>{actions.map((item) => <Pressable key={item.label} onPress={item.onPress} accessibilityLabel={item.label} style={[styles.button, { backgroundColor: palette.card, borderColor: palette.border }]}><Ionicons name={item.icon} size={19} color={item.color} /></Pressable>)}</View>
  </View>;
}
const styles = StyleSheet.create({ bar: { minHeight: 66, paddingHorizontal: 20, flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" }, brand: { flexDirection: "row-reverse", alignItems: "center", gap: 9 }, mark: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center" }, logo: { width: 29, height: 29, borderRadius: 9 }, title: { fontSize: 14, fontWeight: "800", textAlign: "right" }, subtitle: { fontSize: 10, marginTop: 2, textAlign: "right" }, actions: { flexDirection: "row-reverse", gap: 7 }, button: { width: 37, height: 37, borderWidth: 1, borderRadius: 13, alignItems: "center", justifyContent: "center" } });
