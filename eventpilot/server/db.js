/*
  db.js - החיבור לבסיס הנתונים MySQL

  משתמשים ב-pool (מאגר חיבורים): השרת פותח כמה חיבורים מראש ומשתמש בהם שוב,
  במקום לפתוח חיבור חדש לכל בקשה.
  פרטי ההתחברות נלקחים מקובץ .env ולא כתובים בקוד.
*/

const mysql = require("mysql2/promise");

const host = process.env.DB_HOST || "localhost";

/*
  ב-MySQL 8 הסיסמה נבדקת בשיטה (caching_sha2_password) שדורשת מפתח מהשרת.
  כשבסיס הנתונים נמצא על אותו מחשב (localhost) אין רשת באמצע, ולכן בטוח לקבל את המפתח.
  לשרת מרוחק לא מאפשרים את זה - שם צריך חיבור מוצפן (TLS).
*/
function isLocalHost(name) {
  return name === "localhost" || name === "127.0.0.1" || name === "::1";
}

const pool = mysql.createPool({
  host: host,
  allowPublicKeyRetrieval: isLocalHost(host),
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "eventpilot",
  waitForConnections: true,
  connectionLimit: 10,
  // תאריכים יחזרו כטקסט "2026-12-31" ולא כאובייקט Date, כדי למנוע הזזה בגלל אזור זמן
  dateStrings: true,
  // תוצאות של SUM יחזרו כמספר ולא כטקסט
  decimalNumbers: true
});

/*
  הרצת שאילתה עם פרמטרים.
  כל ערך שמגיע מהמשתמש מועבר במערך params ומופיע בשאילתה כ-?.
  הספרייה מכניסה את הערכים בצורה בטוחה, וכך אי אפשר להזריק SQL דרך הקלט.
*/
async function query(sql, params) {
  const [rows] = await pool.execute(sql, params || []);
  return rows;
}

// מחזיר את השורה הראשונה של התוצאה, או null אם אין תוצאות
async function queryOne(sql, params) {
  const rows = await query(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

module.exports = { pool, query, queryOne, isLocalHost };
