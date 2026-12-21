/*
  guests.js - עמוד "מוזמנים": הוספה ועריכה של הזמנות, חיפוש וסינון, עדכון סטטוס וקישור אישי לאורח
*/

let currentUser = null;
let currentEvent = null;
// ההזמנה שעורכים עכשיו בטופס, או null כשהטופס מוסיף הזמנה חדשה
let editingInvitation = null;
// מספר ההזמנות הכולל באירוע, מתמונת המצב האחרונה שהגיעה מהשרת
let totalInvitations = 0;
// מספר הבקשה האחרונה לרשימה. אם תשובה ישנה מגיעה אחרי חדשה (הקלדה מהירה בחיפוש), מתעלמים ממנה.
let listRequestNumber = 0;

const pageMessage = document.getElementById("page-message");
const invitationForm = document.getElementById("invitation-form");
const invitationSubmit = document.getElementById("invitation-submit");
const cancelInvitationEdit = document.getElementById("cancel-invitation-edit");
const invitationsBody = document.getElementById("invitations-body");
const searchInput = document.getElementById("search-input");
const statusFilter = document.getElementById("status-filter");

// בונה את הכתובת המלאה של עמוד אישור ההגעה עבור הזמנה
function buildRsvpLink(invitation) {
  return new URL("rsvp.html?token=" + invitation.token, window.location.href).href;
}

async function renderSummary() {
  const result = await getEventSummary(currentEvent.id);
  if (!result.ok) {
    showMessage(pageMessage, result.error, "error");
    return;
  }
  const summary = result.data;
  totalInvitations = summary.invitationsCount;
  document.getElementById("stat-invitations").textContent = summary.invitationsCount;
  document.getElementById("stat-confirmed").textContent = summary.confirmedGuests;
  document.getElementById("stat-pending").textContent = summary.pendingInvitations;
  document.getElementById("stat-declined").textContent = summary.declinedInvitations;
}

function createStatusSelect(invitation) {
  const select = document.createElement("select");
  select.className = "status-select status-" + invitation.status;
  select.setAttribute("title", "סטטוס הגעה של " + invitation.contactName);
  for (const status in STATUS_LABELS) {
    const option = createElement("option", "", STATUS_LABELS[status]);
    option.value = status;
    option.selected = status === invitation.status;
    select.appendChild(option);
  }

  select.addEventListener("change", async function () {
    showUpdateResult(invitation, await updateInvitationStatus(invitation.id, select.value));
  });
  return select;
}

/*
  תא "מגיעים". כשההזמנה במצב "אישר הגעה" זה שדה שהמארגן יכול לעדכן,
  למשל אורח שענה בטלפון שיגיעו רק חלק מהמוזמנים בהזמנה.
*/
function createConfirmedCountCell(invitation) {
  if (invitation.status !== "attending") {
    return "-";
  }
  const input = document.createElement("input");
  input.type = "number";
  input.min = "1";
  input.max = String(invitation.invitedCount);
  input.step = "1";
  input.value = invitation.confirmedCount;
  input.className = "table-input";
  input.setAttribute("title", "מספר המגיעים של " + invitation.contactName);

  input.addEventListener("change", async function () {
    if (!isWholeNumberInRange(input.value, 1, invitation.invitedCount)) {
      showMessage(pageMessage, "מספר המגיעים חייב להיות מספר שלם בין 1 ל-" + invitation.invitedCount + ".", "error");
      input.value = invitation.confirmedCount;
      return;
    }
    showUpdateResult(invitation, await updateInvitationStatus(invitation.id, "attending", Number(input.value)));
  });
  return input;
}

