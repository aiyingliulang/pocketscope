const base = process.env.EXPO_PUBLIC_API_BASE_URL;
const localProxy = Boolean(base && /^http:\/\/(127\.0\.0\.1|10\.0\.2\.2|localhost)(:\d+)?(\/|$)/.test(base));

module.exports = {
  expo: {
    name: 'PocketScope',
    slug: 'pocketscope',
    version: '0.1.0',
    scheme: 'pocketscope',
    orientation: 'portrait',
    icon: './assets/images/icon.png',
    android: {
      package: 'com.aiyingliulang.pocketscope',
      blockedPermissions: ['android.permission.SYSTEM_ALERT_WINDOW'],
      adaptiveIcon: {
        backgroundColor: '#101620',
        foregroundImage: './assets/images/android-icon-foreground.png',
      },
    },
    plugins: [
      ['./scripts/android-config', { localProxy }],
      ['expo-splash-screen', { image: './assets/images/splash-icon.png', imageWidth: 86, backgroundColor: '#101620' }],
      ['expo-notifications', { color: '#78E8BC', defaultChannel: 'price-alerts' }],
    ],
  },
};
