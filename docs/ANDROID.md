# Building the Android app (Capacitor)

The Android app is a thin shell that opens your live Netlify site, so deploy the site first. Sign-in, data and updates all stay on the server. When you deploy a new version of the site, the app updates itself.

## What you need on your computer
- Node.js 22 or newer
- A JDK (Fedora: `sudo dnf install java-21-openjdk-devel`)
- Android Studio, which brings the Android SDK. Install it from the Android developer site or Flathub.

## Steps
1. Edit `capacitor.config.ts`: set `server.url` to your real site address, and change `appId` to something of your own, for example `com.yourname.broilerfarm`.
2. Install Capacitor:
   ```bash
   npm install @capacitor/core
   npm install -D @capacitor/cli @capacitor/android
   ```
3. Add the Android project and sync it:
   ```bash
   npx cap add android
   npx cap sync android
   ```
4. Build:
   - **With Android Studio:** run `npx cap open android`, wait for Gradle to finish, then choose **Build → Build APK(s)**.
   - **From the terminal:**
     ```bash
     cd android && ./gradlew assembleDebug
     ```
     The file is `android/app/build/outputs/apk/debug/app-debug.apk`.
5. Copy the APK to your phone and install it. Android will ask you to allow installs from unknown sources.

## Good to know
- The debug APK is fine for you and your workers. Publishing on Google Play needs a signed release build and a developer account, which Android Studio walks you through (**Build → Generate Signed Bundle**).
- Phone alerts from the browser may not work inside the app. If you rely on them, install the site from Chrome with **Add to Home screen** instead, or add the Capacitor local notifications plugin later.
- Add app icons with Android Studio's **Image Asset** tool so the app doesn't show the default icon.
- The `android/` folder can be committed to Git. Its build output and `local.properties` are already ignored.
