/*
  routes/rsvp.js - אישור הגעה של אורח דרך הקישור האישי (בלי התחברות)

  GET  /api/rsvp/:token   פרטי ההזמנה והאירוע, להצגה בטופס
  POST /api/rsvp/:token   שליחת התשובה של האורח

  זה התהליך המרכזי של האפליקציה: הנתונים מגיעים מאורח מחוץ למערכת,
  השרת בודק אותם, שומר בבסיס הנתונים, והמארגן רואה את העדכון בעמודים שלו.
*/

const express = require("express");
const db = require("../db");
const { HttpError, notFound } = require("../http-errors");
const { applyRsvp } = require("../services/rsvp");
const v = require("../validation");

const router = express.Router();

/*
  מוצא את ההזמנה לפי ה-token, יחד עם פרטי האירוע (JOIN).
  מחזירים לאורח רק את מה שהוא צריך - בלי טלפון ובלי מזהים פנימיים של המארגן.
*/
async function findByToken(token) {
  const row = v.isText(token) && token.length <= 32 && await db.queryOne(
    `SELECT i.id, i.contact_name AS contactName, i.invited_count AS invitedCount,
            i.confirmed_count AS confirmedCount, i.status, i.note, i.table_id AS tableId,
            e.name AS eventName, e.event_date AS eventDate, e.location AS eventLocation,
            e.rsvp_deadline AS rsvpDeadline
     FROM invitations i
     JOIN events e ON e.id = i.event_id
     WHERE i.token = ?`,
    [token]
  );
  if (!row) {
    throw notFound("הקישור אינו תקף. בקשו מהמארגן קישור חדש.");
  }
  return row;
}

function toGuestView(row) {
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

router.get("/:token", async function (req, res) {
  const row = await findByToken(req.params.token);
  res.json({ ok: true, data: toGuestView(row) });
});

router.post("/:token", async function (req, res) {
  const row = await findByToken(req.params.token);
  const status = req.body.status;
  const count = status === "attending" ? req.body.count : 0;
  // הערה היא לא חובה. אם נשלחה - חייבת להיות טקסט.
  const note = req.body.note === undefined ? "" : (v.isText(req.body.note) ? req.body.note.trim() : null);

  // אחרי המועד האחרון האורח כבר לא יכול לענות. 403 - הבקשה תקינה, אבל אסורה כרגע.
  if (row.rsvpDeadline < v.todayString()) {
    throw new HttpError(403, "המועד האחרון לאישור הגעה עבר. פנו ישירות למארגן האירוע.");
  }
  v.check([
    [status === "attending" || status === "declined", "יש לבחור אם מגיעים או לא."],
    [status !== "attending" || v.isWholeNumberInRange(count, 1, row.invitedCount),
      "מספר המגיעים חייב להיות בין 1 ל-" + row.invitedCount + "."],
    [note !== null && note.length <= v.NOTE_MAX_LENGTH, "ההערה ארוכה מדי (עד " + v.NOTE_MAX_LENGTH + " תווים)."]
  ]);

  const seatingCancelled = await applyRsvp(row, status, count, note);
  const updated = await findByToken(req.params.token);
  const result = toGuestView(updated);
  result.seatingCancelled = seatingCancelled;
  res.json({ ok: true, data: result });
});

module.exports = router;
