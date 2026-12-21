/*
  validation.js (צד שרת) - בדיקות תקינות לקלט שמגיע מהלקוח

  השרת לא סומך על הבדיקות שבדפדפן: כל אחד יכול לשלוח בקשה ישירות לשרת
  (למשל עם Postman או fetch מהקונסול) ולעקוף אותן. לכן כל route בודק שוב את הקלט.
  הכללים כאן זהים לכללים ב-public/js/validation.js, כדי שהמשתמש יקבל את אותה תשובה.
*/

const { badRequest } = require("./http-errors");

const MAX_AMOUNT = 10000000;      // הסכום הגבוה ביותר (תקציב, עלות, תשלום)
const MAX_YEARS_AHEAD = 3;        // אירוע אפשר לתכנן עד 3 שנים קדימה
const NOTE_MAX_LENGTH = 200;      // אורך מרבי להערת אורח
const EVENT_TYPES = ["חתונה", "בר/בת מצווה", "יום הולדת", "כנס", "אירוע חברה", "אחר"];
const INVITATION_STATUSES = ["pending", "attending", "declined"];

function isText(value) {
  return typeof value === "string";
}

function isValidEmail(value) {
  return isText(value) && value.length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

// טלפון ישראלי: נייד (05X) או קווי (02/03/04/08/09), עם או בלי מקף
function isValidPhone(value) {
  return isText(value) && /^0(5\d|[23489])-?\d{7}$/.test(value.trim());
}

function isStrongPassword(value) {
  return isText(value) && value.length >= 8 && value.length <= 100 &&
    /[A-Za-z\u0590-\u05FF]/.test(value) && /\d/.test(value);
}

// שם: בין 2 ל-maxLength תווים, ולא ספרות בלבד
function isValidName(value, maxLength) {
  if (!isText(value)) {
    return false;
  }
  const clean = value.trim();
  return clean.length >= 2 && clean.length <= (maxLength || 100) && !/^\d+$/.test(clean);
}

// טקסט חופשי באורך מוגבל (מיקום, סוג שירות, תיאור משימה)
function isTextInRange(value, minLength, maxLength) {
  return isText(value) && value.trim().length >= minLength && value.trim().length <= maxLength;
}

/*
  מספר שלם בטווח. מקבלים רק מספר אמיתי ב-JSON (לא "5" כטקסט, לא 2.5, לא 1e125),
  כי ערכים כאלה עלולים להיכנס לבסיס הנתונים בצורה לא צפויה.
*/
function isWholeNumberInRange(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

function isValidAmount(value) {
  return isWholeNumberInRange(value, 0, MAX_AMOUNT);
}

function twoDigits(number) {
  return number < 10 ? "0" + number : String(number);
}

function toDateString(date) {
  return date.getFullYear() + "-" + twoDigits(date.getMonth() + 1) + "-" + twoDigits(date.getDate());
}

function todayString() {
  return toDateString(new Date());
}

function latestEventDateString() {
  const date = new Date();
  date.setFullYear(date.getFullYear() + MAX_YEARS_AHEAD);
  return toDateString(date);
}

// תאריך אמיתי בפורמט YYYY-MM-DD (דוחה למשל 2026-02-31)
function isValidDate(value) {
  if (!isText(value) || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(value + "T00:00:00");
  return !isNaN(date.getTime()) && toDateString(date) === value;
}

function isTodayOrFuture(value) {
  return isValidDate(value) && value >= todayString();
}

/*
  מריץ רשימת בדיקות. כל בדיקה: [תנאי, הודעת שגיאה].
  אם בדיקה נכשלה - זורק שגיאת 400 עם ההודעה של הבדיקה הראשונה שנכשלה.
*/
function check(rules) {
  for (const rule of rules) {
    if (!rule[0]) {
      throw badRequest(rule[1]);
    }
  }
}

// מזהה מספרי מהכתובת (למשל /api/events/12). מזהה לא תקין = 404, כי רשומה כזאת לא קיימת.
function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

module.exports = {
  MAX_AMOUNT, MAX_YEARS_AHEAD, NOTE_MAX_LENGTH, EVENT_TYPES, INVITATION_STATUSES,
  isText, isValidEmail, isValidPhone, isStrongPassword, isValidName, isTextInRange,
  isWholeNumberInRange, isValidAmount, isValidDate, isTodayOrFuture,
  todayString, latestEventDateString, check, parseId
};
