/*
  api-tests.js - בדיקות תקינות של צד השרת

  הבדיקות שולחות בקשות HTTP ישירות לשרת, בלי הדפדפן ובלי הבדיקות של צד הלקוח.
  כך רואים מה השרת עושה עם קלט תקין, חסר, שגוי או כזה שמנסה לעקוף את הדפדפן.

  הפעלה (השרת צריך לפעול, עם נתוני ההדגמה):
    npm run db:init     פעם אחת, כדי להתחיל מנתוני הדגמה נקיים
    npm start           בחלון אחד
    npm test            בחלון שני
*/

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";

let cookie = "";
let passed = 0;
let failed = 0;

// שולח בקשה לשרת ומחזיר { status, body }. שומר את עוגיית ה-session כמו שדפדפן עושה.
async function send(method, path, body) {
  const options = { method: method, headers: {} };
  if (cookie) {
    options.headers.Cookie = cookie;
  }
  if (body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = typeof body === "string" ? body : JSON.stringify(body);
  }
  const response = await fetch(BASE_URL + path, options);
  const setCookie = response.headers.get("set-cookie");
  if (setCookie) {
    cookie = setCookie.split(";")[0];
  }
  return { status: response.status, body: await response.json() };
}

// מדפיס תוצאה של בדיקה אחת: מה נשלח, מה ציפינו ומה קיבלנו
function report(title, sent, expectedStatus, response) {
  const ok = response.status === expectedStatus;
  if (ok) { passed++; } else { failed++; }
  console.log("\n" + (ok ? "✓" : "✗") + " " + title);
  console.log("  נשלח:   " + sent);
  console.log("  צפוי:   " + expectedStatus);
  console.log("  התקבל:  " + response.status + " " + JSON.stringify(response.body));
}

async function main() {
  console.log("בדיקות שרת מול " + BASE_URL);

  const login = await send("POST", "/api/auth/login", { email: "demo@eventpilot.com", password: "Demo1234" });
  if (login.status !== 200) {
    console.error("ההתחברות עם משתמש ההדגמה נכשלה. הריצו npm run db:init ונסו שוב.");
    process.exit(1);
  }

  /* ----- בדיקה 1: בקשה תקינה שמסתיימת בהצלחה ----- */
  const newInvitation = { contactName: "בדיקה אוטומטית", phone: "050-7654321", invitedCount: 3 };
  const created = await send("POST", "/api/events/1/invitations", newInvitation);
  report("1. הוספת הזמנה תקינה",
    "POST /api/events/1/invitations " + JSON.stringify(newInvitation), 201, created);

  const token = created.body.data && created.body.data.token;
  const rsvp = await send("POST", "/api/rsvp/" + token, { status: "attending", count: 2, note: "" });
  report("1ב. האורח מאשר הגעה דרך הקישור האישי",
    "POST /api/rsvp/" + token + ' {"status":"attending","count":2}', 200, rsvp);

  /* ----- בדיקה 2: נתונים חסרים או שגויים ----- */
  const missing = { contactName: "א", invitedCount: "שלוש" };
  report("2. הוספת הזמנה עם שם קצר, בלי טלפון ומספר מוזמנים כטקסט",
    "POST /api/events/1/invitations " + JSON.stringify(missing), 400,
    await send("POST", "/api/events/1/invitations", missing));

  report("2ב. גוף בקשה שאינו JSON תקין",
    "POST /api/events/1/tasks {title: ", 400,
    await send("POST", "/api/events/1/tasks", "{title: "));

  /* ----- בדיקה 3: נתונים שלא קיימים בבסיס הנתונים ----- */
  const vendorUpdate = { name: "ספק", service: "צילום", plannedCost: 100, actualCost: 0 };
  report("3. עדכון ספק שלא קיים",
    "PUT /api/events/1/vendors/99999 " + JSON.stringify(vendorUpdate), 404,
    await send("PUT", "/api/events/1/vendors/99999", vendorUpdate));

  report("3ב. קישור אישי שלא קיים",
    "GET /api/rsvp/no-such-token", 404,
    await send("GET", "/api/rsvp/no-such-token"));

  /* ----- בדיקה 4: מקרי קצה של האפליקציה ----- */

  // עקיפת הדפדפן: בטופס יש max ובדיקת JavaScript, אבל בקשה ישירה לשרת עוקפת את שניהם
  report("4. עקיפת הדפדפן: אישור 50 מגיעים בהזמנה של 2 (roi2demo)",
    'POST /api/rsvp/roi2demo {"status":"attending","count":50}', 400,
    await send("POST", "/api/rsvp/roi2demo", { status: "attending", count: 50, note: "" }));

  report("4ב. אישור הגעה אחרי המועד האחרון (alpha3demo)",
    'POST /api/rsvp/alpha3demo {"status":"attending","count":1}', 403,
    await send("POST", "/api/rsvp/alpha3demo", { status: "attending", count: 1, note: "" }));

  // שולחן 2 מכיל 4 מקומות. ההזמנה החדשה (2 מגיעים) נכנסת, ואז משפחת כהן (4) כבר לא
  const newId = created.body.data && created.body.data.id;
  report("4ג. שיבוץ ההזמנה החדשה (2 מגיעים) לשולחן 2 (4 מקומות)",
    "PUT /api/events/1/invitations/" + newId + '/table {"tableId":2}', 200,
    await send("PUT", "/api/events/1/invitations/" + newId + "/table", { tableId: 2 }));
  report("4ד. העברת משפחת כהן (4 מגיעים) לשולחן 2, שנותרו בו 2 מקומות",
    'PUT /api/events/1/invitations/1/table {"tableId":2}', 409,
    await send("PUT", "/api/events/1/invitations/1/table", { tableId: 2 }));

  // הזמנה עם 2 מאשרים - אי אפשר להוריד את מספר המוזמנים ל-1
  const shrink = { contactName: "בדיקה אוטומטית", phone: "050-7654321", invitedCount: 1 };
  report("4ה. הקטנת מספר המוזמנים מתחת למספר שכבר אישרו",
    "PUT /api/events/1/invitations/" + newId + " " + JSON.stringify(shrink), 400,
    await send("PUT", "/api/events/1/invitations/" + newId, shrink));

  // אבטחה: בלי התחברות אין גישה לנתוני המארגן
  cookie = "";
  report("4ו. גישה לרשימת המוזמנים בלי התחברות",
    "GET /api/events/1/invitations (בלי cookie)", 401,
    await send("GET", "/api/events/1/invitations"));

  // ניקוי: מוחקים את ההזמנה שהבדיקה יצרה, כדי שאפשר יהיה להריץ שוב
  await send("POST", "/api/auth/login", { email: "demo@eventpilot.com", password: "Demo1234" });
  if (newId) {
    await send("DELETE", "/api/events/1/invitations/" + newId);
  }

  console.log("\nעברו " + passed + " בדיקות, נכשלו " + failed + ".");
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(function (error) {
  console.error("לא ניתן להתחבר לשרת ב-" + BASE_URL + ". האם הפעלתם npm start?", error.message);
  process.exit(1);
});
