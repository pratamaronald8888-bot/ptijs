# Database Design Analysis
## Pemuda Tridharma Indonesia Jakarta Selatan - Member Portal & Admin Dashboard

**Tanggal**: 24 Maret 2026  
**Teknologi**: MySQL 8.0+  
**Charset**: UTF-8MB4, Collation: utf8mb4_unicode_ci

---

## 1. RINGKASAN FITUR YANG DIIDENTIFIKASI

### A. AUTHENTICATION & USER MANAGEMENT
- Login admin dengan email dan password
- Member portal dengan login
- Role-based access: Admin, Member, Leader, Volunteer, Committee, Donor
- Manajemen profil user

### B. ATTENDANCE MANAGEMENT (Kehadiran)
- **Manual Attendance**: Admin dapat mencatat kehadiran secara manual
- **QR Code Attendance**: Member dapat scan QR code untuk absensi otomatis
- **Attendance History**: Riwayat kehadiran per member dengan status (Present, Late, Missed)
- **Activity Sessions**: Sesi kehadiran per aktivitas dengan QR code yang expired setiap 30 detik
- **Attendance Statistics**: Tracking present count, late count, missed count

### C. EVENTS MANAGEMENT
- CRUD Events dengan detail: title, date, time, location, capacity, speaker
- Event categories: Worship, Dharma Talk, Meditation, Study, Special Event, Holiday
- Event checklist: MC, Sound, Documentation, Consumption
- Contact persons untuk setiap event
- Event status: Confirmed, Pending, Cancelled, Draft, Published, Archived
- Event registration untuk members

### D. SADHU STREAK (Konsistensi Kehadiran)
- Tracking consecutive attendance days per member
- Tier system (Bodhi tier = 30+ day streak)
- Highest streak tracking
- Award notifications

### E. SERVICE POINTS (Point Mimpin)
- Award points untuk 3 leaders per session
- 1 point per activity leadership
- Claim reward system (4 points = lunch reward)
- History tracking dengan total points dan total claimed

### F. CONTENT MANAGEMENT
- **Events Publishing**: Publish/draft/archive events
- **Gallery**: Image dan video management
- **Announcements**: Berita dan pengumuman dengan broadcast text
- **Contact Management**: Simpan kontak person per event/announcement

### G. INVENTORY MANAGEMENT
- Item tracking: name, category, quantity, location
- Borrow/return system dengan logs
- Item status: Available, Borrowed, Low Stock
- Borrower tracking dengan purpose dan tanggal

### H. MEMBER & DONOR MANAGEMENT
- Member profiles: name, email, phone, memberId, tags
- Donor tracking: total donation, last donation date
- Member tags: Donor, Volunteer, Committee, etc.
- Join date tracking
- Donation history per member

### I. DASHBOARD & ANALYTICS
- Total active members count
- Today's attendance rate
- Highest Bodhi streak tracking
- Service points awarded this month
- Recent activities log
- Upcoming activities
- Income/Finance tracking

---

## 2. ENTITAS & RELATIONSHIPS DIAGRAM

