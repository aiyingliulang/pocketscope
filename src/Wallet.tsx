import { getBase58Decoder } from '@solana/kit';
import { useMobileWallet } from '@wallet-ui/react-native-kit';
import { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { Button, Card, color, ui } from './ui';
import { verifyProof } from './wallet-proof';

export function Wallet() {
  const { account, connect, disconnect, signMessages } = useMobileWallet();
  const address = account?.address;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [proof, setProof] = useState<{ address: string; text: string; signature: string }>();

  async function run(action: 'connect' | 'sign' | 'disconnect') {
    setPending(true);
    setError('');
    setProof(undefined);
    try {
      if (action === 'connect') await connect();
      if (action === 'disconnect') await disconnect();
      if (action === 'sign' && address) {
        const text = ['PocketScope wallet proof', 'Address: ' + address, 'Time: ' + new Date().toISOString()].join('\n');
        const bytes = new TextEncoder().encode(text);
        const payload = await signMessages(bytes);
        const signature = verifyProof(address, bytes, payload);
        setProof({ address, text, signature: getBase58Decoder().decode(signature) });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The wallet request failed.');
    } finally {
      setPending(false);
    }
  }

  return <ScrollView contentContainerStyle={ui.content}>
    <Text style={ui.title}>Wallet</Text>
    <Card>
      <Text style={ui.label}>SOLANA DEVNET</Text>
      <Text style={ui.heading}>{address ? 'Wallet connected' : 'Connect your Solana wallet'}</Text>
      <Text style={ui.muted}>{address ? 'Connected address' : 'Approve the connection in a Mobile Wallet Adapter wallet on this device.'}</Text>
      {!!address && <Text selectable style={ui.text}>{address}</Text>}
      <Button label={address ? 'Sign message' : 'Connect wallet'} disabled={pending}
        onPress={() => void run(address ? 'sign' : 'connect')} />
      {!!address && <Button label="Disconnect wallet" secondary disabled={pending} onPress={() => void run('disconnect')} />}
      {pending && <Text style={ui.muted}>Waiting for your wallet…</Text>}
      {!!error && <Text accessibilityLiveRegion="polite" style={ui.error}>{error}</Text>}
    </Card>
    {proof && proof.address === address && <Card>
      <Text accessibilityLiveRegion="polite" style={[ui.heading, { color: color.mint }]}>Signature verified</Text>
      <Text style={ui.muted}>PocketScope verified this message against your connected address using Ed25519.</Text>
      <Text selectable style={ui.text}>{proof.text}</Text>
      <Text style={ui.label}>SIGNATURE</Text>
      <Text selectable style={ui.text}>{proof.signature}</Text>
    </Card>}
  </ScrollView>;
}
