/*
  auth.js - גיבוב סיסמאות (hash) וזיהוי המשתמש המחובר

  הסיסמה לא נשמרת כמו שהיא. שומרים salt (מחרוזת אקראית) ו-hash:
  תוצאה של חישוב חד-כיווני (scrypt) על הסיסמה וה-salt. אי אפשר לשחזר ממנו את הסיסמה,
  אבל אפשר לבדוק סיסמה שהוקלדה: מחשבים שוב עם אותו salt ומשווים.
  המודול crypto מגיע עם Node.js, כמו http ו-path, ולא צריך להתקין אותו.
*/
const crypto = require("node:crypto");
const sql = require("./db.js");

// כמה ימים כניסה נשארת בתוקף לפני שצריך להתחבר שוב
const SESSION_DAYS = 7;

// מחזיר "salt:hash" לשמירה בעמודה password_hash
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return salt + ":" + hash;
}

// בודק סיסמה שהמשתמש הקליד מול הערך השמור
function checkPassword(password, storedValue) {
  const parts = storedValue.split(":");
  const salt = parts[0];
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return hash === parts[1];
}

// מחרוזת אקראית באורך 48 תווים, לזיהוי ההתחברות
function createSessionToken() {
  return crypto.randomBytes(24).toString("hex");
}

// יוצר התחברות חדשה למשתמש ומחזיר את ה-token שלה
async function startSession(userId) {
  const token = createSessionToken();
  await sql.query("INSERT INTO sessions (token, user_id) VALUES (?, ?)", [token, userId]);
  return token;
}

// הדפדפן שולח את ה-token בכותרת:  Authorization: Bearer <token>
function readToken(req) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) {
    return "";
  }
  return header.slice("Bearer ".length);
}

/*
  middleware שרץ לפני כל route של מארגן.
  אם ה-token קיים בטבלה sessions ועדיין בתוקף, שומר את מזהה המשתמש ב-req.userId וממשיך (next).
  אחרת עוצר ומחזיר 401, והדפדפן מעביר את המשתמש לעמוד הכניסה.
*/
async function requireLogin(req, res, next) {
  const token = readToken(req);
  if (!token) {
    return res.status(401).json({ error: "יש להתחבר כדי להמשיך." });
  }
  const [rows] = await sql.query(
    "SELECT user_id AS userId FROM sessions WHERE token = ? AND created_at > NOW() - INTERVAL ? DAY",
    [token, SESSION_DAYS]
  );
  if (rows.length === 0) {
    return res.status(401).json({ error: "תוקף הכניסה פג. יש להתחבר מחדש." });
  }
  req.userId = rows[0].userId;
  next();
}

module.exports = { hashPassword, checkPassword, startSession, readToken, requireLogin };
