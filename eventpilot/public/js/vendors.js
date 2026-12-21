/*
  vendors.js - עמוד "ספקים ותקציב": הוספה ועריכה של ספקים, עדכון תשלומים וסיכום מול התקציב
*/

let currentUser = null;
let currentEvent = null;
// הסיכום האחרון שהתקבל מהשרת. משמש לתצוגה המקדימה בזמן הקלדת עלות.
let lastSummary = null;
// הספק שנערך כרגע בטופס, או null כשהטופס במצב הוספה
let editingVendor = null;

const pageMessage = document.getElementById("page-message");
const vendorForm = document.getElementById("vendor-form");
const vendorsBody = document.getElementById("vendors-body");
const plannedInput = document.getElementById("vendor-planned");
const actualInput = document.getElementById("vendor-actual");
const preview = document.getElementById("vendor-preview");
const vendorSubmit = document.getElementById("vendor-submit");
const cancelVendorEdit = document.getElementById("cancel-vendor-edit");

// סטטוס התשלום לא נשלח מכאן: השרת מחשב אותו לפי הסכומים

// מעתיק את מצב הצבע של פס (near / over) לסימן שלו במקרא
function matchLegendColor(swatch, bar) {
  swatch.classList.toggle("near", bar.classList.contains("near"));
  swatch.classList.toggle("over", bar.classList.contains("over"));
}

function renderBudget(summary) {

  document.getElementById("budget-total").textContent = formatMoney(summary.budget);
  document.getElementById("budget-planned").textContent = formatMoney(summary.plannedCost);
  document.getElementById("budget-actual").textContent = formatMoney(summary.actualCost);

  // כשיש חריגה מציגים "חריגה" עם הסכום שמעבר לתקציב, במקום יתרה שלילית
  const remaining = document.getElementById("budget-remaining");
  document.getElementById("budget-remaining-label").textContent = summary.overBudget ? "חריגה" : "יתרה";
  remaining.textContent = formatMoney(Math.abs(summary.remaining));
  remaining.className = summary.overBudget ? "danger-text" : "success-text";

  // פס בשתי שכבות: כל העלויות (בהיר) ומה שכבר שולם (כהה), ביחס לתקציב
  const costBar = document.getElementById("budget-bar");
  const paidBar = document.getElementById("budget-paid-bar");
  const costPercent = setProgress(costBar, summary.totalCost, summary.budget, true);
  const paidPercent = setProgress(paidBar, summary.actualCost, summary.budget, true);

  // הצבעים במקרא זהים לצבעי הפס (ירוק, כתום או אדום)
  matchLegendColor(document.getElementById("cost-swatch"), costBar);
  matchLegendColor(document.getElementById("paid-swatch"), paidBar);
  document.getElementById("budget-bar-label").setAttribute("title",
    "העלויות הן " + costPercent + "% מהתקציב, ומתוכן שולמו " + paidPercent + "% מהתקציב");

  const alert = document.getElementById("budget-alert");
  if (summary.overBudget) {
    alert.textContent = "חריגה מהתקציב: העלויות גבוהות ב-" +
      formatMoney(-summary.remaining) + " מהתקציב שהוגדר.";
    alert.hidden = false;
  } else {
    alert.hidden = true;
  }
}

// שדה לעדכון הסכום ששולם, ישירות בתוך הטבלה
function createActualCostInput(vendor) {
  const input = document.createElement("input");
  input.type = "number";
  input.min = "0";
  input.max = String(MAX_AMOUNT);
  input.step = "1";
  input.value = vendor.actualCost;
  input.className = "table-input";
  input.setAttribute("title", "סכום ששולם ל" + vendor.name);

  input.addEventListener("change", async function () {
    if (!isValidAmount(input.value)) {
      showMessage(pageMessage, "הסכום ששולם חייב להיות מספר שלם בין 0 ל-" + formatMoney(MAX_AMOUNT) + ".", "error");
      input.value = vendor.actualCost;
      return;
    }
    const actualCost = Number(input.value);
    // תשלום מעל העלות המתוכננת הוא לרוב טעות הקלדה (למשל אפס מיותר), ולכן מבקשים אישור.
    // לפעמים זה נכון - למשל תוספות שהוזמנו מהספק - ואז המארגן מאשר.
    if (actualCost > vendor.plannedCost) {
      const approved = window.confirm("הסכום ששולם ל" + vendor.name + " (" + formatMoney(actualCost) +
        ") גבוה מהעלות המתוכננת (" + formatMoney(vendor.plannedCost) + "). לשמור בכל זאת?");
      if (!approved) {
        input.value = vendor.actualCost;
        return;
      }
    }
    // PUT /api/events/:eventId/vendors/:id - שולחים את כל פרטי הספק עם הסכום החדש
    const result = await updateVendor(currentEvent.id, vendor.id, {
      name: vendor.name,
      service: vendor.service,
      plannedCost: vendor.plannedCost,
      actualCost: actualCost
    });
    if (!showResult(pageMessage, result)) {
      input.value = vendor.actualCost;
      return;
    }
    await renderAll();
    if (actualCost > vendor.plannedCost) {
      showMessage(pageMessage, "שימו לב: שולם ל" + vendor.name + " יותר מהעלות המתוכננת.", "warning");
    } else {
      showMessage(pageMessage, "התשלום ל" + vendor.name + " עודכן.", "success");
    }
  });
  return input;
}

