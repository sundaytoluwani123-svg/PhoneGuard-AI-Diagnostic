const config = {
  appId: 'com.phoneguard.diagnostic',
  appName: 'PhoneGuard AI Diagnostic',
  webDir: 'dist',
  // Loads bundled local web assets (never loads an external remote website)
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: '#090D16',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#090D16',
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_phoneguard',
      iconColor: '#38BDF8',
    },
  },
};

export default config;
