/*
  db.js - החיבור לבסיס הנתונים MySQL (כמו בהרצאה: mysql2 + db.config.js)

  שני שינויים קטנים לעומת הדוגמה מההרצאה:
  1. createPool במקום createConnection: מאגר של כמה חיבורים. אם חיבור נסגר
     (למשל אחרי הרבה זמן בלי שימוש), המאגר פותח חיבור חדש לבד והשרת לא נופל.
  2. pool.promise(): אותן שאילתות, אבל במקום callback כותבים
     const [rows] = await sql.query("SELECT ...", [ערכים]);
     כך כל route נקרא מלמעלה למטה, גם כשיש בו כמה שאילתות ברצף.
*/
const fs = require("node:fs");
const path = require("node:path");
const mysql = require("mysql2");

// בלי קובץ ההגדרות אי אפשר להתחבר. מסבירים מה לעשות במקום להציג שגיאה לא ברורה.
if (!fs.existsSync(path.join(__dirname, "db.config.js"))) {
  console.error("חסר הקובץ server/db.config.js. העתיקו את server/db.config.example.js לשם הזה וכתבו בו את סיסמת MySQL.");
  process.exit(1);
}
const dbConfig = require("./db.config.js");

const pool = mysql.createPool({
  host: dbConfig.HOST,
  user: dbConfig.USER,
  password: dbConfig.PASSWORD,
  database: dbConfig.DB,
  // עמודות DATE חוזרות כטקסט "2026-12-31" ולא כאובייקט Date, כדי שאזור הזמן לא יזיז את התאריך ביום
  dateStrings: true,
  // תוצאות של SUM() חוזרות כמספרים ולא כטקסט
  decimalNumbers: true,
  // MySQL 8 בודק סיסמאות בשיטה caching_sha2_password. אחרי הפעלה מחדש של MySQL (למשל אחרי
  // הפעלה מחדש של המחשב) החיבור הראשון צריך את המפתח הציבורי של השרת, ובלי האפשרות הזאת הוא נכשל.
  // השרת שלנו הוא localhost, כך שהמפתח לא עובר ברשת חיצונית.
  allowPublicKeyRetrieval: true
});

const sql = pool.promise();

module.exports = sql;
