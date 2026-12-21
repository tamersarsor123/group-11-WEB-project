/*
  routes/events.js - האירועים של המשתמש המחובר

  GET    /api/events                  כל האירועים של המשתמש, עם סיכום לכל אירוע
  POST   /api/events                  יצירת אירוע חדש
  GET    /api/events/:eventId         פרטי אירוע אחד
  GET    /api/events/:eventId/summary תמונת מצב: מוזמנים, תקציב, שיבוץ ומשימות
  PUT    /api/events/:eventId         עדכון מיקום, תקציב ומספר משתתפים
  DELETE /api/events/:eventId         מחיקת אירוע (וכל מה ששייך לו, בעזרת ON DELETE CASCADE)

  כל ה-routes כאן דורשים התחברות (requireLogin ב-server.js),
  ו-loadEvent מוודא שהאירוע שייך למשתמש.
*/

const express = require("express");
const db = require("../db");
const { loadEvent, EVENT_COLUMNS } = require("../middleware/auth");
const { getEventSummary } = require("../services/summary");
const v = require("../validation");

const router = express.Router();

router.get("/", async function (req, res) {
  const events = await db.query(
    "SELECT " + EVENT_COLUMNS + " FROM events WHERE user_id = ? ORDER BY event_date",
    [req.session.userId]
  );
  // לכל אירוע מצרפים את הסיכום שלו, כדי להציג בכרטיס כמה אישרו ואם יש חריגה
  for (const event of events) {
    event.summary = await getEventSummary(event);
  }
  res.json({ ok: true, data: events });
});

router.post("/", async function (req, res) {
  const body = req.body;
  v.check([
    [v.isValidName(body.name, 100), "יש להזין שם אירוע (לפחות 2 תווים)."],
    [v.EVENT_TYPES.includes(body.type), "יש לבחור סוג אירוע מהרשימה."],
    [v.isTodayOrFuture(body.date), "יש לבחור תאריך אירוע שאינו בעבר."],
    [body.date <= v.latestEventDateString(), "אפשר לתכנן אירוע עד " + v.MAX_YEARS_AHEAD + " שנים קדימה."],
    [v.isTodayOrFuture(body.rsvpDeadline), "יש לבחור מועד אחרון לאישור שאינו בעבר."],
    [body.rsvpDeadline <= body.date, "המועד האחרון לאישור חייב להיות עד תאריך האירוע."],
    [v.isTextInRange(body.location, 2, 150), "יש להזין מיקום."],
    [v.isWholeNumberInRange(body.budget, 1, v.MAX_AMOUNT), "התקציב חייב להיות מספר שלם בין 1 ל-" + v.MAX_AMOUNT + "."],
    [v.isWholeNumberInRange(body.plannedGuests, 1, 5000), "מספר המשתתפים חייב להיות בין 1 ל-5000."]
  ]);

  const result = await db.query(
    `INSERT INTO events (user_id, name, type, event_date, rsvp_deadline, location, budget, planned_guests)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [req.session.userId, body.name.trim(), body.type, body.date, body.rsvpDeadline,
      body.location.trim(), body.budget, body.plannedGuests]
  );
  const event = await db.queryOne("SELECT " + EVENT_COLUMNS + " FROM events WHERE id = ?", [result.insertId]);
  res.status(201).json({ ok: true, data: event });
});

router.get("/:eventId", loadEvent, function (req, res) {
  res.json({ ok: true, data: req.event });
});

router.get("/:eventId/summary", loadEvent, async function (req, res) {
  res.json({ ok: true, data: await getEventSummary(req.event) });
});

router.put("/:eventId", loadEvent, async function (req, res) {
  const body = req.body;
  v.check([
    [v.isTextInRange(body.location, 2, 150), "יש להזין מיקום."],
    [v.isWholeNumberInRange(body.budget, 1, v.MAX_AMOUNT), "התקציב חייב להיות מספר שלם בין 1 ל-" + v.MAX_AMOUNT + "."],
    [v.isWholeNumberInRange(body.plannedGuests, 1, 5000), "מספר המשתתפים חייב להיות בין 1 ל-5000."]
  ]);

  await db.query(
    "UPDATE events SET location = ?, budget = ?, planned_guests = ? WHERE id = ?",
    [body.location.trim(), body.budget, body.plannedGuests, req.event.id]
  );
  const event = await db.queryOne("SELECT " + EVENT_COLUMNS + " FROM events WHERE id = ?", [req.event.id]);
  res.json({ ok: true, data: event });
});

router.delete("/:eventId", loadEvent, async function (req, res) {
  await db.query("DELETE FROM events WHERE id = ?", [req.event.id]);
  res.json({ ok: true, data: null });
});

module.exports = router;
