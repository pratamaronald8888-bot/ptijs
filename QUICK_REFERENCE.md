# Quick Reference Guide
## Pemuda Tridharma Indonesia Jakarta Selatan Database Schema

---

## TABLE SUMMARY

| Table | Rows/Mo | Purpose | Keys |
|-------|---------|---------|------|
| **users** | 5-10 | Admin & member login | PK: id, FK: - |
| **member_profiles** | 5-10 | Extended member data | PK: id, FK: user_id |
| **attendance_sessions** | 100-200 | Session tracking | PK: id, FK: created_by |
| **attendance_records** | 2000-5000 | Individual check-ins | PK: id, FK: member_id, session_id |
| **sadhu_streaks** | 0 (1/member) | Streak tracking | PK: id, FK: member_id |
| **service_points** | 0 (1/member) | Points aggregate | PK: id, FK: member_id |
| **service_point_records** | 500-1000 | Point transactions | PK: id, FK: member_id |
| **reward_claims** | 50-100 | Reward claims | PK: id, FK: member_id |
| **events** | 5-10 | Event definitions | PK: id, FK: created_by |
| **event_registrations** | 100-500 | Event signups | PK: id, FK: event_id, member_id |
| **donations** | 200-500 | Donation records | PK: id, FK: member_id |
| **announcements** | 10-20 | News/updates | PK: id, FK: created_by |
| **contact_persons** | 30-50 | Contact info | PK: id, FK: event_id, announcement_id |
| **gallery** | 100-300 | Media storage | PK: id, FK: uploaded_by |
| **event_publications** | 20-40 | Public events | PK: id, FK: event_id |
| **inventory_items** | 50-100 | Inventory tracking | PK: id, FK: managed_by |
| **borrow_logs** | 100-200 | Borrow history | PK: id, FK: item_id, borrower_id |
| **activity_logs** | 5000-10000 | Audit trail | PK: id, FK: user_id |

---

## CORE TABLES (Must Have)

