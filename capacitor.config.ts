import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.fuyukiverse.heartland1935',
  appName: 'FuyukiVerse 1935',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#111111',
    allowMixedContent: false,
  },
};

export default config;
