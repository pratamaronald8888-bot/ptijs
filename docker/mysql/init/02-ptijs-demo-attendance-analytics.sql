-- Demo attendance seed for analytics
-- Purpose: make Attendance Analytics usable immediately in fresh local/dev environments.
-- Safety: inserts only if the main tables are still empty enough for a first-time bootstrap.

USE `ptijs`;

SET NAMES utf8mb4;

-- Seed one admin only when there are no users yet.
INSERT INTO `users` (`email`, `username`, `password`, `full_name`, `phone`, `role`, `status`, `is_donor`)
SELECT
  'admin@ptijs.local',
  'admin',
  '$2a$10$brc44NdemVo7HlVKwv7DgextpoDYnuZJwr4WndCHN1abq6oSKr73K',
  'PTIJS Admin',
  NULL,
  'admin',
  'active',
  0
WHERE NOT EXISTS (SELECT 1 FROM `users` LIMIT 1);

-- Seed demo members only when member users do not exist yet.
INSERT INTO `users` (`email`, `username`, `password`, `full_name`, `phone`, `role`, `status`, `is_donor`)
SELECT seed.email, seed.username, seed.password, seed.full_name, seed.phone, 'member', 'active', 0
FROM (
  SELECT 'ayu@ptijs.local' AS email, 'ayu' AS username, '$2a$10$brc44NdemVo7HlVKwv7DgextpoDYnuZJwr4WndCHN1abq6oSKr73K' AS password, 'Ayu Lestari' AS full_name, '081234560001' AS phone
  UNION ALL SELECT 'bima@ptijs.local', 'bima', '$2a$10$brc44NdemVo7HlVKwv7DgextpoDYnuZJwr4WndCHN1abq6oSKr73K', 'Bima Pratama', '081234560002'
  UNION ALL SELECT 'cindy@ptijs.local', 'cindy', '$2a$10$brc44NdemVo7HlVKwv7DgextpoDYnuZJwr4WndCHN1abq6oSKr73K', 'Cindy Natalia', '081234560003'
  UNION ALL SELECT 'dion@ptijs.local', 'dion', '$2a$10$brc44NdemVo7HlVKwv7DgextpoDYnuZJwr4WndCHN1abq6oSKr73K', 'Dion Kurniawan', '081234560004'
  UNION ALL SELECT 'eka@ptijs.local', 'eka', '$2a$10$brc44NdemVo7HlVKwv7DgextpoDYnuZJwr4WndCHN1abq6oSKr73K', 'Eka Putri', '081234560005'
  UNION ALL SELECT 'farhan@ptijs.local', 'farhan', '$2a$10$brc44NdemVo7HlVKwv7DgextpoDYnuZJwr4WndCHN1abq6oSKr73K', 'Farhan Hidayat', '081234560006'
  UNION ALL SELECT 'gita@ptijs.local', 'gita', '$2a$10$brc44NdemVo7HlVKwv7DgextpoDYnuZJwr4WndCHN1abq6oSKr73K', 'Gita Maharani', '081234560007'
  UNION ALL SELECT 'hendra@ptijs.local', 'hendra', '$2a$10$brc44NdemVo7HlVKwv7DgextpoDYnuZJwr4WndCHN1abq6oSKr73K', 'Hendra Wijaya', '081234560008'
  UNION ALL SELECT 'indah@ptijs.local', 'indah', '$2a$10$brc44NdemVo7HlVKwv7DgextpoDYnuZJwr4WndCHN1abq6oSKr73K', 'Indah Sari', '081234560009'
  UNION ALL SELECT 'joko@ptijs.local', 'joko', '$2a$10$brc44NdemVo7HlVKwv7DgextpoDYnuZJwr4WndCHN1abq6oSKr73K', 'Joko Santoso', '081234560010'
) AS seed
WHERE NOT EXISTS (
  SELECT 1
  FROM `users`
  WHERE `role` = 'member'
);

