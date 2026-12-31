# FlightDuel — גלקסי (Android APK) ↔ אייפון (Bluefy)

פרויקט מלא להפעלת משחקי 1v1 ללא אינטרנט (מצב טיסה) ישירות מעל Bluetooth Low Energy (BLE).

## מה כלול בפרויקט?
1. **תמיכת BLE Host + Guest לאנדרואיד (Galaxy)** עם תיקון Scan Response לפרסום נקי במכשירי Samsung ותמיכה במשא-ומתן MTU.
2. **תמיכת Web Bluetooth (`WebBluetoothTransport.ts`)** + קובץ עצמאי (`public/bluefy.html`) לריצה ב-**Bluefy** באייפון.
3. **סקריפט אוטומטי (`setup-android.mjs`)** שמעתיק את פלאגין ה-BLE, מוסיף הרשאות Android 12–15 ורושם את הפלאגין ב-`MainActivity.java`.
4. **GitHub Actions (`.github/workflows/build-android-apk.yml`)** לבניית קובץ `.apk` אוטומטית בענן בלי להתקין Android Studio.

## בניית APK לגלקסי (2 אפשרויות)

### אפשרות א׳: אוטומטית ב-GitHub (בלי Android Studio)
1. צור ריפו ב-GitHub והעלה את קובצי התיקייה הזו.
2. היכנס ללשונית **Actions** ← הפעל/המתן לסיום **Build FlightDuel Android APK**.
3. הורד את `FlightDuel-Galaxy-APK`, העבר לגלקסי והתקן.

### אפשרות ב׳: מקומית על Windows
```bash
npm install
npm run android:prepare
npx cap open android
```
ב-Android Studio לחץ **Build ← Build Bundle(s) / APK(s) ← Build APK(s)**.

## הרצה אצל החבר עם האייפון (Bluefy)
Bluefy דורש כתובת **HTTPS** כדי לפתוח Bluetooth:
1. כל push ל-`main` מפרסם את `public/bluefy.html` כ-`index.html` ב-GitHub Pages (`.github/workflows/deploy-pages.yml`; ב-Settings → Pages המקור צריך להיות **GitHub Actions**).
2. החבר מוריד **Bluefy – Web BLE Browser** מה-App Store ופותח את הקישור.
3. בגלקסי פותחים חדר, באייפון לוחצים "חפש והתחבר לחדר קרוב" ובוחרים את הגלקסי.
