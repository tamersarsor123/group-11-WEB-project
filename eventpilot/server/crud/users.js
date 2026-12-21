/*
  users.js - הרשמה, כניסה, יציאה ופרטי המשתמש המחובר
*/
const sql = require("../db.js");
const check = require("../validation.js");
const auth = require("../auth.js");

// POST /api/users - הרשמה של משתמש חדש
async function register(req, res) {
  const body = req.body || {};
  if (!check.isValidName(body.name, 60)) {
    return res.status(400).json({ error: "יש להזין שם מלא (2 עד 60 תווים)." });
  }
  if (!check.isValidEmail(body.email)) {
    return res.status(400).json({ error: "יש להזין כתובת אימייל תקינה." });
  }
  if (!check.isStrongPassword(body.password)) {
    return res.status(400).json({ error: "הסיסמה חייבת לכלול לפחות 8 תווים, אות וספרה." });
  }

  const email = body.email.trim().toLowerCase();
  const [existing] = await sql.query("SELECT id FROM users WHERE email = ?", [email]);
  if (existing.length > 0) {
    return res.status(400).json({ error: "כתובת האימייל כבר רשומה במערכת." });
  }

  const user = { name: body.name.trim(), email: email };
  const [result] = await sql.query(
    "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
    [user.name, user.email, auth.hashPassword(body.password)]
  );
  user.id = result.insertId;
  const token = await auth.startSession(user.id);
  res.status(201).json({ user: user, token: token });
}

// POST /api/login - כניסה עם אימייל וסיסמה
async function login(req, res) {
  const body = req.body || {};
  if (typeof body.email !== "string" || typeof body.password !== "string" ||
      body.email.trim() === "" || body.password === "") {
    return res.status(400).json({ error: "יש להזין אימייל וסיסמה." });
  }

  const [rows] = await sql.query(
    "SELECT id, name, email, password_hash FROM users WHERE email = ?",
    [body.email.trim().toLowerCase()]
  );
  // אותה הודעה גם כשהאימייל לא קיים וגם כשהסיסמה שגויה, כדי לא לגלות אילו כתובות רשומות
  if (rows.length === 0 || !auth.checkPassword(body.password, rows[0].password_hash)) {
    return res.status(401).json({ error: "האימייל או הסיסמה שגויים." });
  }

  const user = { id: rows[0].id, name: rows[0].name, email: rows[0].email };
  const token = await auth.startSession(user.id);
  res.json({ user: user, token: token });
}

// POST /api/logout - מחיקת ההתחברות הנוכחית מהטבלה sessions
async function logout(req, res) {
  await sql.query("DELETE FROM sessions WHERE token = ?", [auth.readToken(req)]);
  res.json({ message: "יצאת מהמערכת." });
}

// GET /api/me - פרטי המשתמש המחובר (requireLogin כבר מצא את req.userId)
async function getMe(req, res) {
  const [rows] = await sql.query("SELECT id, name, email FROM users WHERE id = ?", [req.userId]);
  if (rows.length === 0) {
    return res.status(401).json({ error: "המשתמש לא נמצא. יש להתחבר מחדש." });
  }
  res.json(rows[0]);
}

module.exports = { register, login, logout, getMe };
