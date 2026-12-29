/*
  invitations.js - הזמנות: רשימה וחיפוש, הוספה, עריכה, עדכון סטטוס, שיבוץ לשולחן ומחיקה
*/
const crypto = require("node:crypto");
const sql = require("../db.js");
const check = require("../validation.js");

const INVITATION_COLUMNS =
  "id, event_id AS eventId, contact_name AS contactName, phone, invited_count AS invitedCount, " +
  "confirmed_count AS confirmedCount, status, note, token, table_id AS tableId, needs_reseat AS needsReseat";

const STATUSES = ["pending", "attending", "declined"];
const MAX_INVITED = 20;

// קישור אישי לאורח: 16 תווים אקראיים, כך שאי אפשר לנחש קישור של אורח אחר
function createRsvpToken() {
  return crypto.randomBytes(8).toString("hex");
}

async function findInvitationById(invitationId) {
  const [rows] = await sql.query("SELECT " + INVITATION_COLUMNS + " FROM invitations WHERE id = ?", [invitationId]);
  return rows[0] || null;
}

// מחזיר את ההזמנה רק אם היא שייכת לאירוע של המשתמש המחובר
async function findOwnedInvitation(invitationId, userId) {
  if (!check.isValidId(invitationId)) {
    return null;
  }
  const [rows] = await sql.query(
    "SELECT " + INVITATION_COLUMNS + " FROM invitations " +
    "WHERE id = ? AND event_id IN (SELECT id FROM events WHERE user_id = ?)",
    [invitationId, userId]
  );
  return rows[0] || null;
}

// אותה בדיקה כמו בדפדפן: מספר המגיעים הוא מספר שלם בין 1 למספר המוזמנים בהזמנה
function isCountInRange(invitation, count) {
  return check.isWholeNumberInRange(count, 1, invitation.invitedCount);
}

/*
  saveAnswer - הפונקציה המרכזית של עיבוד אישור ההגעה.
  משותפת לשני המקרים: האורח עונה דרך הקישור (rsvp.js), או המארגן מעדכן ידנית (updateStatus).
  שומרת סטטוס, מספר מגיעים והערה, ובודקת אם השיבוץ לשולחן עדיין מתאים:
  - מי שלא מגיע: השיבוץ מתבטל והמקומות בשולחן מתפנים.
  - מי שמגיע עם יותר אנשים ואין להם מקום בשולחן: השיבוץ מתבטל, וההזמנה מסומנת needs_reseat
    כדי שהמארגן יראה התראה וישבץ אותה מחדש.
  מחזירה true אם השיבוץ בוטל.
*/
async function saveAnswer(invitation, status, count, note) {
  const confirmedCount = status === "attending" ? count : 0;
  let tableId = invitation.tableId;
  let needsReseat = status === "attending" && invitation.needsReseat ? 1 : 0;
  let seatingCancelled = false;

  if (tableId !== null && status !== "attending") {
    tableId = null;
    seatingCancelled = true;
  } else if (tableId !== null) {
    // כמה מקומות תפוסים בשולחן בלי ההזמנה הזאת, ומה הקיבולת שלו
    const [rows] = await sql.query(
      "SELECT capacity, " +
      "(SELECT COALESCE(SUM(confirmed_count), 0) FROM invitations WHERE table_id = ? AND id <> ?) AS takenByOthers " +
      "FROM seating_tables WHERE id = ?",
      [tableId, invitation.id, tableId]
    );
    const table = rows[0];
    if (!table || table.takenByOthers + confirmedCount > table.capacity) {
      tableId = null;
      needsReseat = 1;
      seatingCancelled = true;
    }
  }

  await sql.query(
    "UPDATE invitations SET status = ?, confirmed_count = ?, note = ?, table_id = ?, needs_reseat = ? WHERE id = ?",
    [status, confirmedCount, note, tableId, needsReseat, invitation.id]
  );
  return seatingCancelled;
}

// בדיקות משותפות להוספה ולעריכה. מחזיר הודעת שגיאה, או null אם הכול תקין.
function checkInvitationFields(body) {
  if (!check.isValidName(body.contactName, 60)) {
    return "יש להזין שם (2 עד 60 תווים, לא רק ספרות).";
  }
  if (!check.isValidPhone(body.phone)) {
    return "יש להזין טלפון תקין, למשל 050-1234567.";
  }
  if (!check.isWholeNumberInRange(body.invitedCount, 1, MAX_INVITED)) {
    return "מספר המוזמנים חייב להיות מספר שלם בין 1 ל-" + MAX_INVITED + ".";
  }
  return null;
}

