CREATE DATABASE IF NOT EXISTS gs95 CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE gs95;

CREATE TABLE IF NOT EXISTS users (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  discord_id       VARCHAR(30)  NOT NULL UNIQUE,
  username         VARCHAR(100) NOT NULL,
  global_name      VARCHAR(100),
  avatar           VARCHAR(300),
  role             ENUM('user','admin') NOT NULL DEFAULT 'user',
  whitelist_status ENUM('none','pending','approved','denied') NOT NULL DEFAULT 'none',
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_login       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sessions (
  session_id VARCHAR(128) PRIMARY KEY,
  expires    INT UNSIGNED NOT NULL,
  data       MEDIUMTEXT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS whitelist_forms (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  user_id        INT NOT NULL,
  character_name VARCHAR(100) NOT NULL,
  character_age  TINYINT UNSIGNED NOT NULL,
  story          TEXT NOT NULL,
  rp_experience  TEXT,
  reason         TEXT,
  rp_hours       INT UNSIGNED DEFAULT 0,
  status         ENUM('pending','approved','denied') NOT NULL DEFAULT 'pending',
  admin_note     TEXT,
  reviewed_by    INT,
  reviewed_at    DATETIME,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS gallery (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  image_url   VARCHAR(500) NOT NULL,
  description VARCHAR(200),
  uploaded_by INT NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS ads (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  title     VARCHAR(100) NOT NULL,
  body_text TEXT NOT NULL,
  active    TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB;

INSERT INTO ads (title, body_text) VALUES
  ('YOU WON A PRIZE!!!',  'Click here to claim your FREE gift!'),
  ('FREE RAM DOWNLOAD',   'Boost your PC speed 500%! Download NOW!'),
  ('VIRUS DETECTED!!!',   'Your PC has 99 viruses! Click OK to remove!'),
  ('HOT SINGLES NEARBY',  'Meet gamers in your area! Click NOW!'),
  ('FREE INTERNET!!!',    'Unlimited internet FREE! Install toolbar!');

CREATE TABLE IF NOT EXISTS streams (
  id       INT AUTO_INCREMENT PRIMARY KEY,
  name     VARCHAR(100) NOT NULL,
  platform ENUM('twitch','youtube','kick') NOT NULL DEFAULT 'twitch',
  channel  VARCHAR(200) NOT NULL,
  active   TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS server_settings (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  server_status_url VARCHAR(300) DEFAULT '',
  discord_url       VARCHAR(300) DEFAULT '',
  youtube_url       VARCHAR(300) DEFAULT '',
  tiktok_url        VARCHAR(300) DEFAULT '',
  server_rules      TEXT
) ENGINE=InnoDB;

INSERT IGNORE INTO server_settings (id, server_rules) VALUES (1,
'§1 OBECNA PRAVIDLA\n1.1 Respektuj ostatni hrace\n1.2 Zadny cheating\n\n§2 ROLEPLAY\n2.1 Zustan v charakteru\n2.2 Respektuj lore serveru');
