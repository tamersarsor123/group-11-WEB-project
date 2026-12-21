-- =====================================================================
--  schema.sql - יצירת בסיס הנתונים והטבלאות של EventPilot (MySQL 8)
--
--  הפעלה: mysql -u root -p < database/schema.sql
--  או: npm run db:init   (מריץ את הקובץ הזה ואת seed.sql)
--
--  שימו לב: הקובץ מוחק את בסיס הנתונים אם הוא קיים ובונה אותו מחדש.
-- =====================================================================

DROP DATABASE IF EXISTS eventpilot;
CREATE DATABASE eventpilot CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE eventpilot;

-- ---------------------------------------------------------------------
-- משתמשים (מארגני אירועים).
-- הסיסמה לא נשמרת כמו שהיא: נשמר hash שלה (PBKDF2) יחד עם salt.
-- ---------------------------------------------------------------------
CREATE TABLE users (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(200) NOT NULL,
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ---------------------------------------------------------------------
-- אירועים. כל אירוע שייך למשתמש אחד (user_id).
-- מחיקת משתמש מוחקת את האירועים שלו (ON DELETE CASCADE).
-- ---------------------------------------------------------------------
CREATE TABLE events (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id        INT UNSIGNED      NOT NULL,
  name           VARCHAR(100)      NOT NULL,
  type           VARCHAR(30)       NOT NULL,
  event_date     DATE              NOT NULL,
  rsvp_deadline  DATE              NOT NULL,
  location       VARCHAR(150)      NOT NULL,
  budget         INT UNSIGNED      NOT NULL,
  planned_guests SMALLINT UNSIGNED NOT NULL,
  created_at     TIMESTAMP         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_events_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------------
-- שולחנות לסידורי ישיבה. השם "event_tables" כי TABLE היא מילה שמורה ב-SQL.
-- ---------------------------------------------------------------------
CREATE TABLE event_tables (
  id       INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  event_id INT UNSIGNED     NOT NULL,
  name     VARCHAR(50)      NOT NULL,
  capacity TINYINT UNSIGNED NOT NULL,
  CONSTRAINT fk_tables_event FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  CONSTRAINT uq_table_name UNIQUE (event_id, name)
);

-- ---------------------------------------------------------------------
-- הזמנות. הזמנה אחת יכולה לכלול כמה משתתפים (למשל משפחה).
-- token - המזהה האקראי בקישור האישי שהאורח מקבל.
-- table_id - השולחן שבו ההזמנה משובצת. מחיקת השולחן מחזירה אותה ל"טרם שובץ" (SET NULL).
-- needs_reseat - השיבוץ בוטל כי מספר המגיעים גדל ואין מספיק מקום בשולחן.
-- ---------------------------------------------------------------------
CREATE TABLE invitations (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  event_id        INT UNSIGNED     NOT NULL,
  contact_name    VARCHAR(100)     NOT NULL,
  phone           VARCHAR(20)      NOT NULL,
  invited_count   TINYINT UNSIGNED NOT NULL,
  confirmed_count TINYINT UNSIGNED NOT NULL DEFAULT 0,
  status          ENUM('pending', 'attending', 'declined') NOT NULL DEFAULT 'pending',
  note            VARCHAR(200)     NOT NULL DEFAULT '',
  token           VARCHAR(32)      NOT NULL UNIQUE,
  table_id        INT UNSIGNED     NULL,
  needs_reseat    BOOLEAN          NOT NULL DEFAULT FALSE,
  responded_at    DATETIME         NULL,
  CONSTRAINT fk_invitations_event FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  CONSTRAINT fk_invitations_table FOREIGN KEY (table_id) REFERENCES event_tables(id) ON DELETE SET NULL,
  CONSTRAINT uq_invitation UNIQUE (event_id, contact_name, phone)
);

-- ---------------------------------------------------------------------
-- ספקים. payment_status מחושב בשרת לפי היחס בין planned_cost ל-actual_cost.
-- ---------------------------------------------------------------------
CREATE TABLE vendors (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  event_id       INT UNSIGNED NOT NULL,
  name           VARCHAR(100) NOT NULL,
  service        VARCHAR(100) NOT NULL,
  planned_cost   INT UNSIGNED NOT NULL,
  actual_cost    INT UNSIGNED NOT NULL DEFAULT 0,
  payment_status ENUM('unpaid', 'partial', 'paid', 'overpaid') NOT NULL DEFAULT 'unpaid',
  CONSTRAINT fk_vendors_event FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------------
-- משימות לקראת האירוע
-- ---------------------------------------------------------------------
CREATE TABLE tasks (
  id       INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  event_id INT UNSIGNED NOT NULL,
  title    VARCHAR(150) NOT NULL,
  due_date DATE         NOT NULL,
  done     BOOLEAN      NOT NULL DEFAULT FALSE,
  CONSTRAINT fk_tasks_event FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
);
