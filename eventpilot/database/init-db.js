/*
  init-db.js - יוצר את בסיס הנתונים ומכניס נתוני הדגמה.
  הפעלה: npm run db:init

  מריץ את schema.sql ואחריו את seed.sql, עם פרטי ההתחברות מקובץ .env.
  שימו לב: בסיס הנתונים נבנה מחדש וכל הנתונים הקיימים בו נמחקים.
*/

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

async function runSqlFile(connection, fileName) {
  const sql = fs.readFileSync(path.join(__dirname, fileName), "utf8");
  await connection.query(sql);
  console.log("✓ " + fileName);
}

async function main() {
  // מתחברים בלי לבחור בסיס נתונים, כי schema.sql יוצר אותו
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    multipleStatements: true
  });
  try {
    await runSqlFile(connection, "schema.sql");
    await runSqlFile(connection, "seed.sql");
    console.log("בסיס הנתונים מוכן. משתמש הדגמה: demo@eventpilot.com / Demo1234");
  } finally {
    await connection.end();
  }
}

main().catch(function (error) {
  console.error("יצירת בסיס הנתונים נכשלה:", error.message);
  console.error("בדקו ש-MySQL פועל ושהפרטים בקובץ .env נכונים.");
  process.exit(1);
});