```
┌─────────────────────────────────────────────────────────────┐
│                      CORE ENTITIES                          │
└─────────────────────────────────────────────────────────────┘

Users (Admin, Member)
├── name, email, password (hashed), phone
├── role, status
├── created_at, updated_at
└── member_id (auto-generated untuk members)

├─ belongs_to_many: MemberProfiles
├─ has_many: AttendanceRecords
├─ has_many: ServicePointRecords
└─ has_many: BorrowLogs

├─────────────────────────────────────────────────────────────┐
│              ATTENDANCE & EVENTS                            │
└─────────────────────────────────────────────────────────────┘

Events
├── title, description, date, time, location, category
├── capacity, speaker, dress_code, status
├── event_type (offline/online), platform, link
├── created_at, updated_at
└── contact_persons (relation)

AttendanceSessions
├── date, activity_type (Worship, Dharma Talk, etc)
├── qr_code, qr_expires_at, status (Active/Closed)
├── speaker, topic, reason, title, notes
├── created_at, closed_at
└── has_many: AttendanceRecords

AttendanceRecords
├── user_id, attendance_session_id
├── check_in_time, status (On Time/Late)
├── method (QR/Manual), is_late
├── created_at
└── on_time_indicator (boolean)

├─────────────────────────────────────────────────────────────┐
│              MEMBER TRACKING                                │
└─────────────────────────────────────────────────────────────┘

MemberProfiles
├── user_id, member_id, full_name, date_of_birth
├── phone, address, photo_url
├── tags (Donor, Volunteer, Committee, etc)
├── total_attendances, total_events_joined
├── status (Active/Inactive)
├── created_at, updated_at
└── has_many: Donations, ServicePoints

SadhuStreaks
├── member_id, current_streak_count
├── longest_streak_count, last_attendance_date
├── tier (Bodhi: 30+ days)
├── updated_at
└── tracks consecutive days

ServicePoints
├── member_id, points_earned, points_claimed
├── total_points = earned - claimed
├── last_activity_date, created_at
└── tracks leadership points

ServicePointRecords
├── member_id, points, activity_date
├── awarded_by_session_id
├── created_at
└── detail per award

Donations
├── member_id, amount, donation_type
├── donation_date, reference_number
├── notes, received_by
├── created_at
└── tracks per donation instance

├─────────────────────────────────────────────────────────────┐
│              CONTENT & EVENTS MANAGEMENT                    │
└─────────────────────────────────────────────────────────────┘

EventPublications
├── title, date, time, location, description
├── capacity, registered_count, status
├── event_type (offline/online), speaker
├── contact_persons (relation)
├── created_at, published_at, updated_at
└── status: draft, published, archived

Announcements
├── title, description, image, status
├── broadcast_text, broadcast_image
├── display_contacts (boolean)
├── contact_persons (relation)
├── created_at, published_at, updated_at
└── status: draft, published, archived

Gallery
├── title, description, file_url, file_type (image/video)
├── status (draft/published/archived)
├── created_at, updated_at
└── tracks images dan video untuk gallery

ContactPersons
├── name, role, whatsapp, email
├── display_in_announcement (boolean)
├── linked_event_id/announcement_id/publication_id
└── created_at, updated_at

├─────────────────────────────────────────────────────────────┐
│              INVENTORY MANAGEMENT                           │
└─────────────────────────────────────────────────────────────┘

InventoryItems
├── name, category, quantity, location
├── status (Available/Borrowed/Low Stock)
├── last_updated_at
└── has_many: BorrowLogs

BorrowLogs
├── item_id, borrower_id (user_id)
├── borrow_date, return_date
├── purpose, status (Active/Returned)
├── created_at
└── tracks borrow history

└─────────────────────────────────────────────────────────────┘
```

---

## 3. DETAILED TABLE SCHEMAS

### **1. USERS** (Authentication & Roles)
```sql
users
├── id (PK, BIGINT UNSIGNED AUTO_INCREMENT)
├── email (VARCHAR(255) UNIQUE NOT NULL)
├── password (VARCHAR(255) NOT NULL - bcrypt hashed)
├── full_name (VARCHAR(255) NOT NULL)
├── phone (VARCHAR(20) NULLABLE)
├── role (ENUM: 'admin', 'member', 'leader', 'volunteer', 'committee', 'donor')
├── status (ENUM: 'active', 'inactive', 'suspended' DEFAULT='active')
├── last_login_at (TIMESTAMP NULLABLE)
├── created_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP)
├── updated_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE)
└── deleted_at (TIMESTAMP NULLABLE - soft delete)

Indexes:
├── PRIMARY KEY (id)
├── UNIQUE KEY (email)
├── KEY (role)
├── KEY (status)
└── KEY (deleted_at)
```

### **2. MEMBER_PROFILES** (Data Profil Anggota)
```sql
member_profiles
├── id (PK, BIGINT UNSIGNED AUTO_INCREMENT)
├── user_id (FK → users.id, UNIQUE)
├── member_id (VARCHAR(50) UNIQUE NOT NULL) [Format: VDP-YYYY-NNN]
├── full_name (VARCHAR(255) NOT NULL)
├── phone (VARCHAR(20) NULLABLE)
├── address (TEXT NULLABLE)
├── date_of_birth (DATE NULLABLE)
├── photo_url (VARCHAR(255) NULLABLE)
├── tags (JSON) [Stored as JSON array: ["Donor", "Volunteer"]]
├── total_attendances (INT DEFAULT 0)
├── total_events_joined (INT DEFAULT 0)
├── status (ENUM: 'active', 'inactive' DEFAULT='active')
├── join_date (DATE NOT NULL)
├── notes (TEXT NULLABLE)
├── created_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP)
├── updated_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE)
└── deleted_at (TIMESTAMP NULLABLE)

Indexes:
├── PRIMARY KEY (id)
├── UNIQUE KEY (user_id)
├── UNIQUE KEY (member_id)
├── KEY (status)
├── KEY (join_date)
└── FULLTEXT INDEX (full_name)
```