// אין שתי הזמנות עם אותו שם ואותו טלפון באותו אירוע. exceptId - ההזמנה שעורכים עכשיו.
async function isDuplicate(eventId, contactName, phone, exceptId) {
  const [rows] = await sql.query(
    "SELECT id FROM invitations WHERE event_id = ? AND contact_name = ? AND phone = ? AND id <> ?",
    [eventId, contactName, phone, exceptId]
  );
  return rows.length > 0;
}

/*
  GET /api/events/:eventId/invitations?search=דנה&status=attending
  חיפוש לפי שם (LIKE) וסינון לפי סטטוס. שני הפרמטרים לא חובה.
*/
async function listInvitations(req, res) {
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const status = typeof req.query.status === "string" ? req.query.status : "all";
  if (status !== "all" && STATUSES.indexOf(status) === -1) {
    return res.status(400).json({ error: "סטטוס לא מוכר." });
  }

  let query = "SELECT " + INVITATION_COLUMNS + " FROM invitations WHERE event_id = ?";
  const params = [req.event.id];
  if (search !== "") {
    // % ו-_ הם תווים מיוחדים ב-LIKE. מוסיפים לפניהם \ כדי שיחפשו את התו עצמו.
    query += " AND contact_name LIKE ?";
    params.push("%" + search.replace(/[\\%_]/g, "\\$&") + "%");
  }
  if (status !== "all") {
    query += " AND status = ?";
    params.push(status);
  }
  query += " ORDER BY id";

  const [rows] = await sql.query(query, params);
  res.json(rows);
}

// POST /api/events/:eventId/invitations - הוספת הזמנה. כל הזמנה מקבלת קישור אישי חדש.
async function addInvitation(req, res) {
  const body = req.body || {};
  const error = checkInvitationFields(body);
  if (error) {
    return res.status(400).json({ error: error });
  }
  const contactName = body.contactName.trim();
  const phone = body.phone.trim();
  if (await isDuplicate(req.event.id, contactName, phone, 0)) {
    return res.status(400).json({ error: "כבר קיימת הזמנה עם אותו שם ואותו טלפון באירוע הזה." });
  }

  const [result] = await sql.query(
    "INSERT INTO invitations (event_id, contact_name, phone, invited_count, token) VALUES (?, ?, ?, ?, ?)",
    [req.event.id, contactName, phone, body.invitedCount, createRsvpToken()]
  );
  res.status(201).json(await findInvitationById(result.insertId));
}

// PUT /api/invitations/:id - עריכת שם, טלפון ומספר מוזמנים
async function updateInvitation(req, res) {
  const invitation = await findOwnedInvitation(req.params.id, req.userId);
  if (!invitation) {
    return res.status(404).json({ error: "ההזמנה לא נמצאה." });
  }
  const body = req.body || {};
  const error = checkInvitationFields(body);
  if (error) {
    return res.status(400).json({ error: error });
  }
  // אי אפשר להוריד את מספר המוזמנים מתחת למספר שכבר אישרו הגעה
  if (body.invitedCount < invitation.confirmedCount) {
    return res.status(400).json({
      error: "כבר אישרו הגעה " + invitation.confirmedCount + " משתתפים. כדי להקטין, עדכנו קודם את מספר המגיעים."
    });
  }
  const contactName = body.contactName.trim();
  const phone = body.phone.trim();
  if (await isDuplicate(invitation.eventId, contactName, phone, invitation.id)) {
    return res.status(400).json({ error: "כבר קיימת הזמנה עם אותו שם ואותו טלפון באירוע הזה." });
  }

  await sql.query(
    "UPDATE invitations SET contact_name = ?, phone = ?, invited_count = ? WHERE id = ?",
    [contactName, phone, body.invitedCount, invitation.id]
  );
  res.json(await findInvitationById(invitation.id));
}