```sql
-- 1. USERS
CREATE TABLE users (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  email VARCHAR(255) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  phone VARCHAR(20),
  role ENUM('admin','member','leader','volunteer','committee','donor'),
  status ENUM('active','inactive','suspended') DEFAULT 'active',
  last_login_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP NULL,
  KEY (email), KEY (role), KEY (status), KEY (deleted_at)
);

-- 2. MEMBER_PROFILES
CREATE TABLE member_profiles (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT UNIQUE NOT NULL,
  member_id VARCHAR(50) UNIQUE NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  phone VARCHAR(20),
  address TEXT,
  date_of_birth DATE,
  photo_url VARCHAR(255),
  tags JSON,
  total_attendances INT DEFAULT 0,
  total_events_joined INT DEFAULT 0,
  status ENUM('active','inactive') DEFAULT 'active',
  join_date DATE NOT NULL,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP NULL,
  KEY (user_id), KEY (member_id), KEY (status), KEY (join_date),
  FULLTEXT INDEX (full_name),
  CONSTRAINT fk_member_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 3. ATTENDANCE_SESSIONS
CREATE TABLE attendance_sessions (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  session_date DATE NOT NULL,
  activity_type ENUM('worship','dharma_talk','meditation','study','holiday','special_event'),
  title VARCHAR(255),
  description TEXT,
  speaker VARCHAR(255),
  topic VARCHAR(255),
  reason VARCHAR(255),
  notes TEXT,
  qr_code VARCHAR(100) UNIQUE,
  qr_expires_at TIMESTAMP NULL,
  status ENUM('active','closed') DEFAULT 'active',
  total_expected INT,
  created_by BIGINT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  closed_at TIMESTAMP NULL,
  closing_notes TEXT,
  activity_report TEXT,
  KEY (qr_code), KEY (session_date), KEY (activity_type), KEY (status), KEY (created_by),
  CONSTRAINT fk_session_user FOREIGN KEY (created_by) REFERENCES users(id)
);

-- 4. ATTENDANCE_RECORDS
CREATE TABLE attendance_records (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  member_id BIGINT NOT NULL,
  attendance_session_id BIGINT NOT NULL,
  check_in_time TIMESTAMP NOT NULL,
  method ENUM('qr','manual') DEFAULT 'qr',
  status ENUM('on_time','late') DEFAULT 'on_time',
  is_late BOOLEAN DEFAULT 0,
  notes TEXT,
  recorded_by BIGINT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP NULL,
  UNIQUE KEY (member_id, attendance_session_id),
  KEY (attendance_session_id), KEY (method), KEY (status), KEY (check_in_time),
  CONSTRAINT fk_record_member FOREIGN KEY (member_id) REFERENCES member_profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_record_session FOREIGN KEY (attendance_session_id) REFERENCES attendance_sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_record_user FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
);

-- 5. SADHU_STREAKS
CREATE TABLE sadhu_streaks (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  member_id BIGINT UNIQUE NOT NULL,
  current_streak_count INT DEFAULT 0,
  longest_streak_count INT DEFAULT 0,
  last_attendance_date DATE,
  tier VARCHAR(100),
  tier_achieved_date DATE,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY (member_id), KEY (current_streak_count), KEY (longest_streak_count), KEY (tier),
  CONSTRAINT fk_streak_member FOREIGN KEY (member_id) REFERENCES member_profiles(id) ON DELETE CASCADE
);

-- 6. SERVICE_POINTS
CREATE TABLE service_points (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  member_id BIGINT UNIQUE NOT NULL,
  points_earned INT DEFAULT 0,
  points_claimed INT DEFAULT 0,
  total_points INT DEFAULT 0,
  last_activity_date DATE,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY (member_id), KEY (total_points), KEY (last_activity_date),
  CONSTRAINT fk_points_member FOREIGN KEY (member_id) REFERENCES member_profiles(id) ON DELETE CASCADE
);

-- 7. SERVICE_POINT_RECORDS
CREATE TABLE service_point_records (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  member_id BIGINT NOT NULL,
  points INT DEFAULT 1,
  activity_date DATE NOT NULL,
  award_session_id BIGINT,
  awarded_by BIGINT NOT NULL,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP NULL,
  KEY (member_id, activity_date), KEY (activity_date), KEY (award_session_id),
  CONSTRAINT fk_pointrec_member FOREIGN KEY (member_id) REFERENCES member_profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_pointrec_session FOREIGN KEY (award_session_id) REFERENCES attendance_sessions(id) ON DELETE SET NULL,
  CONSTRAINT fk_pointrec_user FOREIGN KEY (awarded_by) REFERENCES users(id)
);

-- 8. REWARD_CLAIMS
CREATE TABLE reward_claims (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  member_id BIGINT NOT NULL,
  reward_type ENUM('lunch','other') DEFAULT 'lunch',
  points_used INT DEFAULT 4,
  claimed_date TIMESTAMP NOT NULL,
  status ENUM('claimed','received','cancelled') DEFAULT 'claimed',
  notes TEXT,
  claimed_by BIGINT NOT NULL,
  received_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP NULL,
  KEY (member_id, status), KEY (claimed_date), KEY (status),
  CONSTRAINT fk_claim_member FOREIGN KEY (member_id) REFERENCES member_profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_claim_user FOREIGN KEY (claimed_by) REFERENCES users(id)
);

-- 9. DONATIONS
CREATE TABLE donations (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  member_id BIGINT,
  amount DECIMAL(15,2) NOT NULL,
  donation_type ENUM('monthly','vesak','special','one_time') DEFAULT 'one_time',
  donation_date DATE NOT NULL,
  reference_number VARCHAR(100),
  notes TEXT,
  received_by BIGINT NOT NULL,
  payment_method ENUM('cash','transfer','card','other'),
  receipt_issued BOOLEAN DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP NULL,
  KEY (member_id, donation_date), KEY (donation_date), KEY (donation_type), KEY (reference_number),
  CONSTRAINT fk_donation_member FOREIGN KEY (member_id) REFERENCES member_profiles(id) ON DELETE SET NULL,
  CONSTRAINT fk_donation_user FOREIGN KEY (received_by) REFERENCES users(id)
);

-- 10. EVENTS
CREATE TABLE events (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME,
  location_name VARCHAR(255) NOT NULL,
  address VARCHAR(255),
  location_later BOOLEAN DEFAULT 0,
  category ENUM('worship','dharma_talk','meditation','study','special','holiday'),
  event_type ENUM('offline','online') DEFAULT 'offline',
  capacity INT DEFAULT 100,
  speaker VARCHAR(255),
  topic VARCHAR(255),
  dress_code VARCHAR(255),
  registration_required BOOLEAN DEFAULT 0,
  registration_link VARCHAR(255),
  platform VARCHAR(100),
  link VARCHAR(255),
  link_later BOOLEAN DEFAULT 0,
  cover_image VARCHAR(255),
  status ENUM('draft','published','archived') DEFAULT 'draft',
  created_by BIGINT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP NULL,
  KEY (date, start_time), KEY (category), KEY (status), KEY (created_by),
  CONSTRAINT fk_event_user FOREIGN KEY (created_by) REFERENCES users(id)
);

-- 11. INVENTORY_ITEMS
CREATE TABLE inventory_items (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  category VARCHAR(100) NOT NULL,
  quantity INT DEFAULT 0,
  unit VARCHAR(50),
  location VARCHAR(255) NOT NULL,
  status ENUM('available','borrowed','low_stock') DEFAULT 'available',
  minimum_quantity INT DEFAULT 10,
  purchase_date DATE,
  purchase_price DECIMAL(15,2),
  notes TEXT,
  managed_by BIGINT,
  last_updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY (category), KEY (status), KEY (location),
  FULLTEXT INDEX (name),
  CONSTRAINT fk_inventory_user FOREIGN KEY (managed_by) REFERENCES users(id) ON DELETE SET NULL
);

-- 12. BORROW_LOGS
CREATE TABLE borrow_logs (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  item_id BIGINT NOT NULL,
  borrower_id BIGINT,
  borrowed_by_user BIGINT,
  borrow_date DATE NOT NULL,
  expected_return_date DATE,
  actual_return_date DATE,
  purpose TEXT NOT NULL,
  status ENUM('active','returned','lost') DEFAULT 'active',
  quantity_borrowed INT DEFAULT 1,
  condition_before VARCHAR(255),
  condition_after VARCHAR(255),
  notes TEXT,
  recorded_by BIGINT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY (item_id), KEY (borrower_id), KEY (status), KEY (borrow_date), KEY (expected_return_date),
  CONSTRAINT fk_borrow_item FOREIGN KEY (item_id) REFERENCES inventory_items(id) ON DELETE CASCADE,
  CONSTRAINT fk_borrow_member FOREIGN KEY (borrower_id) REFERENCES member_profiles(id) ON DELETE SET NULL,
  CONSTRAINT fk_borrow_user FOREIGN KEY (borrowed_by_user) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_borrow_recorder FOREIGN KEY (recorded_by) REFERENCES users(id)
);

-- 13. ACTIVITY_LOGS
CREATE TABLE activity_logs (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(100) NOT NULL,
  entity_id BIGINT,
  old_values JSON,
  new_values JSON,
  ip_address VARCHAR(45),
  user_agent VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP NULL,
  KEY (user_id, action), KEY (entity_type, entity_id), KEY (created_at), KEY (action),
  CONSTRAINT fk_log_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);
```

