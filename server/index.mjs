import { Buffer } from 'node:buffer';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const coinId = /^[a-z0-9][a-z0-9._-]{0,127}$/;
const imagePath = /^\/coins\/images\/\d+\/(?:thumb|small|large|standard)\/[a-zA-Z0-9_.%()-]+$/;
const imageHost = 'https://coin-images.coingecko.com';
const ttl = 60_000;
const limit = 512;

function imageRoute(value) {
  try {
    const url = new URL(value);
    if (url.origin === imageHost && imagePath.test(url.pathname)) return '/images' + url.pathname;
  } catch {}
  return null;
}

function route(url) {
  if (url.pathname === '/coins/markets') {
    return {
      path: '/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=100&page=1',
      transform: coins => coins.map(coin => ({ ...coin, image: imageRoute(coin.image) })),
    };
  }
  if (url.pathname === '/simple/price') {
    const ids = [...new Set((url.searchParams.get('ids') ?? '').split(','))].sort();
    if (ids.length > 20 || !ids.every(id => coinId.test(id))) return;
    return { path: '/simple/price?vs_currencies=usd&include_last_updated_at=true&ids=' + ids.join(',') };
  }
  const detail = /^\/coins\/([^/]+)(\/market_chart)?$/.exec(url.pathname);
  if (detail && coinId.test(detail[1])) {
    const path = '/coins/' + detail[1];
    if (detail[2]) return { path: path + '/market_chart?vs_currency=usd&days=1' };
    return {
      path: path + '?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false',
      transform: ({ id, name, symbol, market_data, image }) => ({
        id, name, symbol, image: imageRoute(image?.large), market_data,
      }),
    };
  }
  const image = url.pathname.slice('/images'.length);
  if (url.pathname.startsWith('/images/') && imagePath.test(image)) return { image };
}

export function createProxy({
  key = process.env.COINGECKO_API_KEY,
  plan = process.env.COINGECKO_API_PLAN || 'demo',
  fetcher = fetch,
  now = Date.now,
} = {}) {
  if (!['demo', 'pro'].includes(plan)) throw new Error('COINGECKO_API_PLAN must be demo or pro');
  if (plan === 'pro' && !key) throw new Error('COINGECKO_API_KEY is required for Pro');
  const root = plan === 'pro' ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';
  const apiHeaders = key ? { ['x-cg-' + plan + '-api-key']: key } : {};
  const pending = new Map();
  const cache = new Map();

  async function upstream(target) {
    const id = target.image ?? target.path;
    const previous = cache.get(id);
    if (previous && now() - previous.saved < ttl) return { ...previous, hit: 'HIT' };
    if (pending.has(id)) return pending.get(id);
    if (pending.size >= 32) return { status: 503, body: '{"error":"Proxy is busy"}' };

    const request = (async () => {
      const response = await fetcher(target.image ? imageHost + target.image : root + target.path, {
        headers: target.image ? {} : apiHeaders,
        signal: AbortSignal.timeout(12_000),
        redirect: 'error',
      });
      if (!response.ok) {
        await response.body?.cancel();
        return {
          status: response.status === 429 ? 429 : 502,
          retry: response.headers.get('retry-after'),
          body: '{"error":"CoinGecko is temporarily unavailable"}',
        };
      }
      const type = target.image ? response.headers.get('content-type') : 'application/json';
      if (target.image && !/^image\/(png|jpeg|webp|gif|svg\+xml)(;|$)/i.test(type ?? '')) {
        await response.body?.cancel();
        return { status: 502, body: '{"error":"Unexpected token image"}' };
      }
      const body = target.image
        ? Buffer.from(await response.arrayBuffer())
        : JSON.stringify((target.transform ?? (value => value))(await response.json()));
      const entry = { body, type, saved: now(), status: 200, hit: 'MISS' };
      if (Buffer.byteLength(body) <= 524_288) {
        cache.delete(id);
        if (cache.size >= limit) cache.delete(cache.keys().next().value);
        cache.set(id, entry);
      }
      return entry;
    })().finally(() => pending.delete(id));

    pending.set(id, request);
    return request;
  }

  return createServer(async (req, res) => {
    function send(entry) {
      res.setHeader('Content-Type', entry.type ?? 'application/json');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (entry.hit) res.setHeader('X-Proxy-Cache', entry.hit);
      if (entry.retry) res.setHeader('Retry-After', entry.retry);
      if (entry.type?.startsWith('image/')) {
        res.setHeader('Cache-Control', 'public, max-age=60');
        res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      }
      res.writeHead(entry.status).end(entry.body);
    }

    try {
      const url = new URL(req.url, 'http://localhost');
      if (req.method !== 'GET') return send({ status: 405, body: '{"error":"GET required"}' });
      if (url.pathname === '/health') return send({ status: 200, body: '{"ok":true}' });
      const target = route(url);
      if (!target) return send({ status: 404, body: '{"error":"Unknown route or invalid parameters"}' });
      send(await upstream(target));
    } catch {
      send({ status: 502, body: '{"error":"Proxy could not load CoinGecko data"}' });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 8787);
  createProxy().listen(port, host, () => console.log('PocketScope proxy listening on ' + host + ':' + port));
}
