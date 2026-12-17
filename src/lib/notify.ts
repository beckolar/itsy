// "Your call has opened" reminders, scheduled on the phone itself so they
// work in Expo Go and without a server. Server push comes with friends.
import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import { Platform } from 'react-native';
import type { Call } from './types';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

async function allowed() {
  if (Platform.OS === 'web') return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('opens', {
      name: 'Calls opening',
      importance: AndroidImportance.HIGH,
    });
  }
  const now = await Notifications.getPermissionsAsync();
  if (now.granted) return true;
  const asked = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true } });
  return asked.granted || asked.ios?.status === IosAuthorizationStatus.PROVISIONAL;
}

/** Schedules one reminder per locked call. Safe to call repeatedly. */
export async function scheduleOpenReminders(calls: Call[], now: number) {
  try {
    const locked = calls.filter((c) => c.opensAt > now && !c.openedEarly);
    if (!locked.length || !(await allowed())) return;
    const scheduled = new Set((await Notifications.getAllScheduledNotificationsAsync()).map((n) => n.identifier));
    for (const c of locked) {
      const id = `opens-${c.id}`;
      if (scheduled.has(id)) continue;
      await Notifications.scheduleNotificationAsync({
        identifier: id,
        content: { title: 'Your call just opened', body: 'Did you call it? Open ITSY to mark it.', data: { callId: c.id } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(c.opensAt), channelId: 'opens' },
      });
    }
  } catch {
    // Reminders are a nice extra; never block vaulting on them.
  }
}
