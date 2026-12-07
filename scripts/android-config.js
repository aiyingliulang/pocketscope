const { withAndroidManifest } = require('expo/config-plugins');

module.exports = (config, { localProxy }) => withAndroidManifest(config, mod => {
  const manifest = mod.modResults.manifest;
  const queries = manifest.queries ?? (manifest.queries = [{}]);
  const entries = queries[0].intent ?? (queries[0].intent = []);
  entries.push({
    action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
    category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
    data: [{ $: { 'android:scheme': 'solana-wallet' } }],
  });
  if (localProxy) manifest.application[0].$['android:usesCleartextTraffic'] = 'true';
  return mod;
});
