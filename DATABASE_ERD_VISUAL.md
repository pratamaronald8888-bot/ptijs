# Database ERD (Entity Relationship Diagram)
## Pemuda Tridharma Indonesia Jakarta Selatan - Detailed Relationships

```
┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃                        CORE USER MANAGEMENT                             ┃
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛

                                    ┌─────────────────┐
                                    │     USERS       │
                                    ├─────────────────┤
                                    │ id (PK)         │
                                    │ email           │✓ UNIQUE
                                    │ password        │✓ BCRYPT
                                    │ full_name       │
                                    │ phone           │
                                    │ role            │
                                    │ status          │
                                    │ last_login_at   │
                                    │ created_at      │
                                    │ updated_at      │
                                    │ deleted_at      │✓ SOFT DELETE
                                    └────────┬────────┘
                                             │
                    ┌────────────────────────┼────────────────────────┐
                    │                        │                        │
                    │ (1:1)                  │ (1:1)                  │ (1:M)
                    │ has                    │ has                    │ creates
                    ▼                        ▼                        ▼
        ┌──────────────────────────┐┌──────────────────┐┌─────────────────┐
        │  MEMBER_PROFILES         ││  MEMBER_PROFILES ││  ACTIVITY_LOGS  │
        ├──────────────────────────┤├──────────────────┤├─────────────────┤
        │ id (PK)                  ││ id (PK)          ││ id (PK)         │
        │ user_id (FK) ✓ UNIQUE   ││ member_id ✓ U   ││ user_id (FK)    │
        │ member_id ✓ UNIQUE      ││ tags (JSON)      ││ action          │
        │ full_name ✓ FULLTEXT    ││ join_date        ││ entity_type     │
        │ phone                    ││ status           ││ created_at      │
        │ address                  ││ notes            ││ old_values(JSON)│
        │ date_of_birth            ││ created_at       ││ new_values(JSON)│
        │ photo_url                ││ updated_at       ││────────────────│
        │ total_attendances        ││ deleted_at       ││
        │ total_events_joined      ││                  ││
        │ created_at               ││                  ││
        │ updated_at               ││                  ││
        └────────┬─────────────────┘└──────────────────┘└────────────────┘
                 │
    ┌────────────┼────────────┬────────────┬─────────────┬────────────┐
    │            │            │            │             │            │
    │ (1:M)      │ (1:M)      │ (1:M)      │ (1:1)      │ (1:M)     │
    │ has        │ has        │ has        │ has        │ has       │
    ▼            ▼            ▼            ▼            ▼            ▼
┌──────────┐┌──────────┐┌──────────┐┌──────────┐┌──────────┐┌──────────┐
│ATTEND-   ││SERVICE   ││ REWARD   ││SADHU     ││DONATIONS ││BORROW_   │
│ANCE      ││POINT_    ││CLAIMS   ││STREAKS  ││          ││LOGS      │
│RECORDS   ││RECORDS   ││          ││          ││          ││          │
├──────────┤├──────────┤├──────────┤├──────────┤├──────────┤├──────────┤
│ id (PK)  ││ id (PK)  ││ id (PK)  ││ id (PK)  ││ id (PK)  ││ id (PK)  │
│ member_id││ member_id││ member_id││ member_id││ member_id││ item_id  │
│ (FK)     ││ (FK)     ││ (FK)     ││ (FK)     ││ (FK)     ││ (FK)     │
│ att_sess ││ points   ││ reward   ││ current  ││ amount   ││ borrower │
│ _id (FK) ││ activity ││ _type    ││ _streak  ││ donation ││ _id (FK) │
│ check_in ││ _date    ││ claimed_ ││ longest  ││ _type    ││ borrow   │
│ _time    ││ awarded_ ││ date     ││ _streak  ││ payment_ ││ _date    │
│ method   ││ by (FK)  ││ status   ││ tier     ││ method   ││ expected │
│ status   ││ created_ ││ claimed_ ││ updated_ ││ created_ ││ _return  │
│ is_late  ││ at       ││ by (FK)  ││ at       ││ at       ││ _date    │
│ recorded ││ deleted_ ││ created_ ││ created_ ││ deleted_ ││ actual   │
│ _by (FK) ││ at       ││ at       ││ at       ││ at       ││ _return  │
│ created_ ││          ││ deleted_ ││ deleted_ ││          ││ _date    │
│ at       ││          ││ at       ││ at       ││          ││ status   │
│ deleted_ ││          ││          ││          ││          ││ quantity │
│ at       ││          ││          ││          ││          ││ created_ │
└────┬─────┘└──────────┘└──────────┘└──────────┘└──────────┘└────┬─────┘
     │                                                             │
     │ (M:1)                                                       │
     │ belongs_to                                                  │
     ▼                                                             ▼
┌────────────────────────┐                            ┌─────────────────┐
│ATTENDANCE_SESSIONS     │                            │INVENTORY_ITEMS  │
├────────────────────────┤                            ├─────────────────┤
│ id (PK)                │                            │ id (PK)         │
│ session_date           │                            │ name            │
│ activity_type          │                            │ category        │
│ title (optional)       │                            │ quantity        │
│ description            │                            │ unit            │
│ speaker (optional)     │                            │ location        │
│ topic (optional)       │                            │ status          │
│ reason (optional)      │                            │ min_quantity    │
│ notes                  │                            │ managed_by (FK) │
│ qr_code ✓ UNIQUE       │                            │ created_at      │
│ qr_expires_at          │                            │ updated_at      │
│ status                 │                            └─────────────────┘
│ total_expected         │
│ created_by (FK)        │
│ created_at             │
│ closed_at              │
│ closing_notes          │
│ activity_report        │
└──────────┬─────────────┘
           │
           │ (1:M)
           │ awards_to
           ▼
┌────────────────────────┐
│SERVICE_POINT_RECORDS   │ ◄──── (update for award tracking)
│ (already shown above)   │
└────────────────────────┘

┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃                         EVENTS MANAGEMENT                               ┃
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛

                            ┌───────────────────┐
                            │    EVENTS         │
                            ├───────────────────┤
                            │ id (PK)           │
                            │ title             │
                            │ description       │
                            │ date              │
                            │ start_time        │
                            │ location_name     │
                            │ address           │
                            │ category          │
                            │ event_type        │
                            │ capacity          │
                            │ speaker           │
                            │ topic             │
                            │ dress_code        │
                            │ registration_req  │
                            │ status            │
                            │ created_by (FK)   │
                            │ created_at        │
                            │ updated_at        │
                            │ deleted_at        │
                            └─────────┬─────────┘
                                      │
                        ┌─────────────┼─────────────┐
                        │             │             │
                   (1:M)│        (1:M)│        (1:M)│
                   has  │        has  │        has  │
                        ▼             ▼             ▼
                  ┌──────────────┐┌──────────────┐┌─────────────────┐
                  │EVENT_        ││CONTACT_      ││EVENT_           │
                  │REGISTRATIONS ││PERSONS       ││PUBLICATIONS     │
                  ├──────────────┤├──────────────┤├─────────────────┤
                  │ id (PK)      ││ id (PK)      ││ id (PK)         │
                  │ event_id (FK)││ event_id(FK) ││ title           │
                  │ member_id(FK)││ name         ││ description     │
                  │ reg_date     ││ role         ││ date            │
                  │ status       ││ whatsapp     ││ start_time      │
                  │ attended     ││ email        ││ location        │
                  │ notes        ││ display_in_  ││ capacity        │
                  │ created_at   ││ announcement ││ registered_count│
                  │ updated_at   ││ announcement ││ status          │
                  └──┬───────────┘│ _id (FK)     ││ event_id(FK)    │
                     │            │ publication │ created_by(FK)   │
                     │            │ _id (FK)    ││ published_at    │
                     │ (M:1)       └──────────────┘└─────────────────┘
                     │ belongs_to
                     ▼
                ┌──────────────────┐
                │ MEMBER_PROFILES  │ ◄──── (already shown)
                └──────────────────┘

┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃                     CONTENT MANAGEMENT                                  ┃
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛

                      ┌──────────────────────┐
                      │   ANNOUNCEMENTS      │
                      ├──────────────────────┤
                      │ id (PK)              │
                      │ title                │
                      │ description          │
                      │ image                │
                      │ status               │
                      │ broadcast_text       │
                      │ broadcast_image      │
                      │ display_contacts     │
                      │ created_by (FK)      │
                      │ created_at           │
                      │ published_at         │
                      │ updated_at           │
                      │ deleted_at           │
                      └───────────┬──────────┘
                                  │
                              (1:M)│
                              has  │
                                  ▼
                          ┌──────────────────┐
                          │CONTACT_PERSONS   │ ◄─── (already shown)
                          │(announcement_id)│
                          └──────────────────┘

                      ┌──────────────────────┐
                      │    GALLERY           │
                      ├──────────────────────┤
                      │ id (PK)              │
                      │ title                │
                      │ description          │
                      │ file_url             │
                      │ file_type            │
                      │ file_size            │
                      │ mime_type            │
                      │ status               │
                      │ uploaded_by (FK)     │
                      │ created_at           │
                      │ updated_at           │
                      │ deleted_at           │
                      └──────────────────────┘
                                  │
                              (M:1)│
                              has  │
                                  ▼
                          ┌──────────────────┐
                          │    USERS         │ ◄─── (already shown)
                          │(uploaded_by)     │
                          └──────────────────┘

┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃                    DATA CARDINALITY SUMMARY                             ┃
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛

USERS (1) ─────────────────┬─────────────┐
                            │             │
                    (1:1)   │ (1:M)       │ (1:M)
                            ▼             ▼
                   MEMBER_   ACTIVITY_    EVENTS
                   PROFILES  LOGS        (created_by)

MEMBER_PROFILES (1) ─────────┬─────────────┬──────────┬──────────┬──────────┬│
                              │             │          │          │          │
                        (1:M) │ (1:M)       │ (1:M)    │ (1:1)    │ (1:M)    │
                              ▼             ▼          ▼          ▼          ▼
                       ATTEND- SERVICE_    REWARD_   SADHU_    DONATIONS BORROW
                       ANCE    POINT_      CLAIMS    STREAKS            _LOGS
                       RECORDS RECORDS

EVENTS (1) ─────────────────┬──────────┬─────────────┐
                            │          │             │
                    (1:M)   │          │ (1:M)       │ (1:M)
                            ▼          ▼             ▼
                    EVENT_   CONTACT_   EVENT_
                    REGIST.  PERSONS    PUBLI.

ATTENDANCE_SESSIONS (1) ──────────────┐
                                 (1:M)│
                                      ▼
                               ATTENDANCE
                               RECORDS


                 ┏━━━━━━━━━━━━━━━━━━┓
                 ┃  KEY STATISTICS  ┃
                 ┗━━━━━━━━━━━━━━━━━━┛
                      
Users: ~250-500 (admin: 5-10, members: 240-490)
Member_Profiles: ~240-490
Events: 50-100 per tahun
Attendance_Sessions: 100-200 per bulan (1200-2400 per tahun)
Attendance_Records: 2000-5000 per bulan (24k-60k per tahun)
Events_Registrations: 500-1500 per tahun
Service_Points: ~240 (1 per member)
ServicePoint_Records: 500-1000 per bulan (6-12k per tahun)
Donations: 200-500 per bulan (2.4-6k per tahun)
Sadhu_Streaks: ~240 (1 per member)
Reward_Claims: 50-100 per bulan (600-1200 per tahun)
Borrow_Logs: 100-200 per month (1200-2400 per tahun)
Activity_Logs: 5000-10000 per month (60-120k per tahun)
```

