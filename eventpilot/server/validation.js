/*
  validation.js - בדיקות קלט בצד השרת

  הדפדפן כבר בודק את הטפסים, אבל השרת לא סומך על זה:
  אפשר לשלוח בקשה ישירות (מכלי המפתחים, Postman או קוד), בלי לעבור דרך הטופס.
  לכן כל route בודק כאן שוב כל ערך שהגיע מהלקוח, לפני שהוא נוגע בבסיס הנתונים.

  כל פונקציה בודקת קודם את סוג הערך (טקסט או מספר), כדי שקלט לא צפוי
  (למשל מספר במקום טקסט, או שדה חסר) יחזיר שגיאה 400 ולא יפיל את השרת.
*/

// הסכום הגבוה ביותר שמותר (תקציב, עלות ספק, תשלום) - כמו בדפדפן
const MAX_AMOUNT = 10000000;
// אירוע אפשר לתכנן עד 3 שנים קדימה
const MAX_YEARS_AHEAD = 3;
// אורך מרבי להערת האורח (כמו בעמודה note בטבלה invitations)
const NOTE_MAX_LENGTH = 200;

// טקסט באורך שבין min ל-max תווים (אחרי הסרת רווחים מההתחלה ומהסוף)
function isTextInRange(value, min, max) {
  if (typeof value !== "string") {
    return false;
  }
  const length = value.trim().length;
  return length >= min && length <= max;
}

// שם: 2 עד max תווים, ולא רק ספרות
function isValidName(value, max) {
  return isTextInRange(value, 2, max) && !/^\d+$/.test(value.trim());
}

function isValidEmail(value) {
  return isTextInRange(value, 5, 100) && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

// טלפון ישראלי: נייד (05X) או קווי (02/03/04/08/09), עם או בלי מקף
function isValidPhone(value) {
  return typeof value === "string" && /^0(5\d|[23489])-?\d{7}$/.test(value.trim());
}

// סיסמה: 8 עד 100 תווים, עם אות אחת וספרה אחת לפחות
function isStrongPassword(value) {
  return typeof value === "string" && value.length >= 8 && value.length <= 100 &&
    /[A-Za-z֐-׿]/.test(value) && /\d/.test(value);
}

// מספר שלם (מסוג number, לא טקסט) בטווח שבין min ל-max, כולל הקצוות.
// דוחה גם 2.5, גם "3" כטקסט, וגם 1e125 (שהוא שלם אבל גדול מהטווח).
function isWholeNumberInRange(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

function isValidAmount(value) {
  return isWholeNumberInRange(value, 0, MAX_AMOUNT);
}

// מזהה בכתובת (למשל /api/tasks/12): רק ספרות
function isValidId(text) {
  return /^\d{1,9}$/.test(text);
}

// מוסיף 0 לפני מספר חד-ספרתי, למשל 7 -> "07"
function twoDigits(number) {
  return number < 10 ? "0" + number : String(number);
}

// תאריך בפורמט YYYY-MM-DD, לפי השעון של השרת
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

// תאריך אמיתי בפורמט YYYY-MM-DD. דוחה גם תאריך שלא קיים, כמו 2027-02-31.
function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(value + "T00:00:00");
  return !isNaN(date.getTime()) && toDateString(date) === value;
}

// תאריך תקין שאינו בעבר. השוואה של טקסט עובדת כי הפורמט הוא שנה-חודש-יום.
function isTodayOrFuture(value) {
  return isValidDate(value) && value >= todayString();
}

module.exports = {
  MAX_AMOUNT, MAX_YEARS_AHEAD, NOTE_MAX_LENGTH,
  isTextInRange, isValidName, isValidEmail, isValidPhone, isStrongPassword,
  isWholeNumberInRange, isValidAmount, isValidId,
  isValidDate, isTodayOrFuture, todayString, latestEventDateString
};