### **3. EVENTS** (Manajemen Event)
```sql
events
├── id (PK, BIGINT UNSIGNED AUTO_INCREMENT)
├── title (VARCHAR(255) NOT NULL)
├── description (TEXT NULLABLE)
├── date (DATE NOT NULL)
├── start_time (TIME NOT NULL)
├── end_time (TIME NULLABLE)
├── location_name (VARCHAR(255) NOT NULL)
├── address (VARCHAR(255) NULLABLE)
├── location_later (BOOLEAN DEFAULT 0)
├── category (ENUM: 'worship', 'dharma_talk', 'meditation', 'study', 'special', 'holiday')
├── event_type (ENUM: 'offline', 'online' DEFAULT='offline')
├── capacity (INT DEFAULT 100)
├── speaker (VARCHAR(255) NULLABLE)
├── topic (VARCHAR(255) NULLABLE)
├── dress_code (VARCHAR(255) NULLABLE)
├── registration_required (BOOLEAN DEFAULT 0)
├── registration_link (VARCHAR(255) NULLABLE)
├── platform (VARCHAR(100) NULLABLE) [untuk online events: zoom, google_meet, etc]
├── link (VARCHAR(255) NULLABLE)
├── link_later (BOOLEAN DEFAULT 0)
├── cover_image (VARCHAR(255) NULLABLE)
├── status (ENUM: 'draft', 'published', 'archived' DEFAULT='draft')
├── created_by (FK → users.id)
├── created_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP)
├── updated_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE)
└── deleted_at (TIMESTAMP NULLABLE)

Indexes:
├── PRIMARY KEY (id)
├── KEY (date, time)
├── KEY (category)
├── KEY (status)
├── KEY (created_by)
└── KEY (deleted_at)
```

### **4. EVENT_REGISTRATIONS** (Registrasi Event)
```sql
event_registrations
├── id (PK, BIGINT UNSIGNED AUTO_INCREMENT)
├── event_id (FK → events.id)
├── member_id (FK → member_profiles.id)
├── registration_date (TIMESTAMP NOT NULL)
├── status (ENUM: 'registered', 'cancelled' DEFAULT='registered')
├── attended (BOOLEAN DEFAULT NULL - NULL = belum event, true = attended, false = no show)
├── notes (TEXT NULLABLE)
├── created_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP)
└── updated_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE)

Indexes:
├── PRIMARY KEY (id)
├── UNIQUE KEY (event_id, member_id)
├── KEY (member_id)
├── KEY (status)
└── KEY (attended)
```

### **5. ATTENDANCE_SESSIONS** (Sesi Kehadiran)
```sql
attendance_sessions
├── id (PK, BIGINT UNSIGNED AUTO_INCREMENT)
├── session_date (DATE NOT NULL)
├── activity_type (ENUM: 'worship', 'dharma_talk', 'meditation', 'Holiday', 'special_event')
├── title (VARCHAR(255) NULLABLE) [untuk special events]
├── description (TEXT NULLABLE)
├── speaker (VARCHAR(255) NULLABLE) [untuk dharma talk]
├── topic (VARCHAR(255) NULLABLE) [untuk dharma talk]
├── reason (VARCHAR(255) NULLABLE) [untuk holiday]
├── notes (TEXT NULLABLE) [untuk special event dan general notes]
├── qr_code (VARCHAR(100) UNIQUE NULLABLE) [Format: ATTENDANCE-{timestamp}-{random}]
├── qr_expires_at (TIMESTAMP NULLABLE)
├── status (ENUM: 'active', 'closed' DEFAULT='active')
├── total_expected (INT NULLABLE)
├── created_by (FK → users.id)
├── created_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP)
├── closed_at (TIMESTAMP NULLABLE)
├── closing_notes (TEXT NULLABLE)
└── activity_report (TEXT NULLABLE)

Indexes:
├── PRIMARY KEY (id)
├── UNIQUE KEY (qr_code)
├── KEY (session_date)
├── KEY (activity_type)
├── KEY (status)
├── KEY (created_by)
└── KEY (created_at)
```

