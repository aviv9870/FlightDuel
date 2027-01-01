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

## הצטרפות לחדר
1. המארח פותח חדר ומקבל קוד בן 4 ספרות.
2. האורח בוחר את החדר ומקליד את הקוד. 4 קודים שגויים סוגרים את החדר.
3. המארח מאשר את היריב, ואז האורח מאשר כניסה. מכאן החדר נעול לשני הטלפונים.

הודעות: `AUTH_REQUEST {name, code}` ← `AUTH_APPROVE {hostName, nonce}` ← `AUTH_OK {nonce}`, או `AUTH_FAIL` / `AUTH_REJECT`. שני הצדדים חייבים גרסה 2.0 ומעלה.

## קוד משותף לאנדרואיד ול-Bluefy
- `src/shared/` — אימות, ריצת משחק, קטלוג הלובי, חידות, עיצוב ולוגו.
- `src/games/duels/` — שבעת המשחקים החדשים: חוקים, הודעות ותצוגה.

האפליקציה מייבאת את הקבצים ישירות, ו-`npm run sync:bluefy` מטמיע אותם ב-`public/bluefy.html` (רץ גם בכל `npm run build`). אין לערוך את הקוד שבין סימוני `@shared` בקובץ ה-HTML.

`npm test` בודק שהקובץ מעודכן, ומשחק משחקים מלאים בין שני צדדים עם השהיית רשת. את הלוגו מייצר `scripts/make-logo.py`, וממנו נוצרים גם ה-SVG וגם אייקון האנדרואיד.
