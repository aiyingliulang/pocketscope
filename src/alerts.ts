import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { crossed, type PriceAlert } from './alert-model';
import { dollars, getPrices, type Coin } from './api';

const key = 'pocketscope:price-alerts:v1';
export const alertTask = 'pocketscope-price-watch';
const channel = 'price-alerts';
let queue: Promise<unknown> = Promise.resolve();

export function listAlerts(): Promise<PriceAlert[]> {
  return AsyncStorage.getItem(key).then(raw => raw ? JSON.parse(raw) : []);
}

function runInOrder<T>(operation: () => Promise<T>): Promise<T> {
  const next = queue.then(operation, operation);
  queue = next.catch(() => undefined);
  return next;
}

function persist(alerts: PriceAlert[]) {
  return AsyncStorage.setItem(key, JSON.stringify(alerts));
}

async function syncWorker(alerts: PriceAlert[]) {
  const active = alerts.some(alert => !alert.triggeredAt);
  const registered = await TaskManager.isTaskRegisteredAsync(alertTask);
  if (active && !registered) await BackgroundTask.registerTaskAsync(alertTask, { minimumInterval: 15 });
  if (!active && registered) await BackgroundTask.unregisterTaskAsync(alertTask);
}

export function syncAlertWorker() {
  return runInOrder(async () => syncWorker(await listAlerts()));
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
  }),
});

export function saveAlert(coin: Coin, target: number) {
  return runInOrder(async () => {
    if (!Number.isFinite(target) || target <= 0) throw new Error('Enter a target greater than zero.');
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(channel, {
        name: 'Price alerts', importance: AndroidImportance.HIGH,
      });
    }
    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync();
    if (!permission.granted) throw new Error('Enable PocketScope notifications in Android settings to save an alert.');

    const existing = await listAlerts();
    const remaining = existing.filter(alert => alert.coinId !== coin.id);
    if (remaining.length >= 20) throw new Error('Remove an existing alert to add another.');
    const quote = (await getPrices([coin.id]))[coin.id];
    if (quote?.usd == null || !Number.isFinite(quote.usd) || !quote.last_updated_at) {
      throw new Error('A current price is required to set an alert. Try again shortly.');
    }
    if (quote.usd === target) throw new Error('Choose a target above or below the current price.');
    const updated: PriceAlert[] = [{
      coinId: coin.id, symbol: coin.symbol.toUpperCase(), target,
      direction: target > quote.usd ? 'above' : 'below',
      initialQuoteTime: quote.last_updated_at,
    }, ...remaining];
    await syncWorker(updated);
    await persist(updated);
  });
}

export function removeAlert(coinId: string) {
  return runInOrder(async () => {
    const alerts = (await listAlerts()).filter(alert => alert.coinId !== coinId);
    await persist(alerts);
    await syncWorker(alerts);
  });
}

export function checkAlerts() {
  return runInOrder(async () => {
    const alerts = await listAlerts();
    const active = alerts.filter(alert => !alert.triggeredAt);
    if (!active.length || !(await Notifications.getPermissionsAsync()).granted) return;
    const quotes = await getPrices(active.map(alert => alert.coinId));
    for (const alert of active) {
      const quote = quotes[alert.coinId];
      if (!crossed(alert, quote)) continue;
      const triggeredAt = Date.now();
      const triggeredPrice = quote.usd;
      await Notifications.scheduleNotificationAsync({
        identifier: 'price-' + alert.coinId + '-' + alert.initialQuoteTime,
        content: {
          title: alert.symbol + ' reached ' + dollars(alert.target),
          body: alert.symbol + ' was ' + dollars(triggeredPrice) + ' at the latest CoinGecko check.',
          data: { coinId: alert.coinId },
          sound: 'default',
        },
        trigger: Platform.OS === 'android' ? { channelId: channel } : null,
      });
      alert.triggeredAt = triggeredAt;
      alert.triggeredPrice = triggeredPrice;
      await persist(alerts);
    }
  });
}

TaskManager.defineTask(alertTask, async () => {
  try {
    await checkAlerts();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});
