/*
  guests.js - עמוד "מוזמנים": הוספה ועריכה של הזמנות, חיפוש וסינון, עדכון סטטוס וקישור אישי לאורח
*/

let currentUser = null;
let currentEvent = null;
// כל ההזמנות של האירוע, כפי שהתקבלו מהשרת בטעינה האחרונה. החיפוש והסינון עובדים עליהן.
let allInvitations = [];
// ההזמנה שנערכת כרגע בטופס, או null כשהטופס במצב הוספה
let editingInvitation = null;

const pageMessage = document.getElementById("page-message");
const invitationForm = document.getElementById("invitation-form");
const invitationsBody = document.getElementById("invitations-body");
const searchInput = document.getElementById("search-input");
const statusFilter = document.getElementById("status-filter");
const invitationSubmit = document.getElementById("invitation-submit");
const cancelInvitationEdit = document.getElementById("cancel-invitation-edit");

// בונה את הכתובת המלאה של עמוד אישור ההגעה עבור הזמנה
function buildRsvpLink(invitation) {
  return new URL("rsvp.html?token=" + invitation.token, window.location.href).href;
}

function renderSummary(summary) {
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
    // PUT /api/events/:eventId/invitations/:id/status
    const result = await updateInvitationStatus(currentEvent.id, invitation.id, select.value);
    await showUpdateResult(invitation, result);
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
  input.inputMode = "numeric";
  input.value = invitation.confirmedCount;
  input.className = "table-input";
  input.setAttribute("title", "מספר המגיעים של " + invitation.contactName);

  input.addEventListener("change", async function () {
    if (!isWholeNumberInRange(input.value, 1, invitation.invitedCount)) {
      showMessage(pageMessage, "מספר המגיעים חייב להיות מספר שלם בין 1 ל-" + invitation.invitedCount + ".", "error");
      input.value = invitation.confirmedCount;
      return;
    }
    const result = await updateInvitationStatus(currentEvent.id, invitation.id, "attending", Number(input.value));
    await showUpdateResult(invitation, result);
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

function createInvitationRow(invitation) {
  const row = document.createElement("tr");
  row.appendChild(createCell("שם", invitation.contactName));
  row.appendChild(createCell("טלפון", invitation.phone));
  row.appendChild(createCell("מוזמנים", invitation.invitedCount));
  row.appendChild(createCell("מגיעים", createConfirmedCountCell(invitation)));
  row.appendChild(createCell("סטטוס", createStatusSelect(invitation)));
  row.appendChild(createCell("קישור אישי", createLinkButtons(invitation)));

  const deleteButton = createElement("button", "button ghost small danger-text", "מחיקה");
  deleteButton.type = "button";
  deleteButton.setAttribute("title", "מחיקת ההזמנה של " + invitation.contactName);
  deleteButton.addEventListener("click", async function () {
    if (!window.confirm("למחוק את ההזמנה של " + invitation.contactName + "?")) {
      return;
    }
    const result = await deleteInvitation(currentEvent.id, invitation.id);
    if (showResult(pageMessage, result, "ההזמנה נמחקה.")) {
      if (editingInvitation && editingInvitation.id === invitation.id) {
        setFormMode(null);
      }
      await renderAll();
    }
  });

  const editButton = createElement("button", "button ghost small", "עריכה");
  editButton.type = "button";
  editButton.setAttribute("title", "עריכת ההזמנה של " + invitation.contactName);
  editButton.addEventListener("click", function () {
    setFormMode(invitation);
  });

  const actions = createElement("div", "row-actions");
  actions.appendChild(editButton);
  actions.appendChild(deleteButton);
  row.appendChild(createCell("פעולות", actions));
  return row;
}

// מציג רק את ההזמנות שמתאימות לחיפוש ולסינון
function renderInvitations() {
  const searchText = searchInput.value.trim().toLowerCase();
  const status = statusFilter.value;
  const all = allInvitations;

  const visible = all.filter(function (invitation) {
    const matchesName = invitation.contactName.toLowerCase().includes(searchText);
    const matchesStatus = status === "all" || invitation.status === status;
    return matchesName && matchesStatus;
  });

  invitationsBody.innerHTML = "";
  visible.forEach(function (invitation) {
    invitationsBody.appendChild(createInvitationRow(invitation));
  });

  document.getElementById("results-count").textContent =
    "מוצגות " + visible.length + " מתוך " + all.length + " הזמנות";
  document.getElementById("empty-state").hidden = visible.length > 0;
}

// טוען מהשרת את ההזמנות ואת הסיכום, ומציג אותם מחדש
async function renderAll() {
  const results = await Promise.all([getInvitations(currentEvent.id), getEventSummary(currentEvent.id)]);
  if (!showResult(pageMessage, results[0]) || !showResult(pageMessage, results[1])) {
    return;
  }
  allInvitations = results[0].data;
  renderSummary(results[1].data);
  renderInvitations();
}

/*
  הטופס משמש גם להוספה וגם לעריכה.
  invitation = null: מצב הוספה. אחרת - הטופס מתמלא בפרטי ההזמנה ונשמר כעדכון.
*/
function setFormMode(invitation) {
  editingInvitation = invitation;
  clearFormErrors(invitationForm);
  if (invitation) {
    document.getElementById("contact-name").value = invitation.contactName;
    document.getElementById("contact-phone").value = invitation.phone;
    document.getElementById("invited-count").value = invitation.invitedCount;
    document.getElementById("invitation-form-title").textContent = "עריכת ההזמנה של " + invitation.contactName;
    invitationSubmit.textContent = "שמירת שינויים";
    cancelInvitationEdit.hidden = false;
    invitationForm.scrollIntoView({ behavior: "smooth", block: "center" });
    document.getElementById("contact-name").focus({ preventScroll: true });
  } else {
    invitationForm.reset();
    document.getElementById("invitation-form-title").textContent = "הוספת הזמנה";
    invitationSubmit.textContent = "הוספה";
    cancelInvitationEdit.hidden = true;
  }
}

async function handleSubmitInvitation(submitEvent) {
  submitEvent.preventDefault();
  const name = document.getElementById("contact-name");
  const phone = document.getElementById("contact-phone");
  const count = document.getElementById("invited-count");

  const valid = runChecks(invitationForm, [
    { input: name, valid: isValidName(name.value), message: "יש להזין שם (לפחות 2 תווים, לא רק ספרות)." },
    { input: phone, valid: isValidPhone(phone.value), message: "יש להזין טלפון תקין, למשל 050-1234567." },
    { input: count, valid: isWholeNumberInRange(count.value, 1, 20), message: "מספר המוזמנים חייב להיות מספר שלם בין 1 ל-20." }
  ]);
  if (!valid) {
    return;
  }

  const details = {
    contactName: name.value.trim(),
    phone: phone.value.trim(),
    invitedCount: Number(count.value)
  };
  const isEdit = editingInvitation !== null;
  // POST להזמנה חדשה, PUT לעדכון הזמנה קיימת
  const result = await whileSending(invitationSubmit, function () {
    return isEdit
      ? updateInvitation(currentEvent.id, editingInvitation.id, details)
      : addInvitation(currentEvent.id, details);
  });
  if (!showResult(pageMessage, result)) {
    return;
  }

  setFormMode(null);
  if (!isEdit) {
    // מנקים חיפוש וסינון כדי שההזמנה החדשה תופיע ברשימה
    searchInput.value = "";
    statusFilter.value = "all";
  }
  await renderAll();
  showMessage(pageMessage, isEdit
    ? "ההזמנה של " + result.data.contactName + " עודכנה."
    : "ההזמנה של " + result.data.contactName + " נוספה. אפשר להעתיק את הקישור האישי ולשלוח לאורח.", "success");
}

async function initPage() {
  currentUser = await requireLogin();
  currentEvent = currentUser ? await requireEvent() : null;
  if (!currentEvent) {
    return;
  }
  setupHeader(currentUser, currentEvent);
  await renderAll();

  invitationForm.addEventListener("submit", handleSubmitInvitation);
  cancelInvitationEdit.addEventListener("click", function () {
    setFormMode(null);
  });
  searchInput.addEventListener("input", renderInvitations);
  statusFilter.addEventListener("change", renderInvitations);

  // אורחים עונים מהטלפון שלהם. כשחוזרים ללשונית הזו - טוענים מהשרת את התשובות העדכניות.
  window.addEventListener("focus", function () {
    if (!editingInvitation) {
      renderAll();
    }
  });
}

initPage();
