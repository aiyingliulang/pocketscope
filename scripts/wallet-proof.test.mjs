import assert from 'node:assert/strict';
import test from 'node:test';
import { ed25519 } from '@noble/curves/ed25519';
import { getBase58Decoder } from '@solana/kit';
import { verifyProof } from '../src/wallet-proof.ts';

test('proof verifies the approved bytes and rejects a changed message or signer', () => {
  const privateKey = new Uint8Array(32).fill(7);
  const address = getBase58Decoder().decode(ed25519.getPublicKey(privateKey));
  const message = new TextEncoder().encode('PocketScope test');
  const signature = ed25519.sign(message, privateKey);
  const payload = new Uint8Array([...message, ...signature]);
  assert.deepEqual(verifyProof(address, message, signature), signature);
  assert.deepEqual(verifyProof(address, message, payload), signature);
  assert.throws(() => verifyProof(address, new Uint8Array(message.length), payload));
  const otherAddress = getBase58Decoder().decode(ed25519.getPublicKey(new Uint8Array(32).fill(8)));
  assert.throws(() => verifyProof(otherAddress, message, signature));
});
