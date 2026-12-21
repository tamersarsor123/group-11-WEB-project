/*
  server.js - נקודת הכניסה של שרת EventPilot (Node.js + Express)

  הפעלה: npm start   ואז גולשים אל http://localhost:3000

  השרת עושה שני דברים:
  1. מגיש את קובצי צד הלקוח (HTML, CSS, JS) מהתיקייה public
  2. מספק API בכתובות /api/... שמקבל בקשות מהלקוח, בודק אותן, עובד מול MySQL ומחזיר JSON

  כל תשובה של ה-API היא באחד משני המבנים:
    { ok: true,  data: ... }     הצלחה
    { ok: false, error: "..." }  שגיאה, יחד עם קוד סטטוס מתאים (400, 401, 404, 409, 500)
*/

require("dotenv").config();
const path = require("path");
const express = require("express");
const session = require("express-session");

const { requireLogin, loadEvent } = require("./middleware/auth");
const { HttpError } = require("./http-errors");

const app = express();
const PORT = Number(process.env.PORT) || 3000;

if (!process.env.SESSION_SECRET) {
  console.warn("אזהרה: SESSION_SECRET לא מוגדר בקובץ .env. משתמשים בערך זמני.");
}

/* ---------- middleware כלליים ---------- */

// קריאת גוף הבקשה כ-JSON. בקשה גדולה מ-20kb נדחית.
app.use(express.json({ limit: "20kb" }));
// בקשה בלי גוף: req.body יהיה אובייקט ריק, כדי שה-routes לא ייכשלו בקריאת שדות
app.use(function (req, res, next) {
  req.body = req.body || {};
  next();
});

// session: אחרי התחברות השרת זוכר את מזהה המשתמש. הדפדפן מקבל עוגייה עם מזהה ה-session בלבד.
app.use(session({
  secret: process.env.SESSION_SECRET || "eventpilot-dev-secret",
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", maxAge: 1000 * 60 * 60 * 24 * 7 }
}));

// קובצי צד הלקוח
app.use(express.static(path.join(__dirname, "..", "public")));

/* ---------- routes של ה-API ---------- */

// בלי התחברות: הרשמה/כניסה, ואישור הגעה של אורח מהקישור האישי
app.use("/api/auth", require("./routes/auth"));
app.use("/api/rsvp", require("./routes/rsvp"));

// עם התחברות: כל מה ששייך למארגן
app.use("/api/events", requireLogin, require("./routes/events"));
// ה-routes של פריטי האירוע עוברים קודם דרך loadEvent, שבודק שהאירוע שייך למשתמש
app.use("/api/events/:eventId/invitations", requireLogin, loadEvent, require("./routes/invitations"));
app.use("/api/events/:eventId/vendors", requireLogin, loadEvent, require("./routes/vendors"));
app.use("/api/events/:eventId/tasks", requireLogin, loadEvent, require("./routes/tasks"));
app.use("/api/events/:eventId/tables", requireLogin, loadEvent, require("./routes/tables"));

// כתובת API שלא קיימת
app.use("/api", function () {
  throw new HttpError(404, "הכתובת המבוקשת לא קיימת.");
});

/* ---------- טיפול בשגיאות ---------- */

/*
  כל שגיאה שנזרקת ב-route מגיעה לכאן (Express 5 תופס גם שגיאות של פונקציות async).
  - HttpError: שגיאה צפויה (קלט שגוי, לא נמצא) - מחזירים את ההודעה שלה.
  - JSON פגום בגוף הבקשה: 400.
  - כל שגיאה אחרת (למשל תקלה ב-MySQL): כותבים את הפרטים ללוג של השרת,
    אבל ללקוח מחזירים הודעה כללית בלבד - בלי פרטים פנימיים על השרת או בסיס הנתונים.
*/
app.use(function (error, req, res, next) {
  if (error instanceof HttpError) {
    res.status(error.status).json({ ok: false, error: error.message });
    return;
  }
  if (error.type === "entity.parse.failed") {
    res.status(400).json({ ok: false, error: "הבקשה אינה בפורמט JSON תקין." });
    return;
  }
  if (error.type === "entity.too.large") {
    res.status(413).json({ ok: false, error: "הבקשה גדולה מדי." });
    return;
  }
  console.error("[שגיאת שרת]", req.method, req.originalUrl, error);
  res.status(500).json({ ok: false, error: "אירעה שגיאה בשרת. נסו שוב בעוד רגע." });
});

app.listen(PORT, function () {
  console.log("EventPilot פועל בכתובת http://localhost:" + PORT);
});