// מציג למארגן את תוצאת העדכון הידני (סטטוס או מספר מגיעים)
async function showUpdateResult(invitation, result) {
  await renderAll();
  if (!result.ok) {
    showMessage(pageMessage, result.error, "error");
  } else if (result.data.seatingCancelled) {
    showMessage(pageMessage, "ההזמנה של " + invitation.contactName + " עודכנה. השיבוץ שלה לשולחן בוטל.", "warning");
  } else {
    showMessage(pageMessage, "ההזמנה של " + invitation.contactName + " עודכנה.", "success");
  }
}

function createLinkButtons(invitation) {
  const wrapper = createElement("div", "row-actions");
  const link = buildRsvpLink(invitation);

  // מציג את הקישור האישי בהודעה בראש העמוד, כדי שהמארגן יעתיק וישלח אותו לאורח
  const copyButton = createElement("button", "button ghost small", "הצגת קישור");
  copyButton.type = "button";
  copyButton.setAttribute("title", "הקישור האישי של " + invitation.contactName);
  copyButton.addEventListener("click", function () {
    showMessage(pageMessage, "הקישור האישי של " + invitation.contactName + ": " + link, "success");
  });

  const openLink = createElement("a", "button ghost small", "פתיחה");
  openLink.href = link;
  openLink.target = "_blank";
  openLink.rel = "noopener";

  wrapper.appendChild(copyButton);
  wrapper.appendChild(openLink);
  return wrapper;
}

function createActionButtons(invitation) {
  const wrapper = createElement("div", "row-actions");

  const editButton = createElement("button", "button ghost small", "עריכה");
  editButton.type = "button";
  editButton.setAttribute("title", "עריכת ההזמנה של " + invitation.contactName);
  editButton.addEventListener("click", function () {
    startInvitationEdit(invitation);
  });

  const deleteButton = createElement("button", "button ghost small danger-text", "מחיקה");
  deleteButton.type = "button";
  deleteButton.setAttribute("title", "מחיקת ההזמנה של " + invitation.contactName);
  deleteButton.addEventListener("click", async function () {
    if (!window.confirm("למחוק את ההזמנה של " + invitation.contactName + "?")) {
      return;
    }
    const result = await deleteInvitation(invitation.id);
    if (editingInvitation && editingInvitation.id === invitation.id) {
      stopInvitationEdit();
    }
    await renderAll();
    if (result.ok) {
      showMessage(pageMessage, "ההזמנה נמחקה.", "success");
    } else {
      showMessage(pageMessage, result.error, "error");
    }
  });

  wrapper.appendChild(editButton);
  wrapper.appendChild(deleteButton);
  return wrapper;
}

function createInvitationRow(invitation) {
  const row = document.createElement("tr");
  row.appendChild(createCell("שם", invitation.contactName));
  row.appendChild(createCell("טלפון", invitation.phone));
  row.appendChild(createCell("מוזמנים", invitation.invitedCount));
  row.appendChild(createCell("מגיעים", createConfirmedCountCell(invitation)));
  row.appendChild(createCell("סטטוס", createStatusSelect(invitation)));
  row.appendChild(createCell("קישור אישי", createLinkButtons(invitation)));
  row.appendChild(createCell("פעולות", createActionButtons(invitation)));
  return row;
}

// מבקש מהשרת רק את ההזמנות שמתאימות לחיפוש ולסינון (השרת מחפש עם LIKE)
async function renderInvitations() {
  listRequestNumber += 1;
  const myRequest = listRequestNumber;
  const result = await getInvitations(currentEvent.id, searchInput.value.trim(), statusFilter.value);
  if (myRequest !== listRequestNumber) {
    return;
  }
  if (!result.ok) {
    showMessage(pageMessage, result.error, "error");
    return;
  }
  const visible = result.data;

  invitationsBody.innerHTML = "";
  visible.forEach(function (invitation) {
    invitationsBody.appendChild(createInvitationRow(invitation));
  });

  document.getElementById("results-count").textContent =
    "מוצגות " + visible.length + " מתוך " + totalInvitations + " הזמנות";
  document.getElementById("empty-state").hidden = visible.length > 0;
}

