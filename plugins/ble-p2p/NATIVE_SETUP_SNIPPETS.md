# Native Permissions & Registration Snippets

## iOS (`ios/App/App/Info.plist`)
Add inside `<dict>`:
```xml
<key>NSBluetoothAlwaysUsageDescription</key>
<string>FlightDuel uses Bluetooth to connect two nearby phones for offline multiplayer games during flights.</string>
<key>NSBluetoothPeripheralUsageDescription</key>
<string>FlightDuel uses Bluetooth to host and join local offline game rooms.</string>
<key>UIBackgroundModes</key>
<array>
  <string>bluetooth-central</string>
  <string>bluetooth-peripheral</string>
</array>
```

## Android (`android/app/src/main/AndroidManifest.xml`)
Add inside `<manifest>`:
```xml
<uses-feature android:name="android.hardware.bluetooth_le" android:required="true" />
<uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />
<uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" android:maxSdkVersion="30" />

<!-- Android 12+ (API 31+) -->
<uses-permission android:name="android.permission.BLUETOOTH_SCAN" android:usesPermissionFlags="neverForLocation" />
<uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />
<uses-permission android:name="android.permission.BLUETOOTH_ADVERTISE" />
```

And in `MainActivity.java` / `MainActivity.kt` (if adding plugin locally inside `android/app/src/main/java/...`):
```kotlin
override fun onCreate(savedInstanceState: Bundle?) {
    registerPlugin(BleP2PPlugin::class.java)
    super.onCreate(savedInstanceState)
}
```
