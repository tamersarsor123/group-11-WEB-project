/*
  routes/auth.js - הרשמה, התחברות ויציאה

  POST /api/auth/register  הרשמת משתמש חדש
  POST /api/auth/login     התחברות
  POST /api/auth/logout    יציאה
  GET  /api/auth/me        מי המשתמש המחובר (401 אם אף אחד)

  ההתחברות נשמרת ב-session: השרת זוכר את מזהה המשתמש, והדפדפן מקבל עוגייה (cookie) מזהה.
*/

const express = require("express");
const crypto = require("crypto");
const db = require("../db");
const { HttpError, conflict } = require("../http-errors");
const { check, isValidName, isValidEmail, isStrongPassword, isText } = require("../validation");

const router = express.Router();

/*
  הצפנת סיסמה: PBKDF2 עם salt אקראי לכל משתמש. שומרים "salt:hash" ולא את הסיסמה עצמה.
  גם מי שרואה את בסיס הנתונים לא יכול לדעת מה הסיסמאות.
*/
const HASH_ITERATIONS = 100000;

function hashPassword(password, salt) {
  return crypto.pbkdf2Sync(password, salt, HASH_ITERATIONS, 32, "sha256").toString("hex");
}

function createPasswordHash(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  return salt + ":" + hashPassword(password, salt);
}

function isCorrectPassword(password, storedHash) {
  const [salt, hash] = storedHash.split(":");
  const attempt = hashPassword(password, salt);
  // השוואה בזמן קבוע, כדי שלא אפשר יהיה לנחש לפי משך התשובה
  return crypto.timingSafeEqual(Buffer.from(attempt, "hex"), Buffer.from(hash, "hex"));
}

// מה שמחזירים ללקוח על המשתמש - בלי ה-hash של הסיסמה
function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email };
}

router.post("/register", async function (req, res) {
  const { name, email, password } = req.body;
  check([
    [isValidName(name, 100), "יש להזין שם מלא (לפחות 2 תווים)."],
    [isValidEmail(email), "יש להזין כתובת אימייל תקינה."],
    [isStrongPassword(password), "הסיסמה חייבת לכלול לפחות 8 תווים, אות וספרה."]
  ]);

  const cleanEmail = email.trim().toLowerCase();
  const existing = await db.queryOne("SELECT id FROM users WHERE email = ?", [cleanEmail]);
  if (existing) {
    throw conflict("כתובת האימייל כבר רשומה במערכת.");
  }

  const result = await db.query(
    "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
    [name.trim(), cleanEmail, createPasswordHash(password)]
  );
  const user = { id: result.insertId, name: name.trim(), email: cleanEmail };
  req.session.userId = user.id;
  res.status(201).json({ ok: true, data: user });
});

router.post("/login", async function (req, res) {
  const { email, password } = req.body;
  check([
    [isValidEmail(email), "יש להזין כתובת אימייל תקינה."],
    [isText(password) && password.length > 0, "יש להזין סיסמה."]
  ]);

  const user = await db.queryOne(
    "SELECT id, name, email, password_hash FROM users WHERE email = ?",
    [email.trim().toLowerCase()]
  );
  // אותה הודעה לאימייל שלא קיים ולסיסמה שגויה - לא מגלים אילו אימיילים רשומים
  if (!user || !isCorrectPassword(password, user.password_hash)) {
    throw new HttpError(401, "האימייל או הסיסמה שגויים.");
  }
  req.session.userId = user.id;
  res.json({ ok: true, data: publicUser(user) });
});

router.post("/logout", function (req, res) {
  req.session.destroy(function () {
    res.json({ ok: true, data: null });
  });
});

router.get("/me", async function (req, res) {
  const user = req.session.userId &&
    await db.queryOne("SELECT id, name, email FROM users WHERE id = ?", [req.session.userId]);
  if (!user) {
    throw new HttpError(401, "יש להתחבר.");
  }
  res.json({ ok: true, data: publicUser(user) });
});

module.exports = router;
