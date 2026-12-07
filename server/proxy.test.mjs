import assert from 'node:assert/strict';
import test from 'node:test';
import { createProxy } from './index.mjs';

test('proxy restricts routes and forwards its server-only key, coalescing requests for 60 seconds', async t => {
  let now = 0;
  const requests = [];
  const proxy = createProxy({
    plan: 'pro', key: 'unit-test-placeholder', now: () => now,
    fetcher: async (url, options) => {
      requests.push({ url, headers: options.headers });
      await new Promise(resolve => setTimeout(resolve, 15));
      if (url.includes('/coins/markets?')) return Response.json([{
        id: 'bitcoin',
        image: 'https://coin-images.coingecko.com/coins/images/1/large/bitcoin.png?123',
      }]);
      if (url.includes('/coins/images/')) return new Response('test image', { headers: { 'Content-Type': 'image/png' } });
      return Response.json({ bitcoin: { usd: 100, last_updated_at: 1 } });
    },
  });
  await new Promise(resolve => proxy.listen(0, '127.0.0.1', resolve));
  t.after(() => proxy.close());
  const base = 'http://127.0.0.1:' + proxy.address().port;
  const [one, two] = await Promise.all([fetch(base + '/coins/markets'), fetch(base + '/coins/markets?unexpected=1')]);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].headers['x-cg-pro-api-key'], 'unit-test-placeholder');
  const [coin] = await one.json();
  assert.equal(coin.image, '/images/coins/images/1/large/bitcoin.png');
  assert.deepEqual(await two.json(), [coin]);
  assert.equal((await fetch(base + '/coins/markets')).headers.get('x-proxy-cache'), 'HIT');
  now += 60_000;
  assert.equal((await fetch(base + '/coins/markets')).headers.get('x-proxy-cache'), 'MISS');
  const image = await fetch(base + coin.image);
  assert.equal(image.headers.get('content-type'), 'image/png');
  assert.deepEqual(requests.at(-1).headers, {});
  await fetch(base + '/simple/price?ids=solana,bitcoin,solana');
  assert.equal((await fetch(base + '/simple/price?ids=bitcoin,solana')).headers.get('x-proxy-cache'), 'HIT');
  assert.equal((await fetch(base + '/proxy?url=https://example.com')).status, 404);
  assert.equal((await fetch(base + '/simple/price?ids=https://example.com')).status, 404);
});
