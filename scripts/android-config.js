const { withAndroidManifest, withGradleProperties } = require('expo/config-plugins');

module.exports = (config, { localProxy }) => {
  config = withAndroidManifest(config, mod => {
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
  return withGradleProperties(config, mod => {
    // WorkManager creates its Room database through reflection. Keep the native
    // classes intact in the Phase 1 debug-signed distribution build.
    const properties = ['android.enableMinifyInReleaseBuilds', 'android.enableShrinkResourcesInReleaseBuilds'];
    mod.modResults = mod.modResults.filter(item => item.type !== 'property' || !properties.includes(item.key));
    for (const key of properties) mod.modResults.push({ type: 'property', key, value: 'false' });
    return mod;
  });
};
