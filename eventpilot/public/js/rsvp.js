/*
  rsvp.js - עמוד אישור הגעה לאורח (השירות המרכזי של האפליקציה)

  האורח מגיע לעמוד דרך קישור אישי:  rsvp.html?token=XXXX
  אין צורך בהרשמה או בהתחברות. התשובה נשלחת לשרת, נשמרת ב-MySQL ומעדכנת את נתוני האירוע אצל המארגן.
*/

// NOTE_MAX_LENGTH מוגדר ב-validation.js. השרת בודק את אותו אורך שוב.

const token = getUrlParam("token");

const loadingSection = document.getElementById("loading-section");
const invalidSection = document.getElementById("invalid-section");
const formSection = document.getElementById("form-section");
const resultSection = document.getElementById("result-section");
const rsvpForm = document.getElementById("rsvp-form");
const formMessage = document.getElementById("form-message");
const answerYes = document.getElementById("answer-yes");
const answerNo = document.getElementById("answer-no");
const countField = document.getElementById("count-field");
const countInput = document.getElementById("guest-count");
const noteInput = document.getElementById("guest-note");
const noteCounter = document.getElementById("note-counter");

// ההזמנה והאירוע של האורח, כפי שהשרת החזיר אותם
let invitation = null;
let guestEvent = null;

function isDeadlinePassed() {
  return guestEvent.rsvpDeadline < todayString();
}

// שדה "כמה תגיעו" מוצג רק כשהאורח בוחר "מגיעים"
function updateCountVisibility() {
  countField.hidden = !answerYes.checked;
}

function updateNoteCounter() {
  noteCounter.textContent = noteInput.value.length + " / " + NOTE_MAX_LENGTH;
}

// כפתורי פלוס ומינוס: משנים את מספר המגיעים בצעד אחד, בין 1 למספר המוזמנים בהזמנה
function changeCount(step) {
  const current = parseInt(countInput.value, 10) || 0;
  const next = Math.min(Math.max(current + step, 1), invitation.invitedCount);
  countInput.value = next;
}

// ממלא את פרטי האירוע ואת התשובה הקודמת של האורח, אם יש
function showForm() {
  resultSection.hidden = true;
  formSection.hidden = false;
  formMessage.hidden = true;

  document.getElementById("event-title").textContent = guestEvent.name;
  document.getElementById("event-info").textContent =
    formatDate(guestEvent.date) + " · " + guestEvent.location;
  document.getElementById("greeting").textContent =
    "שלום " + invitation.contactName + ", ההזמנה שלכם כוללת עד " + invitation.invitedCount + " משתתפים.";

  countInput.max = invitation.invitedCount;
  document.getElementById("count-hint").textContent = "בין 1 ל-" + invitation.invitedCount;

  answerYes.checked = invitation.status === "attending";
  answerNo.checked = invitation.status === "declined";
  countInput.value = invitation.status === "attending" ? invitation.confirmedCount : invitation.invitedCount;
  noteInput.value = invitation.note;
  updateCountVisibility();
  updateNoteCounter();

  const currentAnswer = document.getElementById("current-answer");
  if (invitation.status === "attending") {
    currentAnswer.textContent = "כבר אישרתם הגעה של " + invitation.confirmedCount + " משתתפים. אפשר לעדכן את התשובה.";
    currentAnswer.hidden = false;
  } else if (invitation.status === "declined") {
    currentAnswer.textContent = "כבר עניתם שלא תגיעו. אפשר לעדכן את התשובה.";
    currentAnswer.hidden = false;
  } else {
    currentAnswer.hidden = true;
  }

  // אחרי המועד האחרון - מציגים הודעה ומסתירים את הטופס
  if (isDeadlinePassed()) {
    const closedMessage = document.getElementById("closed-message");
    closedMessage.textContent = "המועד האחרון לאישור הגעה (" +
      formatDate(guestEvent.rsvpDeadline) + ") עבר. לשינויים פנו ישירות למארגן האירוע.";
    closedMessage.hidden = false;
    currentAnswer.hidden = true;
    rsvpForm.hidden = true;
  }
}

// מוסיף שורה לפרטי התשובה: שם הפרט בעמודה אחת והערך שלו בעמודה השנייה
function addDetail(list, term, value) {
  list.appendChild(createElement("p", "detail-term", term));
  list.appendChild(createElement("p", "detail-value", value));
}

