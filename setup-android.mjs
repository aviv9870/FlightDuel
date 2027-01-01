import fs from 'node:fs';
import path from 'node:path';

const androidDir = path.resolve('android');
if (!fs.existsSync(androidDir)) {
  console.error('❌ תיקיית android לא קיימת עדיין. הרץ קודם: npx cap add android');
  process.exit(1);
}

// 1. Copy BleP2PPlugin.kt into Android app source tree
const pluginSrc = path.resolve('plugins/ble-p2p/android/src/main/java/com/flightduel/blep2p/BleP2PPlugin.kt');
const pluginDstDir = path.resolve('android/app/src/main/java/com/flightduel/blep2p');
fs.mkdirSync(pluginDstDir, { recursive: true });
fs.copyFileSync(pluginSrc, path.join(pluginDstDir, 'BleP2PPlugin.kt'));
console.log('✅ BleP2PPlugin.kt הועתק ל-android/app/src/main/java/com/flightduel/blep2p/');

// 2. Patch AndroidManifest.xml with BLE permissions (Android 10-15)
const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');
let manifest = fs.readFileSync(manifestPath, 'utf8');
if (!manifest.includes('BLUETOOTH_ADVERTISE')) {
  const blePerms = `
    <uses-feature android:name="android.hardware.bluetooth_le" android:required="true" />
    <uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.BLUETOOTH_SCAN" android:usesPermissionFlags="neverForLocation" />
    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />
    <uses-permission android:name="android.permission.BLUETOOTH_ADVERTISE" />
`;
  manifest = manifest.replace('<application', blePerms + '\n    <application');
  fs.writeFileSync(manifestPath, manifest, 'utf8');
  console.log('✅ הרשאות BLE (כולל Android 12+) נוספו ל-AndroidManifest.xml');
} else {
  console.log('ℹ️ הרשאות BLE כבר קיימות ב-AndroidManifest.xml');
}

// 3. Ensure Kotlin plugin is enabled in android/app/build.gradle
const appGradlePath = path.resolve('android/app/build.gradle');
let appGradle = fs.readFileSync(appGradlePath, 'utf8');
if (!appGradle.includes('org.jetbrains.kotlin.android')) {
  appGradle = appGradle.replace(
    "apply plugin: 'com.android.application'",
    "apply plugin: 'com.android.application'\napply plugin: 'org.jetbrains.kotlin.android'"
  );
  // Keep Kotlin and Java on the same JVM target (Capacitor 6 compiles Java 17)
  appGradle = appGradle.replace('android {', "android {\n    kotlinOptions {\n        jvmTarget = '17'\n    }");
  fs.writeFileSync(appGradlePath, appGradle, 'utf8');
  console.log('✅ תמיכת Kotlin הופעלה ב-android/app/build.gradle');
}

const rootGradlePath = path.resolve('android/build.gradle');
let rootGradle = fs.readFileSync(rootGradlePath, 'utf8');
if (!rootGradle.includes('kotlin-gradle-plugin')) {
  rootGradle = rootGradle.replace(
    'dependencies {',
    "dependencies {\n        classpath 'org.jetbrains.kotlin:kotlin-gradle-plugin:1.9.24'"
  );
  fs.writeFileSync(rootGradlePath, rootGradle, 'utf8');
  console.log('✅ kotlin-gradle-plugin נוסף ל-android/build.gradle');
}

// 4. Register BleP2PPlugin inside MainActivity.java
const mainActivityPath = path.resolve('android/app/src/main/java/com/flightduel/app/MainActivity.java');
const mainActivityContent = `package com.flightduel.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.flightduel.blep2p.BleP2PPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(BleP2PPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
`;
fs.mkdirSync(path.dirname(mainActivityPath), { recursive: true });
fs.writeFileSync(mainActivityPath, mainActivityContent, 'utf8');
console.log('✅ BleP2PPlugin נרשם ב-MainActivity.java');

// 5. Launcher icon: the marionette logo as vector drawables, generated from src/shared/logo.json
const logo = JSON.parse(fs.readFileSync(path.resolve('src/shared/logo.json'), 'utf8'));
const resDir = path.resolve('android/app/src/main/res');
const writeRes = (file, xml) => {
  const target = path.join(resDir, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, `<?xml version="1.0" encoding="utf-8"?>\n${xml}\n`, 'utf8');
};
// Remove Capacitor's default icon in every density, otherwise it would win over ours or clash with it
for (const dir of fs.readdirSync(resDir).filter((d) => /^(mipmap|drawable)/.test(d))) {
  for (const file of fs.readdirSync(path.join(resDir, dir))) {
    if (file.startsWith('ic_launcher')) fs.rmSync(path.join(resDir, dir, file));
  }
}
const ns = 'xmlns:android="http://schemas.android.com/apk/res/android"';
const vector = (body) =>
  `<vector ${ns} android:width="108dp" android:height="108dp" android:viewportWidth="${logo.size}" android:viewportHeight="${logo.size}">\n${body}\n</vector>`;
const art = logo.shapes
  .map((s) => `  <path android:pathData="${s.d}"` +
    (s.fill ? ` android:fillColor="${s.fill}"` : '') +
    (s.stroke ? ` android:strokeColor="${s.stroke}" android:strokeWidth="${s.width}" android:strokeLineCap="round"` : '') + ' />')
  .join('\n');
const background = `<shape ${ns} android:shape="rectangle">\n  <gradient android:angle="270" android:startColor="${logo.top}" android:endColor="${logo.bottom}" />\n</shape>`;
writeRes('drawable/ic_launcher_background.xml', background);
writeRes('drawable/ic_launcher_foreground.xml', vector(art));
const adaptive = `<adaptive-icon ${ns}>\n  <background android:drawable="@drawable/ic_launcher_background" />\n  <foreground android:drawable="@drawable/ic_launcher_foreground" />\n</adaptive-icon>`;
// Android 7.1 and older have no adaptive icons: one vector with a round background
const disc = `  <path android:pathData="M54,18 a36,36 0 1,0 0,72 a36,36 0 1,0 0,-72 Z" android:fillColor="${logo.top}" />`;
for (const name of ['ic_launcher', 'ic_launcher_round']) {
  writeRes(`mipmap-anydpi-v26/${name}.xml`, adaptive);
  writeRes(`mipmap-anydpi/${name}.xml`, vector(`${disc}\n${art}`));
}
console.log('✅ אייקון FlightDuel (Adaptive Icon) נוצר ב-res/');

// 6. Version shown by Android comes from package.json
const [major, minor, patch] = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8')).version.split('.').map(Number);
appGradle = fs.readFileSync(appGradlePath, 'utf8')
  .replace(/versionCode \d+/, `versionCode ${major * 10000 + minor * 100 + patch}`)
  .replace(/versionName "[^"]*"/, `versionName "${major}.${minor}.${patch}"`);
fs.writeFileSync(appGradlePath, appGradle, 'utf8');

console.log('\n🚀 הכל מוכן! כעת הרץ npx cap sync android ובנה APK דרך Android Studio או ./gradlew assembleDebug');
