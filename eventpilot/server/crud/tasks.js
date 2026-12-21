/*
  tasks.js - משימות לקראת האירוע: רשימה, הוספה, עריכה (כולל סימון "בוצע") ומחיקה
*/
const sql = require("../db.js");
const check = require("../validation.js");
const events = require("./events.js");

const TASK_COLUMNS = "id, event_id AS eventId, title, due_date AS dueDate, done";

async function findTaskById(taskId) {
  const [rows] = await sql.query("SELECT " + TASK_COLUMNS + " FROM tasks WHERE id = ?", [taskId]);
  return rows[0] || null;
}

async function findOwnedTask(taskId, userId) {
  if (!check.isValidId(taskId)) {
    return null;
  }
  const [rows] = await sql.query(
    "SELECT " + TASK_COLUMNS + " FROM tasks WHERE id = ? AND event_id IN (SELECT id FROM events WHERE user_id = ?)",
    [taskId, userId]
  );
  return rows[0] || null;
}

// אין שתי משימות פתוחות עם אותו שם באותו אירוע (משימה שהושלמה לא חוסמת)
async function hasOpenTaskWithTitle(eventId, title, exceptId) {
  const [rows] = await sql.query(
    "SELECT id FROM tasks WHERE event_id = ? AND title = ? AND done = FALSE AND id <> ?",
    [eventId, title, exceptId]
  );
  return rows.length > 0;
}

// GET /api/events/:eventId/tasks - משימות פתוחות קודם, ובתוך כל קבוצה לפי תאריך יעד
async function listTasks(req, res) {
  const [rows] = await sql.query(
    "SELECT " + TASK_COLUMNS + " FROM tasks WHERE event_id = ? ORDER BY done, due_date",
    [req.event.id]
  );
  res.json(rows);
}

// POST /api/events/:eventId/tasks
async function addTask(req, res) {
  const body = req.body || {};
  if (!check.isTextInRange(body.title, 2, 80)) {
    return res.status(400).json({ error: "יש להזין תיאור משימה (2 עד 80 תווים)." });
  }
  if (!check.isTodayOrFuture(body.dueDate)) {
    return res.status(400).json({ error: "יש לבחור תאריך יעד שאינו בעבר." });
  }
  if (body.dueDate > req.event.date) {
    return res.status(400).json({ error: "תאריך היעד חייב להיות עד תאריך האירוע." });
  }
  const title = body.title.trim();
  if (await hasOpenTaskWithTitle(req.event.id, title, 0)) {
    return res.status(400).json({ error: "כבר יש משימה פתוחה בשם הזה." });
  }

  const [result] = await sql.query(
    "INSERT INTO tasks (event_id, title, due_date) VALUES (?, ?, ?)",
    [req.event.id, title, body.dueDate]
  );
  res.status(201).json(await findTaskById(result.insertId));
}

/*
  PUT /api/tasks/:id - עריכת משימה: { title, dueDate, done }
  תאריך בעבר מותר רק אם הוא כבר התאריך של המשימה (משימה באיחור שמסמנים "בוצע"),
  אבל אי אפשר לשנות תאריך לתאריך שעבר.
*/
async function updateTask(req, res) {
  const task = await findOwnedTask(req.params.id, req.userId);
  if (!task) {
    return res.status(404).json({ error: "המשימה לא נמצאה." });
  }
  const body = req.body || {};
  if (!check.isTextInRange(body.title, 2, 80)) {
    return res.status(400).json({ error: "יש להזין תיאור משימה (2 עד 80 תווים)." });
  }
  if (typeof body.done !== "boolean") {
    return res.status(400).json({ error: "יש לציין אם המשימה בוצעה." });
  }
  const dateChanged = body.dueDate !== task.dueDate;
  if (!check.isValidDate(body.dueDate) || (dateChanged && !check.isTodayOrFuture(body.dueDate))) {
    return res.status(400).json({ error: "יש לבחור תאריך יעד שאינו בעבר." });
  }
  const event = await events.findOwnedEvent(task.eventId, req.userId);
  if (body.dueDate > event.date) {
    return res.status(400).json({ error: "תאריך היעד חייב להיות עד תאריך האירוע." });
  }
  const title = body.title.trim();
  if (!body.done && await hasOpenTaskWithTitle(task.eventId, title, task.id)) {
    return res.status(400).json({ error: "כבר יש משימה פתוחה בשם הזה." });
  }

  await sql.query(
    "UPDATE tasks SET title = ?, due_date = ?, done = ? WHERE id = ?",
    [title, body.dueDate, body.done, task.id]
  );
  res.json(await findTaskById(task.id));
}

// DELETE /api/tasks/:id
async function deleteTask(req, res) {
  const task = await findOwnedTask(req.params.id, req.userId);
  if (!task) {
    return res.status(404).json({ error: "המשימה לא נמצאה." });
  }
  await sql.query("DELETE FROM tasks WHERE id = ?", [task.id]);
  res.json({ message: "המשימה נמחקה." });
}

module.exports = { listTasks, addTask, updateTask, deleteTask };
