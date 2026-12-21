/*
  vendors.js - ספקים: רשימה, הוספה, עריכה (כולל עדכון תשלום) ומחיקה
*/
const sql = require("../db.js");
const check = require("../validation.js");

/*
  סטטוס התשלום לא נשמר בטבלה. SQL מחשב אותו בכל שליפה (CASE), לפי הסכום ששולם מול העלות,
  ולכן הוא תמיד מתאים לסכומים: לא שולם, שולם חלקית, שולם, או שולם ביתר.
*/
const VENDOR_COLUMNS =
  "id, event_id AS eventId, name, service, planned_cost AS plannedCost, actual_cost AS actualCost, " +
  "CASE WHEN actual_cost = 0 THEN 'unpaid' " +
  "WHEN actual_cost > planned_cost THEN 'overpaid' " +
  "WHEN actual_cost = planned_cost THEN 'paid' " +
  "ELSE 'partial' END AS paymentStatus";

async function findVendorById(vendorId) {
  const [rows] = await sql.query("SELECT " + VENDOR_COLUMNS + " FROM vendors WHERE id = ?", [vendorId]);
  return rows[0] || null;
}

async function findOwnedVendor(vendorId, userId) {
  if (!check.isValidId(vendorId)) {
    return null;
  }
  const [rows] = await sql.query(
    "SELECT " + VENDOR_COLUMNS + " FROM vendors WHERE id = ? AND event_id IN (SELECT id FROM events WHERE user_id = ?)",
    [vendorId, userId]
  );
  return rows[0] || null;
}

// בדיקות משותפות להוספה ולעריכה. מחזיר הודעת שגיאה, או null אם הכול תקין.
function checkVendorFields(body) {
  if (!check.isValidName(body.name, 60)) {
    return "יש להזין שם ספק (2 עד 60 תווים).";
  }
  if (!check.isTextInRange(body.service, 2, 40)) {
    return "יש להזין סוג שירות (2 עד 40 תווים).";
  }
  if (!check.isWholeNumberInRange(body.plannedCost, 1, check.MAX_AMOUNT)) {
    return "העלות המתוכננת חייבת להיות מספר שלם בין 1 ל-" + check.MAX_AMOUNT + ".";
  }
  if (!check.isValidAmount(body.actualCost)) {
    return "הסכום ששולם חייב להיות מספר שלם בין 0 ל-" + check.MAX_AMOUNT + ".";
  }
  return null;
}

// GET /api/events/:eventId/vendors
async function listVendors(req, res) {
  const [rows] = await sql.query("SELECT " + VENDOR_COLUMNS + " FROM vendors WHERE event_id = ? ORDER BY id", [req.event.id]);
  res.json(rows);
}

// POST /api/events/:eventId/vendors
async function addVendor(req, res) {
  const body = req.body || {};
  let error = checkVendorFields(body);
  // בספק חדש מזינים את שני הסכומים יחד, ולכן תשלום מעל העלות הוא כנראה טעות הקלדה
  if (!error && body.actualCost > body.plannedCost) {
    error = "הסכום ששולם לא יכול להיות גבוה מהעלות המתוכננת.";
  }
  if (error) {
    return res.status(400).json({ error: error });
  }

  const [result] = await sql.query(
    "INSERT INTO vendors (event_id, name, service, planned_cost, actual_cost) VALUES (?, ?, ?, ?, ?)",
    [req.event.id, body.name.trim(), body.service.trim(), body.plannedCost, body.actualCost]
  );
  res.status(201).json(await findVendorById(result.insertId));
}

/*
  PUT /api/vendors/:id - עריכת ספק: שם, שירות, עלות וסכום ששולם.
  כאן מותר לשלם יותר מהעלות (למשל תוספות שהוזמנו). הדפדפן מבקש מהמארגן אישור לפני השליחה,
  והספק מסומן "שולם ביתר".
*/
async function updateVendor(req, res) {
  const vendor = await findOwnedVendor(req.params.id, req.userId);
  if (!vendor) {
    return res.status(404).json({ error: "הספק לא נמצא." });
  }
  const body = req.body || {};
  const error = checkVendorFields(body);
  if (error) {
    return res.status(400).json({ error: error });
  }
  await sql.query(
    "UPDATE vendors SET name = ?, service = ?, planned_cost = ?, actual_cost = ? WHERE id = ?",
    [body.name.trim(), body.service.trim(), body.plannedCost, body.actualCost, vendor.id]
  );
  res.json(await findVendorById(vendor.id));
}

// DELETE /api/vendors/:id
async function deleteVendor(req, res) {
  const vendor = await findOwnedVendor(req.params.id, req.userId);
  if (!vendor) {
    return res.status(404).json({ error: "הספק לא נמצא." });
  }
  await sql.query("DELETE FROM vendors WHERE id = ?", [vendor.id]);
  res.json({ message: "הספק נמחק." });
}

module.exports = { listVendors, addVendor, updateVendor, deleteVendor };
