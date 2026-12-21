/*
  services/summary.js - תמונת המצב של אירוע

  מחשבת בעזרת שאילתות SQL עם פונקציות סיכום (COUNT, SUM):
  כמה הזמנות בכל סטטוס, כמה אורחים אישרו ושובצו, והמצב מול התקציב.
*/

const db = require("../db");

async function getEventSummary(event) {
  const guests = await db.queryOne(
    `SELECT
       COUNT(*)                                                         AS invitationsCount,
       COALESCE(SUM(CASE WHEN status = 'attending' THEN confirmed_count ELSE 0 END), 0) AS confirmedGuests,
       COALESCE(SUM(status = 'pending'), 0)                             AS pendingInvitations,
       COALESCE(SUM(status = 'declined'), 0)                            AS declinedInvitations,
       COALESCE(SUM(CASE WHEN status = 'attending' AND table_id IS NOT NULL
                         THEN confirmed_count ELSE 0 END), 0)           AS seatedGuests,
       COALESCE(SUM(status = 'attending' AND table_id IS NULL AND needs_reseat), 0) AS reseatNeeded
     FROM invitations WHERE event_id = ?`,
    [event.id]
  );

  /*
    העלות האמיתית של ספק היא הגבוה מבין העלות המתוכננת לסכום ששולם (GREATEST):
    אם שילמו לספק יותר מהמתוכנן (למשל תוספות), התשלום הוא העלות שלו בפועל.
  */
  const costs = await db.queryOne(
    `SELECT
       COALESCE(SUM(planned_cost), 0)                        AS plannedCost,
       COALESCE(SUM(actual_cost), 0)                         AS actualCost,
       COALESCE(SUM(GREATEST(planned_cost, actual_cost)), 0) AS totalCost
     FROM vendors WHERE event_id = ?`,
    [event.id]
  );

  const tasks = await db.queryOne(
    "SELECT COALESCE(SUM(done = FALSE), 0) AS openTasks FROM tasks WHERE event_id = ?",
    [event.id]
  );

  const summary = {};
  // ממירים כל ערך למספר (SUM מחזיר לפעמים DECIMAL)
  for (const key in guests) { summary[key] = Number(guests[key]); }
  for (const key in costs) { summary[key] = Number(costs[key]); }
  summary.openTasks = Number(tasks.openTasks);

  summary.budget = event.budget;
  summary.remaining = event.budget - summary.totalCost;
  summary.overBudget = summary.totalCost > event.budget;
  summary.overCapacity = summary.confirmedGuests > event.plannedGuests;
  return summary;
}

module.exports = { getEventSummary };