/*
  PUT /api/invitations/:id/status - עדכון ידני של המארגן, למשל אורח שענה בטלפון.
  גוף הבקשה: { status, count }. אם count לא נשלח, מניחים שכל המוזמנים מגיעים.
*/
async function updateStatus(req, res) {
  const invitation = await findOwnedInvitation(req.params.id, req.userId);
  if (!invitation) {
    return res.status(404).json({ error: "ההזמנה לא נמצאה." });
  }
  const body = req.body || {};
  if (STATUSES.indexOf(body.status) === -1) {
    return res.status(400).json({ error: "סטטוס לא מוכר." });
  }
  const count = body.count === undefined ? invitation.invitedCount : body.count;
  if (body.status === "attending" && !isCountInRange(invitation, count)) {
    return res.status(400).json({ error: "מספר המגיעים חייב להיות מספר שלם בין 1 ל-" + invitation.invitedCount + "." });
  }

  const seatingCancelled = await saveAnswer(invitation, body.status, count, invitation.note);
  res.json({ invitation: await findInvitationById(invitation.id), seatingCancelled: seatingCancelled });
}

// DELETE /api/invitations/:id
async function deleteInvitation(req, res) {
  const invitation = await findOwnedInvitation(req.params.id, req.userId);
  if (!invitation) {
    return res.status(404).json({ error: "ההזמנה לא נמצאה." });
  }
  await sql.query("DELETE FROM invitations WHERE id = ?", [invitation.id]);
  res.json({ message: "ההזמנה נמחקה." });
}

/*
  PUT /api/invitations/:id/table - שיבוץ הזמנה לשולחן, או העברה לשולחן אחר.
  גוף הבקשה: { tableId }. כל ההזמנה משובצת כיחידה אחת.
  הבדיקות: השולחן באותו אירוע, ההזמנה אישרה הגעה, היא לא כבר בשולחן הזה, ויש מספיק מקומות פנויים.
*/
async function assignTable(req, res) {
  const invitation = await findOwnedInvitation(req.params.id, req.userId);
  if (!invitation) {
    return res.status(404).json({ error: "ההזמנה לא נמצאה." });
  }
  const body = req.body || {};
  if (!check.isWholeNumberInRange(body.tableId, 1, 999999999)) {
    return res.status(400).json({ error: "יש לבחור שולחן." });
  }
  const [tables] = await sql.query(
    "SELECT id, name, capacity FROM seating_tables WHERE id = ? AND event_id = ?",
    [body.tableId, invitation.eventId]
  );
  const table = tables[0];
  if (!table) {
    return res.status(404).json({ error: "השולחן לא נמצא באירוע הזה." });
  }
  if (invitation.status !== "attending") {
    return res.status(400).json({ error: "אפשר לשבץ רק הזמנות שאישרו הגעה." });
  }
  if (invitation.tableId === table.id) {
    return res.status(400).json({ error: invitation.contactName + " כבר משובצים ב" + table.name + "." });
  }

  const [seatRows] = await sql.query(
    "SELECT COALESCE(SUM(confirmed_count), 0) AS taken FROM invitations WHERE table_id = ?",
    [table.id]
  );
  const freeSeats = table.capacity - seatRows[0].taken;
  if (invitation.confirmedCount > freeSeats) {
    return res.status(400).json({
      error: "אין מספיק מקום ב" + table.name + ": נדרשים " + invitation.confirmedCount +
        " מקומות ונותרו " + freeSeats + ". בחרו שולחן אחר."
    });
  }

  await sql.query("UPDATE invitations SET table_id = ?, needs_reseat = FALSE WHERE id = ?", [table.id, invitation.id]);
  res.json({
    invitation: await findInvitationById(invitation.id),
    table: table,
    moved: invitation.tableId !== null
  });
}

// DELETE /api/invitations/:id/table - הסרת ההזמנה מהשולחן שלה
async function removeFromTable(req, res) {
  const invitation = await findOwnedInvitation(req.params.id, req.userId);
  if (!invitation) {
    return res.status(404).json({ error: "ההזמנה לא נמצאה." });
  }
  await sql.query("UPDATE invitations SET table_id = NULL, needs_reseat = FALSE WHERE id = ?", [invitation.id]);
  res.json(await findInvitationById(invitation.id));
}

module.exports = {
  isCountInRange, saveAnswer,
  listInvitations, addInvitation, updateInvitation, updateStatus, deleteInvitation,
  assignTable, removeFromTable
};
