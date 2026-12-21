/*
  middleware/auth.js - בדיקות שרצות לפני ה-routes של המארגן

  requireLogin - רק משתמש מחובר יכול להמשיך. אחרת: 401.
  loadEvent    - טוען את האירוע מהכתובת ובודק שהוא שייך למשתמש המחובר.
                 אירוע שלא קיים, או של מארגן אחר: 404 (לא מגלים שהוא קיים).
*/

const db = require("../db");
const { HttpError, notFound } = require("../http-errors");
const { parseId } = require("../validation");

// העמודות של אירוע, בשמות שהלקוח מכיר (camelCase)
const EVENT_COLUMNS =
  "id, name, type, event_date AS date, rsvp_deadline AS rsvpDeadline, location, budget, " +
  "planned_guests AS plannedGuests";

function requireLogin(req, res, next) {
  if (!req.session.userId) {
    throw new HttpError(401, "יש להתחבר מחדש.");
  }
  next();
}

async function loadEvent(req, res, next) {
  const eventId = parseId(req.params.eventId);
  const event = eventId && await db.queryOne(
    "SELECT " + EVENT_COLUMNS + " FROM events WHERE id = ? AND user_id = ?",
    [eventId, req.session.userId]
  );
  if (!event) {
    throw notFound("האירוע לא נמצא.");
  }
  req.event = event;
  next();
}

module.exports = { requireLogin, loadEvent, EVENT_COLUMNS };
