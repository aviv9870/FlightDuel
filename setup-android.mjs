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
console.log('\n🚀 הכל מוכן! כעת הרץ npx cap sync android ובנה APK דרך Android Studio או ./gradlew assembleDebug');