function createVendorRow(vendor) {
  const row = document.createElement("tr");
  row.appendChild(createCell("ספק", vendor.name));
  row.appendChild(createCell("שירות", vendor.service));
  row.appendChild(createCell("עלות מתוכננת", formatMoney(vendor.plannedCost)));
  row.appendChild(createCell("שולם בפועל", createActualCostInput(vendor)));

  const badgeType = { unpaid: "neutral", partial: "warning", paid: "success", overpaid: "danger" }[vendor.paymentStatus];
  row.appendChild(createCell("סטטוס תשלום",
    createElement("span", "badge " + badgeType, PAYMENT_LABELS[vendor.paymentStatus])));

  const deleteButton = createElement("button", "button ghost small danger-text", "מחיקה");
  deleteButton.type = "button";
  deleteButton.setAttribute("title", "מחיקת הספק " + vendor.name);
  deleteButton.addEventListener("click", async function () {
    if (!window.confirm("למחוק את הספק " + vendor.name + "?")) {
      return;
    }
    const result = await deleteVendor(currentEvent.id, vendor.id);
    if (showResult(pageMessage, result, "הספק נמחק.")) {
      if (editingVendor && editingVendor.id === vendor.id) {
        setFormMode(null);
      }
      await renderAll();
    }
  });

  const editButton = createElement("button", "button ghost small", "עריכה");
  editButton.type = "button";
  editButton.setAttribute("title", "עריכת הספק " + vendor.name);
  editButton.addEventListener("click", function () {
    setFormMode(vendor);
  });

  const actions = createElement("div", "row-actions");
  actions.appendChild(editButton);
  actions.appendChild(deleteButton);
  row.appendChild(createCell("פעולות", actions));
  return row;
}

function renderVendors(vendors) {
  vendorsBody.innerHTML = "";
  vendors.forEach(function (vendor) {
    vendorsBody.appendChild(createVendorRow(vendor));
  });
  document.getElementById("empty-state").hidden = vendors.length > 0;
}

// טוען מהשרת את הסיכום ואת הספקים, ומציג אותם מחדש
async function renderAll() {
  const results = await Promise.all([getEventSummary(currentEvent.id), getVendors(currentEvent.id)]);
  if (!showResult(pageMessage, results[0]) || !showResult(pageMessage, results[1])) {
    return;
  }
  lastSummary = results[0].data;
  renderBudget(lastSummary);
  renderVendors(results[1].data);
}

/*
  הטופס משמש גם להוספה וגם לעריכה.
  vendor = null: מצב הוספה. אחרת - הטופס מתמלא בפרטי הספק ונשמר כעדכון.
*/
function setFormMode(vendor) {
  editingVendor = vendor;
  clearFormErrors(vendorForm);
  if (vendor) {
    document.getElementById("vendor-name").value = vendor.name;
    document.getElementById("vendor-service").value = vendor.service;
    plannedInput.value = vendor.plannedCost;
    actualInput.value = vendor.actualCost;
    document.getElementById("vendor-form-title").textContent = "עריכת הספק " + vendor.name;
    vendorSubmit.textContent = "שמירת שינויים";
    cancelVendorEdit.hidden = false;
    vendorForm.scrollIntoView({ behavior: "smooth", block: "center" });
    document.getElementById("vendor-name").focus({ preventScroll: true });
  } else {
    vendorForm.reset();
    document.getElementById("vendor-form-title").textContent = "הוספת ספק";
    vendorSubmit.textContent = "הוספת ספק";
    cancelVendorEdit.hidden = true;
  }
  updatePreview();
}