---

## Query Examples (Common Operations)

```sql
-- 1. GET MEMBER ATTENDANCE HISTORY
SELECT 
  ar.id,
  sp.session_date,
  sp.activity_type,
  ar.check_in_time,
  ar.status,
  ar.method
FROM attendance_records ar
JOIN attendance_sessions sp ON ar.attendance_session_id = sp.id
WHERE ar.member_id = ?
ORDER BY sp.session_date DESC;

-- 2. GET MEMBER SADHU STREAK & STATISTICS
SELECT 
  ss.current_streak_count,
  ss.longest_streak_count,
  ss.tier,
  ss.last_attendance_date,
  mp.total_attendances,
  mp.total_events_joined
FROM sadhu_streaks ss
JOIN member_profiles mp ON ss.member_id = mp.id
WHERE ss.member_id = ?;

-- 3. GET LEADERBOARD (TOP STREAKS)
SELECT 
  mp.member_id,
  mp.full_name,
  ss.current_streak_count,
  ss.longest_streak_count,
  ss.tier
FROM sadhu_streaks ss
JOIN member_profiles mp ON ss.member_id = mp.id
ORDER BY ss.current_streak_count DESC
LIMIT 10;

-- 4. GET SERVICE POINTS HISTORY
SELECT 
  spr.id,
  spr.points,
  spr.activity_date,
  spr.notes,
  u.full_name as awarded_by
FROM service_point_records spr
LEFT JOIN users u ON spr.awarded_by = u.id
WHERE spr.member_id = ?
ORDER BY spr.activity_date DESC;

-- 5. GET AVAILABLE SERVICE POINT CLAIMERS (4+ points)
SELECT 
  mp.member_id,
  mp.full_name,
  sp.total_points - COALESCE(rc.pending_claims, 0) as available_points
FROM service_points sp
JOIN member_profiles mp ON sp.member_id = mp.id
LEFT JOIN (
  SELECT member_id, COUNT(*) as pending_claims
  FROM reward_claims
  WHERE status = 'claimed'
  GROUP BY member_id
) rc ON sp.member_id = rc.member_id
WHERE sp.total_points - COALESCE(rc.pending_claims, 0) >= 4
ORDER BY available_points DESC;

-- 6. GET RECENT ATTENDANCE SESSION WITH STATISTICS
SELECT 
  sp.id,
  sp.session_date,
  sp.activity_type,
  sp.status,
  COUNT(ar.id) as total_attended,
  SUM(CASE WHEN ar.status = 'on_time' THEN 1 ELSE 0 END) as on_time_count,
  SUM(CASE WHEN ar.status = 'late' THEN 1 ELSE 0 END) as late_count,
  COUNT(DISTINCT ar.member_id) as unique_attendees
FROM attendance_sessions sp
LEFT JOIN attendance_records ar ON sp.id = ar.attendance_session_id
WHERE sp.session_date >= DATE_SUB(NOW(), INTERVAL 30 DAY)
GROUP BY sp.id
ORDER BY sp.session_date DESC;

-- 7. GET DONATION SUMMARY PER MEMBER
SELECT 
  mp.member_id,
  mp.full_name,
  COUNT(d.id) as donation_count,
  SUM(d.amount) as total_donated,
  MAX(d.donation_date) as last_donation_date,
  AVG(d.amount) as avg_donation
FROM donations d
JOIN member_profiles mp ON d.member_id = mp.id
WHERE d.donation_date >= DATE_SUB(NOW(), INTERVAL 12 MONTH)
GROUP BY mp.id
ORDER BY total_donated DESC;

-- 8. GET ACTIVE BORROW LOGS WITH OVERDUE
SELECT 
  bl.id,
  ii.name as item_name,
  mp.full_name as borrower_name,
  bl.borrow_date,
  bl.expected_return_date,
  DATEDIFF(NOW(), bl.expected_return_date) as days_overdue
FROM borrow_logs bl
JOIN inventory_items ii ON bl.item_id = ii.id
LEFT JOIN member_profiles mp ON bl.borrower_id = mp.id
WHERE bl.status = 'active'
AND bl.expected_return_date < NOW()
ORDER BY bl.expected_return_date ASC;

-- 9. GET DASHBOARD STATISTICS
SELECT 
  (SELECT COUNT(*) FROM member_profiles WHERE status = 'active') as total_members,
  (SELECT COUNT(*) FROM attendance_records WHERE DATE(check_in_time) = DATE(NOW())) as today_attendance,
  (SELECT MAX(ss.current_streak_count) FROM sadhu_streaks ss) as highest_streak,
  (SELECT SUM(d.amount) FROM donations d WHERE MONTH(d.donation_date) = MONTH(NOW())) as monthly_donations,
  (SELECT COUNT(*) FROM service_point_records WHERE MONTH(activity_date) = MONTH(NOW())) as monthly_points_awarded;

-- 10. CALCULATE ATTENDANCE RATE (%)
SELECT 
  mp.member_id,
  mp.full_name,
  COUNT(ar.id) as attended,
  (SELECT COUNT(DISTINCT session_date) FROM attendance_sessions 
   WHERE session_date >= DATE_SUB(NOW(), INTERVAL 90 DAY)) as total_sessions,
  ROUND(
    (COUNT(ar.id) / 
    (SELECT COUNT(DISTINCT session_date) FROM attendance_sessions 
     WHERE session_date >= DATE_SUB(NOW(), INTERVAL 90 DAY)) * 100), 2
  ) as attendance_rate_percent
FROM member_profiles mp
LEFT JOIN attendance_records ar ON mp.id = ar.member_id
  AND ar.created_at >= DATE_SUB(NOW(), INTERVAL 90 DAY)
GROUP BY mp.id
ORDER BY attendance_rate_percent DESC;
```

