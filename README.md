# EventPilot – קבוצה 11

אפליקציית Web לניהול אירועים: מוזמנים ואישורי הגעה בקישור אישי, ספקים ותקציב, וסידורי ישיבה.

**חלק ג':** צד שרת ב-Node.js ו-Express, ובסיס נתונים MySQL. האתר רץ עכשיו מהשרת (`npm start`), ולא כקבצים סטטיים. לכן הקישור הישן ל-GitHub Pages כבר לא מציג גרסה שעובדת.

## מה יש במאגר

- `eventpilot/` – כל הפרויקט (זו התיקייה שמגישים כ-ZIP): צד לקוח, צד שרת וקובצי בסיס הנתונים
- `WEB חלק א (2).pdf` – האפיון מחלק א'
- `WEB חלק ב.pdf` – המסמך הנלווה לחלק ב'
- `WEB חלק ג.pdf` – המסמך הנלווה לחלק ג': מבנה, טבלת Routes, בסיס הנתונים, ארבע הבדיקות, זרימת המידע והתקלה
- `EventPilot-part-c.zip` – קובץ ההגשה של חלק ג': התיקייה `eventpilot` מ-`main`, בלי `node_modules` ובלי `server/db.config.js`
- `EventPilot-part-b.zip` – קובץ ההגשה של חלק ב'
- חלק ב' כפי שהוגש (לפני השרת) שמור גם בתג [`part-b`](https://github.com/tamersarsor123/group-11-WEB-project/tree/part-b). כדי לראות אותו במחשב: `git checkout part-b`, ובסיום חוזרים עם `git checkout main`.

## הפעלה

ההוראות המלאות נמצאות ב-[`eventpilot/README.txt`](eventpilot/README.txt). בקצרה, מתוך התיקייה `eventpilot`:

1. `npm install`
2. מעתיקים את `server/db.config.example.js` ל-`server/db.config.js`, וכותבים בו את הסיסמה של MySQL.
3. `npm run setup-db` – בונה את בסיס הנתונים וטוען נתוני הדגמה.
4. `npm start` – ואז גולשים אל http://localhost:3000
5. משתמש הדגמה: `demo@eventpilot.com` / `Demo1234`

## מבנה התיקייה eventpilot

| תיקייה / קובץ | תפקיד |
|---|---|
| `server/app.js` | שרת Express: מגיש את `public/`, מגדיר את כל ה-Routes ומטפל בשגיאות |
| `server/crud/` | הפונקציות של ה-Routes, קובץ לכל נושא (משתמשים, אירועים, הזמנות, אישור הגעה, ספקים, משימות, שולחנות) |
| `server/db.js`, `server/db.config.example.js` | החיבור ל-MySQL |
| `server/auth.js` | הצפנת סיסמאות ובדיקת התחברות |
| `server/validation.js` | בדיקות קלט בצד השרת |
| `database/schema.sql` | יצירת בסיס הנתונים והטבלאות |
| `database/seed.sql` | נתוני הדגמה |
| `public/` | צד הלקוח מחלק ב': שבעה עמודי HTML, `css/style.css`, ו-`js/` |
| `public/js/api.js` | כל הקריאות לשרת (`fetch`), במקום `storage.js` מחלק ב' |

## עבודה משותפת

- לפני שמתחילים לעבוד: `git pull`, ואם `package.json` השתנה גם `npm install`.
- אחרי שינוי: `git add`, `git commit` עם הסבר קצר, ואז `git push`.
- הקובץ `server/db.config.js` (עם הסיסמה) לא עולה ל-GitHub. לכל אחד יש עותק משלו.
- לא מחלצים קובצי ZIP ישנים לתוך התיקייה. הגרסה העדכנית היא תמיד זו שב-GitHub.
