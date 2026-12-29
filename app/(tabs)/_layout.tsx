import FontAwesome from "@expo/vector-icons/FontAwesome";
import { Link, Tabs } from "expo-router";
import React from "react";
import { Pressable } from "react-native";

import { useClientOnlyValue } from "@/components/useClientOnlyValue";
import { useColorScheme } from "@/components/useColorScheme";
import Colors from "@/constants/Colors";
import { ProfileProvider } from "@/contexts/ProfileContext";
import { TutorialProvider } from "@/contexts/TutorialContext";
import TutorialOverlay from "@/components/TutorialOverlay";
import TutorialTarget from "@/components/TutorialTarget";
import { TUTORIAL_TARGET } from "@/constants/tutorialTargets";

// Tab bar chrome per scheme. Light sets nothing, so it stays the stock look.
const TAB_CHROME = {
  light: {},
  dark: {
    tabBarStyle: { backgroundColor: Colors.dark.tabBar, borderTopColor: Colors.dark.border },
    tabBarInactiveTintColor: Colors.dark.tabInactive,
  },
};

// You can explore the built-in icon families and icons on the web at https://icons.expo.fyi/
function TabBarIcon(props: {
  name: React.ComponentProps<typeof FontAwesome>["name"];
  color: string;
}) {
  return <FontAwesome size={28} style={{ marginBottom: -3 }} {...props} />;
}

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const scheme = colorScheme === "dark" ? "dark" : "light";

  return (
    <TutorialProvider>
      <ProfileProvider>
        <Tabs
          screenOptions={{
            ...TAB_CHROME[scheme],
            tabBarActiveTintColor: Colors[scheme].tint,
            tabBarShowLabel: false,
            // Disable the static render of the header on web
            // to prevent a hydration error in React Navigation v6.
            headerShown: useClientOnlyValue(false, true),
          }}
        >
          <Tabs.Screen
            name="index"
            options={{
              title: "Habits",
              tabBarIcon: ({ color }) => <TabBarIcon name="bolt" color={color} />,
              headerRight: () => (
                <Link href="/modal" asChild>
                  <Pressable>
                    {({ pressed }) => (
                      <FontAwesome
                        name="plus"
                        size={25}
                        color={Colors[scheme].tabIconDefault}
                        style={{ marginRight: 15, opacity: pressed ? 0.5 : 1 }}
                      />
                    )}
                  </Pressable>
                </Link>
              ),
            }}
          />
          <Tabs.Screen
            name="calendar-tab"
            options={{
              title: "Calendar",
              tabBarIcon: ({ color }) => (
                <TutorialTarget id={TUTORIAL_TARGET.tabCalendar}>
                  <TabBarIcon name="calendar" color={color} />
                </TutorialTarget>
              ),
            }}
          />
          <Tabs.Screen
            name="items-tab"
            options={{
              title: "Items",
              tabBarIcon: ({ color }) => (
                <TutorialTarget id={TUTORIAL_TARGET.tabItems}>
                  <TabBarIcon name="briefcase" color={color} />
                </TutorialTarget>
              ),
            }}
          />
          <Tabs.Screen
            name="settings"
            options={{
              title: "Settings",
              tabBarIcon: ({ color }) => (
                <TutorialTarget id={TUTORIAL_TARGET.tabSettings}>
                  <TabBarIcon name="bars" color={color} />
                </TutorialTarget>
              ),
              headerShown: false,
            }}
          />
          {/* <Tabs.Screen
        name="settings/about" // The path to the about.tsx file
        options={{
          href: null, // ✅ THIS HIDES THE TAB BUTTON
          // Header options will be set in about.tsx itself (Next Step)
        }}
      /> */}
        </Tabs>
        <TutorialOverlay />
      </ProfileProvider>
    </TutorialProvider>
  );
}
