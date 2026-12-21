/*
  api.js - התקשורת עם השרת (מחליף את storage.js של חלק ב')

  בחלק ב' הנתונים נשמרו ב-localStorage. עכשיו כל פעולה שולחת בקשת HTTP לשרת
  בעזרת fetch, והשרת שומר ושולף את הנתונים מ-MySQL.

  כל פונקציה כאן היא async ומחזירה אובייקט באותו מבנה של חלק ב':
    { ok: true, data: ... }      הצלחה
    { ok: false, error: "..." }  שגיאה, עם הודעה שאפשר להציג למשתמש
  לכן הקוד של העמודים כמעט לא השתנה: רק מוסיפים await לפני הקריאה.
*/

/*
  שליחת בקשה לשרת.
  method - GET / POST / PUT / DELETE
  url    - הכתובת, למשל "/api/events"
  body   - הנתונים לשליחה (נשלחים כ-JSON). ב-GET לא שולחים גוף.
*/
async function request(method, url, body) {
  const options = { method: method, headers: {} };
  if (body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(url, options);
  } catch (error) {
    // השרת כבוי או שאין רשת
    return { ok: false, status: 0, error: "אין חיבור לשרת. בדקו שהשרת פועל ונסו שוב." };
  }

  let result;
  try {
    result = await response.json();
  } catch (error) {
    result = { ok: false, error: "התקבלה תשובה לא צפויה מהשרת." };
  }
  result.status = response.status;

  // ה-session פג (למשל השרת הופעל מחדש) - חוזרים לעמוד הכניסה
  if (response.status === 401 && !url.startsWith("/api/auth/")) {
    window.location.href = "index.html";
  }
  return result;
}

// בונה כתובת של פריט באירוע, למשל /api/events/1/vendors/3
function eventUrl(eventId, path) {
  return "/api/events/" + encodeURIComponent(eventId) + (path || "");
}

/* ---------- משתמשים והתחברות ---------- */

function registerUser(name, email, password) {
  return request("POST", "/api/auth/register", { name: name, email: email, password: password });
}

function loginUser(email, password) {
  return request("POST", "/api/auth/login", { email: email, password: password });
}

function logoutUser() {
  return request("POST", "/api/auth/logout");
}

// המשתמש המחובר, או null אם אף אחד לא מחובר
async function getCurrentUser() {
  const result = await request("GET", "/api/auth/me");
  return result.ok ? result.data : null;
}

/* ---------- אירועים ---------- */

function getEvents() {
  return request("GET", "/api/events");
}

function getEvent(eventId) {
  return request("GET", eventUrl(eventId));
}

function createEvent(details) {
  return request("POST", "/api/events", details);
}

function updateEvent(eventId, details) {
  return request("PUT", eventUrl(eventId), details);
}

function deleteEvent(eventId) {
  return request("DELETE", eventUrl(eventId));
}

function getEventSummary(eventId) {
  return request("GET", eventUrl(eventId, "/summary"));
}

/* ---------- הזמנות (מוזמנים) ---------- */

function getInvitations(eventId) {
  return request("GET", eventUrl(eventId, "/invitations"));
}

function addInvitation(eventId, details) {
  return request("POST", eventUrl(eventId, "/invitations"), details);
}

function updateInvitation(eventId, invitationId, details) {
  return request("PUT", eventUrl(eventId, "/invitations/" + invitationId), details);
}

// עדכון ידני של המארגן. count - מספר המגיעים (לא חובה: ברירת המחדל היא כל המוזמנים)
function updateInvitationStatus(eventId, invitationId, status, count) {
  return request("PUT", eventUrl(eventId, "/invitations/" + invitationId + "/status"),
    { status: status, confirmedCount: count });
}

function deleteInvitation(eventId, invitationId) {
  return request("DELETE", eventUrl(eventId, "/invitations/" + invitationId));
}

function assignInvitation(eventId, invitationId, tableId) {
  return request("PUT", eventUrl(eventId, "/invitations/" + invitationId + "/table"), { tableId: tableId });
}

function unassignInvitation(eventId, invitationId) {
  return request("PUT", eventUrl(eventId, "/invitations/" + invitationId + "/table"), { tableId: null });
}

/* ---------- אישור הגעה של אורח (בלי התחברות) ---------- */

function getRsvp(token) {
  return request("GET", "/api/rsvp/" + encodeURIComponent(token));
}

function submitRsvp(token, status, count, note) {
  return request("POST", "/api/rsvp/" + encodeURIComponent(token),
    { status: status, count: count, note: note });
}

/* ---------- ספקים ---------- */

function getVendors(eventId) {
  return request("GET", eventUrl(eventId, "/vendors"));
}

function addVendor(eventId, details) {
  return request("POST", eventUrl(eventId, "/vendors"), details);
}

function updateVendor(eventId, vendorId, details) {
  return request("PUT", eventUrl(eventId, "/vendors/" + vendorId), details);
}

function deleteVendor(eventId, vendorId) {
  return request("DELETE", eventUrl(eventId, "/vendors/" + vendorId));
}

/* ---------- משימות ---------- */

function getTasks(eventId) {
  return request("GET", eventUrl(eventId, "/tasks"));
}

function addTask(eventId, title, dueDate) {
  return request("POST", eventUrl(eventId, "/tasks"), { title: title, dueDate: dueDate });
}

function updateTask(eventId, taskId, details) {
  return request("PUT", eventUrl(eventId, "/tasks/" + taskId), details);
}

function deleteTask(eventId, taskId) {
  return request("DELETE", eventUrl(eventId, "/tasks/" + taskId));
}

/* ---------- שולחנות ---------- */

function getTables(eventId) {
  return request("GET", eventUrl(eventId, "/tables"));
}

function addTable(eventId, name, capacity) {
  return request("POST", eventUrl(eventId, "/tables"), { name: name, capacity: capacity });
}

function deleteTable(eventId, tableId) {
  return request("DELETE", eventUrl(eventId, "/tables/" + tableId));
}