---

## CRITICAL RELATIONSHIPS

```
users (1) ──┬─→ (M) member_profiles
            ├─→ (M) attendance_sessions.created_by
            ├─→ (M) events.created_by
            ├─→ (M) activity_logs.user_id
            └─→ (M) attendance_records.recorded_by

member_profiles (1) ──┬─→ (M) attendance_records
                      ├─→ (M) attendance_sessions
                      ├─→ (M) sadhu_streaks
                      ├─→ (M) service_points
                      ├─→ (M) service_point_records
                      ├─→ (M) reward_claims
                      ├─→ (M) donations
                      ├─→ (M) event_registrations
                      └─→ (M) borrow_logs

attendance_sessions (1) ──┬─→ (M) attendance_records
                          └─→ (M) service_point_records

events (1) ──┬─→ (M) event_registrations
             ├─→ (M) contact_persons
             ├─→ (M) event_publications
             └─→ (1:M) event_checklist

inventory_items (1) ──→ (M) borrow_logs
```

---

## UNIQUE CONSTRAINTS

| Table | Field(s) | Reason |
|-------|----------|--------|
| users | email | Prevent duplicate logins |
| member_profiles | user_id | 1:1 relationship |
| member_profiles | member_id | Unique member ID |
| attendance_records | (member_id, attendance_session_id) | No duplicate check-ins |
| sadhu_streaks | member_id | 1:1 relationship |
| service_points | member_id | 1:1 aggregate |
| event_registrations | (event_id, member_id) | No duplicate registrations |
| attendance_sessions | qr_code | Unique QR codes |

---

## INDEXES TO CREATE

```sql
-- Search & Filter
CREATE FULLTEXT INDEX ft_users_name ON users(full_name);
CREATE FULLTEXT INDEX ft_members_name ON member_profiles(full_name);
CREATE FULLTEXT INDEX ft_events_title ON events(title, description);
CREATE FULLTEXT INDEX ft_announcements ON announcements(title, description);
CREATE FULLTEXT INDEX ft_inventory ON inventory_items(name);

-- Range Queries
CREATE INDEX idx_attendance_date ON attendance_sessions(session_date);
CREATE INDEX idx_events_date ON events(date);
CREATE INDEX idx_donations_date ON donations(donation_date);
CREATE INDEX idx_borrows_date ON borrow_logs(borrow_date);
CREATE INDEX idx_logs_created ON activity_logs(created_at);

-- Foreign Key Lookups
CREATE INDEX idx_attendance_member ON attendance_records(member_id);
CREATE INDEX idx_attendance_session ON attendance_records(attendance_session_id);
CREATE INDEX idx_borrows_item ON borrow_logs(item_id);
CREATE INDEX idx_borrows_member ON borrow_logs(borrower_id);

-- Compound Indexes
CREATE INDEX idx_member_attn ON attendance_records(member_id, check_in_time DESC);
CREATE INDEX idx_member_donation ON donations(member_id, donation_date DESC);
CREATE INDEX idx_session_activity ON attendance_sessions(session_date, activity_type);
CREATE INDEX idx_reward_status ON reward_claims(member_id, status);
```

