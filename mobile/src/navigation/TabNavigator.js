// ============================================================
// src/navigation/TabNavigator.js — bottom tabs. The Play tab opens
// CyberCity full screen (GameScreen, in the root stack above the
// tabs); the old client-scored mission screens are gone (Phase 9).
// ============================================================

import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Text } from "react-native";

import DashboardScreen   from "../screens/DashboardScreen";
import LeaderboardScreen from "../screens/LeaderboardScreen";
import ProfileScreen     from "../screens/ProfileScreen";

const Tab = createBottomTabNavigator();

const TabIcon = ({ icon, focused }) => (
  <Text style={{ fontSize: 22, opacity: focused ? 1 : 0.5 }}>{icon}</Text>
);

// Never shown: pressing the tab opens the game instead.
const PlayPlaceholder = () => null;

export default function TabNavigator() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: "#161B22",
          borderTopColor: "#30363D",
          borderTopWidth: 1,
          height: 85,
          paddingBottom: 20,
          paddingTop: 8,
        },
        tabBarActiveTintColor:   "#06B6D4",
        tabBarInactiveTintColor: "#8B949E",
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
      }}
    >
      <Tab.Screen name="Home"        component={DashboardScreen}   options={{ tabBarLabel: "Dashboard",   tabBarIcon: ({ focused }) => <TabIcon icon="🏠" focused={focused} /> }} />
      <Tab.Screen
        name="Missions"
        component={PlayPlaceholder}
        options={{ tabBarLabel: "Play", tabBarIcon: ({ focused }) => <TabIcon icon="🎮" focused={focused} /> }}
        listeners={({ navigation }) => ({
          tabPress: (e) => {
            e.preventDefault();
            navigation.navigate("Game");
          },
        })}
      />
      <Tab.Screen name="Leaderboard" component={LeaderboardScreen} options={{ tabBarLabel: "Leaderboard", tabBarIcon: ({ focused }) => <TabIcon icon="🏆" focused={focused} /> }} />
      <Tab.Screen name="Profile"     component={ProfileScreen}     options={{ tabBarLabel: "Profile",     tabBarIcon: ({ focused }) => <TabIcon icon="👤" focused={focused} /> }} />
    </Tab.Navigator>
  );
}
