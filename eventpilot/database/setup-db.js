/*
  setup-db.js - בונה את בסיס הנתונים מאפס וטוען את נתוני ההדגמה
  הפעלה:  npm run setup-db

  מריץ את schema.sql ואחריו את seed.sql, עם פרטי ההתחברות מ-server/db.config.js.
  אפשר גם להריץ את שני הקבצים ידנית ב-MySQL Workbench, באותו סדר.
  זהירות: כל הנתונים הקיימים נמחקים, וחוזרים לנתוני ההדגמה.
*/
const fs = require("node:fs");
const path = require("node:path");
const mysql = require("mysql2");

const configPath = path.join(__dirname, "..", "server", "db.config.js");
if (!fs.existsSync(configPath)) {
  console.error("חסר הקובץ server/db.config.js. העתיקו את server/db.config.example.js לשם הזה וכתבו בו את סיסמת MySQL.");
  process.exit(1);
}
const dbConfig = require(configPath);

// בלי database: בסיס הנתונים עוד לא קיים. multipleStatements: כדי להריץ קובץ שלם בבת אחת.
const connection = mysql.createConnection({
  host: dbConfig.HOST,
  user: dbConfig.USER,
  password: dbConfig.PASSWORD,
  multipleStatements: true,
  // כמו ב-server/db.js: מאפשר להתחבר גם מיד אחרי הפעלה מחדש של MySQL
  allowPublicKeyRetrieval: true
}).promise();

async function runFile(fileName) {
  const text = fs.readFileSync(path.join(__dirname, fileName), "utf8");
  await connection.query(text);
  console.log("הורץ: " + fileName);
}

async function setup() {
  try {
    await runFile("schema.sql");
    await runFile("seed.sql");
    console.log("בסיס הנתונים eventpilot מוכן. משתמש הדגמה: demo@eventpilot.com / Demo1234");
  } catch (error) {
    console.error("בניית בסיס הנתונים נכשלה: " + error.message);
    process.exitCode = 1;
  }
  await connection.end();
}

setup();
