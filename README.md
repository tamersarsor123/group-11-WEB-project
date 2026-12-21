# EventPilot – קבוצה 11

אפליקציית Web לניהול אירועים: מוזמנים ואישורי הגעה בקישור אישי, ספקים ותקציב, וסידורי ישיבה.

מחלק ג' האפליקציה כוללת שרת Node.js + Express ובסיס נתונים MySQL, ולכן מריצים אותה מקומית.
הוראות ההתקנה וההפעלה: [`eventpilot/README.md`](eventpilot/README.md).

## מה יש במאגר

- `eventpilot/` – כל הקוד: צד לקוח (`public`), צד שרת (`server`) ובסיס נתונים (`database`). זו התיקייה שמגישים כ-ZIP, בלי `node_modules` ו-`.env`
- `WEB חלק א (2).pdf` – האפיון מחלק א'
- `WEB חלק ב.pdf` – המסמך הנלווה לחלק ב'
- `EventPilot-part-b.zip` – קובץ ההגשה: התיקייה `eventpilot` כ-ZIP, מהגרסה האחרונה
## הפעלה

ראו [`eventpilot/README.md`](eventpilot/README.md): התקנת Node.js ו-MySQL, `npm install`, `npm run db:init`, `npm start`.

## עבודה משותפת

- לפני שמתחילים לעבוד: `git pull`.
- אחרי שינוי: `git add`, `git commit` עם הסבר קצר, ואז `git push`.
- לא מחלצים קובצי ZIP ישנים לתוך התיקייה. הגרסה העדכנית היא תמיד זו שב-GitHub.
- קובץ ה-ZIP להגשה נבנה מהתיקייה `eventpilot` בגרסה העדכנית ב-GitHub.
