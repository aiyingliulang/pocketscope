const configuredBase = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
const base = (configuredBase || 'https://pocketscope-api.example.com').replace(/\/+$/, '');

export interface Coin {
  id: string;
  name: string;
  symbol: string;
  image: string | null;
  current_price: number | null;
  price_change_percentage_24h: number | null;
  market_cap: number | null;
  market_cap_rank: number | null;
  high_24h: number | null;
  low_24h: number | null;
  last_updated: string | null;
}

type Quote = { usd?: number; last_updated_at?: number };
type Chart = { prices: [number, number][] };
type Detail = {
  market_data?: {
    current_price?: { usd?: number };
    price_change_percentage_24h?: number;
    market_cap?: { usd?: number };
    high_24h?: { usd?: number };
    low_24h?: { usd?: number };
    last_updated?: string;
  };
};

async function read<T>(path: string): Promise<T> {
  if (!configuredBase) throw new Error('The demo needs a PocketScope proxy URL. See the build instructions.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(base + path, { signal: controller.signal });
    if (response.status === 429) throw new Error('CoinGecko is rate limiting requests. Try again in a minute.');
    if (!response.ok) throw new Error('Market data is temporarily unavailable. Try again shortly.');
    return await response.json();
  } catch (error) {
    if (error instanceof Error && ['AbortError', 'TypeError'].includes(error.name)) {
      throw new Error('PocketScope could not reach its market data proxy.');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export const getMarkets = () => read<Coin[]>('/coins/markets');
export const getDetail = (id: string) => read<Detail>('/coins/' + encodeURIComponent(id));
export const getChart = (id: string) => read<Chart>('/coins/' + encodeURIComponent(id) + '/market_chart');
export const getPrices = (ids: string[]) => read<Record<string, Quote>>('/simple/price?ids=' + ids.map(encodeURIComponent).join(','));
export const tokenImage = (path: string | null) => path?.startsWith('/images/') ? base + path : undefined;

export function dollars(value: number | null | undefined, compact = false) {
  if (value == null || !Number.isFinite(value)) return '—';
  if (compact) return new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2,
  }).format(value);
  const digits = value > 0 && value < 0.01 ? Math.min(16, Math.ceil(-Math.log10(value)) + 2) : 2;
  return new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', maximumFractionDigits: digits, minimumFractionDigits: Math.min(2, digits),
  }).format(value);
}

export function percent(value: number | null) {
  return value == null || !Number.isFinite(value) ? '—' : (value > 0 ? '+' : '') + value.toFixed(2) + '%';
}
