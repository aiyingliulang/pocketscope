import AsyncStorage from '@react-native-async-storage/async-storage';
import { createSolanaDevnet, MobileWalletProvider, useMobileWallet } from '@wallet-ui/react-native-kit';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { checkAlerts, listAlerts, removeAlert, syncAlertWorker } from './alerts';
import type { PriceAlert } from './alert-model';
import { dollars, getMarkets, type Coin } from './api';
import { Detail } from './Detail';
import { Button, Card, Change, CoinIcon, color, Credit, Spinner, ui } from './ui';
import { Wallet } from './Wallet';

const identity = { name: 'PocketScope', uri: 'https://aiyingliulang.github.io' };
const cluster = createSolanaDevnet();
const tabs = ['Markets', 'Movers', 'Watchlist', 'Alerts', 'Wallet'] as const;
type Tab = typeof tabs[number];

export function App() {
  return <SafeAreaProvider>
    <MobileWalletProvider cluster={cluster} identity={identity}>
      <SafeAreaView style={ui.screen}>
        <StatusBar style="light" />
        <Dashboard />
      </SafeAreaView>
    </MobileWalletProvider>
  </SafeAreaProvider>;
}

function Dashboard() {
  const { account } = useMobileWallet();
  const address = account?.address;
  const [tab, setTab] = useState<Tab>('Markets');
  const [coins, setCoins] = useState<Coin[]>([]);
  const [selected, setSelected] = useState<Coin>();
  const [marketError, setMarketError] = useState('');
  const [marketLoading, setMarketLoading] = useState(true);
  const [movers, setMovers] = useState<'Gainers' | 'Losers'>('Gainers');
  const [watchData, setWatchData] = useState<{ owner: string; items: Coin[] }>();
  const [watchFailure, setWatchFailure] = useState<{ owner: string; message: string }>();
  const editingWatch = useRef(false);
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [alertError, setAlertError] = useState('');
  const [checking, setChecking] = useState(false);
  const fetching = useRef(false);
  const watch = watchData?.owner === address ? watchData?.items : undefined;
  const watchError = watchFailure?.owner === address ? watchFailure?.message : undefined;

  const loadCoins = useCallback(async () => {
    if (fetching.current) return;
    fetching.current = true;
    try {
      setCoins(await getMarkets());
      setMarketError('');
    }
    catch (error) { setMarketError(error instanceof Error ? error.message : 'Market data is unavailable.'); }
    finally { setMarketLoading(false); fetching.current = false; }
  }, []);

  const loadAlerts = useCallback(async (showError = false) => {
    try {
      await checkAlerts();
    } catch (error) {
      if (showError) setAlertError(error instanceof Error ? error.message : 'Could not check prices.');
    } finally {
      try { setAlerts(await listAlerts()); }
      catch { if (showError) setAlertError('Could not read saved alerts.'); }
      if (showError) setChecking(false);
    }
  }, []);

  function refreshMarkets() {
    setMarketLoading(true);
    void loadCoins();
  }

  useEffect(() => {
    const initial = setTimeout(() => {
      void loadCoins();
      void syncAlertWorker().catch(() => undefined);
      void loadAlerts();
    }, 0);
    const interval = setInterval(() => { if (AppState.currentState === 'active') void loadAlerts(); }, 60_000);
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') void loadAlerts();
    });
    return () => { clearTimeout(initial); clearInterval(interval); listener.remove(); };
  }, [loadAlerts, loadCoins]);

  function checkNow() {
    setChecking(true);
    setAlertError('');
    void loadAlerts(true);
  }

  useEffect(() => {
    let active = true;
    if (address) AsyncStorage.getItem('pocketscope:watch:' + address)
      .then(value => { if (active) {
          setWatchData({ owner: address, items: value ? JSON.parse(value) : [] });
          setWatchFailure(undefined);
        } })
      .catch(() => { if (active) setWatchFailure({ owner: address, message: 'Could not open your watchlist. Reconnect and try again.' }); });
    return () => { active = false; };
  }, [address]);

  async function toggleWatch(coin: Coin) {
    if (!address || !watch || editingWatch.current) return;
    editingWatch.current = true;
    setWatchFailure(undefined);
    const items = watch.some(item => item.id === coin.id)
      ? watch.filter(item => item.id !== coin.id) : [...watch, coin];
    try {
      await AsyncStorage.setItem('pocketscope:watch:' + address, JSON.stringify(items));
      setWatchData({ owner: address, items });
    } catch { setWatchFailure({ owner: address, message: 'Could not save your watchlist.' }); }
    finally { editingWatch.current = false; }
  }

  async function deleteAlert(id: string) {
    try {
      setAlertError('');
      await removeAlert(id);
      setAlerts(await listAlerts());
    } catch { setAlertError('Could not update your alerts.'); }
  }

  const liveById = useMemo(() => new Map(coins.map(coin => [coin.id, coin])), [coins]);
  const shown = useMemo(() => {
    if (tab === 'Watchlist') return (watch ?? []).map(coin => liveById.get(coin.id) ?? coin);
    if (tab !== 'Movers') return coins;
    const gainers = movers === 'Gainers';
    return coins.filter(coin => {
      const pct = coin.price_change_percentage_24h;
      return pct != null && Number.isFinite(pct) && (gainers ? pct > 0 : pct < 0);
    }).sort((a, b) => {
      const delta = a.price_change_percentage_24h! - b.price_change_percentage_24h!;
      return gainers ? -delta : delta;
    }).slice(0, 25);
  }, [tab, coins, movers, watch, liveById]);

  const closeDetail = useCallback(() => setSelected(undefined), []);
  function navigate(next: Tab) {
    setSelected(undefined);
    setTab(next);
    if (next === 'Alerts') void loadAlerts();
  }

  const count = coins.length;
  const positive = coins.filter(coin => (coin.price_change_percentage_24h ?? 0) > 0).length;
  const negative = coins.filter(coin => (coin.price_change_percentage_24h ?? 0) < 0).length;
  const latest = coins.reduce((max, coin) => Math.max(max, Date.parse(coin.last_updated ?? '') || 0), 0);

  return <>
    <View style={styles.brand}>
      <View style={styles.mark}><View style={styles.barSmall} /><View style={styles.barLarge} /><View style={styles.barMid} /></View>
      <Text style={styles.brandName}>PocketScope</Text>
      <View style={ui.grow} /><Credit />
    </View>
    <View style={ui.grow}>
      {selected ? <>
        {!!watchError && <Text style={[ui.error, { padding: 14 }]}>{watchError}</Text>}
        <Detail key={selected.id} coin={selected} close={closeDetail} watchable={!!watch}
          watched={!!watch?.some(item => item.id === selected.id)} toggleWatch={() => void toggleWatch(selected)}
          onAlertSaved={() => { void listAlerts().then(setAlerts).catch(() => undefined); }} />
      </> : tab === 'Wallet' ? <Wallet /> : tab === 'Alerts' ? (
        <ScrollView contentContainerStyle={ui.content}>
          <Text style={ui.title}>Alerts</Text>
          <Text style={ui.muted}>Create a target from any token’s detail page. Android schedules background price checks when conditions allow.</Text>
          {!!alerts.length && <Button label={checking ? 'Checking…' : 'Check prices now'} disabled={checking} secondary onPress={checkNow} />}
          {!!alertError && <Text style={ui.error}>{alertError}</Text>}
          {!alerts.length && <Card><Text style={ui.heading}>No price alerts</Text><Button label="Browse markets" secondary onPress={() => navigate('Markets')} /></Card>}
          {alerts.map(alert => <Card key={alert.coinId}>
            <View style={ui.row}><Text style={[ui.heading, ui.grow]}>{alert.symbol} · {dollars(alert.target)}</Text>
              <Text style={[ui.label, { color: alert.triggeredAt ? color.muted : color.mint }]}>{alert.triggeredAt ? 'TRIGGERED' : 'WATCHING'}</Text></View>
            <Text style={ui.muted}>{alert.triggeredAt
              ? dollars(alert.triggeredPrice) + ' · ' + new Date(alert.triggeredAt).toLocaleString()
              : (alert.direction === 'above' ? 'At or above ' : 'At or below ') + dollars(alert.target)}</Text>
            <Button label={'Remove ' + alert.symbol + ' alert'} secondary onPress={() => void deleteAlert(alert.coinId)} />
          </Card>)}
        </ScrollView>
      ) : (
        <FlatList key={tab} data={shown} keyExtractor={coin => coin.id} contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={marketLoading && count > 0} onRefresh={refreshMarkets}
            colors={[color.ink]} progressBackgroundColor={color.mint} />}
          ListHeaderComponent={<View style={styles.listHeader}>
            <Text style={ui.title}>{tab === 'Movers' ? '24h movers' : tab}</Text>
            {tab === 'Markets' && <>
              <Text style={ui.muted}>Top assets by market cap · USD</Text>
              {!!count && <Card>
                <View style={ui.row}>
                  <View style={ui.grow}><Text style={ui.label}>24H MARKET BREADTH</Text>
                    <Text style={[ui.heading, { marginTop: 6 }]}>{count} assets tracked</Text></View>
                  <Text style={{ color: color.mint, fontWeight: '700' }}>↑ {positive}</Text>
                  <Text style={{ color: color.red, fontWeight: '700' }}>↓ {negative}</Text>
                </View>
                {!!latest && <Text style={ui.muted}>Latest quote · {new Date(latest).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Text>}
              </Card>}
            </>}
            {tab === 'Movers' && <>
              <Text style={ui.muted}>24h change among the top {count || 100} assets</Text>
              <View style={ui.row}>{(['Gainers', 'Losers'] as const).map(side => (
                <View style={ui.grow} key={side}><Button label={side} secondary={movers !== side} onPress={() => setMovers(side)} /></View>
              ))}</View>
            </>}
            {tab === 'Watchlist' && <>
              <Text style={ui.muted}>{address ? 'Saved to your connected wallet on this device.' : 'Connect your Solana wallet to start a watchlist.'}</Text>
              {!address && <Button label="Open wallet" onPress={() => navigate('Wallet')} />}
              {!!watchError && <Text style={ui.error}>{watchError}</Text>}
            </>}
            {!!marketError && tab !== 'Watchlist' && <Card><Text style={ui.error}>{marketError}</Text><Button label="Retry markets" secondary onPress={refreshMarkets} /></Card>}
          </View>}
          ListEmptyComponent={marketLoading && tab !== 'Watchlist' ? <Spinner /> : (
            !marketError && (tab !== 'Watchlist' || !!address) ? <Text style={[ui.muted, styles.empty]}>
              {tab === 'Watchlist' ? 'Save an asset from its detail page.' : 'No assets match this view.'}</Text> : undefined
          )}
          renderItem={({ item }) => <Pressable
            accessibilityRole="button" accessibilityLabel={item.name + ', ' + dollars(item.current_price)}
            onPress={() => setSelected(item)} style={({ pressed }) => [styles.coinRow, pressed && { backgroundColor: color.inset }]}>
            <CoinIcon coin={item} />
            <View style={ui.grow}>
              <Text style={ui.value} numberOfLines={1}>{item.name}</Text>
              <Text style={ui.muted}>{item.symbol.toUpperCase()}{tab === 'Watchlist' && !liveById.has(item.id) ? ' · Saved quote' : ''}</Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              <Text style={ui.value}>{dollars(item.current_price)}</Text><Change value={item.price_change_percentage_24h} />
            </View>
          </Pressable>}
        />
      )}
    </View>
    <View style={styles.nav}>{tabs.map(name => <Pressable key={name} onPress={() => navigate(name)}
      accessibilityRole="tab" accessibilityLabel={name} accessibilityState={{ selected: tab === name }} style={styles.navTab}>
      <View style={[styles.indicator, tab === name && { backgroundColor: color.mint }]} />
      <Text style={[styles.navText, tab === name && { color: color.mint }]}>{name}</Text>
    </Pressable>)}</View>
  </>;
}