### **6. ATTENDANCE_RECORDS** (Catatan Kehadiran)
```sql
attendance_records
├── id (PK, BIGINT UNSIGNED AUTO_INCREMENT)
├── member_id (FK → member_profiles.id)
├── attendance_session_id (FK → attendance_sessions.id)
├── check_in_time (TIMESTAMP NOT NULL)
├── method (ENUM: 'qr', 'manual' DEFAULT='qr')
├── status (ENUM: 'on_time', 'late' DEFAULT='on_time')
├── is_late (BOOLEAN DEFAULT 0)
├── notes (TEXT NULLABLE)
├── recorded_by (FK → users.id, NULLABLE) [untuk manual attendance]
├── created_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP)
└── deleted_at (TIMESTAMP NULLABLE)

Indexes:
├── PRIMARY KEY (id)
├── UNIQUE KEY (member_id, attendance_session_id)
├── KEY (attendance_session_id)
├── KEY (method)
├── KEY (status)
└── KEY (check_in_time)
```

### **7. SADHU_STREAKS** (Tracking Konsistensi Kehadiran)
```sql
sadhu_streaks
├── id (PK, BIGINT UNSIGNED AUTO_INCREMENT)
├── member_id (FK → member_profiles.id, UNIQUE)
├── current_streak_count (INT DEFAULT 0)
├── longest_streak_count (INT DEFAULT 0)
├── last_attendance_date (DATE NULLABLE)
├── tier (VARCHAR(100) NULLABLE) [bodhi (30+), arhat (50+), etc]
├── tier_achieved_date (DATE NULLABLE)
├── updated_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE)
└── created_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP)

Indexes:
├── PRIMARY KEY (id)
├── UNIQUE KEY (member_id)
├── KEY (current_streak_count)
├── KEY (longest_streak_count)
├── KEY (tier)
└── KEY (updated_at)
```

### **8. SERVICE_POINTS** (Point Mimpin - Aggregated)
```sql
service_points
├── id (PK, BIGINT UNSIGNED AUTO_INCREMENT)
├── member_id (FK → member_profiles.id, UNIQUE)
├── points_earned (INT DEFAULT 0) [total dari service_point_records]
├── points_claimed (INT DEFAULT 0) [dari reward_claims]
├── total_points (INT DEFAULT 0) [earned - claimed]
├── last_activity_date (DATE NULLABLE)
├── updated_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE)
└── created_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP)

Indexes:
├── PRIMARY KEY (id)
├── UNIQUE KEY (member_id)
├── KEY (total_points)
└── KEY (last_activity_date)
```

### **9. SERVICE_POINT_RECORDS** (Catatan Pengalaman Point Mimpin)
```sql
service_point_records
├── id (PK, BIGINT UNSIGNED AUTO_INCREMENT)
├── member_id (FK → member_profiles.id)
├── points (INT DEFAULT 1)
├── activity_date (DATE NOT NULL)
├── award_session_id (FK → attendance_sessions.id, NULLABLE)
├── awarded_by (FK → users.id)
├── notes (TEXT NULLABLE)
├── created_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP)
└── deleted_at (TIMESTAMP NULLABLE)

Indexes:
├── PRIMARY KEY (id)
├── KEY (member_id, activity_date)
├── KEY (activity_date)
├── KEY (award_session_id)
└── KEY (created_at)
```

### **10. REWARD_CLAIMS** (Klaim Reward)
```sql
reward_claims
├── id (PK, BIGINT UNSIGNED AUTO_INCREMENT)
├── member_id (FK → member_profiles.id)
├── reward_type (ENUM: 'lunch', 'other' DEFAULT='lunch')
├── points_used (INT DEFAULT 4)
├── claimed_date (TIMESTAMP NOT NULL)
├── status (ENUM: 'claimed', 'received', 'cancelled' DEFAULT='claimed')
├── notes (TEXT NULLABLE)
├── claimed_by (FK → users.id)
├── received_at (TIMESTAMP NULLABLE)
├── created_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP)
└── deleted_at (TIMESTAMP NULLABLE)

Indexes:
├── PRIMARY KEY (id)
├── KEY (member_id, status)
├── KEY (claimed_date)
├── KEY (status)
└── KEY (created_at)
```

