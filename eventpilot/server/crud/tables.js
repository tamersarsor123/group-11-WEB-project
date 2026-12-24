/*
  tables.js - שולחנות לסידורי ישיבה: רשימה עם מקומות תפוסים, הוספה ומחיקה
  (השיבוץ עצמו נמצא ב-invitations.js, כי הוא משנה את ההזמנה)
*/
const sql = require("../db.js");
const check = require("../validation.js");

// taken - כמה מקומות תפוסים בשולחן: סכום המגיעים בכל ההזמנות ששובצו אליו (תת-שאילתה)
const TABLE_COLUMNS =
  "id, event_id AS eventId, name, capacity, " +
  "(SELECT COALESCE(SUM(confirmed_count), 0) FROM invitations WHERE table_id = seating_tables.id) AS taken";

// GET /api/events/:eventId/tables
async function listTables(req, res) {
  const [rows] = await sql.query(
    "SELECT " + TABLE_COLUMNS + " FROM seating_tables WHERE event_id = ? ORDER BY id",
    [req.event.id]
  );
  res.json(rows);
}

// POST /api/events/:eventId/tables - גוף הבקשה: { name, capacity }
async function addTable(req, res) {
  const body = req.body || {};
  if (!check.isTextInRange(body.name, 2, 30)) {
    return res.status(400).json({ error: "יש להזין שם שולחן (2 עד 30 תווים)." });
  }
  if (!check.isWholeNumberInRange(body.capacity, 1, 30)) {
    return res.status(400).json({ error: "מספר המקומות חייב להיות מספר שלם בין 1 ל-30." });
  }
  const name = body.name.trim();
  const [existing] = await sql.query(
    "SELECT id FROM seating_tables WHERE event_id = ? AND name = ?",
    [req.event.id, name]
  );
  if (existing.length > 0) {
    return res.status(400).json({ error: "כבר קיים שולחן בשם הזה." });
  }

  const [result] = await sql.query(
    "INSERT INTO seating_tables (event_id, name, capacity) VALUES (?, ?, ?)",
    [req.event.id, name, body.capacity]
  );
  const [rows] = await sql.query("SELECT " + TABLE_COLUMNS + " FROM seating_tables WHERE id = ?", [result.insertId]);
  res.status(201).json(rows[0]);
}

// DELETE /api/tables/:id - ההזמנות שישבו בו חוזרות ל"טרם שובץ" (ON DELETE SET NULL בטבלה invitations)
async function deleteTable(req, res) {
  if (!check.isValidId(req.params.id)) {
    return res.status(404).json({ error: "השולחן לא נמצא." });
  }
  const [result] = await sql.query(
    "DELETE FROM seating_tables WHERE id = ? AND event_id IN (SELECT id FROM events WHERE user_id = ?)",
    [req.params.id, req.userId]
  );
  // affectedRows = כמה שורות נמחקו. 0 אומר שהשולחן לא קיים או שאינו של המשתמש.
  if (result.affectedRows === 0) {
    return res.status(404).json({ error: "השולחן לא נמצא." });
  }
  res.json({ message: "השולחן נמחק." });
}

module.exports = { listTables, addTable, deleteTable };