-- Seed member profiles once for the seeded users.
INSERT INTO `member_profiles` (`user_id`, `member_code`, `full_name`, `phone`, `date_of_birth`, `photo_url`, `status`, `join_date`)
SELECT
  u.id,
  seed.member_code,
  seed.full_name,
  seed.phone,
  seed.date_of_birth,
  NULL,
  'active',
  seed.join_date
FROM `users` u
JOIN (
  SELECT 'ayu@ptijs.local' AS email, 'PTIJS-001' AS member_code, 'Ayu Lestari' AS full_name, '081234560001' AS phone, '2000-01-12' AS date_of_birth, '2024-01-10' AS join_date
  UNION ALL SELECT 'bima@ptijs.local', 'PTIJS-002', 'Bima Pratama', '081234560002', '1999-06-18', '2024-01-10'
  UNION ALL SELECT 'cindy@ptijs.local', 'PTIJS-003', 'Cindy Natalia', '081234560003', '2001-03-09', '2024-01-10'
  UNION ALL SELECT 'dion@ptijs.local', 'PTIJS-004', 'Dion Kurniawan', '081234560004', '1998-12-22', '2024-01-10'
  UNION ALL SELECT 'eka@ptijs.local', 'PTIJS-005', 'Eka Putri', '081234560005', '2002-02-15', '2024-01-10'
  UNION ALL SELECT 'farhan@ptijs.local', 'PTIJS-006', 'Farhan Hidayat', '081234560006', '1997-08-11', '2024-01-10'
  UNION ALL SELECT 'gita@ptijs.local', 'PTIJS-007', 'Gita Maharani', '081234560007', '2000-09-04', '2024-01-10'
  UNION ALL SELECT 'hendra@ptijs.local', 'PTIJS-008', 'Hendra Wijaya', '081234560008', '1996-04-30', '2024-01-10'
  UNION ALL SELECT 'indah@ptijs.local', 'PTIJS-009', 'Indah Sari', '081234560009', '2001-11-26', '2024-01-10'
  UNION ALL SELECT 'joko@ptijs.local', 'PTIJS-010', 'Joko Santoso', '081234560010', '1995-07-02', '2024-01-10'
) AS seed ON seed.email = u.email
LEFT JOIN `member_profiles` mp ON mp.user_id = u.id
WHERE mp.id IS NULL;

-- Seed closed attendance sessions if attendance history is still empty.
INSERT INTO `attendance_sessions`
  (`session_code`, `session_date`, `session_type`, `status`, `notes`, `cutoff_time`, `qr_expires_at`, `closing_notes`, `activated_at`, `closed_at`, `created_by`)
SELECT
  seed.session_code,
  seed.session_date,
  seed.session_type,
  'closed',
  'Demo attendance analytics seed',
  seed.cutoff_time,
  CONCAT(seed.session_date, ' ', seed.end_time),
  'Seeded automatically for analytics preview',
  CONCAT(seed.session_date, ' ', seed.cutoff_time),
  CONCAT(seed.session_date, ' ', seed.end_time),
  admin_user.id
FROM (
  SELECT 'seedsession000000000000000000000001' AS session_code, DATE_SUB(CURDATE(), INTERVAL 27 DAY) AS session_date, 'kebaktian' AS session_type, '07:30:00' AS cutoff_time, '10:30:00' AS end_time
  UNION ALL SELECT 'seedsession000000000000000000000002', DATE_SUB(CURDATE(), INTERVAL 24 DAY), 'kebaktian', '07:30:00', '10:25:00'
  UNION ALL SELECT 'seedsession000000000000000000000003', DATE_SUB(CURDATE(), INTERVAL 20 DAY), 'dharma_talk', '19:00:00', '21:10:00'
  UNION ALL SELECT 'seedsession000000000000000000000004', DATE_SUB(CURDATE(), INTERVAL 17 DAY), 'kebaktian', '07:30:00', '10:20:00'
  UNION ALL SELECT 'seedsession000000000000000000000005', DATE_SUB(CURDATE(), INTERVAL 13 DAY), 'special_event', '08:00:00', '11:45:00'
  UNION ALL SELECT 'seedsession000000000000000000000006', DATE_SUB(CURDATE(), INTERVAL 10 DAY), 'kebaktian', '07:30:00', '10:15:00'
  UNION ALL SELECT 'seedsession000000000000000000000007', DATE_SUB(CURDATE(), INTERVAL 6 DAY), 'dharma_talk', '19:00:00', '21:00:00'
  UNION ALL SELECT 'seedsession000000000000000000000008', DATE_SUB(CURDATE(), INTERVAL 3 DAY), 'kebaktian', '07:30:00', '10:35:00'
) AS seed
JOIN `users` admin_user ON admin_user.email = 'admin@ptijs.local'
WHERE NOT EXISTS (SELECT 1 FROM `attendance_sessions` LIMIT 1);

