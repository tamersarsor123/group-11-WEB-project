/*
  event.js - עמוד "האירוע שלי": תמונת מצב, התראות, עריכת פרטים ומשימות
*/

let currentUser = null;
let currentEvent = null;
// המשימה שנערכת כרגע בטופס, או null כשהטופס במצב הוספה
let editingTask = null;

const pageMessage = document.getElementById("page-message");
const alertsArea = document.getElementById("alerts");
const tasksList = document.getElementById("tasks-list");
const taskForm = document.getElementById("task-form");
const editSection = document.getElementById("edit-event-section");
const editForm = document.getElementById("edit-event-form");
const taskSubmit = document.getElementById("task-submit");
const cancelTaskEdit = document.getElementById("cancel-task-edit");

// כמה ימים נשארו מהיום עד תאריך (בפורמט 2026-12-31). שלילי אם התאריך עבר.
function daysUntil(dateText) {
  const dayMs = 24 * 60 * 60 * 1000;
  const today = new Date(todayString() + "T00:00:00");
  const target = new Date(dateText + "T00:00:00");
  return Math.round((target - today) / dayMs);
}

// כותרת האירוע: סוג, שם, פרטים וספירה לאחור
function renderEventDetails() {
  document.getElementById("event-name").textContent = currentEvent.name;
  document.getElementById("detail-type").textContent = currentEvent.type;
  document.getElementById("detail-date").textContent = formatDate(currentEvent.date);
  document.getElementById("detail-location").textContent = currentEvent.location;
  document.getElementById("detail-deadline").textContent = formatDate(currentEvent.rsvpDeadline);

  const days = daysUntil(currentEvent.date);
  const number = document.getElementById("countdown-number");
  const label = document.getElementById("countdown-label");
  if (days > 1) {
    number.textContent = days;
    label.textContent = "ימים לאירוע";
  } else if (days === 1) {
    number.textContent = "מחר";
    label.textContent = "האירוע";
  } else if (days === 0) {
    number.textContent = "היום";
    label.textContent = "האירוע";
  } else {
    number.textContent = "✓";
    label.textContent = "האירוע הסתיים";
  }
}

/*
  גרף עוגה של סטטוסי ההזמנות.
  conic-gradient מצייר עיגול שבו כל צבע תופס זווית לפי האחוז שלו:
  ירוק = אישרו, כתום = טרם השיבו, אדום = לא מגיעים.
*/
function renderRsvpChart(summary) {
  const total = summary.invitationsCount;
  const attending = total - summary.pendingInvitations - summary.declinedInvitations;
  const attendingEnd = total ? (attending / total) * 100 : 0;
  const pendingEnd = total ? ((attending + summary.pendingInvitations) / total) * 100 : 0;

  const donut = document.getElementById("rsvp-donut");
  donut.style.background = total
    ? "conic-gradient(var(--bar-green) 0 " + attendingEnd + "%, var(--amber) " + attendingEnd + "% " +
      pendingEnd + "%, var(--bar-red) " + pendingEnd + "% 100%)"
    : "var(--track)";
  donut.setAttribute("title", attending + " אישרו הגעה, " + summary.pendingInvitations +
    " טרם השיבו, " + summary.declinedInvitations + " לא מגיעים");

  document.getElementById("donut-total").textContent = total;
  document.getElementById("legend-attending").textContent = attending;
  document.getElementById("legend-pending").textContent = summary.pendingInvitations;
  document.getElementById("legend-declined").textContent = summary.declinedInvitations;
}

