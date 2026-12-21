/*
  routes/invitations.js - הזמנות (מוזמנים) של אירוע

  GET    /api/events/:eventId/invitations                 כל ההזמנות של האירוע
  POST   /api/events/:eventId/invitations                 הוספת הזמנה (נוצר קישור אישי)
  PUT    /api/events/:eventId/invitations/:id             עריכת שם, טלפון ומספר מוזמנים
  PUT    /api/events/:eventId/invitations/:id/status      עדכון ידני של סטטוס ומספר מגיעים
  PUT    /api/events/:eventId/invitations/:id/table       שיבוץ לשולחן / העברה / הסרה (tableId: null)
  DELETE /api/events/:eventId/invitations/:id             מחיקת הזמנה
*/

const express = require("express");
const crypto = require("crypto");
const db = require("../db");
const { badRequest, notFound, conflict } = require("../http-errors");
const { applyRsvp, countSeatsTaken } = require("../services/rsvp");
const v = require("../validation");

// mergeParams - כדי לקבל את eventId מהכתובת של ה-router הראשי
const router = express.Router({ mergeParams: true });

const INVITATION_COLUMNS =
  "id, contact_name AS contactName, phone, invited_count AS invitedCount, " +
  "confirmed_count AS confirmedCount, status, note, token, table_id AS tableId, " +
  "needs_reseat AS needsReseat";

// MySQL מחזיר BOOLEAN כ-0/1. הופכים ל-true/false.
function toInvitation(row) {
  row.needsReseat = Boolean(row.needsReseat);
  return row;
}

// מוצא הזמנה של האירוע הנוכחי. הזמנה שלא קיימת או שייכת לאירוע אחר - 404.
async function findInvitation(req) {
  const id = v.parseId(req.params.id);
  const row = id && await db.queryOne(
    "SELECT " + INVITATION_COLUMNS + " FROM invitations WHERE id = ? AND event_id = ?",
    [id, req.event.id]
  );
  if (!row) {
    throw notFound("ההזמנה לא נמצאה.");
  }
  return toInvitation(row);
}

// בדיקות משותפות להוספה ולעריכה של הזמנה
function checkInvitationDetails(body) {
  v.check([
    [v.isValidName(body.contactName, 100), "יש להזין שם (לפחות 2 תווים, לא רק ספרות)."],
    [v.isValidPhone(body.phone), "יש להזין טלפון תקין, למשל 050-1234567."],
    [v.isWholeNumberInRange(body.invitedCount, 1, 20), "מספר המוזמנים חייב להיות מספר שלם בין 1 ל-20."]
  ]);
}

// האם יש באירוע הזמנה אחרת עם אותו שם ואותו טלפון
async function isDuplicate(eventId, contactName, phone, excludeId) {
  const row = await db.queryOne(
    "SELECT id FROM invitations WHERE event_id = ? AND contact_name = ? AND phone = ? AND id <> ?",
    [eventId, contactName, phone, excludeId || 0]
  );
  return row !== null;
}

router.get("/", async function (req, res) {
  const rows = await db.query(
    "SELECT " + INVITATION_COLUMNS + " FROM invitations WHERE event_id = ? ORDER BY id",
    [req.event.id]
  );
  res.json({ ok: true, data: rows.map(toInvitation) });
});

router.post("/", async function (req, res) {
  checkInvitationDetails(req.body);
  const contactName = req.body.contactName.trim();
  const phone = req.body.phone.trim();
  if (await isDuplicate(req.event.id, contactName, phone)) {
    throw conflict("כבר קיימת הזמנה עם אותו שם ואותו טלפון באירוע הזה.");
  }

  // מזהה אקראי וארוך לקישור האישי, כדי שאי אפשר יהיה לנחש קישור של אורח אחר
  const token = crypto.randomBytes(12).toString("hex");
  const result = await db.query(
    "INSERT INTO invitations (event_id, contact_name, phone, invited_count, token) VALUES (?, ?, ?, ?, ?)",
    [req.event.id, contactName, phone, req.body.invitedCount, token]
  );
  req.params.id = result.insertId;
  res.status(201).json({ ok: true, data: await findInvitation(req) });
});

