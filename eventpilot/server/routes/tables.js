/*
  routes/tables.js - שולחנות לסידורי ישיבה

  GET    /api/events/:eventId/tables       כל השולחנות, עם מספר המקומות התפוסים בכל אחד
  POST   /api/events/:eventId/tables       הוספת שולחן
  DELETE /api/events/:eventId/tables/:id   מחיקת שולחן (ההזמנות שבו חוזרות ל"טרם שובץ")

  השיבוץ עצמו נמצא ב-routes/invitations.js (PUT .../invitations/:id/table).
*/

const express = require("express");
const db = require("../db");
const { notFound, conflict } = require("../http-errors");
const v = require("../validation");

const router = express.Router({ mergeParams: true });

router.get("/", async function (req, res) {
  // LEFT JOIN - כדי שגם שולחן ריק יופיע, עם 0 מקומות תפוסים
  const tables = await db.query(
    `SELECT t.id, t.name, t.capacity, COALESCE(SUM(i.confirmed_count), 0) AS taken
     FROM event_tables t
     LEFT JOIN invitations i ON i.table_id = t.id
     WHERE t.event_id = ?
     GROUP BY t.id, t.name, t.capacity
     ORDER BY t.id`,
    [req.event.id]
  );
  tables.forEach(function (table) { table.taken = Number(table.taken); });
  res.json({ ok: true, data: tables });
});

router.post("/", async function (req, res) {
  v.check([
    [v.isTextInRange(req.body.name, 2, 50), "יש להזין שם שולחן."],
    [v.isWholeNumberInRange(req.body.capacity, 1, 30), "מספר המקומות חייב להיות מספר שלם בין 1 ל-30."]
  ]);
  const name = req.body.name.trim();
  const existing = await db.queryOne(
    "SELECT id FROM event_tables WHERE event_id = ? AND name = ?",
    [req.event.id, name]
  );
  if (existing) {
    throw conflict("כבר קיים שולחן בשם הזה.");
  }

  const result = await db.query(
    "INSERT INTO event_tables (event_id, name, capacity) VALUES (?, ?, ?)",
    [req.event.id, name, req.body.capacity]
  );
  res.status(201).json({
    ok: true,
    data: { id: result.insertId, name: name, capacity: req.body.capacity, taken: 0 }
  });
});

router.delete("/:id", async function (req, res) {
  const id = v.parseId(req.params.id);
  // ה-FOREIGN KEY מוגדר ON DELETE SET NULL, ולכן ההזמנות שבשולחן מתנתקות ממנו אוטומטית
  const result = id && await db.query(
    "DELETE FROM event_tables WHERE id = ? AND event_id = ?",
    [id, req.event.id]
  );
  if (!result || result.affectedRows === 0) {
    throw notFound("השולחן לא נמצא.");
  }
  res.json({ ok: true, data: null });
});

module.exports = router;