### **11. DONATIONS** (Tracking Sumbangan)
```sql
donations
├── id (PK, BIGINT UNSIGNED AUTO_INCREMENT)
├── member_id (FK → member_profiles.id, NULLABLE) [nullable untuk unknown donor]
├── amount (DECIMAL(15,2) NOT NULL)
├── donation_type (ENUM: 'monthly', 'vesak', 'special', 'one_time' DEFAULT='one_time')
├── donation_date (DATE NOT NULL)
├── reference_number (VARCHAR(100) NULLABLE) [receipt no, transfer ref]
├── notes (TEXT NULLABLE)
├── received_by (FK → users.id)
├── payment_method (ENUM: 'cash', 'transfer', 'card', 'other')
├── receipt_issued (BOOLEAN DEFAULT 0)
├── created_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP)
└── deleted_at (TIMESTAMP NULLABLE)

Indexes:
├── PRIMARY KEY (id)
├── KEY (member_id, donation_date)
├── KEY (donation_date)
├── KEY (donation_type)
├── KEY (reference_number)
└── KEY (created_at)
```

### **12. ANNOUNCEMENTS** (Pengumuman)
```sql
announcements
├── id (PK, BIGINT UNSIGNED AUTO_INCREMENT)
├── title (VARCHAR(255) NOT NULL)
├── description (TEXT NOT NULL)
├── image (VARCHAR(255) NULLABLE)
├── status (ENUM: 'draft', 'published', 'archived' DEFAULT='draft')
├── broadcast_text (TEXT NULLABLE)
├── broadcast_image (VARCHAR(255) NULLABLE)
├── display_contacts (BOOLEAN DEFAULT 0)
├── created_by (FK → users.id)
├── created_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP)
├── published_at (TIMESTAMP NULLABLE)
├── updated_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE)
└── deleted_at (TIMESTAMP NULLABLE)

Indexes:
├── PRIMARY KEY (id)
├── KEY (status)
├── KEY (created_by)
├── KEY (published_at)
└── FULLTEXT INDEX (title, description)
```

### **13. CONTACT_PERSONS** (Kontak Person)
```sql
contact_persons
├── id (PK, BIGINT UNSIGNED AUTO_INCREMENT)
├── name (VARCHAR(255) NOT NULL)
├── role (VARCHAR(100) NOT NULL)
├── whatsapp (VARCHAR(20) NULLABLE)
├── email (VARCHAR(255) NULLABLE)
├── display_in_announcement (BOOLEAN DEFAULT 0)
├── event_id (FK → events.id, NULLABLE)
├── announcement_id (FK → announcements.id, NULLABLE)
├── publication_id (FK → event_publications.id, NULLABLE)
├── created_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP)
├── updated_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE)
└── deleted_at (TIMESTAMP NULLABLE)

Indexes:
├── PRIMARY KEY (id)
├── KEY (event_id)
├── KEY (announcement_id)
├── KEY (publication_id)
└── FULLTEXT INDEX (name, role)
```

### **14. GALLERY** (Galeri Gambar & Video)
```sql
gallery
├── id (PK, BIGINT UNSIGNED AUTO_INCREMENT)
├── title (VARCHAR(255) NOT NULL)
├── description (TEXT NULLABLE)
├── file_url (VARCHAR(255) NOT NULL)
├── file_type (ENUM: 'image', 'video' DEFAULT='image')
├── file_size (BIGINT NULLABLE)
├── mime_type (VARCHAR(100) NULLABLE)
├── status (ENUM: 'draft', 'published', 'archived' DEFAULT='published')
├── uploaded_by (FK → users.id)
├── created_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP)
├── updated_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE)
└── deleted_at (TIMESTAMP NULLABLE)

Indexes:
├── PRIMARY KEY (id)
├── KEY (status)
├── KEY (uploaded_by)
├── KEY (created_at)
└── FULLTEXT INDEX (title, description)
```