// מעדכן את כרטיסי הסיכום ואת ההתראות לפי הנתונים העדכניים
async function renderSummary() {
  // שתי בקשות במקביל: הסיכום של האירוע ורשימת הספקים
  const results = await Promise.all([getEventSummary(currentEvent.id), getVendors(currentEvent.id)]);
  if (!showResult(pageMessage, results[0]) || !showResult(pageMessage, results[1])) {
    return;
  }
  const summary = results[0].data;
  const vendors = results[1].data;

  // משתתפים: כמה אישרו מתוך המתוכנן. מעבר למתוכנן - הפס אדום
  document.getElementById("stat-confirmed").textContent = summary.confirmedGuests;
  document.getElementById("stat-confirmed-note").textContent =
    "אישרו מתוך " + currentEvent.plannedGuests + " מתוכננים · " +
    summary.pendingInvitations + " הזמנות טרם השיבו";
  setProgress(document.getElementById("stat-guests-bar"), summary.confirmedGuests, currentEvent.plannedGuests, false);

  // תקציב: העלויות המתוכננות מתוך התקציב. קרוב לתקציב - כתום, חריגה - אדום
  document.getElementById("stat-planned").textContent = formatMoney(summary.totalCost);
  document.getElementById("stat-planned-note").textContent =
    "עלויות מתוך " + formatMoney(summary.budget) + " · שולם " + formatMoney(summary.actualCost);
  setProgress(document.getElementById("stat-budget-bar"), summary.totalCost, summary.budget, true);
  setProgress(document.getElementById("stat-paid-bar"), summary.actualCost, summary.budget, true);

  const paidVendors = vendors.filter(function (vendor) {
    return vendor.paymentStatus === "paid" || vendor.paymentStatus === "overpaid";
  }).length;
  document.getElementById("stat-vendors").textContent = vendors.length;
  document.getElementById("stat-vendors-note").textContent = paidVendors + " שולמו במלואם";

  document.getElementById("stat-seated").textContent = summary.seatedGuests + " / " + summary.confirmedGuests;

  renderRsvpChart(summary);

  alertsArea.innerHTML = "";
  if (summary.overBudget) {
    alertsArea.appendChild(createElement("p", "message error",
      "חריגה מהתקציב: העלויות גבוהות ב-" + formatMoney(-summary.remaining) + " מהתקציב."));
  }
  if (summary.overCapacity) {
    alertsArea.appendChild(createElement("p", "message warning",
      "מספר המאשרים (" + summary.confirmedGuests + ") גבוה ממספר המשתתפים המתוכנן (" +
      currentEvent.plannedGuests + ")."));
  }
  // אורח הגדיל את מספר המגיעים והשולחן שלו כבר לא הספיק - השיבוץ בוטל
  if (summary.reseatNeeded > 0) {
    alertsArea.appendChild(createElement("p", "message warning",
      "הזמנות שהשיבוץ שלהן לשולחן בוטל כי מספר המגיעים גדל: " + summary.reseatNeeded +
      ". יש לשבץ אותן מחדש בעמוד סידורי ישיבה."));
  }
  if (currentEvent.rsvpDeadline < todayString()) {
    alertsArea.appendChild(createElement("p", "message warning",
      "המועד האחרון לאישור הגעה עבר. אורחים כבר לא יכולים לענות דרך הקישור."));
  }
}

function createTaskItem(task) {
  const item = createElement("li", task.done ? "task done" : "task");

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.id = "task-" + task.id;
  checkbox.checked = task.done;
  checkbox.addEventListener("change", async function () {
    // PUT /api/events/:eventId/tasks/:id - מסמנים את המשימה כבוצעה או כפתוחה
    const result = await updateTask(currentEvent.id, task.id,
      { title: task.title, dueDate: task.dueDate, done: checkbox.checked });
    showResult(pageMessage, result);
    await refreshTasksAndSummary();
  });

  const label = createElement("label", "task-title", task.title);
  label.htmlFor = checkbox.id;

  const isLate = !task.done && task.dueDate < todayString();
  const date = createElement("span", isLate ? "badge danger" : "badge neutral",
    (isLate ? "באיחור · " : "") + formatDate(task.dueDate));

  const deleteButton = createElement("button", "button ghost small danger-text", "מחיקה");
  deleteButton.type = "button";
  deleteButton.setAttribute("title", "מחיקת המשימה " + task.title);
  deleteButton.addEventListener("click", async function () {
    const result = await deleteTask(currentEvent.id, task.id);
    if (showResult(pageMessage, result, "המשימה נמחקה.")) {
      if (editingTask && editingTask.id === task.id) {
        setTaskFormMode(null);
      }
      await refreshTasksAndSummary();
    }
  });

  const editButton = createElement("button", "button ghost small", "עריכה");
  editButton.type = "button";
  editButton.setAttribute("title", "עריכת המשימה " + task.title);
  editButton.addEventListener("click", function () {
    setTaskFormMode(task);
  });

  item.appendChild(checkbox);
  item.appendChild(label);
  item.appendChild(date);
  item.appendChild(editButton);
  item.appendChild(deleteButton);
  return item;
}

async function renderTasks() {
  // השרת מחזיר את המשימות כבר ממוינות: פתוחות קודם, ובתוך כל קבוצה לפי תאריך יעד
  const result = await getTasks(currentEvent.id);
  if (!showResult(pageMessage, result)) {
    return;
  }
  const tasks = result.data;

  tasksList.innerHTML = "";
  tasks.forEach(function (task) {
    tasksList.appendChild(createTaskItem(task));
  });
  document.getElementById("tasks-empty").hidden = tasks.length > 0;

  const done = tasks.filter(function (task) { return task.done; }).length;
  const progress = document.getElementById("tasks-progress");
  progress.textContent = done + " מתוך " + tasks.length + " הושלמו";
  progress.hidden = tasks.length === 0;
}

