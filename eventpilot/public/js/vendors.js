/*
  vendors.js - עמוד "ספקים ותקציב": הוספה ועריכה של ספקים, עדכון תשלומים וסיכום מול התקציב
*/

let currentUser = null;
let currentEvent = null;
// הספק שעורכים עכשיו בטופס, או null כשהטופס מוסיף ספק חדש
let editingVendor = null;
// תמונת המצב האחרונה מהשרת. התצוגה המקדימה בטופס מחשבת לפיה את היתרה.
let lastSummary = null;

const pageMessage = document.getElementById("page-message");
const vendorForm = document.getElementById("vendor-form");
const vendorSubmit = document.getElementById("vendor-submit");
const cancelVendorEdit = document.getElementById("cancel-vendor-edit");
const vendorsBody = document.getElementById("vendors-body");
const nameInput = document.getElementById("vendor-name");
const serviceInput = document.getElementById("vendor-service");
const plannedInput = document.getElementById("vendor-planned");
const actualInput = document.getElementById("vendor-actual");
const preview = document.getElementById("vendor-preview");

// מעתיק את מצב הצבע של פס (near / over) לסימן שלו במקרא
function matchLegendColor(swatch, bar) {
  swatch.classList.toggle("near", bar.classList.contains("near"));
  swatch.classList.toggle("over", bar.classList.contains("over"));
}

async function renderBudget() {
  const result = await getEventSummary(currentEvent.id);
  if (!result.ok) {
    showMessage(pageMessage, result.error, "error");
    return;
  }
  const summary = result.data;
  lastSummary = summary;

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

// תשלום מעל העלות המתוכננת הוא לרוב טעות הקלדה (למשל אפס מיותר), ולכן מבקשים אישור.
// לפעמים זה נכון, למשל תוספות שהוזמנו מהספק, ואז המארגן מאשר.
function confirmOverpayment(vendorName, actualCost, plannedCost) {
  if (actualCost <= plannedCost) {
    return true;
  }
  return window.confirm("הסכום ששולם ל" + vendorName + " (" + formatMoney(actualCost) +
    ") גבוה מהעלות המתוכננת (" + formatMoney(plannedCost) + "). לשמור בכל זאת?");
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
    if (!confirmOverpayment(vendor.name, actualCost, vendor.plannedCost)) {
      input.value = vendor.actualCost;
      return;
    }
    // PUT שולח את כל פרטי הספק, ורק הסכום ששולם השתנה
    const result = await updateVendor(vendor.id, {
      name: vendor.name, service: vendor.service, plannedCost: vendor.plannedCost, actualCost: actualCost
    });
    await renderAll();
    if (!result.ok) {
      showMessage(pageMessage, result.error, "error");
    } else if (actualCost > vendor.plannedCost) {
      showMessage(pageMessage, "שימו לב: שולם ל" + vendor.name + " יותר מהעלות המתוכננת.", "warning");
    } else {
      showMessage(pageMessage, "התשלום ל" + vendor.name + " עודכן.", "success");
    }
  });
  return input;
}

function createActionButtons(vendor) {
  const wrapper = createElement("div", "row-actions");

  const editButton = createElement("button", "button ghost small", "עריכה");
  editButton.type = "button";
  editButton.setAttribute("title", "עריכת הספק " + vendor.name);
  editButton.addEventListener("click", function () {
    startVendorEdit(vendor);
  });

  const deleteButton = createElement("button", "button ghost small danger-text", "מחיקה");
  deleteButton.type = "button";
  deleteButton.setAttribute("title", "מחיקת הספק " + vendor.name);
  deleteButton.addEventListener("click", async function () {
    if (!window.confirm("למחוק את הספק " + vendor.name + "?")) {
      return;
    }
    const result = await deleteVendor(vendor.id);
    if (editingVendor && editingVendor.id === vendor.id) {
      stopVendorEdit();
    }
    await renderAll();
    if (result.ok) {
      showMessage(pageMessage, "הספק נמחק.", "success");
    } else {
      showMessage(pageMessage, result.error, "error");
    }
  });

  wrapper.appendChild(editButton);
  wrapper.appendChild(deleteButton);
  return wrapper;
}

function createVendorRow(vendor) {
  const row = document.createElement("tr");
  row.appendChild(createCell("ספק", vendor.name));
  row.appendChild(createCell("שירות", vendor.service));
  row.appendChild(createCell("עלות מתוכננת", formatMoney(vendor.plannedCost)));
  row.appendChild(createCell("שולם בפועל", createActualCostInput(vendor)));

  // סטטוס התשלום מחושב בשרת (שאילתת SQL עם CASE)
  const badgeType = { unpaid: "neutral", partial: "warning", paid: "success", overpaid: "danger" }[vendor.paymentStatus];
  row.appendChild(createCell("סטטוס תשלום",
    createElement("span", "badge " + badgeType, PAYMENT_LABELS[vendor.paymentStatus])));
  row.appendChild(createCell("פעולות", createActionButtons(vendor)));
  return row;
}

async function renderVendors() {
  const result = await getVendors(currentEvent.id);
  if (!result.ok) {
    showMessage(pageMessage, result.error, "error");
    return;
  }
  const vendors = result.data;
  vendorsBody.innerHTML = "";
  vendors.forEach(function (vendor) {
    vendorsBody.appendChild(createVendorRow(vendor));
  });
  document.getElementById("empty-state").hidden = vendors.length > 0;
}