---

## Key Performance Indicators (KPIs)

```sql
-- DASHBOARD KPI QUERIES

-- 1. Total Active Members
SELECT COUNT(*) as active_members 
FROM member_profiles 
WHERE status = 'active' AND deleted_at IS NULL;

-- 2. Today's Attendance Rate
WITH today_sessions AS (
  SELECT COUNT(DISTINCT id) as total_sessions
  FROM attendance_sessions
  WHERE session_date = DATE(NOW()) AND status = 'active'
),
today_attendees AS (
  SELECT COUNT(DISTINCT ar.member_id) as total_present
  FROM attendance_records ar
  JOIN attendance_sessions sp ON ar.attendance_session_id = sp.id
  WHERE sp.session_date = DATE(NOW())
)
SELECT 
  COALESCE(ta.total_present, 0) as attendees,
  COALESCE(ts.total_sessions, 0) as sessions,
  CASE 
    WHEN ts.total_sessions > 0 
    THEN ROUND((ta.total_present / ts.total_sessions * 100), 1)
    ELSE 0 
  END as attendance_rate_percent
FROM today_sessions ts, today_attendees ta;

-- 3. Highest Active Streak
SELECT 
  mp.member_id,
  mp.full_name,
  ss.current_streak_count,
  ss.tier
FROM sadhu_streaks ss
JOIN member_profiles mp ON ss.member_id = mp.id
ORDER BY ss.current_streak_count DESC
LIMIT 1;

-- 4. Monthly Service Points Awarded
SELECT COUNT(*) as points_awarded_this_month
FROM service_point_records
WHERE YEAR(activity_date) = YEAR(NOW()) 
  AND MONTH(activity_date) = MONTH(NOW());

-- 5. Monthly Donations Total
SELECT 
  SUM(amount) as total_donations,
  COUNT(*) as transaction_count,
  AVG(amount) as avg_donation
FROM donations
WHERE YEAR(donation_date) = YEAR(NOW())
  AND MONTH(donation_date) = MONTH(NOW());
```