### **15. EVENT_PUBLICATIONS** (Publikasi Event di Public Site)
```sql
event_publications
├── id (PK, BIGINT UNSIGNED AUTO_INCREMENT)
├── title (VARCHAR(255) NOT NULL)
├── description (TEXT NOT NULL)
├── date (DATE NOT NULL)
├── start_time (TIME NOT NULL)
├── end_time (TIME NULLABLE)
├── location (VARCHAR(255) NULLABLE)
├── address (VARCHAR(255) NULLABLE)
├── category (VARCHAR(100) NULLABLE)
├── capacity (INT NULLABLE)
├── registered_count (INT DEFAULT 0)
├── speaker (VARCHAR(255) NULLABLE)
├── cover_image (VARCHAR(255) NULLABLE)
├── status (ENUM: 'draft', 'published', 'archived' DEFAULT='draft')
├── event_id (FK → events.id, NULLABLE)
├── created_by (FK → users.id)
├── created_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP)
├── published_at (TIMESTAMP NULLABLE)
├── updated_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE)
└── deleted_at (TIMESTAMP NULLABLE)

Indexes:
├── PRIMARY KEY (id)
├── KEY (date)
├── KEY (status)
├── KEY (event_id)
├── KEY (created_by)
└── FULLTEXT INDEX (title, description)
```

### **16. INVENTORY_ITEMS** (Barang Inventori)
```sql
inventory_items
├── id (PK, BIGINT UNSIGNED AUTO_INCREMENT)
├── name (VARCHAR(255) NOT NULL)
├── description (TEXT NULLABLE)
├── category (VARCHAR(100) NOT NULL) [Equipment, Offerings, Furniture, etc]
├── quantity (INT DEFAULT 0)
├── unit (VARCHAR(50)) [pcs, set, box, etc]
├── location (VARCHAR(255) NOT NULL)
├── status (ENUM: 'available', 'borrowed', 'low_stock' DEFAULT='available')
├── minimum_quantity (INT DEFAULT 10)
├── purchase_date (DATE NULLABLE)
├── purchase_price (DECIMAL(15,2) NULLABLE)
├── notes (TEXT NULLABLE)
├── managed_by (FK → users.id, NULLABLE)
├── last_updated_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE)
└── created_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP)

Indexes:
├── PRIMARY KEY (id)
├── KEY (category)
├── KEY (status)
├── KEY (location)
├── FULLTEXT INDEX (name)
└── KEY (created_at)
```

### **17. BORROW_LOGS** (Catatan Peminjaman Barang)
```sql
borrow_logs
├── id (PK, BIGINT UNSIGNED AUTO_INCREMENT)
├── item_id (FK → inventory_items.id)
├── borrower_id (FK → member_profiles.id, NULLABLE)
├── borrowed_by_user (FK → users.id, NULLABLE) [if non-member]
├── borrow_date (DATE NOT NULL)
├── expected_return_date (DATE NULLABLE)
├── actual_return_date (DATE NULLABLE)
├── purpose (TEXT NOT NULL)
├── status (ENUM: 'active', 'returned', 'lost' DEFAULT='active')
├── quantity_borrowed (INT DEFAULT 1)
├── condition_before (VARCHAR(255) NULLABLE)
├── condition_after (VARCHAR(255) NULLABLE)
├── notes (TEXT NULLABLE)
├── recorded_by (FK → users.id)
├── created_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP)
└── updated_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE)

Indexes:
├── PRIMARY KEY (id)
├── KEY (item_id)
├── KEY (borrower_id)
├── KEY (status)
├── KEY (borrow_date)
└── KEY (expected_return_date)
```

### **18. ACTIVITY_LOGS** (Audit & Activity Tracking)
```sql
activity_logs
├── id (PK, BIGINT UNSIGNED AUTO_INCREMENT)
├── user_id (FK → users.id, NULLABLE)
├── action (VARCHAR(100) NOT NULL) [CREATE, UPDATE, DELETE, LOGIN, etc]
├── entity_type (VARCHAR(100) NOT NULL) [events, members, donations, etc]
├── entity_id (BIGINT UNSIGNED, NULLABLE)
├── old_values (JSON NULLABLE)
├── new_values (JSON NULLABLE)
├── ip_address (VARCHAR(45) NULLABLE)
├── user_agent (VARCHAR(255) NULLABLE)
├── created_at (TIMESTAMP DEFAULT CURRENT_TIMESTAMP)
└── deleted_at (TIMESTAMP NULLABLE)

Indexes:
├── PRIMARY KEY (id)
├── KEY (user_id, action)
├── KEY (entity_type, entity_id)
├── KEY (created_at)
└── KEY (action)
```

---

## 4. RELATIONSHIPS SUMMARY

### Foreign Key Relationships

