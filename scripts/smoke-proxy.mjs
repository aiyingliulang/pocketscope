import { readFileSync } from 'node:fs';
import { createProxy } from '../server/index.mjs';

const marker = process.argv[2];
const price = () => Number(readFileSync(marker, 'utf8'));
const coins = [
  {
    id: 'bitcoin', name: 'Bitcoin', symbol: 'btc', market_cap_rank: 1, current_price: 100,
    price_change_percentage_24h: 4.1, market_cap: 2e12, high_24h: 103, low_24h: 95,
    image: null, last_updated: '2026-12-07T12:00:00Z',
  },
  {
    id: 'ethereum', name: 'Ethereum', symbol: 'eth', market_cap_rank: 2, current_price: 65,
    price_change_percentage_24h: -5.3, market_cap: 1e12, high_24h: 70, low_24h: 60,
    image: null, last_updated: '2026-12-07T12:00:00Z',
  },
];
const proxy = createProxy({
  now: () => price() * 60_000,
  fetcher: async url => {
    if (url.includes('/coins/markets?')) return Response.json(coins);
    if (url.includes('/simple/price?')) return Response.json({ bitcoin: { usd: price(), last_updated_at: price() } });
    if (url.includes('/market_chart?')) return Response.json({ prices: [[1000, 95], [2000, 103], [3000, 100]] });
    return Response.json({ id: 'bitcoin', name: 'Bitcoin', symbol: 'btc' });
  },
});
proxy.listen(8787, '127.0.0.1');
