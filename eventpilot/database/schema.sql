-- schema.sql - בניית בסיס הנתונים של EventPilot
-- מריצים פעם אחת (ב-MySQL Workbench או בשורת הפקודה), או עם: npm run setup-db
-- זהירות: הקובץ מוחק את בסיס הנתונים הקיים ובונה אותו מחדש.

DROP DATABASE IF EXISTS eventpilot;
CREATE DATABASE eventpilot CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE eventpilot;

-- משתמשים (מארגני אירועים). הסיסמה לא נשמרת כטקסט רגיל, אלא כ-hash חד-כיווני (salt:hash).
CREATE TABLE users (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(60) NOT NULL,
  email VARCHAR(100) NOT NULL UNIQUE,
  password_hash VARCHAR(200) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- התחברויות: אחרי כניסה מוצלחת השרת יוצר מחרוזת אקראית (token) ושומר אותה כאן.
-- הדפדפן שולח אותה בכל בקשה, וכך השרת יודע מי המשתמש.
CREATE TABLE sessions (
  token CHAR(48) NOT NULL PRIMARY KEY,
  user_id INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- אירועים. כל אירוע שייך למשתמש אחד.
CREATE TABLE events (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  name VARCHAR(60) NOT NULL,
  type VARCHAR(20) NOT NULL,
  event_date DATE NOT NULL,
  rsvp_deadline DATE NOT NULL,
  location VARCHAR(80) NOT NULL,
  budget INT UNSIGNED NOT NULL,
  planned_guests INT UNSIGNED NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- שולחנות. השם seating_tables ולא tables, כי TABLES היא מילה שמורה ב-MySQL.
CREATE TABLE seating_tables (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  event_id INT NOT NULL,
  name VARCHAR(30) NOT NULL,
  capacity TINYINT UNSIGNED NOT NULL,
  UNIQUE (event_id, name),
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- הזמנות. הזמנה אחת = איש קשר אחד ומספר מוזמנים, וקישור אישי (token) לאישור הגעה.
-- אם השולחן נמחק, table_id מתאפס לבד (ON DELETE SET NULL) וההזמנה חוזרת ל"טרם שובץ".
CREATE TABLE invitations (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  event_id INT NOT NULL,
  contact_name VARCHAR(60) NOT NULL,
  phone VARCHAR(15) NOT NULL,
  invited_count TINYINT UNSIGNED NOT NULL,
  confirmed_count TINYINT UNSIGNED NOT NULL DEFAULT 0,
  status ENUM('pending', 'attending', 'declined') NOT NULL DEFAULT 'pending',
  note VARCHAR(200) NOT NULL DEFAULT '',
  token VARCHAR(32) NOT NULL UNIQUE,
  table_id INT NULL,
  needs_reseat BOOLEAN NOT NULL DEFAULT FALSE,
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (table_id) REFERENCES seating_tables(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ספקים. סטטוס התשלום לא נשמר: השרת מחשב אותו מהעלות ומהסכום ששולם.
CREATE TABLE vendors (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  event_id INT NOT NULL,
  name VARCHAR(60) NOT NULL,
  service VARCHAR(40) NOT NULL,
  planned_cost INT UNSIGNED NOT NULL,
  actual_cost INT UNSIGNED NOT NULL DEFAULT 0,
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- משימות לקראת האירוע
CREATE TABLE tasks (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  event_id INT NOT NULL,
  title VARCHAR(80) NOT NULL,
  due_date DATE NOT NULL,
  done BOOLEAN NOT NULL DEFAULT FALSE,
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
) ENGINE=InnoDB;
