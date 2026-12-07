export interface PriceAlert {
  coinId: string;
  symbol: string;
  target: number;
  direction: 'above' | 'below';
  initialQuoteTime: number;
  triggeredAt?: number;
  triggeredPrice?: number;
}

export function crossed(alert: PriceAlert, quote?: { usd?: number; last_updated_at?: number }) {
  if (alert.triggeredAt || quote?.usd == null || !Number.isFinite(quote.usd) ||
      !quote.last_updated_at || quote.last_updated_at <= alert.initialQuoteTime) return false;
  return alert.direction === 'above' ? quote.usd >= alert.target : quote.usd <= alert.target;
}
