-- seed.sql - נתוני הדגמה (אותם נתונים כמו בחלק ב')
-- מריצים אחרי schema.sql. התאריכים מחושבים ביחס להיום, כדי שההדגמה תעבוד בכל יום.
USE eventpilot;

-- משתמש הדגמה: demo@eventpilot.com / Demo1234
-- הסיסמה שמורה מוצפנת: salt ואחריו hash של scrypt, כמו שהשרת שומר בהרשמה.
INSERT INTO users (id, name, email, password_hash) VALUES
  (1, 'דנה לוי', 'demo@eventpilot.com',
   '09a832d99239b1bcb5b738fbafdc8bd4:b0ea3cd6b5cc24365cee21bd4d8e601d451fb216023467fde468c2b280f14c1c191f518de2bae96206888debfc404f06505b09287bfc9eabae2db029b3bf14cd');

-- אירוע 1: חתונה בעוד 60 יום. אירוע 2: כנס שהמועד האחרון לאישור שלו כבר עבר (אתמול).
INSERT INTO events (id, user_id, name, type, event_date, rsvp_deadline, location, budget, planned_guests) VALUES
  (1, 1, 'החתונה של דנה ויואב', 'חתונה', CURDATE() + INTERVAL 60 DAY, CURDATE() + INTERVAL 45 DAY, 'אולמי הגן, באר שבע', 120000, 150),
  (2, 1, 'כנס לקוחות שנתי', 'כנס', CURDATE() + INTERVAL 30 DAY, CURDATE() - INTERVAL 1 DAY, 'מלון לאונרדו, תל אביב', 40000, 80);

INSERT INTO seating_tables (id, event_id, name, capacity) VALUES
  (1, 1, 'שולחן 1', 10),
  (2, 1, 'שולחן 2', 4);

INSERT INTO invitations (event_id, contact_name, phone, invited_count, confirmed_count, status, note, token, table_id) VALUES
  (1, 'משפחת כהן', '052-1234567', 4, 4, 'attending', '', 'cohen4demo', 1),
  (1, 'רועי אברהם', '054-7654321', 2, 2, 'attending', 'מנה צמחונית', 'roi2demo', NULL),
  (1, 'נועה שגיא', '050-1112233', 1, 0, 'pending', '', 'noa1demo', NULL),
  (1, 'משפחת מזרחי', '053-9988776', 5, 0, 'declined', '', 'mizrahi5demo', NULL),
  (1, 'תמר ואורי בן דוד', '058-4455667', 2, 0, 'pending', '', 'tamar2demo', NULL),
  (2, 'חברת אלפא', '03-5551234', 3, 0, 'pending', '', 'alpha3demo', NULL);

INSERT INTO vendors (event_id, name, service, planned_cost, actual_cost) VALUES
  (1, 'אולמי הגן', 'אולם וקייטרינג', 75000, 20000),
  (1, 'סטודיו אור', 'צילום', 12000, 0),
  (1, 'DJ עומר', 'מוזיקה', 8000, 8000),
  (2, 'מלון לאונרדו', 'אולם כנסים', 25000, 5000);

INSERT INTO tasks (event_id, title, due_date, done) VALUES
  (1, 'לסגור תפריט עם האולם', CURDATE() + INTERVAL 14 DAY, FALSE),
  (1, 'לשלוח קישורי אישור הגעה', CURDATE() + INTERVAL 7 DAY, TRUE),
  (2, 'להזמין ציוד הגברה', CURDATE() + INTERVAL 10 DAY, FALSE);
