/*
  rsvp.js - אישור הגעה של אורח דרך הקישור האישי (השירות המרכזי של האפליקציה)

  האורח לא נרשם ולא מתחבר. ה-token שבקישור הוא מה שמזהה את ההזמנה שלו,
  ולכן האורח יכול לקרוא ולשנות רק את ההזמנה הזאת, ורואה רק את הפרטים שנחוצים לו.
*/
const sql = require("../db.js");
const check = require("../validation.js");
const invitations = require("./invitations.js");

/*
  מחפש הזמנה לפי ה-token, יחד עם פרטי האירוע שלה (JOIN בין שתי הטבלאות).
  מחזיר null אם הקישור לא קיים.
*/
async function findByToken(token) {
  if (!/^[a-z0-9]{1,32}$/.test(token)) {
    return null;
  }
  const [rows] = await sql.query(
    "SELECT i.id, i.contact_name AS contactName, i.invited_count AS invitedCount, " +
    "i.confirmed_count AS confirmedCount, i.status, i.note, i.table_id AS tableId, i.needs_reseat AS needsReseat, " +
    "e.name AS eventName, e.event_date AS eventDate, e.location AS eventLocation, e.rsvp_deadline AS rsvpDeadline " +
    "FROM invitations i JOIN events e ON e.id = i.event_id " +
    "WHERE i.token = ?",
    [token]
  );
  return rows[0] || null;
}

// מה שהאורח מקבל בחזרה: רק ההזמנה שלו ופרטי האירוע, בלי מזהים פנימיים ובלי נתונים של אחרים
function guestView(row) {
  return {
    invitation: {
      contactName: row.contactName,
      invitedCount: row.invitedCount,
      confirmedCount: row.confirmedCount,
      status: row.status,
      note: row.note
    },
    event: {
      name: row.eventName,
      date: row.eventDate,
      location: row.eventLocation,
      rsvpDeadline: row.rsvpDeadline
    }
  };
}

// GET /api/rsvp/:token - פרטי ההזמנה, להצגת הטופס לאורח
async function getInvitation(req, res) {
  const row = await findByToken(req.params.token);
  if (!row) {
    return res.status(404).json({ error: "הקישור אינו תקף. בקשו מהמארגן קישור חדש." });
  }
  res.json(guestView(row));
}

/*
  PUT /api/rsvp/:token - שמירת התשובה של האורח.
  גוף הבקשה: { status: "attending" או "declined", count: מספר המגיעים, note: הערה }
  השרת בודק הכול שוב, גם אם הדפדפן כבר בדק: הקישור, המועד האחרון, התשובה, הכמות וההערה.
*/
async function submitAnswer(req, res) {
  const row = await findByToken(req.params.token);
  if (!row) {
    return res.status(404).json({ error: "הקישור אינו תקף. בקשו מהמארגן קישור חדש." });
  }
  if (row.rsvpDeadline < check.todayString()) {
    return res.status(400).json({ error: "המועד האחרון לאישור הגעה עבר. פנו ישירות למארגן האירוע." });
  }

  const body = req.body || {};
  if (body.status !== "attending" && body.status !== "declined") {
    return res.status(400).json({ error: "יש לבחור אם מגיעים או לא." });
  }
  if (body.status === "attending" && !invitations.isCountInRange(row, body.count)) {
    return res.status(400).json({ error: "מספר המגיעים חייב להיות מספר שלם בין 1 ל-" + row.invitedCount + "." });
  }
  const note = body.note === undefined ? "" : body.note;
  if (typeof note !== "string" || note.trim().length > check.NOTE_MAX_LENGTH) {
    return res.status(400).json({ error: "ההערה ארוכה מדי (עד " + check.NOTE_MAX_LENGTH + " תווים)." });
  }

  await invitations.saveAnswer(row, body.status, body.count, note.trim());
  res.json(guestView(await findByToken(req.params.token)));
}

module.exports = { getInvitation, submitAnswer };
