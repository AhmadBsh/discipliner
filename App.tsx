import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { Animated, AppState, Pressable, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { getTask, onChange } from './src/data/db';
import type { AreaKey, Org, Task } from './src/domain/types';
import { AreasScreen, PrayersScreen, ReviewScreen } from './src/screens/OtherScreens';
import { SettingsSheet } from './src/screens/SettingsSheet';
import { FocusSheet, OrgSheet, PlanSheet, TaskSheet } from './src/screens/sheets';
import { TodayScreen } from './src/screens/TodayScreen';
import { askPermission, rescheduleSoon, setupNotificationHandler } from './src/services/notifications';
import { syncNow, syncSoon } from './src/services/sync';
import { PopProvider } from './src/ui/kit';
import { UpdateBanner } from './src/ui/UpdateBanner';
import { FadeIn, usePop } from './src/ui/motion';
import { accent, ThemeProvider, useTheme } from './src/ui/theme';
import { useToday } from './src/ui/useToday';
import { updateWidgetSoon } from './src/widget/update';

setupNotificationHandler();

const LIVE_SYNC_MS = 5000;

type Tab = 'today' | 'areas' | 'prayers' | 'review';
const TABS: { key: Tab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'today', label: 'Today', icon: 'sunny-outline' },
  { key: 'areas', label: 'Areas', icon: 'grid-outline' },
  { key: 'prayers', label: 'Prayers', icon: 'moon-outline' },
  { key: 'review', label: 'Review', icon: 'stats-chart-outline' },
];

function TabBtn({ t, on, onPress }: { t: (typeof TABS)[number]; on: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const pop = usePop(on, 0.6);
  return (
    <Pressable onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ flex: 1, alignItems: 'center', minHeight: 50, justifyContent: 'center' }}>
      <Animated.View style={{ transform: [{ scale: pop }] }}>
        <Ionicons name={t.icon} size={24} color={on ? c.teal : c.mute} />
      </Animated.View>
      <Text style={{ color: on ? c.teal : c.mute, fontSize: 12, fontWeight: '600' }}>{t.label}</Text>
    </Pressable>
  );
}

function Shell() {
  const s = useToday();
  const { c, dark } = useTheme();
  const [tab, setTab] = useState<Tab>('today');
  const [area, setArea] = useState<AreaKey | null>(null);
  const [taskSheet, setTaskSheet] = useState<{ open: boolean; id: number | null }>({ open: false, id: null });
  const [orgSheet, setOrgSheet] = useState<{ open: boolean; area: AreaKey; org: Org | null }>({ open: false, area: 'work', org: null });
  const [plan, setPlan] = useState(false);
  const [settings, setSettings] = useState(false);
  const [focus, setFocus] = useState<Task | null>(null);

  const edit = (id: number) => setTaskSheet({ open: true, id });
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'left', 'right']}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <UpdateBanner />
      <View style={{ flex: 1 }}>
        <FadeIn k={tab}>
        {tab === 'today' && (
          <TodayScreen s={s} onEdit={edit} onFocus={(t) => setFocus(t)} onPlan={() => setPlan(true)} onSettings={() => setSettings(true)} onPrayers={() => setTab('prayers')} />
        )}
        {tab === 'areas' && <AreasScreen s={s} open={area} setOpen={setArea} onEdit={edit} onOrg={(a, org) => setOrgSheet({ open: true, area: a, org })} />}
        {tab === 'prayers' && <PrayersScreen s={s} />}
        {tab === 'review' && <ReviewScreen s={s} />}
        </FadeIn>
        <Pressable
          onPress={() => setTaskSheet({ open: true, id: null })}
          accessibilityLabel="Add task"
          style={{ position: 'absolute', right: 20, bottom: 20, width: 58, height: 58, borderRadius: 18, backgroundColor: accent.coral, alignItems: 'center', justifyContent: 'center', elevation: 6 }}
        >
          <Ionicons name="add" size={32} color="#fff" />
        </Pressable>
      </View>
      <SafeAreaView edges={['bottom']} style={{ backgroundColor: c.card, borderTopWidth: 1, borderTopColor: c.line }}>
        <View style={{ flexDirection: 'row', paddingTop: 6, paddingBottom: 4 }}>
          {TABS.map((t) => (
            <TabBtn key={t.key} t={t} on={t.key === tab} onPress={() => { setTab(t.key); if (t.key === 'areas') setArea(null); }} />
          ))}
        </View>
      </SafeAreaView>

      <TaskSheet open={taskSheet.open} editId={taskSheet.id} defaultArea={tab === 'areas' && area ? area : undefined} onClose={() => setTaskSheet({ open: false, id: null })} s={s} />
      <OrgSheet open={orgSheet.open} area={orgSheet.area} org={orgSheet.org} onClose={() => setOrgSheet((o) => ({ ...o, open: false }))} s={s} />
      <PlanSheet open={plan} onClose={() => setPlan(false)} s={s} />
      <SettingsSheet open={settings} onClose={() => setSettings(false)} s={s} />
      <FocusSheet open={!!focus} task={focus ? getTask(focus.id) : null} onClose={() => setFocus(null)} />
    </SafeAreaView>
  );
}

export default function App() {
  const s = useToday();
  useEffect(() => {
    // Ask once for notifications, then keep alerts and the widget in step with every change.
    askPermission().finally(() => rescheduleSoon(0));
    void syncNow();
    const off = onChange(() => {
      rescheduleSoon();
      updateWidgetSoon();
      syncSoon();
    });
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') {
        rescheduleSoon(0);
        updateWidgetSoon();
        void syncNow();
      }
    });
    // Live: while the app is on screen, pick up what Claude changes within a few seconds.
    const iv = setInterval(() => AppState.currentState === 'active' && void syncNow(4000), LIVE_SYNC_MS);
    return () => {
      off();
      sub.remove();
      clearInterval(iv);
    };
  }, []);
  return (
    <SafeAreaProvider>
      <ThemeProvider forced={s.settings.theme}>
        <PopProvider>
          <Shell />
        </PopProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
