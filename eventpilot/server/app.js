/*
  app.js - שרת ה-Express של EventPilot

  הפעלה:  npm start   ואז גולשים אל http://localhost:3000
  השרת עושה שני דברים:
  1. מגיש את קובצי צד הלקוח (HTML, CSS, JS ותמונות) מהתיקייה public.
  2. מטפל בבקשות API שמתחילות ב-/api: בודק אותן, מריץ שאילתות SQL ומחזיר JSON.
*/
const express = require("express");
const path = require("node:path");
const sql = require("./db.js");
const auth = require("./auth.js");
const users = require("./crud/users.js");
const events = require("./crud/events.js");
const invitations = require("./crud/invitations.js");
const rsvp = require("./crud/rsvp.js");
const vendors = require("./crud/vendors.js");
const tasks = require("./crud/tasks.js");
const tables = require("./crud/tables.js");

const app = express();
const port = 3000;

// הופך גוף בקשה בפורמט JSON לאובייקט req.body
app.use(express.json());

// קובצי צד הלקוח. GET / מחזיר את public/index.html (עמוד הכניסה)
app.use(express.static(path.join(__dirname, "..", "public")));

// middleware שמדפיס כל בקשת API בטרמינל, למשל: PUT /api/rsvp/cohen4demo
app.use("/api", function (req, res, next) {
  console.log(req.method, req.originalUrl);
  next();
});

/* ---------- Routes ---------- */

// משתמשים והתחברות (בלי requireLogin - עוד אין משתמש מחובר)
app.post("/api/users", users.register);
app.post("/api/login", users.login);
app.post("/api/logout", users.logout);
app.get("/api/me", auth.requireLogin, users.getMe);

// אישור הגעה של אורח - בלי התחברות, ה-token שבקישור מזהה את ההזמנה
app.get("/api/rsvp/:token", rsvp.getInvitation);
app.put("/api/rsvp/:token", rsvp.submitAnswer);

// אירועים. loadEvent בודק שהאירוע קיים ושייך למשתמש המחובר, לפני שה-route רץ.
app.get("/api/events", auth.requireLogin, events.listEvents);
app.post("/api/events", auth.requireLogin, events.createEvent);
app.get("/api/events/:eventId", auth.requireLogin, events.loadEvent, events.getEvent);
app.put("/api/events/:eventId", auth.requireLogin, events.loadEvent, events.updateEvent);
app.delete("/api/events/:eventId", auth.requireLogin, events.loadEvent, events.deleteEvent);
app.get("/api/events/:eventId/summary", auth.requireLogin, events.loadEvent, events.getSummary);

// הזמנות
app.get("/api/events/:eventId/invitations", auth.requireLogin, events.loadEvent, invitations.listInvitations);
app.post("/api/events/:eventId/invitations", auth.requireLogin, events.loadEvent, invitations.addInvitation);
app.put("/api/invitations/:id", auth.requireLogin, invitations.updateInvitation);
app.put("/api/invitations/:id/status", auth.requireLogin, invitations.updateStatus);
app.delete("/api/invitations/:id", auth.requireLogin, invitations.deleteInvitation);

// שיבוץ הזמנה לשולחן והסרה ממנו
app.put("/api/invitations/:id/table", auth.requireLogin, invitations.assignTable);
app.delete("/api/invitations/:id/table", auth.requireLogin, invitations.removeFromTable);

// ספקים
app.get("/api/events/:eventId/vendors", auth.requireLogin, events.loadEvent, vendors.listVendors);
app.post("/api/events/:eventId/vendors", auth.requireLogin, events.loadEvent, vendors.addVendor);
app.put("/api/vendors/:id", auth.requireLogin, vendors.updateVendor);
app.delete("/api/vendors/:id", auth.requireLogin, vendors.deleteVendor);

// משימות
app.get("/api/events/:eventId/tasks", auth.requireLogin, events.loadEvent, tasks.listTasks);
app.post("/api/events/:eventId/tasks", auth.requireLogin, events.loadEvent, tasks.addTask);
app.put("/api/tasks/:id", auth.requireLogin, tasks.updateTask);
app.delete("/api/tasks/:id", auth.requireLogin, tasks.deleteTask);

// שולחנות
app.get("/api/events/:eventId/tables", auth.requireLogin, events.loadEvent, tables.listTables);
app.post("/api/events/:eventId/tables", auth.requireLogin, events.loadEvent, tables.addTable);
app.delete("/api/tables/:id", auth.requireLogin, tables.deleteTable);

/* ---------- טיפול בשגיאות ---------- */

// כתובת API שלא קיימת
app.use("/api", function (req, res) {
  res.status(404).json({ error: "הפעולה המבוקשת לא קיימת." });
});

/*
  middleware לטיפול בשגיאות (ארבעה פרמטרים). Express מגיע לכאן כשמשהו נכשל בתוך route,
  למשל בסיס הנתונים לא זמין. הפרטים נכתבים רק בטרמינל של השרת. המשתמש מקבל הודעה כללית,
  בלי פרטים פנימיים על השרת או על בסיס הנתונים.
*/
app.use(function (err, req, res, next) {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "הנתונים שנשלחו אינם בפורמט JSON תקין." });
  }
  console.error(err);
  res.status(500).json({ error: "אירעה שגיאה בשרת. נסו שוב בעוד כמה דקות." });
});

// לפני שמתחילים להאזין, בודקים שיש חיבור לבסיס הנתונים
async function startServer() {
  try {
    await sql.query("SELECT 1 FROM users LIMIT 1");
  } catch (error) {
    console.error("אין חיבור ל-MySQL. בדקו ש-MySQL פועל, שהסיסמה ב-server/db.config.js נכונה, " +
      "ושבסיס הנתונים נבנה (npm run setup-db).");
    console.error(error.message);
    process.exit(1);
  }
  app.listen(port, function () {
    console.log("EventPilot פועל בכתובת http://localhost:" + port);
  });
}

startServer();
