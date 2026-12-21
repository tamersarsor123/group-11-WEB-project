/*
  services/rsvp.js - עיבוד אישור הגעה (התהליך המרכזי של האפליקציה)

  משמש בשני מקרים:
  1. האורח עונה דרך הקישור האישי (routes/rsvp.js)
  2. המארגן מעדכן ידנית, למשל אורח שענה בטלפון (routes/invitations.js)

  מעדכן סטטוס ומספר מגיעים, ובודק אם השיבוץ לשולחן עדיין תקין.
  אם מספר המגיעים גדל ואין מספיק מקום בשולחן - השיבוץ מתבטל ו-needs_reseat מסומן,
  כדי שהמארגן יראה התראה וישבץ מחדש.
*/

const db = require("../db");

// כמה מקומות תפוסים בשולחן, לא כולל הזמנה אחת (ההזמנה שבודקים עכשיו)
async function countSeatsTaken(tableId, excludeInvitationId) {
  const row = await db.queryOne(
    `SELECT COALESCE(SUM(confirmed_count), 0) AS taken
     FROM invitations WHERE table_id = ? AND id <> ?`,
    [tableId, excludeInvitationId || 0]
  );
  return Number(row.taken);
}

/*
  invitation - השורה הנוכחית של ההזמנה (עם id, tableId)
  status     - 'attending' / 'declined' / 'pending'
  count      - מספר המגיעים (כבר נבדק שהוא בטווח)
  note       - הערת האורח, או undefined אם לא משנים אותה
  מחזיר true אם השיבוץ לשולחן בוטל בעקבות העדכון.
*/
async function applyRsvp(invitation, status, count, note) {
  const confirmedCount = status === "attending" ? count : 0;
  let tableId = invitation.tableId;
  let needsReseat = false;
  let seatingCancelled = false;

  if (status !== "attending") {
    // מי שלא מגיע לא צריך מקום. אם היה משובץ - השיבוץ מתבטל.
    seatingCancelled = tableId !== null;
    tableId = null;
  } else if (tableId !== null) {
    const table = await db.queryOne("SELECT capacity FROM event_tables WHERE id = ?", [tableId]);
    const takenByOthers = await countSeatsTaken(tableId, invitation.id);
    if (!table || takenByOthers + confirmedCount > table.capacity) {
      tableId = null;
      needsReseat = true;
      seatingCancelled = true;
    }
  }

  const fields = [
    "status = ?", "confirmed_count = ?", "table_id = ?", "needs_reseat = ?", "responded_at = NOW()"
  ];
  const params = [status, confirmedCount, tableId, needsReseat];
  if (note !== undefined) {
    fields.push("note = ?");
    params.push(note);
  }
  params.push(invitation.id);
  await db.query("UPDATE invitations SET " + fields.join(", ") + " WHERE id = ?", params);

  return seatingCancelled;
}

module.exports = { countSeatsTaken, applyRsvp };
