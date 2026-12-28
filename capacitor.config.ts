import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.fuyukiverse.heartland1935',
  appName: 'FuyukiVerse 1935',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#F4F2EC',
    allowMixedContent: false,
  },
};

export default config;