| From Table | Field | To Table | Field | Constraint |
|---|---|---|---|---|
| member_profiles | user_id | users | id | FOREIGN KEY |
| event_registrations | event_id | events | id | FOREIGN KEY |
| event_registrations | member_id | member_profiles | id | FOREIGN KEY |
| attendance_sessions | created_by | users | id | FOREIGN KEY |
| attendance_records | member_id | member_profiles | id | FOREIGN KEY |
| attendance_records | attendance_session_id | attendance_sessions | id | FOREIGN KEY |
| attendance_records | recorded_by | users | id | FOREIGN KEY |
| sadhu_streaks | member_id | member_profiles | id | FOREIGN KEY |
| service_points | member_id | member_profiles | id | FOREIGN KEY |
| service_point_records | member_id | member_profiles | id | FOREIGN KEY |
| service_point_records | award_session_id | attendance_sessions | id | FOREIGN KEY |
| service_point_records | awarded_by | users | id | FOREIGN KEY |
| reward_claims | member_id | member_profiles | id | FOREIGN KEY |
| reward_claims | claimed_by | users | id | FOREIGN KEY |
| donations | member_id | member_profiles | id | FOREIGN KEY |
| donations | received_by | users | id | FOREIGN KEY |
| announcements | created_by | users | id | FOREIGN KEY |
| contact_persons | event_id | events | id | FOREIGN KEY |
| contact_persons | announcement_id | announcements | id | FOREIGN KEY |
| gallery | uploaded_by | users | id | FOREIGN KEY |
| event_publications | event_id | events | id | FOREIGN KEY |
| event_publications | created_by | users | id | FOREIGN KEY |
| inventory_items | managed_by | users | id | FOREIGN KEY |
| borrow_logs | item_id | inventory_items | id | FOREIGN KEY |
| borrow_logs | borrower_id | member_profiles | id | FOREIGN KEY |
| borrow_logs | borrowed_by_user | users | id | FOREIGN KEY |
| borrow_logs | recorded_by | users | id | FOREIGN KEY |
| activity_logs | user_id | users | id | FOREIGN KEY |

---

## 5. BUSINESS LOGIC & RULES

### A. ATTENDANCE LOGIC
1. **QR Code Expiration**: QR code refresh setiap 30 detik (configurable)
2. **Late Threshold**: Member dianggap "Late" jika check-in setelah waktu event dimulai
3. **Session Auto-Close**: Admin dapat manually close session, dengan closing notes dan activity report
4. **Automatic Streak Check**: Hitung Sadhu Streak setelah attendance_record dibuat
5. **Duplicate Prevention**: Satu member tidak bisa check-in 2x di session yang sama

### B. SADHU STREAK LOGIC
1. **Current Streak**: Increment jika attendance tercatat di session terakhir
2. **Streak Reset**: Reset ke 0 jika member missed 1 sesi
3. **Tier System**:
   - 30+ days = Bodhi tier
   - 50+ days = Arhat tier (extensible)
4. **Longest Streak**: Track historical longest streak
5. **Calendar Calculation**: Hitung berdasarkan attendance_session.date, bukan timestamp

### C. SERVICE POINTS LOGIC
1. **Award Session**: 3 leaders dapat +1 point setiap session
2. **Minimum Points to Claim**: 4 points = 1 lunch reward
3. **Claim Process**: Member claim → Deduct 4 points → Change status to 'received' after verified
4. **Point History**: Immutable - jangan delete, gunakan soft delete

### D. INVENTORY LOGIC
1. **Status Auto-Update**: Update ke "Low Stock" jika quantity < minimum_quantity
2. **Quantity Validation**: Total quantity = original quantity - borrowed (active)
3. **Return Deadline**: Flag jika return_date > expected_return_date
4. **Condition Tracking**: Track condition before dan after borrow untuk damage assessment

### E. DONATION LOGIC
1. **Member Tracking**: Jika member tidak diketahui, buat record dengan member_id = NULL
2. **Monthly Aggregation**: Grouping donor reports per bulan
3. **Donation Summary**: Total donation per member dan per type

### F. ATTENDANCE SESSION LOGIC
1. **Auto QR Generation**: Generate QR code saat session dibuat dengan expire_at = created_at + 30s
2. **Session Status**: Active = sedang berjalan, Closed = sudah ditutup admin
3. **Activity Type Conditional Fields**:
   - Dharma Talk: speaker + topic
   - Holiday: reason
   - Special Event: title + notes
   - Others: general notes