async function refreshTasksAndSummary() {
  await Promise.all([renderTasks(), renderSummary()]);
}

/*
  הטופס של המשימות משמש גם להוספה וגם לעריכה.
  task = null: מצב הוספה. task = משימה: הטופס מתמלא בפרטים שלה ונשמר כעדכון.
*/
function setTaskFormMode(task) {
  editingTask = task;
  clearFormErrors(taskForm);
  if (task) {
    document.getElementById("task-title").value = task.title;
    document.getElementById("task-date").value = task.dueDate;
    taskSubmit.textContent = "שמירת שינויים";
    cancelTaskEdit.hidden = false;
    document.getElementById("task-title").focus();
  } else {
    taskForm.reset();
    taskSubmit.textContent = "הוספת משימה";
    cancelTaskEdit.hidden = true;
  }
}

async function handleTaskSubmit(submitEvent) {
  submitEvent.preventDefault();
  const title = document.getElementById("task-title");
  const date = document.getElementById("task-date");
  // בעריכה מותר להשאיר תאריך יעד שכבר עבר (משימה שהתאחרה), אבל לא לבחור תאריך חדש בעבר
  const keepsOldDate = editingTask !== null && date.value === editingTask.dueDate;

  const valid = runChecks(taskForm, [
    { input: title, valid: title.value.trim().length >= 2, message: "יש להזין תיאור משימה (לפחות 2 תווים)." },
    { input: date, valid: keepsOldDate || isTodayOrFuture(date.value), message: "יש לבחור תאריך יעד שאינו בעבר." },
    { input: date, valid: date.value <= currentEvent.date, message: "תאריך היעד חייב להיות עד תאריך האירוע." }
  ]);
  if (!valid) {
    return;
  }

  const result = await whileSending(taskSubmit, function () {
    if (editingTask) {
      return updateTask(currentEvent.id, editingTask.id,
        { title: title.value.trim(), dueDate: date.value, done: editingTask.done });
    }
    return addTask(currentEvent.id, title.value.trim(), date.value);
  });
  const successText = editingTask ? "המשימה עודכנה." : "המשימה נוספה.";
  if (!showResult(pageMessage, result, successText)) {
    return;
  }
  setTaskFormMode(null);
  await refreshTasksAndSummary();
}

function toggleEditForm(show) {
  editSection.hidden = !show;
  clearFormErrors(editForm);
  if (show) {
    document.getElementById("edit-location").value = currentEvent.location;
    document.getElementById("edit-budget").value = currentEvent.budget;
    document.getElementById("edit-guests").value = currentEvent.plannedGuests;
  }
}

async function handleEditEvent(submitEvent) {
  submitEvent.preventDefault();
  const place = document.getElementById("edit-location");
  const budget = document.getElementById("edit-budget");
  const guests = document.getElementById("edit-guests");

  const valid = runChecks(editForm, [
    { input: place, valid: place.value.trim().length >= 2, message: "יש להזין מיקום." },
    { input: budget, valid: isWholeNumberInRange(budget.value, 1, MAX_AMOUNT), message: "התקציב חייב להיות מספר שלם בין 1 ל-" + formatMoney(MAX_AMOUNT) + "." },
    { input: guests, valid: isWholeNumberInRange(guests.value, 1, 5000), message: "מספר המשתתפים חייב להיות בין 1 ל-5000." }
  ]);
  if (!valid) {
    return;
  }

  // PUT /api/events/:id
  const button = editForm.querySelector("button[type=submit]");
  const result = await whileSending(button, function () {
    return updateEvent(currentEvent.id, {
      location: place.value.trim(),
      budget: Number(budget.value),
      plannedGuests: Number(guests.value)
    });
  });
  if (!showResult(pageMessage, result)) {
    return;
  }
  currentEvent = result.data;
  toggleEditForm(false);
  renderEventDetails();
  await renderSummary();
  showMessage(pageMessage, "פרטי האירוע עודכנו.", "success");
}

async function initPage() {
  currentUser = await requireLogin();
  currentEvent = currentUser ? await requireEvent() : null;
  if (!currentEvent) {
    return;
  }
  setupHeader(currentUser, currentEvent);
  renderEventDetails();
  await refreshTasksAndSummary();

  taskForm.addEventListener("submit", handleTaskSubmit);
  cancelTaskEdit.addEventListener("click", function () {
    setTaskFormMode(null);
  });
  editForm.addEventListener("submit", handleEditEvent);
  document.getElementById("edit-event-button").addEventListener("click", function () {
    toggleEditForm(editSection.hidden);
  });
  document.getElementById("cancel-edit-button").addEventListener("click", function () {
    toggleEditForm(false);
  });
}

initPage();
