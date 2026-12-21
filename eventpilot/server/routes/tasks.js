/*
  routes/tasks.js - משימות לקראת האירוע

  GET    /api/events/:eventId/tasks       כל המשימות של האירוע
  POST   /api/events/:eventId/tasks       הוספת משימה
  PUT    /api/events/:eventId/tasks/:id   עריכת משימה (תיאור, תאריך יעד, בוצעה או לא)
  DELETE /api/events/:eventId/tasks/:id   מחיקת משימה
*/

const express = require("express");
const db = require("../db");
const { notFound } = require("../http-errors");
const v = require("../validation");

const router = express.Router({ mergeParams: true });

const TASK_COLUMNS = "id, title, due_date AS dueDate, done";

function toTask(row) {
  row.done = Boolean(row.done);
  return row;
}

async function findTask(req) {
  const id = v.parseId(req.params.id);
  const task = id && await db.queryOne(
    "SELECT " + TASK_COLUMNS + " FROM tasks WHERE id = ? AND event_id = ?",
    [id, req.event.id]
  );
  if (!task) {
    throw notFound("המשימה לא נמצאה.");
  }
  return toTask(task);
}

/*
  תאריך היעד חייב להיות עד תאריך האירוע.
  במשימה חדשה הוא גם לא יכול להיות בעבר. בעריכה מותר להשאיר תאריך שכבר עבר
  (משימה שהתאחרה), אבל לא לשנות לתאריך אחר בעבר.
*/
function checkTask(body, event, currentDueDate) {
  const dateOk = body.dueDate === currentDueDate ? v.isValidDate(body.dueDate) : v.isTodayOrFuture(body.dueDate);
  v.check([
    [v.isTextInRange(body.title, 2, 150), "יש להזין תיאור משימה (לפחות 2 תווים)."],
    [dateOk, "יש לבחור תאריך יעד שאינו בעבר."],
    [body.dueDate <= event.date, "תאריך היעד חייב להיות עד תאריך האירוע."]
  ]);
}

router.get("/", async function (req, res) {
  const tasks = await db.query(
    "SELECT " + TASK_COLUMNS + " FROM tasks WHERE event_id = ? ORDER BY done, due_date",
    [req.event.id]
  );
  res.json({ ok: true, data: tasks.map(toTask) });
});

router.post("/", async function (req, res) {
  checkTask(req.body, req.event);
  const result = await db.query(
    "INSERT INTO tasks (event_id, title, due_date) VALUES (?, ?, ?)",
    [req.event.id, req.body.title.trim(), req.body.dueDate]
  );
  req.params.id = result.insertId;
  res.status(201).json({ ok: true, data: await findTask(req) });
});

router.put("/:id", async function (req, res) {
  const task = await findTask(req);
  const body = req.body;
  checkTask(body, req.event, task.dueDate);
  v.check([[typeof body.done === "boolean", "יש לציין אם המשימה בוצעה."]]);

  await db.query(
    "UPDATE tasks SET title = ?, due_date = ?, done = ? WHERE id = ?",
    [body.title.trim(), body.dueDate, body.done, task.id]
  );
  res.json({ ok: true, data: await findTask(req) });
});

router.delete("/:id", async function (req, res) {
  const task = await findTask(req);
  await db.query("DELETE FROM tasks WHERE id = ?", [task.id]);
  res.json({ ok: true, data: null });
});

module.exports = router;
