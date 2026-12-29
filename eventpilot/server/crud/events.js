/*
  events.js - אירועים: רשימה, יצירה, עדכון, מחיקה ותמונת מצב (summary)
*/
const sql = require("../db.js");
const check = require("../validation.js");

// העמודות שנשלחות ללקוח. AS נותן לכל עמודה את השם שהקוד בדפדפן משתמש בו.
const EVENT_COLUMNS =
  "id, name, type, event_date AS date, rsvp_deadline AS rsvpDeadline, location, budget, planned_guests AS plannedGuests";

const EVENT_TYPES = ["חתונה", "בר/בת מצווה", "יום הולדת", "כנס", "אירוע חברה", "אחר"];

// מחזיר את האירוע רק אם הוא שייך למשתמש. אחרת null - גם אם האירוע קיים אצל משתמש אחר.
async function findOwnedEvent(eventId, userId) {
  if (!check.isValidId(String(eventId))) {
    return null;
  }
  const [rows] = await sql.query(
    "SELECT " + EVENT_COLUMNS + " FROM events WHERE id = ? AND user_id = ?",
    [eventId, userId]
  );
  return rows[0] || null;
}

/*
  middleware ל-routes של אירוע מסוים (למשל /api/events/:eventId/invitations).
  טוען את האירוע ובודק שהוא של המשתמש המחובר. אם לא - 404, וה-route עצמו לא רץ.
*/
async function loadEvent(req, res, next) {
  const event = await findOwnedEvent(req.params.eventId, req.userId);
  if (!event) {
    return res.status(404).json({ error: "האירוע לא נמצא." });
  }
  req.event = event;
  next();
}

/*
  תמונת המצב של אירוע: שלוש שאילתות סיכום (COUNT ו-SUM) על ההזמנות, הספקים והמשימות.
  החישוב נעשה בבסיס הנתונים, ולכן כל העמודים מקבלים בדיוק אותם מספרים.
*/
async function buildSummary(event) {
  const [guestRows] = await sql.query(
    "SELECT COUNT(*) AS invitationsCount, " +
    "COALESCE(SUM(CASE WHEN status = 'attending' THEN confirmed_count ELSE 0 END), 0) AS confirmedGuests, " +
    "COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pendingInvitations, " +
    "COALESCE(SUM(CASE WHEN status = 'declined' THEN 1 ELSE 0 END), 0) AS declinedInvitations, " +
    "COALESCE(SUM(CASE WHEN table_id IS NOT NULL THEN confirmed_count ELSE 0 END), 0) AS seatedGuests, " +
    "COALESCE(SUM(CASE WHEN status = 'attending' AND table_id IS NULL AND needs_reseat THEN 1 ELSE 0 END), 0) AS reseatNeeded " +
    "FROM invitations WHERE event_id = ?",
    [event.id]
  );

  // העלות של ספק היא הגבוה מבין שני הסכומים: העלות המתוכננת או הסכום ששולם (GREATEST),
  // כי אם שילמו יותר מהמתוכנן, התשלום הוא העלות בפועל
  const [vendorRows] = await sql.query(
    "SELECT COUNT(*) AS vendorsCount, " +
    "COALESCE(SUM(planned_cost), 0) AS plannedCost, " +
    "COALESCE(SUM(actual_cost), 0) AS actualCost, " +
    "COALESCE(SUM(GREATEST(planned_cost, actual_cost)), 0) AS totalCost, " +
    "COALESCE(SUM(CASE WHEN actual_cost >= planned_cost THEN 1 ELSE 0 END), 0) AS paidVendors " +
    "FROM vendors WHERE event_id = ?",
    [event.id]
  );

  const [taskRows] = await sql.query(
    "SELECT COUNT(*) AS openTasks FROM tasks WHERE event_id = ? AND done = FALSE",
    [event.id]
  );

  const summary = guestRows[0];
  const vendors = vendorRows[0];
  summary.vendorsCount = vendors.vendorsCount;
  summary.plannedCost = vendors.plannedCost;
  summary.actualCost = vendors.actualCost;
  summary.totalCost = vendors.totalCost;
  summary.paidVendors = vendors.paidVendors;
  summary.openTasks = taskRows[0].openTasks;

  summary.budget = event.budget;
  summary.plannedGuests = event.plannedGuests;
  summary.remaining = event.budget - summary.totalCost;
  summary.overBudget = summary.totalCost > event.budget;
  summary.overCapacity = summary.confirmedGuests > event.plannedGuests;
  return summary;
}

