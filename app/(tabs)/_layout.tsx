import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HapticTab } from "@/components/haptic-tab";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { Platform, type OpaqueColorValue } from "react-native";
import { useColors } from "@/hooks/use-colors";
import { useLocale } from "@/lib/i18n";
import { LedgerAppProvider } from "@/hooks/use-ledger-app";
export default function TabLayout() {
  const colors = useColors();
  const { t } = useLocale();
  const insets = useSafeAreaInsets();
  const bottomPadding = Platform.OS === "web" ? 12 : Math.max(insets.bottom, 8);
  const tabBarHeight = 56 + bottomPadding;
  return <LedgerAppProvider><Tabs screenOptions={{ tabBarActiveTintColor: colors.tint, headerShown: false, tabBarButton: HapticTab, tabBarStyle: { paddingTop: 8, paddingBottom: bottomPadding, height: tabBarHeight, backgroundColor: colors.background, borderTopColor: colors.border, borderTopWidth: 0.5 } }}>
    <Tabs.Screen name="index" options={{ title: t("الرئيسية"), tabBarIcon: ({ color }) => <IconSymbol size={26} name="house.fill" color={color} /> }} />
    <Tabs.Screen name="people" options={{ title: t("الزبائن"), tabBarIcon: ({ color }) => <Ionicons size={24} name="people-outline" color={color == null ? "#000000" : (color as string | OpaqueColorValue)} /> }} />
  </Tabs></LedgerAppProvider>;
}