// מציג לאורח את התוצאה אחרי שהשרת שמר את התשובה
function showResult() {
  formSection.hidden = true;
  resultSection.hidden = false;

  const attending = invitation.status === "attending";
  document.getElementById("result-title").textContent = attending ? "תודה, נתראה באירוע!" : "תודה שעדכנתם";
  document.getElementById("result-text").textContent = attending
    ? "אישור ההגעה שלכם נשמר והועבר למארגן."
    : "רשמנו שלא תוכלו להגיע. התשובה הועברה למארגן.";

  const details = document.getElementById("result-details");
  details.innerHTML = "";
  addDetail(details, "אירוע", guestEvent.name);
  addDetail(details, "תאריך", formatDate(guestEvent.date));
  addDetail(details, "מיקום", guestEvent.location);
  addDetail(details, "תשובה", attending ? "מגיעים" : "לא מגיעים");
  if (attending) {
    addDetail(details, "מספר משתתפים", String(invitation.confirmedCount));
  }
  if (invitation.note) {
    addDetail(details, "הערה", invitation.note);
  }
  addDetail(details, "אפשר לשנות עד", formatDate(guestEvent.rsvpDeadline));
}

/*
  טיפול בשליחת הטופס:
  1. בדיקות קלט בדפדפן (נבחרה תשובה, כמות בטווח, אורך ההערה)
  2. שליחה לשרת בבקשת PUT /api/rsvp/:token. השרת בודק שוב ושומר ב-MySQL
  3. הצגת התוצאה, או הודעת השגיאה שהשרת החזיר
*/
async function handleSubmit(submitEvent) {
  submitEvent.preventDefault();
  formMessage.hidden = true;

  const answerChosen = answerYes.checked || answerNo.checked;
  const note = noteInput.value.trim();

  const checks = [
    { input: answerYes, valid: answerChosen, message: "יש לבחור אם אתם מגיעים או לא." },
    { input: noteInput, valid: note.length <= NOTE_MAX_LENGTH, message: "ההערה ארוכה מדי (עד " + NOTE_MAX_LENGTH + " תווים)." }
  ];
  // את הכמות בודקים רק אם האורח מגיע
  if (answerYes.checked) {
    checks.push({
      input: countInput,
      valid: isWholeNumberInRange(countInput.value, 1, invitation.invitedCount),
      message: "מספר המגיעים חייב להיות מספר שלם בין 1 ל-" + invitation.invitedCount + "."
    });
  }
  if (!runChecks(rsvpForm, checks)) {
    return;
  }

  const status = answerYes.checked ? "attending" : "declined";
  const count = answerYes.checked ? Number(countInput.value) : 0;
  setFormBusy(rsvpForm, true);
  const result = await submitRsvp(token, status, count, note);
  setFormBusy(rsvpForm, false);

  if (!result.ok) {
    formMessage.textContent = result.error;
    formMessage.hidden = false;
    return;
  }

  invitation = result.data.invitation;
  guestEvent = result.data.event;
  showResult();
}

// טוען מהשרת את ההזמנה לפי ה-token שבקישור
async function startPage() {
  const result = token ? await getRsvp(token) : { ok: false, status: 404 };
  loadingSection.hidden = true;

  if (!result.ok) {
    invalidSection.hidden = false;
    // קישור שלא קיים מקבל את ההודעה הרגילה. תקלה אחרת (למשל השרת כבוי) מוצגת כמו שהיא.
    if (result.status !== 404) {
      document.getElementById("invalid-title").textContent = "לא הצלחנו לטעון את ההזמנה";
      document.getElementById("invalid-text").textContent = result.error;
    }
    return;
  }

  invitation = result.data.invitation;
  guestEvent = result.data.event;
  showForm();

  answerYes.addEventListener("change", updateCountVisibility);
  answerNo.addEventListener("change", updateCountVisibility);
  noteInput.addEventListener("input", updateNoteCounter);
  document.getElementById("count-minus").addEventListener("click", function () { changeCount(-1); });
  document.getElementById("count-plus").addEventListener("click", function () { changeCount(1); });
  rsvpForm.addEventListener("submit", handleSubmit);
  document.getElementById("change-answer-button").addEventListener("click", showForm);
}

startPage();