// תוך כדי הקלדת העלות - מראים מה תהיה היתרה אם הספק יתווסף
function updatePreview() {
  if (!isValidAmount(plannedInput.value)) {
    preview.textContent = "";
    preview.className = "hint preview";
    return;
  }
  if (!lastSummary) {
    return;
  }
  // בעריכה - העלות הקודמת של הספק כבר כלולה בסיכום, ולכן מחשבים רק את ההפרש
  const previousCost = editingVendor ? Math.max(editingVendor.plannedCost, editingVendor.actualCost) : 0;
  const newCost = Math.max(Number(plannedInput.value), isValidAmount(actualInput.value) ? Number(actualInput.value) : 0);
  const remainingAfter = lastSummary.remaining + previousCost - newCost;
  if (remainingAfter < 0) {
    preview.textContent = (editingVendor ? "אחרי השינוי" : "אם תוסיפו את הספק הזה,") +
      " תחרגו מהתקציב ב-" + formatMoney(-remainingAfter) + ".";
    preview.className = "hint preview danger-text";
  } else {
    preview.textContent = (editingVendor ? "אחרי השינוי" : "אחרי הוספת הספק") +
      " תישאר יתרה של " + formatMoney(remainingAfter) + ".";
    preview.className = "hint preview success-text";
  }
}

async function handleSubmitVendor(submitEvent) {
  submitEvent.preventDefault();
  const name = document.getElementById("vendor-name");
  const service = document.getElementById("vendor-service");

  const valid = runChecks(vendorForm, [
    { input: name, valid: isValidName(name.value), message: "יש להזין שם ספק (לפחות 2 תווים)." },
    { input: service, valid: service.value.trim().length >= 2, message: "יש להזין סוג שירות." },
    { input: plannedInput, valid: isValidAmount(plannedInput.value) && Number(plannedInput.value) > 0, message: "העלות המתוכננת חייבת להיות מספר שלם בין 1 ל-" + formatMoney(MAX_AMOUNT) + "." },
    { input: actualInput, valid: isValidAmount(actualInput.value), message: "הסכום ששולם חייב להיות מספר שלם בין 0 ל-" + formatMoney(MAX_AMOUNT) + "." },
    // בספק חדש מזינים את שני הסכומים יחד, ולכן תשלום מעל העלות הוא טעות שאפשר לתקן מיד.
    // בעריכה זה מותר (למשל תוספות שהוזמנו), אחרי אישור של המארגן.
    { input: actualInput, valid: editingVendor !== null || Number(actualInput.value) <= Number(plannedInput.value), message: "הסכום ששולם לא יכול להיות גבוה מהעלות המתוכננת." }
  ]);
  if (!valid) {
    return;
  }

  const details = {
    name: name.value.trim(),
    service: service.value.trim(),
    plannedCost: Number(plannedInput.value),
    actualCost: Number(actualInput.value)
  };
  if (editingVendor && details.actualCost > details.plannedCost) {
    const approved = window.confirm("הסכום ששולם (" + formatMoney(details.actualCost) +
      ") גבוה מהעלות המתוכננת (" + formatMoney(details.plannedCost) + "). לשמור בכל זאת?");
    if (!approved) {
      return;
    }
  }

  const isEdit = editingVendor !== null;
  // POST לספק חדש, PUT לעדכון ספק קיים
  const result = await whileSending(vendorSubmit, function () {
    return isEdit
      ? updateVendor(currentEvent.id, editingVendor.id, details)
      : addVendor(currentEvent.id, details);
  });
  if (!showResult(pageMessage, result)) {
    return;
  }

  setFormMode(null);
  await renderAll();

  const action = isEdit ? " עודכן" : " נוסף";
  if (lastSummary && lastSummary.overBudget) {
    showMessage(pageMessage, "הספק " + result.data.name + action + ", אבל העלויות חורגות עכשיו מהתקציב.", "warning");
  } else {
    showMessage(pageMessage, "הספק " + result.data.name + action + ".", "success");
  }
}

async function initPage() {
  currentUser = await requireLogin();
  currentEvent = currentUser ? await requireEvent() : null;
  if (!currentEvent) {
    return;
  }
  setupHeader(currentUser, currentEvent);
  await renderAll();

  vendorForm.addEventListener("submit", handleSubmitVendor);
  cancelVendorEdit.addEventListener("click", function () {
    setFormMode(null);
  });
  plannedInput.addEventListener("input", updatePreview);
  actualInput.addEventListener("input", updatePreview);
}

initPage();
