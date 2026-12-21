-- =====================================================================
--  seed.sql - נתוני הדגמה (מריצים אחרי schema.sql)
--
--  משתמש הדגמה:  demo@eventpilot.com  /  Demo1234
--  התאריכים מחושבים יחסית להיום (CURDATE), כך שההדגמה תמיד עדכנית.
-- =====================================================================

USE eventpilot;

-- ה-hash של הסיסמה Demo1234 (PBKDF2-SHA256, 100,000 סבבים). הפורמט: salt:hash
INSERT INTO users (id, name, email, password_hash) VALUES
  (1, 'דנה לוי', 'demo@eventpilot.com',
   'eventpilotdemo01:b108f2db5e8463a7ceec67d7bf75e6f18a7a67133d2a0124288757a2659c1378');

INSERT INTO events (id, user_id, name, type, event_date, rsvp_deadline, location, budget, planned_guests) VALUES
  (1, 1, 'החתונה של דנה ויואב', 'חתונה',
   DATE_ADD(CURDATE(), INTERVAL 60 DAY), DATE_ADD(CURDATE(), INTERVAL 45 DAY),
   'אולמי הגן, באר שבע', 120000, 150),
  (2, 1, 'כנס לקוחות שנתי', 'כנס',
   DATE_ADD(CURDATE(), INTERVAL 30 DAY), DATE_SUB(CURDATE(), INTERVAL 1 DAY),
   'מלון לאונרדו, תל אביב', 40000, 80);

INSERT INTO event_tables (id, event_id, name, capacity) VALUES
  (1, 1, 'שולחן 1', 10),
  (2, 1, 'שולחן 2', 4);

INSERT INTO invitations
  (id, event_id, contact_name, phone, invited_count, confirmed_count, status, note, token, table_id) VALUES
  (1, 1, 'משפחת כהן',        '052-1234567', 4, 4, 'attending', '',            'cohen4demo',   1),
  (2, 1, 'רועי אברהם',       '054-7654321', 2, 2, 'attending', 'מנה צמחונית', 'roi2demo',     NULL),
  (3, 1, 'נועה שגיא',        '050-1112233', 1, 0, 'pending',   '',            'noa1demo',     NULL),
  (4, 1, 'משפחת מזרחי',      '053-9988776', 5, 0, 'declined',  '',            'mizrahi5demo', NULL),
  (5, 1, 'תמר ואורי בן דוד', '058-4455667', 2, 0, 'pending',   '',            'tamar2demo',   NULL),
  (6, 2, 'חברת אלפא',        '03-5551234',  3, 0, 'pending',   '',            'alpha3demo',   NULL);

INSERT INTO vendors (id, event_id, name, service, planned_cost, actual_cost, payment_status) VALUES
  (1, 1, 'אולמי הגן',    'אולם וקייטרינג', 75000, 20000, 'partial'),
  (2, 1, 'סטודיו אור',   'צילום',          12000, 0,     'unpaid'),
  (3, 1, 'DJ עומר',      'מוזיקה',         8000,  8000,  'paid'),
  (4, 2, 'מלון לאונרדו', 'אולם כנסים',     25000, 5000,  'partial');

INSERT INTO tasks (id, event_id, title, due_date, done) VALUES
  (1, 1, 'לסגור תפריט עם האולם',   DATE_ADD(CURDATE(), INTERVAL 14 DAY), FALSE),
  (2, 1, 'לשלוח קישורי אישור הגעה', DATE_ADD(CURDATE(), INTERVAL 7 DAY),  TRUE),
  (3, 2, 'להזמין ציוד הגברה',      DATE_ADD(CURDATE(), INTERVAL 10 DAY), FALSE);
