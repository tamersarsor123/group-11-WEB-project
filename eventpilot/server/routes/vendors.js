/*
  routes/vendors.js - ספקים ותקציב

  GET    /api/events/:eventId/vendors       כל הספקים של האירוע
  POST   /api/events/:eventId/vendors       הוספת ספק
  PUT    /api/events/:eventId/vendors/:id   עריכת ספק (שם, שירות, עלות, סכום ששולם)
  DELETE /api/events/:eventId/vendors/:id   מחיקת ספק

  סטטוס התשלום לא מגיע מהלקוח: השרת מחשב אותו לפי הסכומים.
*/

const express = require("express");
const db = require("../db");
const { notFound } = require("../http-errors");
const v = require("../validation");

const router = express.Router({ mergeParams: true });

const VENDOR_COLUMNS =
  "id, name, service, planned_cost AS plannedCost, actual_cost AS actualCost, payment_status AS paymentStatus";

function getPaymentStatus(plannedCost, actualCost) {
  if (actualCost === 0) {
    return "unpaid";
  }
  if (actualCost > plannedCost) {
    return "overpaid";
  }
  return actualCost === plannedCost ? "paid" : "partial";
}

async function findVendor(req) {
  const id = v.parseId(req.params.id);
  const vendor = id && await db.queryOne(
    "SELECT " + VENDOR_COLUMNS + " FROM vendors WHERE id = ? AND event_id = ?",
    [id, req.event.id]
  );
  if (!vendor) {
    throw notFound("הספק לא נמצא.");
  }
  return vendor;
}

function checkVendorDetails(body) {
  v.check([
    [v.isValidName(body.name, 100), "יש להזין שם ספק (לפחות 2 תווים)."],
    [v.isTextInRange(body.service, 2, 100), "יש להזין סוג שירות."],
    [v.isWholeNumberInRange(body.plannedCost, 1, v.MAX_AMOUNT), "העלות המתוכננת חייבת להיות מספר שלם בין 1 ל-" + v.MAX_AMOUNT + "."],
    [v.isValidAmount(body.actualCost), "הסכום ששולם חייב להיות מספר שלם בין 0 ל-" + v.MAX_AMOUNT + "."]
  ]);
}

router.get("/", async function (req, res) {
  const vendors = await db.query(
    "SELECT " + VENDOR_COLUMNS + " FROM vendors WHERE event_id = ? ORDER BY id",
    [req.event.id]
  );
  res.json({ ok: true, data: vendors });
});

router.post("/", async function (req, res) {
  const body = req.body;
  checkVendorDetails(body);
  // בספק חדש מזינים את שני הסכומים יחד, ולכן תשלום מעל העלות הוא כנראה טעות
  v.check([[body.actualCost <= body.plannedCost, "הסכום ששולם לא יכול להיות גבוה מהעלות המתוכננת."]]);

  const result = await db.query(
    `INSERT INTO vendors (event_id, name, service, planned_cost, actual_cost, payment_status)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [req.event.id, body.name.trim(), body.service.trim(), body.plannedCost, body.actualCost,
      getPaymentStatus(body.plannedCost, body.actualCost)]
  );
  req.params.id = result.insertId;
  res.status(201).json({ ok: true, data: await findVendor(req) });
});

/*
  בעריכה מותר ששולם יותר מהמתוכנן (למשל תוספות שהוזמנו),
  והלקוח מבקש מהמארגן אישור לפני ששולח סכום כזה.
*/
router.put("/:id", async function (req, res) {
  const vendor = await findVendor(req);
  const body = req.body;
  checkVendorDetails(body);

  await db.query(
    `UPDATE vendors SET name = ?, service = ?, planned_cost = ?, actual_cost = ?, payment_status = ?
     WHERE id = ?`,
    [body.name.trim(), body.service.trim(), body.plannedCost, body.actualCost,
      getPaymentStatus(body.plannedCost, body.actualCost), vendor.id]
  );
  res.json({ ok: true, data: await findVendor(req) });
});

router.delete("/:id", async function (req, res) {
  const vendor = await findVendor(req);
  await db.query("DELETE FROM vendors WHERE id = ?", [vendor.id]);
  res.json({ ok: true, data: null });
});

module.exports = router;