---

## KEY CALCULATIONS (Backend Logic)

```javascript
// 1. SADHU STREAK CALCULATION
function calculateSadhuStreak(memberId) {
  const lastMissed = db.query(`
    SELECT MAX(session_date) as last_missed
    FROM attendance_sessions
    WHERE member_id NOT IN (
      SELECT DISTINCT member_id FROM attendance_records
    )
  `);
  
  const currentStreak = db.query(`
    SELECT COUNT(DISTINCT session_date) as streak
    FROM attendance_sessions
    WHERE session_date > ? AND session_date IN (
      SELECT DISTINCT session_date FROM attendance_records
      WHERE member_id = ?
    )
  `, [lastMissed, memberId]);
  
  return currentStreak;
}

// 2. ATTENDANCE RATE (%)
function getAttendanceRate(memberId, months = 3) {
  const total = db.query(`
    SELECT COUNT(DISTINCT session_date) as sessions
    FROM attendance_sessions
    WHERE session_date >= DATE_SUB(NOW(), INTERVAL ? MONTH)
  `, [months]);
  
  const attended = db.query(`
    SELECT COUNT(DISTINCT session_date) as attended
    FROM attendance_sessions s
    JOIN attendance_records a ON s.id = a.attendance_session_id
    WHERE a.member_id = ? AND s.session_date >= DATE_SUB(NOW(), INTERVAL ? MONTH)
  `, [memberId, months]);
  
  return (attended / total) * 100;
}

// 3. SERVICE POINTS AVAILABLE
function getAvailablePoints(memberId) {
  return db.query(`
    SELECT (points_earned - points_claimed) as available
    FROM service_points WHERE member_id = ?
  `, [memberId]);
}

// 4. AUTO STATUS (On Time vs Late)
function calculateStatus(eventStartTime, checkInTime) {
  return checkInTime > eventStartTime ? 'late' : 'on_time';
}

// 5. TIER ASSIGNMENT
function assignTier(streakCount) {
  if (streakCount >= 50) return 'Arhat';
  if (streakCount >= 30) return 'Bodhi';
  return null;
}

// 6. LOW STOCK CHECK
function checkLowStock(itemId) {
  const item = db.query(`
    SELECT quantity, minimum_quantity FROM inventory_items WHERE id = ?
  `, [itemId]);
  
  return item.quantity < item.minimum_quantity;
}

// 7. DAYS OVERDUE
function getDaysOverdue(borrowLogId) {
  const log = db.query(`
    SELECT expected_return_date FROM borrow_logs WHERE id = ? AND status = 'active'
  `, [borrowLogId]);
  
  return Math.floor((Date.now() - log.expected_return_date) / (1000 * 60 * 60 * 24));
}
```

---

## PERFORMANCE TIPS

1. **Use Pagination**: Always paginate when returning lists (10-50 items/page)
2. **Lazy Load**: Load attendance history on-demand, not all at once
3. **Cache Dashboard**: Cache dashboard stats for 5 minutes
4. **Index Wisely**: Prioritize indexes on: (member_id), (session_date), (status)
5. **Soft Deletes**: Always filter `WHERE deleted_at IS NULL`
6. **Batch Operations**: Batch insert/update award points (3 leaders at once)
7. **Aggregate Tables**: Keep `sadhu_streaks`, `service_points` updated for quick access

---

## MIGRATION CHECKLIST

- [ ] Create `users` table
- [ ] Create `member_profiles` table
- [ ] Create `attendance_sessions` table
- [ ] Create `attendance_records` table
- [ ] Create `sadhu_streaks` table
- [ ] Create `service_points` table
- [ ] Create `service_point_records` table
- [ ] Create `reward_claims` table
- [ ] Create `donations` table
- [ ] Create `events` table
- [ ] Create `event_registrations` table
- [ ] Create `announcements` table
- [ ] Create `contact_persons` table
- [ ] Create `gallery` table
- [ ] Create `event_publications` table
- [ ] Create `inventory_items` table
- [ ] Create `borrow_logs` table
- [ ] Create `activity_logs` table
- [ ] Add UNIQUE constraints
- [ ] Add FOREIGN KEY constraints
- [ ] Create FULLTEXTindexes
- [ ] Create compound indexes
- [ ] Add CHECK constraints (optional)
- [ ] Create VIEWs for common queries (optional)
- [ ] Create TRIGGERs for auto-calculations (optional)

---

**Database Ready for Implementation ✓**

**Next Phase**: Backend API Development (Node.js/Express)