// GET /api/events - כל האירועים של המשתמש, כל אחד עם תמונת המצב שלו
async function listEvents(req, res) {
  const [events] = await sql.query(
    "SELECT " + EVENT_COLUMNS + " FROM events WHERE user_id = ? ORDER BY event_date",
    [req.userId]
  );
  for (const event of events) {
    event.summary = await buildSummary(event);
  }
  res.json(events);
}

// GET /api/events/:eventId - אירוע אחד (loadEvent כבר טען אותו ובדק בעלות)
function getEvent(req, res) {
  res.json(req.event);
}

// GET /api/events/:eventId/summary
async function getSummary(req, res) {
  res.json(await buildSummary(req.event));
}

// בדיקות משותפות ליצירה ולעדכון. מחזיר הודעת שגיאה, או null אם הכול תקין.
function checkEditableFields(body) {
  if (!check.isTextInRange(body.location, 2, 80)) {
    return "יש להזין מיקום (2 עד 80 תווים).";
  }
  if (!check.isWholeNumberInRange(body.budget, 1, check.MAX_AMOUNT)) {
    return "התקציב חייב להיות מספר שלם בין 1 ל-" + check.MAX_AMOUNT + ".";
  }
  if (!check.isWholeNumberInRange(body.plannedGuests, 1, 5000)) {
    return "מספר המשתתפים חייב להיות מספר שלם בין 1 ל-5000.";
  }
  return null;
}

// POST /api/events - יצירת אירוע חדש
async function createEvent(req, res) {
  const body = req.body || {};
  let error = null;
  if (!check.isValidName(body.name, 60)) {
    error = "יש להזין שם אירוע (2 עד 60 תווים).";
  } else if (EVENT_TYPES.indexOf(body.type) === -1) {
    error = "יש לבחור סוג אירוע מהרשימה.";
  } else if (!check.isTodayOrFuture(body.date)) {
    error = "יש לבחור תאריך אירוע שאינו בעבר.";
  } else if (body.date > check.latestEventDateString()) {
    error = "אפשר לתכנן אירוע עד " + check.MAX_YEARS_AHEAD + " שנים קדימה.";
  } else if (!check.isTodayOrFuture(body.rsvpDeadline)) {
    error = "יש לבחור מועד אחרון לאישור שאינו בעבר.";
  } else if (body.rsvpDeadline > body.date) {
    error = "המועד האחרון לאישור חייב להיות עד תאריך האירוע.";
  } else {
    error = checkEditableFields(body);
  }
  if (error) {
    return res.status(400).json({ error: error });
  }

  const [result] = await sql.query(
    "INSERT INTO events (user_id, name, type, event_date, rsvp_deadline, location, budget, planned_guests) " +
    "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [req.userId, body.name.trim(), body.type, body.date, body.rsvpDeadline,
      body.location.trim(), body.budget, body.plannedGuests]
  );
  const event = await findOwnedEvent(result.insertId, req.userId);
  res.status(201).json(event);
}

// PUT /api/events/:eventId - עדכון מיקום, תקציב ומספר משתתפים
async function updateEvent(req, res) {
  const body = req.body || {};
  const error = checkEditableFields(body);
  if (error) {
    return res.status(400).json({ error: error });
  }
  await sql.query(
    "UPDATE events SET location = ?, budget = ?, planned_guests = ? WHERE id = ?",
    [body.location.trim(), body.budget, body.plannedGuests, req.event.id]
  );
  res.json(await findOwnedEvent(req.event.id, req.userId));
}

// DELETE /api/events/:eventId - ההזמנות, הספקים, השולחנות והמשימות נמחקים איתו (ON DELETE CASCADE)
async function deleteEvent(req, res) {
  await sql.query("DELETE FROM events WHERE id = ?", [req.event.id]);
  res.json({ message: "האירוע נמחק." });
}

module.exports = {
  findOwnedEvent, loadEvent, buildSummary,
  listEvents, getEvent, getSummary, createEvent, updateEvent, deleteEvent
};
