import assert from 'node:assert/strict';
import test from 'node:test';
import { crossed } from '../src/alert-model.ts';

const alert = { target: 10, direction: 'above', initialQuoteTime: 100 };
const quote = (usd, last_updated_at = 101) => ({ usd, last_updated_at });

test('only fresh threshold crossings trigger either direction, including equality', () => {
  assert.equal(crossed(alert, quote(11, 100)), false);
  assert.equal(crossed(alert, quote(9)), false);
  assert.equal(crossed(alert, quote(10)), true);
  assert.equal(crossed({ ...alert, direction: 'below' }, quote(9)), true);
  assert.equal(crossed({ ...alert, direction: 'below' }, quote(11)), false);
  assert.equal(crossed({ ...alert, triggeredAt: 1 }, quote(12)), false);
  assert.equal(crossed(alert, quote(NaN)), false);
});