---

## 6. DATA INTEGRITY CONSTRAINTS

```sql
-- Attendance uniqueness
UNIQUE(member_id, attendance_session_id)

-- Member profile uniqueness
UNIQUE(user_id)
UNIQUE(member_id)

-- Event registration uniqueness
UNIQUE(event_id, member_id)

-- Sadhu streak uniqueness
UNIQUE(member_id)

-- Service points uniqueness
UNIQUE(member_id)

-- QR Code uniqueness
UNIQUE(qr_code)

-- Cascade Rules
ON DELETE CASCADE:
├── users → member_profiles
├── users → activity_logs
├── events → event_registrations
├── events → contact_persons
├── attendance_sessions → attendance_records
├── inventory_items → borrow_logs
└── announcements → contact_persons

ON DELETE SET NULL:
├── member_profiles → donations (if donor deleted)
├── members → reward_claims (if claimant deleted)
└── borrow_logs → borrower_id (if borrower deleted)
```

---

## 7. PERFORMANCE OPTIMIZATION INDEXES

### Critical Indexes untuk Performa
```sql
-- Search & Filtering
FULLTEXT INDEX on users(full_name)
FULLTEXT INDEX on member_profiles(full_name)
FULLTEXT INDEX on events(title, description)
FULLTEXT INDEX on announcements(title, description)

-- Range Queries (Date-based)
KEY (session_date) on attendance_sessions
KEY (date) on events
KEY (donation_date) on donations
KEY (borrow_date) on borrow_logs

-- Foreign Key Queries
KEY (member_id) on [many tables]
KEY (user_id) on [many tables]
KEY (created_by) on events, announcements, etc

-- Status Filtering
KEY (status) on events, announcements, gallery, etc

-- Compound Indexes (untuk common joins/filters)
KEY (member_id, attendance_session_id) on attendance_records
KEY (item_id, status) on borrow_logs
KEY (member_id, donation_date) on donations
KEY (member_id, activity_date) on service_point_records
```

---

## 8. ANALISIS DATA VOLUME & GROWTH

| Entity | Monthly Records | Estimates (1 tahun) | Storage |
|--------|-----|---------|---------|
| attendance_records | 2,000-5,000 | 25,000-60,000 | ~50MB |
| service_point_records | 500-1,000 | 6,000-12,000 | ~2MB |
| donations | 200-500 | 2,400-6,000 | ~1MB |
| activity_logs | 5,000-10,000 | 60,000-120,000 | ~100MB |
| **TOTAL** | ~7,700-16,500 | ~90,000-200,000 | **~150-200MB** |

---

## 9. SECURITY CONSIDERATIONS

1. **Password Storage**: Bcrypt hashing (min 12 rounds)
2. **Soft Deletes**: Gunakan `deleted_at` untuk audit trail
3. **Audit Logging**: Semua CREATE, UPDATE, DELETE dicatat di activity_logs
4. **Role-Based Access**: Admin, Member, Leader roles dengan permission checking
5. **QR Code Security**: Generate unique, random codes dengan expiration
6. **PII Protection**: Encrypt phone numbers dan addresses if required
7. **Transaction Integrity**: Use transactions untuk multi-step operations (e.g., reward claim)

---

## 10. NEXT STEPS (DATABASE IMPLEMENTATION)

1. **Create MySQL Database** dengan charset utf8mb4_unicode_ci
2. **Run Migration Scripts** untuk semua 18 tables
3. **Create Indexes** sesuai optimization guidelines
4. **Setup Foreign Keys** dengan appropriate constraints
5. **Create Views** untuk common queries (e.g., member statistics)
6. **Implement Triggers** untuk auto-update (e.g., sadhu_streak calculation)
7. **Setup Backup Strategy** untuk data consistency

---

## 11. CATATAN PENTING

- ✅ Semua timestamps menggunakan UTC
- ✅ Soft deletes untuk audit compliance
- ✅ JSON fields untuk flexible tags & activity data
- ✅ Aggregate tables (sadhu_streaks, service_points) untuk performance
- ✅ Proper indexing untuk queryable efficiency
- ✅ Cascade & set null rules untuk data consistency
- ✅ Prepared untuk scalability (BIGINT IDs, sharding-ready)

---

**Database Design Analysis Selesai ✓**
Created: 24 Maret 2026
Author: Database Architecture Team
