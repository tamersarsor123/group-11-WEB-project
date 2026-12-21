/*
  api.js - התקשורת עם השרת (מחליף את storage.js מחלק ב')

  בחלק ב' הקובץ storage.js דימה שרת בעזרת localStorage. עכשיו כל פונקציה שולחת בקשת HTTP
  לשרת עם fetch, והשרת בודק, שומר ב-MySQL ומחזיר JSON.
  התשובה שמגיעה לעמודים נשארה באותו מבנה כמו בחלק ב':
    { ok: true, data: ... }   או   { ok: false, error: "הודעה למשתמש" }
  לכן הקוד של העמודים כמעט לא השתנה. ההבדל העיקרי: התשובה לוקחת זמן, ולכן מחכים לה עם await.
*/

// ה-token שהשרת נותן בכניסה. נשמר בדפדפן ונשלח בכל בקשה, כדי שהשרת ידע מי המשתמש.
const TOKEN_KEY = "eventpilot_token";

/*
  שולחת בקשה לשרת ומחזירה { ok, data } או { ok, error }.
  method - GET / POST / PUT / DELETE,  url - הכתובת ב-API,  body - הנתונים לשליחה (לא חובה)
*/
async function callServer(method, url, body) {
  const options = { method: method, headers: {} };
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    options.headers["Authorization"] = "Bearer " + token;
  }
  if (body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  let response;
  let data;
  try {
    response = await fetch(url, options);
    data = await response.json();
  } catch (error) {
    // השרת כבוי, אין רשת, או שהתשובה לא הייתה JSON
    return { ok: false, error: "אין חיבור לשרת. בדקו שהשרת פועל ונסו שוב." };
  }

  // 401 אחרי ששלחנו token: הכניסה כבר לא בתוקף. מוחקים אותה וחוזרים לעמוד הכניסה.
  if (response.status === 401 && token) {
    localStorage.removeItem(TOKEN_KEY);
    window.location.href = "index.html";
  }
  if (!response.ok) {
    return { ok: false, error: data.error || "הפעולה נכשלה.", status: response.status };
  }
  return { ok: true, data: data };
}

/* ---------- משתמשים והתחברות ---------- */

async function registerUser(name, email, password) {
  const result = await callServer("POST", "/api/users", { name: name, email: email, password: password });
  if (result.ok) {
    localStorage.setItem(TOKEN_KEY, result.data.token);
  }
  return result;
}

async function loginUser(email, password) {
  const result = await callServer("POST", "/api/login", { email: email, password: password });
  if (result.ok) {
    localStorage.setItem(TOKEN_KEY, result.data.token);
  }
  return result;
}

async function logoutUser() {
  await callServer("POST", "/api/logout");
  localStorage.removeItem(TOKEN_KEY);
}

// המשתמש המחובר, או null אם אין כניסה בתוקף
async function getCurrentUser() {
  if (!localStorage.getItem(TOKEN_KEY)) {
    return null;
  }
  const result = await callServer("GET", "/api/me");
  return result.ok ? result.data : null;
}

/* ---------- אירועים ---------- */

// encodeURIComponent: מזהה שמגיע מהכתובת לא יכול לשנות את מבנה ה-URL של הבקשה
function eventUrl(eventId) {
  return "/api/events/" + encodeURIComponent(eventId);
}

function getEventsOfUser() {
  return callServer("GET", "/api/events");
}

function getEvent(eventId) {
  return callServer("GET", eventUrl(eventId));
}

function getEventSummary(eventId) {
  return callServer("GET", eventUrl(eventId) + "/summary");
}

function createEvent(details) {
  return callServer("POST", "/api/events", details);
}

function updateEvent(eventId, details) {
  return callServer("PUT", eventUrl(eventId), details);
}

function deleteEvent(eventId) {
  return callServer("DELETE", eventUrl(eventId));
}

/* ---------- הזמנות ---------- */

// search ו-status נשלחים כפרמטרים בכתובת:  ?search=דנה&status=attending
function getInvitations(eventId, search, status) {
  const params = new URLSearchParams();
  if (search) {
    params.set("search", search);
  }
  if (status && status !== "all") {
    params.set("status", status);
  }
  return callServer("GET", eventUrl(eventId) + "/invitations?" + params.toString());
}

function addInvitation(eventId, details) {
  return callServer("POST", eventUrl(eventId) + "/invitations", details);
}

function updateInvitation(invitationId, details) {
  return callServer("PUT", "/api/invitations/" + invitationId, details);
}

// עדכון ידני של המארגן. count לא חובה: בלעדיו השרת מניח שכל המוזמנים מגיעים.
function updateInvitationStatus(invitationId, status, count) {
  return callServer("PUT", "/api/invitations/" + invitationId + "/status", { status: status, count: count });
}

function deleteInvitation(invitationId) {
  return callServer("DELETE", "/api/invitations/" + invitationId);
}

// שיבוץ לשולחן או העברה לשולחן אחר
function assignInvitation(invitationId, tableId) {
  return callServer("PUT", "/api/invitations/" + invitationId + "/table", { tableId: tableId });
}

function unassignInvitation(invitationId) {
  return callServer("DELETE", "/api/invitations/" + invitationId + "/table");
}

/* ---------- אישור הגעה של אורח ---------- */

function getRsvp(token) {
  return callServer("GET", "/api/rsvp/" + encodeURIComponent(token));
}

function submitRsvp(token, status, count, note) {
  return callServer("PUT", "/api/rsvp/" + encodeURIComponent(token), { status: status, count: count, note: note });
}

/* ---------- ספקים ---------- */

function getVendors(eventId) {
  return callServer("GET", eventUrl(eventId) + "/vendors");
}

function addVendor(eventId, details) {
  return callServer("POST", eventUrl(eventId) + "/vendors", details);
}

// details: { name, service, plannedCost, actualCost } - כל השדות, גם אם רק אחד השתנה
function updateVendor(vendorId, details) {
  return callServer("PUT", "/api/vendors/" + vendorId, details);
}

function deleteVendor(vendorId) {
  return callServer("DELETE", "/api/vendors/" + vendorId);
}

/* ---------- משימות ---------- */

function getTasks(eventId) {
  return callServer("GET", eventUrl(eventId) + "/tasks");
}

function addTask(eventId, title, dueDate) {
  return callServer("POST", eventUrl(eventId) + "/tasks", { title: title, dueDate: dueDate });
}

// details: { title, dueDate, done }
function updateTask(taskId, details) {
  return callServer("PUT", "/api/tasks/" + taskId, details);
}

function deleteTask(taskId) {
  return callServer("DELETE", "/api/tasks/" + taskId);
}

/* ---------- שולחנות ---------- */

function getTables(eventId) {
  return callServer("GET", eventUrl(eventId) + "/tables");
}

function addTable(eventId, name, capacity) {
  return callServer("POST", eventUrl(eventId) + "/tables", { name: name, capacity: capacity });
}

function deleteTable(tableId) {
  return callServer("DELETE", "/api/tables/" + tableId);
}
