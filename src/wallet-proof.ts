import { ed25519 } from '@noble/curves/ed25519';
import { getBase58Encoder } from '@solana/kit';

export function verifyProof(address: string, message: Uint8Array, payload: Uint8Array) {
  const signature = payload.slice(-64);
  if (signature.length !== 64) throw new Error('Wallet returned an incomplete signature.');
  if (payload.length !== 64) {
    const signedMessage = payload.subarray(0, -64);
    if (signedMessage.length !== message.length || !message.every((byte, i) => signedMessage[i] === byte)) {
      throw new Error('Wallet returned a different message.');
    }
  }
  if (!ed25519.verify(signature, message, Uint8Array.from(getBase58Encoder().encode(address)), { zip215: false })) {
    throw new Error('Signature did not verify against the connected address.');
  }
  return signature;
}