-- Seed attendance records across those sessions for analytics charts.
INSERT INTO `attendance_records`
  (`session_id`, `member_id`, `attendance_type`, `check_in_method`, `recorded_by`, `recorded_at`, `created_at`)
SELECT
  s.id,
  mp.id,
  seed.attendance_type,
  seed.check_in_method,
  admin_user.id,
  CONCAT(s.session_date, ' ', seed.recorded_time),
  CONCAT(s.session_date, ' ', seed.recorded_time)
FROM (
  SELECT 1 AS session_order, 'ayu@ptijs.local' AS email, 'on_time' AS attendance_type, 'qr' AS check_in_method, '07:08:00' AS recorded_time
  UNION ALL SELECT 1, 'bima@ptijs.local', 'on_time', 'qr', '07:12:00'
  UNION ALL SELECT 1, 'cindy@ptijs.local', 'late', 'qr', '07:41:00'
  UNION ALL SELECT 1, 'dion@ptijs.local', 'on_time', 'manual', '07:15:00'
  UNION ALL SELECT 1, 'eka@ptijs.local', 'on_time', 'qr', '07:22:00'
  UNION ALL SELECT 1, 'farhan@ptijs.local', 'late', 'manual', '07:49:00'
  UNION ALL SELECT 1, 'gita@ptijs.local', 'on_time', 'qr', '07:18:00'
  UNION ALL SELECT 1, 'indah@ptijs.local', 'on_time', 'qr', '07:27:00'

  UNION ALL SELECT 2, 'ayu@ptijs.local', 'on_time', 'qr', '07:11:00'
  UNION ALL SELECT 2, 'bima@ptijs.local', 'late', 'qr', '07:36:00'
  UNION ALL SELECT 2, 'cindy@ptijs.local', 'on_time', 'qr', '07:18:00'
  UNION ALL SELECT 2, 'dion@ptijs.local', 'on_time', 'manual', '07:24:00'
  UNION ALL SELECT 2, 'eka@ptijs.local', 'on_time', 'qr', '07:16:00'
  UNION ALL SELECT 2, 'gita@ptijs.local', 'late', 'qr', '07:45:00'
  UNION ALL SELECT 2, 'hendra@ptijs.local', 'on_time', 'manual', '07:21:00'

  UNION ALL SELECT 3, 'ayu@ptijs.local', 'on_time', 'qr', '18:42:00'
  UNION ALL SELECT 3, 'cindy@ptijs.local', 'on_time', 'qr', '18:55:00'
  UNION ALL SELECT 3, 'dion@ptijs.local', 'late', 'manual', '19:12:00'
  UNION ALL SELECT 3, 'farhan@ptijs.local', 'on_time', 'qr', '18:50:00'
  UNION ALL SELECT 3, 'gita@ptijs.local', 'on_time', 'qr', '18:47:00'
  UNION ALL SELECT 3, 'indah@ptijs.local', 'late', 'manual', '19:18:00'

  UNION ALL SELECT 4, 'ayu@ptijs.local', 'on_time', 'qr', '07:05:00'
  UNION ALL SELECT 4, 'bima@ptijs.local', 'on_time', 'qr', '07:14:00'
  UNION ALL SELECT 4, 'cindy@ptijs.local', 'on_time', 'qr', '07:19:00'
  UNION ALL SELECT 4, 'dion@ptijs.local', 'late', 'manual', '07:43:00'
  UNION ALL SELECT 4, 'eka@ptijs.local', 'on_time', 'qr', '07:26:00'
  UNION ALL SELECT 4, 'farhan@ptijs.local', 'on_time', 'qr', '07:23:00'
  UNION ALL SELECT 4, 'gita@ptijs.local', 'on_time', 'qr', '07:21:00'
  UNION ALL SELECT 4, 'hendra@ptijs.local', 'late', 'manual', '07:47:00'
  UNION ALL SELECT 4, 'indah@ptijs.local', 'on_time', 'qr', '07:28:00'

  UNION ALL SELECT 5, 'ayu@ptijs.local', 'on_time', 'qr', '07:46:00'
  UNION ALL SELECT 5, 'bima@ptijs.local', 'on_time', 'manual', '07:58:00'
  UNION ALL SELECT 5, 'cindy@ptijs.local', 'late', 'qr', '08:17:00'
  UNION ALL SELECT 5, 'dion@ptijs.local', 'on_time', 'qr', '07:52:00'
  UNION ALL SELECT 5, 'eka@ptijs.local', 'on_time', 'qr', '07:55:00'
  UNION ALL SELECT 5, 'farhan@ptijs.local', 'late', 'manual', '08:22:00'
  UNION ALL SELECT 5, 'gita@ptijs.local', 'on_time', 'qr', '07:51:00'
  UNION ALL SELECT 5, 'hendra@ptijs.local', 'on_time', 'qr', '07:57:00'
  UNION ALL SELECT 5, 'indah@ptijs.local', 'on_time', 'qr', '07:59:00'
  UNION ALL SELECT 5, 'joko@ptijs.local', 'late', 'manual', '08:19:00'

  UNION ALL SELECT 6, 'ayu@ptijs.local', 'on_time', 'qr', '07:06:00'
  UNION ALL SELECT 6, 'bima@ptijs.local', 'on_time', 'qr', '07:10:00'
  UNION ALL SELECT 6, 'cindy@ptijs.local', 'on_time', 'qr', '07:17:00'
  UNION ALL SELECT 6, 'dion@ptijs.local', 'on_time', 'manual', '07:24:00'
  UNION ALL SELECT 6, 'eka@ptijs.local', 'late', 'qr', '07:34:00'
  UNION ALL SELECT 6, 'farhan@ptijs.local', 'on_time', 'qr', '07:13:00'
  UNION ALL SELECT 6, 'gita@ptijs.local', 'on_time', 'qr', '07:22:00'
  UNION ALL SELECT 6, 'indah@ptijs.local', 'on_time', 'manual', '07:20:00'
  UNION ALL SELECT 6, 'joko@ptijs.local', 'late', 'qr', '07:39:00'

  UNION ALL SELECT 7, 'ayu@ptijs.local', 'on_time', 'qr', '18:45:00'
  UNION ALL SELECT 7, 'cindy@ptijs.local', 'late', 'qr', '19:09:00'
  UNION ALL SELECT 7, 'eka@ptijs.local', 'on_time', 'manual', '18:54:00'
  UNION ALL SELECT 7, 'farhan@ptijs.local', 'on_time', 'qr', '18:49:00'
  UNION ALL SELECT 7, 'gita@ptijs.local', 'on_time', 'qr', '18:52:00'
  UNION ALL SELECT 7, 'hendra@ptijs.local', 'late', 'manual', '19:14:00'
  UNION ALL SELECT 7, 'indah@ptijs.local', 'on_time', 'qr', '18:58:00'

  UNION ALL SELECT 8, 'ayu@ptijs.local', 'on_time', 'qr', '07:07:00'
  UNION ALL SELECT 8, 'bima@ptijs.local', 'on_time', 'qr', '07:09:00'
  UNION ALL SELECT 8, 'cindy@ptijs.local', 'on_time', 'qr', '07:13:00'
  UNION ALL SELECT 8, 'dion@ptijs.local', 'on_time', 'manual', '07:18:00'
  UNION ALL SELECT 8, 'eka@ptijs.local', 'on_time', 'qr', '07:20:00'
  UNION ALL SELECT 8, 'farhan@ptijs.local', 'late', 'manual', '07:46:00'
  UNION ALL SELECT 8, 'gita@ptijs.local', 'on_time', 'qr', '07:25:00'
  UNION ALL SELECT 8, 'hendra@ptijs.local', 'on_time', 'qr', '07:28:00'
  UNION ALL SELECT 8, 'indah@ptijs.local', 'on_time', 'qr', '07:22:00'
  UNION ALL SELECT 8, 'joko@ptijs.local', 'late', 'manual', '07:43:00'
) AS seed
JOIN (
  SELECT 1 AS session_order, DATE_SUB(CURDATE(), INTERVAL 27 DAY) AS session_date, 'kebaktian' AS session_type
  UNION ALL SELECT 2, DATE_SUB(CURDATE(), INTERVAL 24 DAY), 'kebaktian'
  UNION ALL SELECT 3, DATE_SUB(CURDATE(), INTERVAL 20 DAY), 'dharma_talk'
  UNION ALL SELECT 4, DATE_SUB(CURDATE(), INTERVAL 17 DAY), 'kebaktian'
  UNION ALL SELECT 5, DATE_SUB(CURDATE(), INTERVAL 13 DAY), 'special_event'
  UNION ALL SELECT 6, DATE_SUB(CURDATE(), INTERVAL 10 DAY), 'kebaktian'
  UNION ALL SELECT 7, DATE_SUB(CURDATE(), INTERVAL 6 DAY), 'dharma_talk'
  UNION ALL SELECT 8, DATE_SUB(CURDATE(), INTERVAL 3 DAY), 'kebaktian'
) AS session_map
  ON session_map.session_order = seed.session_order