async function renderAll() {
  await renderSummary();
  await renderInvitations();
}

/*
  עריכת הזמנה: אותו טופס משמש גם להוספה וגם לעריכה.
  בלחיצה על "עריכה" הטופס מתמלא בפרטי ההזמנה, והכפתור הופך ל"שמירת שינויים".
*/
function startInvitationEdit(invitation) {
  editingInvitation = invitation;
  clearFormErrors(invitationForm);
  document.getElementById("invitation-form-title").textContent = "עריכת ההזמנה של " + invitation.contactName;
  document.getElementById("contact-name").value = invitation.contactName;
  document.getElementById("contact-phone").value = invitation.phone;
  document.getElementById("invited-count").value = invitation.invitedCount;
  invitationSubmit.textContent = "שמירת שינויים";
  cancelInvitationEdit.hidden = false;
  document.getElementById("contact-name").focus();
}

function stopInvitationEdit() {
  editingInvitation = null;
  invitationForm.reset();
  clearFormErrors(invitationForm);
  document.getElementById("invitation-form-title").textContent = "הוספת הזמנה";
  invitationSubmit.textContent = "הוספה";
  cancelInvitationEdit.hidden = true;
}

async function handleInvitationSubmit(submitEvent) {
  submitEvent.preventDefault();
  const name = document.getElementById("contact-name");
  const phone = document.getElementById("contact-phone");
  const count = document.getElementById("invited-count");

  // בעריכה: אי אפשר להוריד את מספר המוזמנים מתחת למספר שכבר אישרו הגעה
  const minCount = editingInvitation ? Math.max(1, editingInvitation.confirmedCount) : 1;
  const valid = runChecks(invitationForm, [
    { input: name, valid: isValidName(name.value), message: "יש להזין שם (לפחות 2 תווים, לא רק ספרות)." },
    { input: phone, valid: isValidPhone(phone.value), message: "יש להזין טלפון תקין, למשל 050-1234567." },
    { input: count, valid: isWholeNumberInRange(count.value, 1, 20), message: "מספר המוזמנים חייב להיות מספר שלם בין 1 ל-20." },
    { input: count, valid: isWholeNumberInRange(count.value, minCount, 20), message: "כבר אישרו הגעה " + minCount + " משתתפים. כדי להקטין, עדכנו קודם את מספר המגיעים." }
  ]);
  if (!valid) {
    return;
  }

  const details = {
    contactName: name.value.trim(),
    phone: phone.value.trim(),
    invitedCount: Number(count.value)
  };
  setFormBusy(invitationForm, true);
  let result;
  if (editingInvitation) {
    result = await updateInvitation(editingInvitation.id, details);
  } else {
    result = await addInvitation(currentEvent.id, details);
  }
  setFormBusy(invitationForm, false);
  if (!result.ok) {
    showMessage(pageMessage, result.error, "error");
    return;
  }

  const wasEditing = editingInvitation !== null;
  stopInvitationEdit();
  // מנקים חיפוש וסינון כדי שההזמנה תופיע ברשימה
  searchInput.value = "";
  statusFilter.value = "all";
  await renderAll();
  if (wasEditing) {
    showMessage(pageMessage, "ההזמנה של " + result.data.contactName + " עודכנה.", "success");
  } else {
    showMessage(pageMessage, "ההזמנה של " + result.data.contactName + " נוספה. אפשר להעתיק את הקישור האישי ולשלוח לאורח.", "success");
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

  invitationForm.addEventListener("submit", handleInvitationSubmit);
  cancelInvitationEdit.addEventListener("click", stopInvitationEdit);
  searchInput.addEventListener("input", renderInvitations);
  statusFilter.addEventListener("change", renderInvitations);

  // אורח שענה בלשונית או במכשיר אחר: כשחוזרים לעמוד, הנתונים נטענים מחדש מהשרת
  window.addEventListener("focus", renderAll);
}

startPage();