router.put("/:id", async function (req, res) {
  const invitation = await findInvitation(req);
  checkInvitationDetails(req.body);
  const contactName = req.body.contactName.trim();
  const phone = req.body.phone.trim();

  // אי אפשר להוריד את מספר המוזמנים מתחת למספר שכבר אישרו הגעה
  if (req.body.invitedCount < invitation.confirmedCount) {
    throw badRequest("כבר אישרו הגעה " + invitation.confirmedCount +
      " משתתפים. אי אפשר להגדיר פחות מוזמנים מזה.");
  }
  if (await isDuplicate(req.event.id, contactName, phone, invitation.id)) {
    throw conflict("כבר קיימת הזמנה עם אותו שם ואותו טלפון באירוע הזה.");
  }

  await db.query(
    "UPDATE invitations SET contact_name = ?, phone = ?, invited_count = ? WHERE id = ?",
    [contactName, phone, req.body.invitedCount, invitation.id]
  );
  res.json({ ok: true, data: await findInvitation(req) });
});

// עדכון ידני של המארגן, למשל אורח שענה בטלפון
router.put("/:id/status", async function (req, res) {
  const invitation = await findInvitation(req);
  const status = req.body.status;
  // אם לא נשלח מספר מגיעים - מניחים שכל המוזמנים בהזמנה מגיעים
  const count = req.body.confirmedCount === undefined ? invitation.invitedCount : req.body.confirmedCount;

  v.check([[v.INVITATION_STATUSES.includes(status), "סטטוס לא מוכר."]]);
  if (status === "attending") {
    v.check([[v.isWholeNumberInRange(count, 1, invitation.invitedCount),
      "מספר המגיעים חייב להיות בין 1 ל-" + invitation.invitedCount + "."]]);
  }

  const seatingCancelled = await applyRsvp(invitation, status, count);
  res.json({ ok: true, data: { invitation: await findInvitation(req), seatingCancelled: seatingCancelled } });
});

// שיבוץ הזמנה לשולחן. כל ההזמנה משובצת כיחידה אחת. tableId: null מסיר מהשולחן.
router.put("/:id/table", async function (req, res) {
  const invitation = await findInvitation(req);
  const tableId = req.body.tableId;

  if (tableId === null) {
    await db.query("UPDATE invitations SET table_id = NULL, needs_reseat = FALSE WHERE id = ?", [invitation.id]);
    res.json({ ok: true, data: { invitation: await findInvitation(req), table: null, moved: false } });
    return;
  }

  v.check([[v.isWholeNumberInRange(tableId, 1, Number.MAX_SAFE_INTEGER), "יש לבחור שולחן."]]);
  const table = await db.queryOne(
    "SELECT id, name, capacity FROM event_tables WHERE id = ? AND event_id = ?",
    [tableId, req.event.id]
  );
  if (!table) {
    throw notFound("השולחן לא נמצא באירוע הזה.");
  }
  if (invitation.status !== "attending") {
    throw badRequest("אפשר לשבץ רק הזמנות שאישרו הגעה.");
  }
  if (invitation.tableId === table.id) {
    throw conflict(invitation.contactName + " כבר משובצים ב" + table.name + ".");
  }
  const freeSeats = table.capacity - await countSeatsTaken(table.id, invitation.id);
  if (invitation.confirmedCount > freeSeats) {
    throw conflict("אין מספיק מקום ב" + table.name + ": נדרשים " + invitation.confirmedCount +
      " מקומות ונותרו " + freeSeats + ". בחרו שולחן אחר.");
  }

  await db.query("UPDATE invitations SET table_id = ?, needs_reseat = FALSE WHERE id = ?", [table.id, invitation.id]);
  res.json({
    ok: true,
    data: { invitation: await findInvitation(req), table: table, moved: invitation.tableId !== null }
  });
});

router.delete("/:id", async function (req, res) {
  const invitation = await findInvitation(req);
  await db.query("DELETE FROM invitations WHERE id = ?", [invitation.id]);
  res.json({ ok: true, data: null });
});

module.exports = router;