---

## Migration Path Visualization

```
┌────────────────────────────────────┐
│   Phase 1: Core Tables             │
│   - users                          │
│   - member_profiles                │
│   - events                         │
│   - attendance_sessions            │
│   - attendance_records             │
└────────────────────────────────────┘
              ▼
┌────────────────────────────────────┐
│   Phase 2: Tracking Tables         │
│   - sadhu_streaks                  │
│   - service_points                 │
│   - service_point_records          │
│   - reward_claims                  │
│   - donations                      │
└────────────────────────────────────┘
              ▼
┌────────────────────────────────────┐
│   Phase 3: Management Tables       │
│   - event_registrations            │
│   - event_publications             │
│   - announcements                  │
│   - contact_persons                │
│   - gallery                        │
└────────────────────────────────────┘
              ▼
┌────────────────────────────────────┐
│   Phase 4: Operational Tables      │
│   - inventory_items                │
│   - borrow_logs                    │
│   - activity_logs                  │
└────────────────────────────────────┘
              ▼
┌────────────────────────────────────┐
│   Phase 5: Views & Indexes         │
│   - Create Views for Reports       │
│   - Add Compound Indexes           │
│   - Add Fulltext Indexes           │
│   - Setup Triggers                 │
└────────────────────────────────────┘
```

---

## ✓ Analysis Complete

**Total Tables**: 18  
**Total Relationships**: 40+  
**Primary Keys**: 18  
**Foreign Keys**: 35+  
**Indexes**: 75+  
**Estimated Monthly Records**: 7,700 - 16,500  
**Estimated Annual Storage**: 200MB+ (with logs)

**Ready for**: Backend API Implementation ✓