const styles = StyleSheet.create({
  brand: { paddingHorizontal: 20, paddingVertical: 13, flexDirection: 'row', alignItems: 'center', gap: 9, borderBottomWidth: 1, borderColor: color.border },
  brandName: { color: color.text, fontWeight: '800', fontSize: 17, letterSpacing: -0.4 },
  mark: { width: 30, height: 30, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 2, paddingBottom: 7, backgroundColor: color.mint, borderRadius: 9 },
  barSmall: { width: 3, height: 7, backgroundColor: color.ink, borderRadius: 1 },
  barLarge: { width: 3, height: 15, backgroundColor: color.ink, borderRadius: 1 },
  barMid: { width: 3, height: 11, backgroundColor: color.ink, borderRadius: 1 },
  list: { paddingHorizontal: 20, paddingBottom: 16 },
  listHeader: { paddingTop: 20, paddingBottom: 15, gap: 9 },
  empty: { paddingVertical: 16 },
  coinRow: { minHeight: 66, paddingVertical: 9, paddingHorizontal: 4, alignItems: 'center', flexDirection: 'row', gap: 12, borderBottomWidth: 1, borderColor: color.border },
  nav: { minHeight: 56, flexDirection: 'row', borderTopWidth: 1, borderColor: color.border, backgroundColor: color.surface },
  navTab: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 6, paddingVertical: 8 },
  navText: { color: color.muted, fontSize: 12, fontWeight: '700' },
  indicator: { height: 3, width: 18, borderRadius: 2 },
});