JOIN `attendance_sessions` s
  ON s.session_date = session_map.session_date
 AND s.session_type = session_map.session_type
JOIN `users` u ON u.email = seed.email
JOIN `member_profiles` mp ON mp.user_id = u.id
JOIN `users` admin_user ON admin_user.email = 'admin@ptijs.local'
LEFT JOIN `attendance_records` ar
  ON ar.session_id = s.id
 AND ar.member_id = mp.id
WHERE ar.id IS NULL;

-- Seed streaks for the same demo members if streak table is still empty.
INSERT INTO `sadhu_streaks` (`member_id`, `current_streak`, `longest_streak`, `last_attendance_date`)
SELECT
  mp.id,
  seed.current_streak,
  seed.longest_streak,
  DATE_SUB(CURDATE(), INTERVAL seed.last_seen_days_ago DAY)
FROM `member_profiles` mp
JOIN `users` u ON u.id = mp.user_id
JOIN (
  SELECT 'ayu@ptijs.local' AS email, 4 AS current_streak, 8 AS longest_streak, 3 AS last_seen_days_ago
  UNION ALL SELECT 'bima@ptijs.local', 1, 5, 3
  UNION ALL SELECT 'cindy@ptijs.local', 2, 6, 3
  UNION ALL SELECT 'dion@ptijs.local', 1, 4, 3
  UNION ALL SELECT 'eka@ptijs.local', 3, 5, 3
  UNION ALL SELECT 'farhan@ptijs.local', 1, 3, 3
  UNION ALL SELECT 'gita@ptijs.local', 4, 7, 3
  UNION ALL SELECT 'hendra@ptijs.local', 2, 4, 3
  UNION ALL SELECT 'indah@ptijs.local', 3, 6, 3
  UNION ALL SELECT 'joko@ptijs.local', 1, 2, 3
) AS seed ON seed.email = u.email
LEFT JOIN `sadhu_streaks` ss ON ss.member_id = mp.id
WHERE ss.id IS NULL;

-- Demo login for the seed admin:
-- email: admin@ptijs.local
-- password: password123
