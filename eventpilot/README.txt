EventPilot - חלק ג' (צד לקוח, צד שרת ובסיס נתונים)
קבוצה 11

מה צריך במחשב
- Node.js גרסה 22 ומעלה
- MySQL Server גרסה 8 (למשל דרך MySQL Installer), עם סיסמה למשתמש root

התקנה (פעם אחת)
1. פותחים טרמינל בתיקייה eventpilot (התיקייה שבה נמצא הקובץ package.json).
2. מתקינים את התלויות (express ו-mysql2):
       npm install
3. מעתיקים את הקובץ server/db.config.example.js לקובץ חדש בשם server/db.config.js,
   וכותבים בו את הסיסמה של root ב-MySQL במחשב שלכם.
   (הקובץ db.config.js לא נמצא ב-ZIP וב-GitHub, כדי שסיסמאות לא יופיעו בקוד.)
4. בונים את בסיס הנתונים eventpilot וטוענים את נתוני ההדגמה:
       npm run setup-db
   אפשרות אחרת: להריץ ב-MySQL Workbench את database/schema.sql ואחריו את database/seed.sql.

הפעלה
       npm start
   ואז גולשים אל:  http://localhost:3000
   משתמש הדגמה:  demo@eventpilot.com   סיסמה:  Demo1234
   (בזמן פיתוח אפשר  npm run dev  - השרת עולה מחדש לבד אחרי כל שינוי בקוד.)

בדיקת אישור הגעה כאורח
   בעמוד "מוזמנים" לוחצים "פתיחה" ליד הזמנה. עמוד האורח נפתח בלשונית חדשה.
   קישור לדוגמה:  http://localhost:3000/rsvp.html?token=roi2demo

איפוס לנתוני ההדגמה
       npm run setup-db
   (זהירות: מוחק את כל הנתונים ובונה את בסיס הנתונים מחדש.)

מבנה התיקייה
package.json              התלויות והפקודות start, dev, setup-db
server/                   צד השרת
  app.js                  שרת Express: קבצים סטטיים, כל ה-Routes, טיפול בשגיאות
  db.js                   החיבור ל-MySQL (mysql2)
  db.config.example.js    תבנית לפרטי ההתחברות (מעתיקים ל-db.config.js)
  auth.js                 גיבוב סיסמאות (hash) ובדיקת התחברות (middleware בשם requireLogin)
  validation.js           בדיקות קלט בצד השרת
  crud/                   הפונקציות של כל Route, קובץ לכל נושא:
                          users, events, invitations, rsvp, vendors, tasks, tables
database/                 בסיס הנתונים
  schema.sql              יצירת בסיס הנתונים והטבלאות
  seed.sql                נתוני הדגמה
  setup-db.js             מריץ את שני הקבצים (npm run setup-db)
public/                   צד הלקוח (מחלק ב'), השרת מגיש אותו
  *.html                  שבעת העמודים
  css/style.css           העיצוב
  js/api.js               כל הקריאות לשרת עם fetch (במקום storage.js מחלק ב')
  js/validation.js        בדיקות קלט בדפדפן
  js/common.js            תפריט, אייקונים והודעות
  js/<עמוד>.js            הקוד של כל עמוד

תקלות נפוצות
- "אין חיבור ל-MySQL": בודקים ש-MySQL פועל (Services > MySQL), שהסיסמה ב-server/db.config.js נכונה,
  ושהרצתם npm run setup-db.
- "חסר הקובץ server/db.config.js": לא בוצע שלב 3 בהתקנה.
- הפורט 3000 תפוס: סוגרים שרת אחר שרץ, או משנים את port בקובץ server/app.js.
