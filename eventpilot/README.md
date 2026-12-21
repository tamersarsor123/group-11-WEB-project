# EventPilot – חלק ג' (צד שרת)

אפליקציית Web לניהול אירועים: מוזמנים ואישורי הגעה בקישור אישי, ספקים ותקציב, משימות וסידורי ישיבה.
צד לקוח (HTML, CSS, JavaScript) + צד שרת (Node.js + Express) + בסיס נתונים (MySQL).

## דרישות מוקדמות

- [Node.js](https://nodejs.org) גרסה 18 ומעלה
- [MySQL](https://dev.mysql.com/downloads/) גרסה 8 (או MySQL Workbench / XAMPP)

## התקנה והפעלה

1. **התקנת התלויות** (בתיקייה `eventpilot`):
   ```bash
   npm install
   ```
2. **הגדרת החיבור ל-MySQL:** מעתיקים את `.env.example` לקובץ חדש בשם `.env`, וממלאים את המשתמש והסיסמה של ה-MySQL שלכם.
   ```bash
   cp .env.example .env
   ```
3. **יצירת בסיס הנתונים, הטבלאות ונתוני ההדגמה:**
   ```bash
   npm run db:init
   ```
   אפשר גם להריץ ידנית ב-MySQL Workbench את `database/schema.sql` ואחריו את `database/seed.sql`.
4. **הפעלת השרת:**
   ```bash
   npm start
   ```
5. גולשים אל **http://localhost:3000** ונכנסים עם משתמש ההדגמה:
   `demo@eventpilot.com` / `Demo1234`

קישורים אישיים של אורחים מנתוני ההדגמה, לבדיקת אישור הגעה:
- http://localhost:3000/rsvp.html?token=noa1demo (טרם השיבה)
- http://localhost:3000/rsvp.html?token=alpha3demo (המועד האחרון לאישור עבר)

## בדיקות השרת

כשהשרת פועל, בחלון טרמינל נוסף:
```bash
npm test
```
הסקריפט `tests/api-tests.js` שולח בקשות ישירות לשרת (בלי הדפדפן) ומדפיס לכל בדיקה מה נשלח, מה צפוי ומה התקבל.

## מבנה הפרויקט

```
eventpilot/
├── package.json            התלויות והפקודות (npm start, npm run db:init, npm test)
├── .env.example            תבנית לפרטי החיבור (הקובץ .env עצמו לא מוגש)
├── database/
│   ├── schema.sql          יצירת בסיס הנתונים והטבלאות
│   ├── seed.sql            נתוני הדגמה
│   └── init-db.js          מריץ את שני הקבצים (npm run db:init)
├── server/                 צד השרת
│   ├── server.js           הקמת Express, חיבור ה-routes וטיפול בשגיאות
│   ├── db.js               החיבור ל-MySQL ושאילתות עם פרמטרים
│   ├── validation.js       בדיקות קלט בצד השרת
│   ├── http-errors.js      שגיאות עם קוד סטטוס (400, 404, 409...)
│   ├── middleware/auth.js  בדיקת התחברות ובעלות על האירוע
│   ├── services/           לוגיקה משותפת: אישור הגעה, תמונת מצב של אירוע
│   └── routes/             auth, events, invitations, vendors, tasks, tables, rsvp
├── public/                 צד הלקוח (מחלק ב')
│   ├── *.html              העמודים
│   ├── css/style.css
│   └── js/
│       ├── api.js          כל הקריאות לשרת (fetch). מחליף את storage.js של חלק ב'
│       ├── validation.js   בדיקות קלט בדפדפן
│       ├── common.js       פונקציות משותפות לעמודים
│       └── <עמוד>.js       הקוד של כל עמוד
└── tests/api-tests.js      בדיקות השרת
```

## ה-API

כל התשובות הן JSON: `{ ok: true, data }` בהצלחה, או `{ ok: false, error }` עם קוד סטטוס מתאים.

| שיטה | כתובת | תפקיד |
|---|---|---|
| POST | `/api/auth/register` | הרשמה |
| POST | `/api/auth/login` | התחברות |
| POST | `/api/auth/logout` | יציאה |
| GET | `/api/auth/me` | המשתמש המחובר |
| GET | `/api/events` | האירועים של המשתמש, עם סיכום |
| POST | `/api/events` | יצירת אירוע |
| GET | `/api/events/:eventId` | פרטי אירוע |
| GET | `/api/events/:eventId/summary` | תמונת מצב (מוזמנים, תקציב, שיבוץ, משימות) |
| PUT | `/api/events/:eventId` | עדכון פרטי אירוע |
| DELETE | `/api/events/:eventId` | מחיקת אירוע |
| GET / POST | `/api/events/:eventId/invitations` | רשימת הזמנות / הוספת הזמנה |
| PUT | `/api/events/:eventId/invitations/:id` | עריכת הזמנה |
| PUT | `/api/events/:eventId/invitations/:id/status` | עדכון סטטוס ידני |
| PUT | `/api/events/:eventId/invitations/:id/table` | שיבוץ / העברה / הסרה משולחן |
| DELETE | `/api/events/:eventId/invitations/:id` | מחיקת הזמנה |
| GET / POST | `/api/events/:eventId/vendors` | רשימת ספקים / הוספה |
| PUT / DELETE | `/api/events/:eventId/vendors/:id` | עריכה / מחיקה של ספק |
| GET / POST | `/api/events/:eventId/tasks` | רשימת משימות / הוספה |
| PUT / DELETE | `/api/events/:eventId/tasks/:id` | עריכה (כולל סימון כבוצעה) / מחיקה |
| GET / POST | `/api/events/:eventId/tables` | רשימת שולחנות / הוספה |
| DELETE | `/api/events/:eventId/tables/:id` | מחיקת שולחן |
| GET | `/api/rsvp/:token` | פרטי ההזמנה לאורח (בלי התחברות) |
| POST | `/api/rsvp/:token` | שליחת אישור ההגעה של האורח |

## עבודה משותפת

- לפני שמתחילים לעבוד: `git pull`.
- אחרי שינוי: `git add`, `git commit` עם הסבר קצר, ואז `git push`.
- לא מעלים את `.env` ואת `node_modules` (הם ב-`.gitignore`).
- קובץ ה-ZIP להגשה: התיקייה `eventpilot` **בלי** `node_modules` ובלי `.env`.