async function renderAll() {
  await renderBudget();
  await renderVendors();
  updatePreview();
}

/*
  תוך כדי הקלדת הסכומים - מראים מה תהיה היתרה אחרי השמירה.
  העלות של ספק היא הגבוה מבין שני הסכומים: העלות המתוכננת או הסכום ששולם (כמו בחישוב בשרת).
  בעריכה, העלות הקודמת של הספק כבר כלולה ביתרה, ולכן מחזירים אותה לפני שמורידים את החדשה.
*/
function updatePreview() {
  if (!lastSummary || !isValidAmount(plannedInput.value)) {
    preview.textContent = "";
    preview.className = "hint preview";
    return;
  }
  const actual = isValidAmount(actualInput.value) ? Number(actualInput.value) : 0;
  const newCost = Math.max(Number(plannedInput.value), actual);
  const oldCost = editingVendor ? Math.max(editingVendor.plannedCost, editingVendor.actualCost) : 0;
  const remainingAfter = lastSummary.remaining + oldCost - newCost;
  const action = editingVendor ? "אם תשמרו את השינויים" : "אם תוסיפו את הספק הזה";
  if (remainingAfter < 0) {
    preview.textContent = action + ", תחרגו מהתקציב ב-" + formatMoney(-remainingAfter) + ".";
    preview.className = "hint preview danger-text";
  } else {
    preview.textContent = action + ", תישאר יתרה של " + formatMoney(remainingAfter) + ".";
    preview.className = "hint preview success-text";
  }
}

/*
  עריכת ספק: אותו טופס משמש גם להוספה וגם לעריכה.
  בלחיצה על "עריכה" הטופס מתמלא בפרטי הספק, והכפתור הופך ל"שמירת שינויים".
*/
function startVendorEdit(vendor) {
  editingVendor = vendor;
  clearFormErrors(vendorForm);
  document.getElementById("vendor-form-title").textContent = "עריכת הספק " + vendor.name;
  nameInput.value = vendor.name;
  serviceInput.value = vendor.service;
  plannedInput.value = vendor.plannedCost;
  actualInput.value = vendor.actualCost;
  vendorSubmit.textContent = "שמירת שינויים";
  cancelVendorEdit.hidden = false;
  updatePreview();
  nameInput.focus();
}

function stopVendorEdit() {
  editingVendor = null;
  vendorForm.reset();
  clearFormErrors(vendorForm);
  document.getElementById("vendor-form-title").textContent = "הוספת ספק";
  vendorSubmit.textContent = "הוספת ספק";
  cancelVendorEdit.hidden = true;
  updatePreview();
}

async function handleVendorSubmit(submitEvent) {
  submitEvent.preventDefault();

  const checks = [
    { input: nameInput, valid: isValidName(nameInput.value), message: "יש להזין שם ספק (לפחות 2 תווים)." },
    { input: serviceInput, valid: serviceInput.value.trim().length >= 2, message: "יש להזין סוג שירות." },
    { input: plannedInput, valid: isValidAmount(plannedInput.value) && Number(plannedInput.value) > 0, message: "העלות המתוכננת חייבת להיות מספר שלם בין 1 ל-" + formatMoney(MAX_AMOUNT) + "." },
    { input: actualInput, valid: isValidAmount(actualInput.value), message: "הסכום ששולם חייב להיות מספר שלם בין 0 ל-" + formatMoney(MAX_AMOUNT) + "." }
  ];
  // בספק חדש מזינים את שני הסכומים יחד, ולכן תשלום מעל העלות הוא טעות שאפשר לתקן מיד
  if (!editingVendor) {
    checks.push({ input: actualInput, valid: Number(actualInput.value) <= Number(plannedInput.value), message: "הסכום ששולם לא יכול להיות גבוה מהעלות המתוכננת." });
  }
  if (!runChecks(vendorForm, checks)) {
    return;
  }

  const details = {
    name: nameInput.value.trim(),
    service: serviceInput.value.trim(),
    plannedCost: Number(plannedInput.value),
    actualCost: Number(actualInput.value)
  };
  if (editingVendor && !confirmOverpayment(details.name, details.actualCost, details.plannedCost)) {
    return;
  }

  setFormBusy(vendorForm, true);
  let result;
  if (editingVendor) {
    result = await updateVendor(editingVendor.id, details);
  } else {
    result = await addVendor(currentEvent.id, details);
  }
  setFormBusy(vendorForm, false);
  if (!result.ok) {
    showMessage(pageMessage, result.error, "error");
    return;
  }

  const action = editingVendor ? " עודכן" : " נוסף";
  stopVendorEdit();
  await renderAll();
  if (lastSummary && lastSummary.overBudget) {
    showMessage(pageMessage, "הספק " + result.data.name + action + ", אבל העלויות חורגות עכשיו מהתקציב.", "warning");
  } else {
    showMessage(pageMessage, "הספק " + result.data.name + action + ".", "success");
  }
}

async function startPage() {
  currentUser = await requireLogin();
  if (!currentUser) {
    return;
  }
  currentEvent = await requireEvent();
  if (!currentEvent) {
    return;
  }
  setupHeader(currentUser, currentEvent);
  await renderAll();

  vendorForm.addEventListener("submit", handleVendorSubmit);
  cancelVendorEdit.addEventListener("click", stopVendorEdit);
  plannedInput.addEventListener("input", updatePreview);
  actualInput.addEventListener("input", updatePreview);
}

startPage();
