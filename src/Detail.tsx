import { useEffect, useState } from 'react';
import { BackHandler, ScrollView, Text, TextInput, View } from 'react-native';
import Svg, { Line, Polyline } from 'react-native-svg';
import { dollars, getChart, getDetail, type Coin } from './api';
import { saveAlert } from './alerts';
import { Button, Card, Change, CoinIcon, color, Credit, ui } from './ui';

export function Detail({ coin, close, watchable, watched, toggleWatch, onAlertSaved }: {
  coin: Coin; close: () => void; watchable: boolean; watched: boolean;
  toggleWatch: () => void; onAlertSaved: () => void;
}) {
  const [detail, setDetail] = useState<Awaited<ReturnType<typeof getDetail>>['market_data']>();
  const [points, setPoints] = useState<[number, number][]>([]);
  const [chartStatus, setChartStatus] = useState('Loading chart…');
  const [target, setTarget] = useState('');
  const [notice, setNotice] = useState('');
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; });
    return () => sub.remove();
  }, [close]);

  useEffect(() => {
    let active = true;
    getChart(coin.id).then(chart => {
      if (!active) return;
      setPoints(chart.prices.filter(([time, price]) => Number.isFinite(time) && Number.isFinite(price)));
      setChartStatus('Price history is unavailable.');
    }).catch(() => { if (active) setChartStatus('Price history is temporarily unavailable.'); });
    getDetail(coin.id).then(data => { if (active) setDetail(data.market_data); }).catch(() => undefined);
    return () => { active = false; };
  }, [coin.id]);

  async function addAlert() {
    setSaving(true);
    setNotice('');
    try {
      const value = target.trim().replace(',', '.');
      if (!/^\d*\.?\d+$/.test(value)) throw new Error('Enter a USD price, such as 125.50.');
      await saveAlert(coin, Number(value));
      setFailed(false);
      setNotice('Alert saved. Manage it in Alerts.');
      setTarget('');
      onAlertSaved();
    } catch (error) {
      setFailed(true);
      setNotice(error instanceof Error ? error.message : 'Could not save alert.');
    } finally {
      setSaving(false);
    }
  }

  return <ScrollView contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
    <View style={ui.row}><Button label="‹ Markets" secondary onPress={close} /><View style={ui.grow} /><Credit /></View>
    <View style={ui.row}>
      <CoinIcon coin={coin} />
      <View style={ui.grow}><Text style={ui.title}>{coin.name}</Text><Text style={ui.label}>{coin.symbol.toUpperCase()} / USD</Text></View>
    </View>
    <Card>
      <Text style={ui.label}>CURRENT PRICE</Text>
      <Text style={ui.title}>{dollars(detail?.current_price?.usd ?? coin.current_price)}</Text>
      <Change value={detail?.price_change_percentage_24h ?? coin.price_change_percentage_24h} />
      <Text style={ui.heading}>24-hour price history</Text>
      {points.length > 1 ? <Chart points={points} /> : <Text style={ui.muted}>{chartStatus}</Text>}
    </Card>
    <Card>
      {[
        ['Market cap', dollars(detail?.market_cap?.usd ?? coin.market_cap, true)],
        ['24h high', dollars(detail?.high_24h?.usd ?? coin.high_24h)],
        ['24h low', dollars(detail?.low_24h?.usd ?? coin.low_24h)],
      ].map(([label, value]) => <View style={ui.row} key={label}>
        <Text style={[ui.muted, ui.grow]}>{label}</Text><Text style={ui.value}>{value}</Text>
      </View>)}
    </Card>
    <Card>
      <Text style={ui.heading}>Price alert</Text>
      <Text style={ui.muted}>Get a notification when a price check reaches your USD target. Saving replaces this asset’s existing alert.</Text>
      <TextInput style={ui.input} accessibilityLabel="Target price in USD" placeholder="Target price in USD" placeholderTextColor={color.muted}
        inputMode="decimal" maxLength={24} value={target} onChangeText={setTarget} />
      <Button label={saving ? 'Saving…' : 'Save alert'} onPress={() => void addAlert()} disabled={saving} />
      {!!notice && <Text accessibilityLiveRegion="polite" style={failed ? ui.error : ui.muted}>{notice}</Text>}
    </Card>
    {watchable
      ? <Button label={watched ? 'Remove from watchlist' : 'Add to watchlist'} onPress={toggleWatch} secondary />
      : <Text style={ui.muted}>Connect a wallet in Wallet to save this asset to a watchlist.</Text>}
  </ScrollView>;
}

function Chart({ points }: { points: [number, number][] }) {
  const prices = points.map(([, price]) => price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const first = points[0][0];
  const elapsed = points[points.length - 1][0] - first;
  const path = points.map(([time, price], i) => {
    const x = elapsed ? (time - first) / elapsed : i / (points.length - 1);
    const y = max === min ? 0.5 : (max - price) / (max - min);
    return (2 + x * 316).toFixed(2) + ',' + (8 + y * 86).toFixed(2);
  }).join(' ');
  const up = prices[prices.length - 1] >= prices[0];
  return <View accessible accessibilityLabel={'24-hour price chart. Low ' + dollars(min) + ', high ' + dollars(max)}>
    <Svg height={104} width="100%" viewBox="0 0 320 104" preserveAspectRatio="none">
      {[9, 51, 94].map(y => <Line key={y} x1={0} x2={320} y1={y} y2={y} stroke={color.border} strokeDasharray="4 6" />)}
      <Polyline points={path} fill="none" stroke={up ? color.mint : color.red} strokeWidth={2.3} strokeLinejoin="round" />
    </Svg>
    <View style={[ui.row, { justifyContent: 'space-between' }]}><Text style={ui.muted}>24h ago</Text><Text style={ui.muted}>Latest</Text></View>
  </View>;
}
