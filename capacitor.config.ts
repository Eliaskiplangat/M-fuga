import type { CapacitorConfig } from '@capacitor/cli'

// The Android app loads your live Netlify site, so data and logins stay on the server.
const config: CapacitorConfig = {
  appId: 'com.example.broilerfarm',
  appName: 'Broiler Farm',
  webDir: 'public',
  server: { url: 'https://YOUR-SITE.netlify.app', cleartext: false },
}
export default config
