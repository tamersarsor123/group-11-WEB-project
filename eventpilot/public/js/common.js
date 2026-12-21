/*
  common.js - פונקציות עזר משותפות לכל עמודי הניהול:
  בדיקת התחברות, טעינת האירוע הנוכחי, תפריט הניווט והודעות למשתמש.
*/

const STATUS_LABELS = {
  pending: "טרם השיב",
  attending: "אישר הגעה",
  declined: "לא מגיע"
};

const PAYMENT_LABELS = {
  unpaid: "לא שולם",
  partial: "שולם חלקית",
  paid: "שולם",
  overpaid: "שולם ביתר"
};

/*
  אייקונים: כל אייקון הוא קו (path) של SVG בגודל 24x24.
  הם מוגדרים כאן במקום אחד, ונוספים לעמוד במקום כל אלמנט עם data-icon.
  הצבע נלקח מצבע הטקסט (currentColor), כך שאותו אייקון מתאים גם לתפריט הכהה וגם לכרטיס בהיר.
*/
const ICONS = {
  calendar: "M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4",
  home: "M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z",
  users: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M2 21v-1a7 7 0 0 1 14 0v1 M16 3.5a4 4 0 0 1 0 7 M22 21v-1a6 6 0 0 0-4-5.6",
  wallet: "M3 6h16v14H3z M3 6l12-3v3 M15 13h2",
  table: "M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8z M10 2h4v3h-4z M10 19h4v3h-4z M2 10h3v4H2z M19 10h3v4h-3z",
  check: "M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20z M8 12l3 3 5-6",
  clock: "M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20z M12 7v5l3 2",
  cancel: "M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20z M15 9l-6 6 M9 9l6 6",
  briefcase: "M3 7h18v13H3z M8 7V4h8v3 M3 13h18",
  pin: "M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z M12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  tag: "M3 3h8l10 10-8 8L3 11z M7.5 7.5h.01",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21a8 8 0 0 1 16 0",
  list: "M9 6h12 M9 12h12 M9 18h12 M4 6h.01 M4 12h.01 M4 18h.01",
  heart: "M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z",
  smile: "M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20z M8 14s1.5 2 4 2 4-2 4-2 M9 9.5h.01 M15 9.5h.01",
  plus: "M12 5v14 M5 12h14",
  minus: "M5 12h14",
  send: "M22 2 11 13 M22 2l-7 20-4-9-9-4z"
};

// ממלא כל <span data-icon="..."> בעמוד באייקון המתאים, בעזרת innerHTML
function renderIcons() {
  const elements = document.querySelectorAll("[data-icon]");
  for (const element of elements) {
    const name = element.getAttribute("data-icon");
    element.classList.add("icon");
    element.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + ICONS[name] + '"></path></svg>';
  }
}

/*
  מעדכן פס התקדמות: הרוחב לפי היחס בין value ל-max (עד 100%).
  חריגה מ-max צובעת באדום. אם warnWhenNear - גם 85% ומעלה נצבע בכתום.
*/
function setProgress(bar, value, max, warnWhenNear) {
  const percent = max > 0 ? Math.round((value / max) * 100) : 0;
  bar.style.width = Math.min(percent, 100) + "%";
  // מחליפים רק את מחלקת המצב, כדי לשמור מחלקות אחרות של הפס (למשל light)
  bar.classList.remove("near", "over");
  if (value > max) {
    bar.classList.add("over");
  } else if (warnWhenNear && percent >= 85) {
    bar.classList.add("near");
  }
  return percent;
}

function getUrlParam(name) {
  return new URLSearchParams(window.location.search).get(name);
}

function formatMoney(amount) {
  return "₪" + Number(amount).toLocaleString("he-IL");
}

// הופך 2026-12-31 ל-31/12/2026
function formatDate(dateText) {
  const parts = dateText.split("-");
  return parts[2] + "/" + parts[1] + "/" + parts[0];
}

// יוצר אלמנט עם מחלקה וטקסט. שימוש ב-textContent מונע הזרקת HTML מקלט המשתמש.
function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) {
    element.className = className;
  }
  if (text !== undefined) {
    element.textContent = text;
  }
  return element;
}

// תא בטבלה. data-label משמש את ה-CSS להצגת שם העמודה בטלפון נייד.
function createCell(label, content) {
  const cell = document.createElement("td");
  cell.setAttribute("data-label", label);
  if (content instanceof Node) {
    cell.appendChild(content);
  } else {
    cell.textContent = content;
  }
  return cell;
}

// מציג הודעת הצלחה / שגיאה / אזהרה באזור ההודעות של העמוד
function showMessage(element, text, type) {
  element.textContent = text;
  element.className = "message " + type;
  element.hidden = false;
}

function hideMessage(element) {
  element.hidden = true;
  element.textContent = "";
}

// אם אין משתמש מחובר - חוזרים לעמוד הכניסה. מחזיר את המשתמש, או null.
async function requireLogin() {
  const user = await getCurrentUser();
  if (!user) {
    window.location.href = "index.html";
    return null;
  }
  return user;
}

/*
  טוען מהשרת את האירוע לפי הפרמטר event שבכתובת.
  השרת מחזיר את האירוע רק אם הוא שייך למשתמש המחובר - כך מארגן אחד לא יכול לראות אירוע של מארגן אחר.
*/
async function requireEvent() {
  const eventId = getUrlParam("event");
  const result = eventId ? await getEvent(eventId) : null;
  if (!result || !result.ok) {
    window.location.href = "events.html";
    return null;
  }
  return result.data;
}

/*
  מציג את תוצאת הפעולה מהשרת: הודעת שגיאה אם נכשלה, או הודעת הצלחה.
  מחזיר true אם הפעולה הצליחה.
*/
function showResult(element, result, successText) {
  if (!result.ok) {
    showMessage(element, result.error, "error");
    return false;
  }
  if (successText) {
    showMessage(element, successText, "success");
  }
  return true;
}

/*
  בזמן שבקשה לשרת בדרך - הכפתור מושבת, כדי שלחיצה כפולה לא תשלח את הטופס פעמיים.
  action היא פונקציה async. מחזיר את מה שהיא מחזירה.
*/
async function whileSending(button, action) {
  button.disabled = true;
  try {
    return await action();
  } finally {
    button.disabled = false;
  }
}

// מגדיר את הכותרת העליונה: שם המשתמש, כפתור יציאה, תפריט נייד וקישורי האירוע
// ראשי התיבות של שם, למשל "דנה לוי" -> "דל"
function getInitials(name) {
  return name.trim().split(/\s+/).slice(0, 2).map(function (word) { return word[0]; }).join("");
}

function setupHeader(user, event) {
  document.getElementById("user-name").textContent = user.name;
  document.getElementById("user-avatar").textContent = getInitials(user.name);

  document.getElementById("logout-button").addEventListener("click", async function () {
    await logoutUser();
    window.location.href = "index.html";
  });

  const nav = document.getElementById("main-nav");
  const menuButton = document.getElementById("menu-button");
  menuButton.addEventListener("click", function () {
    nav.classList.toggle("open");
  });

  if (event) {
    // כל קישור בתפריט מקבל את מזהה האירוע, כדי שנישאר באותו אירוע במעבר בין עמודים
    nav.querySelectorAll("a[data-event-link]").forEach(function (link) {
      link.href = link.getAttribute("href") + "?event=" + event.id;
    });
    document.getElementById("event-name").textContent = event.name;
    document.title = event.name + " | EventPilot";
  }
}

// האייקונים שכתובים ישירות ב-HTML (תפריט, כרטיסים) נוספים מיד כשהקובץ נטען
renderIcons();
