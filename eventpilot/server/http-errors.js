/*
  http-errors.js - שגיאה עם קוד סטטוס HTTP

  כשה-route מגלה בעיה (קלט שגוי, רשומה שלא קיימת) הוא זורק HttpError
  עם קוד מתאים והודעה ברורה למשתמש. ה-error handler ב-server.js תופס אותה
  ומחזיר ללקוח { ok: false, error: "..." } עם קוד הסטטוס.
*/

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// קיצורים לשגיאות הנפוצות
function badRequest(message) {
  return new HttpError(400, message);
}

function notFound(message) {
  return new HttpError(404, message);
}

function conflict(message) {
  return new HttpError(409, message);
}

module.exports = { HttpError, badRequest, notFound, conflict };
