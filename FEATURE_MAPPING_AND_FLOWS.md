# Feature Mapping & User Flows
## Pemuda Tridharma Indonesia Jakarta Selatan - Member Portal & Admin Dashboard

---

## 1. FITUR-FITUR YANG DIIDENTIFIKASI (FEATURE LIST)

### A. AUTHENTICATION & AUTHORIZATION

| Feature | User Type | Input | Output | Status |
|---------|-----------|-------|--------|--------|
| **Login** | Admin/Member | Email, Password | JWT Token, Role | ✓ Frontend Ready |
| **Logout** | Admin/Member | Token | Clear Session | ✓ Frontend Ready |
| **Session Management** | Admin/Member | - | Last Login Time | ⚠️ Needs Backend |
| **Role-Based Access** | Admin/Member | Role | Menu Access | ✓ Frontend Ready |
| **Password Reset** | Admin/Member | Email | Reset Link | ❌ Not Implemented |
| **Profile Edit** | Admin/Member | Name, Phone, Email, Address | Updated Profile | ✓ Frontend Ready |

**Database Tables Required**: `users`, `member_profiles`

---

### B. ATTENDANCE MANAGEMENT

#### B1. Manual Attendance (للإداري)
| Feature | Input | Output | Business Logic |
|---------|-------|--------|-----------------|
| **Start Session** | Date, Activity Type, Speaker, Topic | QR Code (30s expiry) | Generate new QR every 30s |
| **Mark Manual** | Member Name, Date, Time | Check-in Record | Status: On Time/Late |
| **View Session Attendees** | Session ID | Member List | Filter by Status |
| **Close Session** | Closing Notes, Activity Report | Session Closed | Archive Records |
| **Attendance History** | Month Filter | Event List | Filter by month |

#### B2. QR Code Attendance (للأعضاء)
| Feature | Input | Output | Business Logic |
|---------|-------|--------|-----------------|
| **Scan QR Code** | Camera/QR | Success/Invalid | Auto timestamp check-in |
| **Verify Check-in** | Scan Result | Confirmation | Calculate On Time/Late |
| **Error Handling** | Invalid/Expired QR | Error Message | Show: Invalid/Expired |
| **View History** | - | List of Attendances | Show status & time |
| **Search Events** | Event Name | Filtered Records | Case-insensitive search |

**Database Tables Required**: `attendance_sessions`, `attendance_records`, `users`

---

### C. SADHU STREAK TRACKING

| Feature | Input | Output | Business Logic |
|---------|-------|--------|-----------------|
| **Calculate Streak** | Attendance Records | Current Streak #days | Increment if present, reset if missed |
| **Track Longest Streak** | Historical Records | Longest Streak #days | Never decremented |
| **Tier Assignment** | Streak Count | Tier Name | 30+ = Bodhi, 50+ = Arhat |
| **Leaderboard** | - | Top 10 Members | Sorted by current streak |
| **Achievement Badge** | Member ID | Badge Status | Award notifications |
| **View Personal Streak** | Member ID | Current + Longest + Tier | Dashboard widget |

**Database Tables Required**: `sadhu_streaks`, `attendance_records`, `member_profiles`

**Data Calculation**:
```
current_streak = COUNT(attendance_records) 
  WHERE member_id = ? 
  AND session_date >= LAST_MISSED_DATE
  AND session_date = CONSECUTIVE

longest_streak = MAX(streak_periods_all_time)

tier = CASE 
  WHEN current_streak >= 50 THEN 'Arhat'
  WHEN current_streak >= 30 THEN 'Bodhi'
  ELSE 'Novice'
END
```

---

### D. SERVICE POINTS (Point Mimpin)

| Feature | Input | Output | Business Logic |
|---------|-------|--------|-----------------|
| **Award Leaders** | 3 Leader Names | +1 point each | Session-based award |
| **Track Points** | Member ID | Total Points | earned - claimed |
| **Claim Reward** | Member ID, Reward Type | -4 points | Min 4 points required |
| **View History** | Member ID | Point Transactions | Activity log |
| **Leaderboard** | - | Top Leaders | Sorted by points |
| **Reward Status** | Claim ID | Claimed/Received | Pending → Received |

**Database Tables Required**: `service_points`, `service_point_records`, `reward_claims`

**Point Logic**:
```
points_earned += 1 PER attendance_session (max 3 leaders per session)
points_claimed += 4 PER lunch_reward_claim
total_points = points_earned - points_claimed (never negative)
```

---

### E. EVENTS MANAGEMENT (Admin)

| Feature | Input | Output | Database |
|---------|-------|--------|----------|
| **Create Event** | Title, Date, Time, Location, Capacity, Speaker, Category | Event ID | ✓ `events` |
| **Edit Event** | Event ID + Fields | Updated Event | ✓ `events` |
| **Delete Event** | Event ID | Soft Delete | ✓ `events.deleted_at` |
| **Set Event Status** | Event ID, Status | Draft/Published/Archived | ✓ `events.status` |
| **Add Contact Persons** | Name, Role, WhatsApp, Email | Contact ID | ✓ `contact_persons` |
| **Event Checklist** | MC, Sound, Documentation, Consumption | Checklist Status | ✓ `events.checklist` (needs structure) |
| **Search Events** | Title, Category, Date Range | Filtered List | ✓ Using indexes |
| **View Registrations** | Event ID | Member List | ✓ `event_registrations` |

**Database Tables Required**: `events`, `contact_persons`, `event_registrations`, `event_publications`

---

### F. EVENTS FOR MEMBERS

| Feature | Input | Output | Business Logic |
|---------|-------|--------|-----------------|
| **Browse Events** | - | All Published Events | Filter by date, category |
| **View Event Details** | Event ID | Description, Time, Location, Speakers | Show all event info |
| **Register Event** | Event ID | Registration Confirmed | Check capacity |
| **View Registered Events** | - | My Events List | Show only subscribed events |
| **Cancel Registration** | Registration ID | Removed from list | Soft delete? Or status field |
| **Event Countdown** | Event ID | Days until event | Days remaining |
| **Attendee Count** | Event ID | Total Registered | Real-time update |

**Database Tables Required**: `events`, `event_registrations`, `event_publications`, `member_profiles`

---

### G. CONTENT MANAGEMENT

#### G1. Events Publishing
| Feature | Input | Output | Status |
|---------|-------|--------|---------|
| **Create Publication** | Title, Description, Date, Image | Publication ID | ✓ Identified |
| **Schedule Publishing** | Publish Date/Time | Scheduled | ⚠️ Needs scheduler |
| **Manage Contacts** | Contact Info | Contact List | ✓ Identified |
| **Archive Publication** | Publication ID | Archived | ✓ `status` field |
| **Preview** | Publication ID | Preview View | ✓ Frontend Ready |

#### G2. Gallery Management
| Feature | Input | Output | Database |
|---------|-------|--------|----------|
| **Upload Image/Video** | File, Title, Description | Gallery Item ID | ✓ `gallery` |
| **Organize Gallery** | Category/Date | Grouped Items | ✓ Using metadata |
| **Delete Item** | Gallery ID | Soft Delete | ✓ `deleted_at` |
| **Set Status** | Gallery ID, Status | Draft/Published/Archived | ✓ `gallery.status` |
| **Display Gallery** | - | Published Items Only | Filter by status |

#### G3. Announcements
| Feature | Input | Output | Database |
|---------|-------|--------|----------|
| **Create Announcement** | Title, Description, Image | Announcement ID | ✓ `announcements` |
| **Broadcast Text** | Text, Optional Image | Broadcast Version | ✓ `broadcast_text/image` |
| **Display Contacts** | Toggle | Show/Hide Contact Persons | ✓ `display_contacts` |
| **Status Management** | Draft/Published/Archived | Status Change | ✓ `status` field |
| **Publish Date** | Date/Time | Schedule Publishing | ⚠️ Needs scheduler |

**Database Tables Required**: `events`, `announcements`, `gallery`, `contact_persons`, `event_publications`

---

### H. MEMBER MANAGEMENT

| Feature | Input | Output | Business Logic |
|---------|-------|--------|-----------------|
| **View Members List** | - | All Members | Filter by tags, search by name |
| **Member Details** | Member ID | Profile, Stats, Donations | Show aggregated data |
| **Filter by Tag** | Tag (Donor, Volunteer, Committee) | Filtered List | Multiple tags supported |
| **Add Member** | Name, Email, Phone, Tags | Auto Member ID (VDP-YYYY-NNN) | Generate ID |
| **Edit Member** | Member ID + Fields | Updated Profile | Soft update |
| **Member Statistics** | Member ID | Attendance Count, Events, Donations | Aggregated data |
| **Search Members** | Name/Email | Matching Members | Full-text search |
| **Member Removal** | Member ID | Mark Inactive | `status = 'inactive'` |

**Database Tables Required**: `member_profiles`, `donations`, `attendance_records`, `event_registrations`

---

### I. DONATIONS TRACKING

| Feature | Input | Output | Business Logic |
|---------|-------|--------|-----------------|
| **Record Donation** | Amount, Type, Date, Reference | Donation ID | Store transaction |
| **Member Donation History** | Member ID | List of Donations | Aggregate by date |
| **Donation Summary** | - | Total Donated, Avg Donation | Statistics |
| **Filter by Type** | Type (Monthly, Vesak, One-time) | Filtered Donations | Group by type |
| **Generate Receipt** | Donation ID | Receipt PDF | ⚠️ Needs PDF generation |
| **Payment Methods** | - | Cash, Transfer, Card, Other | Track method |
| **Unknown Donor** | Amount Only | Donation Recorded | member_id = NULL |
| **Donation Report** | Date Range | Monthly/Yearly Summary | Aggregated data |

**Database Tables Required**: `donations`, `member_profiles`

---

### J. INVENTORY MANAGEMENT

| Feature | Input | Output | Business Logic |
|---------|-------|--------|-----------------|
| **Add Item** | Name, Category, Quantity, Location | Item ID | Create new item |
| **Update Quantity** | Item ID, New Qty | Updated Item | Auto-check low stock |
| **Borrow Item** | Item, Borrower, Date, Purpose | Borrow Log ID | Create borrow record |
| **Return Item** | Borrow Log ID, Condition | Return Recorded | Check for damage |
| **View Inventory** | - | All Items with Status | Available/Borrowed/Low |
| **Borrow History** | Item ID | All Borrow Records | Track borrower & dates |
| **Overdue Items** | - | Overdue Borrows | Alert system |
| **Low Stock Alert** | - | Items < minimum_qty | Dashboard notification |
| **Item Search** | Name/Category | Matching Items | Full-text search |

**Database Tables Required**: `inventory_items`, `borrow_logs`, `member_profiles`

**Logic**:
```
status = CASE
  WHEN quantity = 0 THEN 'borrowed'
  WHEN quantity < minimum_quantity THEN 'low_stock'
  ELSE 'available'
END

available_quantity = quantity - (
  SELECT SUM(quantity_borrowed) 
  FROM borrow_logs 
  WHERE item_id = ? AND status = 'active'
)
```

---

### K. DASHBOARD & ANALYTICS

#### Admin Dashboard
| Widget | Data Source | Calculation | Refresh |
|--------|-------------|-------------|---------|
| **Total Members** | `member_profiles` | COUNT(active) | Daily |
| **Today Attendance** | `attendance_records` | COUNT(today) | Real-time |
| **Attendance Rate %** | `attendance_sessions`, `attendance_records` | COUNT(present) / COUNT(total) | Real-time |
| **Highest Streak** | `sadhu_streaks` | MAX(current_streak) | Daily |
| **Service Points Awarded** | `service_point_records` | SUM(month) | Real-time |
| **New Members This Month** | `member_profiles` | COUNT(this month) | Daily |
| **Recent Activities** | `activity_logs` | Recent 10 records | Real-time |
| **Upcoming Events** | `events` | Next 3 events | Daily |

#### Member Dashboard
| Widget | Data Source | Calculation | Refresh |
|--------|-------------|-------------|---------|
| **Total Attendances** | `attendance_records` | COUNT(this month) | Real-time |
| **Events Joined** | `event_registrations` | COUNT(this year) | Daily |
| **Next Event** | `events` | NEXT scheduled | Daily |
| **Last Attendance** | `attendance_records` | Most recent | Real-time |
| **Current Streak** | `sadhu_streaks` | Current count | Daily |
| **Service Points** | `service_points` | Total points | Real-time |
| **Attendance History** | `attendance_records` | Last 10 records | Real-time |

---

## 2. USER FLOW DIAGRAMS

### Flow 1: ADMIN LOGIN & DASHBOARD

```
┌─────────────┐
│  Open URL   │
└──────┬──────┘
       │
       ▼
┌─────────────────────────────────┐
│   Check Session/Token Valid?    │
└──────┬──────────────────┬───────┘
       │ Yes              │ No
       │                  ▼
       │          ┌──────────────────┐
       │          │  Login Page      │
       │          │  - Email input   │
       │          │  - Password input│
       │          └────────┬─────────┘
       │                   │
       │                   ▼
       │          ┌──────────────────┐
       │          │ Validate Creds   │
       │          │ (vs database)    │
       │          └────┬─────────┬───┘
       │               │ ✓       │ ✗
       │               │         ▼
       │               │    ┌──────────────┐
       │               │    │  Show Error  │
       │               │    └──────┬───────┘
       │               │           │
       │               │           ├─→ Try Again
       │               │           |
       │               ▼
       │          ┌──────────────────┐
       │          │ Generate Token   │
       │          │ Store Session    │
       │          └─────────┬────────┘
       │                    │
       ▼                    ▼
    ┌──────────────────────────────┐
    │   Admin Dashboard            │
    │  ┌──────────────────────────┐│
    │  │ Summary Cards:           ││
    │  │ - Total Members (COUNT)  ││
    │  │ - Today Attendance (COUNT││
    │  │ - Highest Streak (MAX)   ││
    │  │ - Service Points (SUM)   ││
    │  └──────────────────────────┘│
    │  ┌──────────────────────────┐│
    │  │ Navigation Menu:         ││
    │  │ - Attendance             ││
    │  │ - Sadhu Streak           ││
    │  │ - Service Points         ││
    │  │ - Users                  ││
    │  │ - Content Manager        ││
    │  │ - Settings               ││
    │  └──────────────────────────┘│
    │  ┌──────────────────────────┐│
    │  │ Activity Log (Recent 10) ││
    │  └──────────────────────────┘│
    └──────────────────────────────┘
```

---

### Flow 2: MEMBER ATTENDANCE - QR SCAN

```
┌─────────────────────────────────┐
│ Member Opens Scan QR Page       │
│ /member/scan-qr                 │
└────────────────┬────────────────┘
                 │
                 ▼
        ┌────────────────────┐
        │ Request Camera     │
        │ Permission         │
        └────┬────────┬──────┘
             │        │
         Allow│    Deny│
             │        └──→ Show Error
             │             "Enable Camera"
             │
             ▼
        ┌────────────────────┐
        │ Camera Initialized │
        │ Show Scanning UI   │
        └────────────┬───────┘
                     │
                     ▼
        ┌────────────────────┐
        │ User presses:      │
        │ "Start Scanning"   │
        └────────────┬───────┘
                     │
                     ▼
    ┌────────────────────────────┐
    │ Auto-detect QR Code from   │
    │ Camera Stream              │
    └──────────┬──────────┬──────┘
               │          │        │
          Valid│    Invalid│  Expired
               │          │        │
               ▼          ▼        ▼
        ┌──────────┐  ┌──────────┐ ┌──────────┐
        │ Success! ├──│ Invalid  │ │ Expired  │
        │          │  │ QR Code  │ │ QR Code  │
        │ ✓Mark    │  │          │ │          │
        │ Present  │  │ Show Error│ │Show Error│
        │ On Time  │  │Request   │ │Request   │
        │          │  │New Scan  │ │New Scan  │
        └────┬─────┘  └────┬─────┘ └────┬─────┘
             │             │            │
             ▼             ▼            ▼
        ┌─────────────────────────────────┐
        │ Show Result Card:                │
        │ - Event Name                     │
        │ - Check-in Time                  │
        │ - Status (On Time/Late/Invalid)  │
        │ - Button: "Scan Another"         │
        └─────────────┬───────────────────┘
                      │
                      ▼
            ┌──────────────────┐
            │ Return to Scan   │
            │ Screen (Loop)    │
            └──────────────────┘
```

---

### Flow 3: ADMIN MANUAL ATTENDANCE

```
┌─────────────────────────────────────┐
│ Admin Opens Attendance Page         │
│ /dashboard/attendance               │
└────────────────┬────────────────────┘
                 │
                 ▼
┌────────────────────────────────────────┐
│ Check if Active Session Exists?        │
└────────────┬──────────────────┬────────┘
             │ No               │ Yes
             │                  ▼
             │          ┌────────────────────┐
             │          │ Session Active     │
             │          │ - QR Code Display  │
             │          │ - QR Auto-refresh  │
             │          │  (30 sec)          │
             │          │ - Attendee List    │
             │          │ - Manual Add User  │
             │          │ - Close Session    │
             │          └────────┬───────────┘
             │                   │
             │                   ├─→ Manual Add Flow (see below)
             │                   │
             │                   └─→ Close Session Flow
             │                        ├─ Closing Notes
             │                        ├─ Activity Report
             │                        └─ Archive Records
             │
             ▼
┌────────────────────────────────────────┐
│ START SESSION FORM                     │
│ ┌──────────────────────────────────┐  │
│ │ Date: [_________________]        │  │
│ │ Activity Type: [Dropdown]↓      │  │
│ │ ├─ Worship                       │  │
│ │ ├─ Dharma Talk                   │  │
│ │ ├─ Meditation                    │  │
│ │ ├─ Study                         │  │
│ │ ├─ Special Event                 │  │
│ │ └─ Holiday                       │  │
│ │                                  │  │
│ │ [Conditional Fields]             │  │
│ │ If "Dharma Talk" selected:       │  │
│ │   Speaker: [____________]        │  │
│ │   Topic: [_______________]       │  │
│ │                                  │  │
│ │ If "Special Event" selected:     │  │
│ │   Title: [________________]      │  │
│ │   Notes: [______________]        │  │
│ │                                  │  │
│ │ [Start Session] [Cancel]         │  │
│ └──────────────────────────────────┘  │
└────────────────┬─────────────────────────┘
                 │
                 ▼
┌────────────────────────────────────────┐
│ Generate QR Code                       │
│ - Generate: ATTENDANCE-{timestamp}     │
│ - Set expiry: Now + 30 seconds         │
│ - Store to database                    │
└────────────────┬─────────────────────────┘
                 │
                 ▼
        ┌────────────────────┐
        │ Session Active!    │
        │ [QR Code Display]  │
        │ Auto-refreshing... │
        └────────┬───────────┘
                 │
                 ├─→ "Add User Manually" button
                 │
                 └─→ "Close Session" button

MANUAL ADD FLOW:
┌──────────────────────────┐
│ Click "Add User Manually"│
└────┬─────────────────────┘
     │
     ▼
┌──────────────────────────────────────┐
│ Search Box: [Type member name...]    │
│ Filtering in real-time from dropdown │
│                                      │
│ Results:                             │
│ ☐ John Dharma                        │
│ ☐ Sarah Wijaya                       │
│ ☐ Michael Chen                       │
└────┬───────────────────────────────┘
     │
     ▼ (select member)
┌──────────────────────────────────────┐
│ Calculate Status:                    │
│ - Check event start time vs NOW()    │
│ - If NOW() > start_time → "Late"     │
│ - Else → "On Time"                   │
│ - Record check_in_time = NOW()       │
│ - method = 'manual'                  │
└────┬───────────────────────────────┘
     │
     ▼
┌──────────────────────────────────────┐
│ Toast: "John Dharma marked present!" │
│ Add to Attendee List                 │
│ Refresh Front-end Table              │
└──────────────────────────────────────┘
```

---

### Flow 4: ATTENDANCE SESSION → SADHU STREAK UPDATE

```
┌──────────────────────────────────────────┐
│ Attendance Record Created                │
│ INSERT attendance_records (              │
│   member_id, attendance_session_id,     │
│   check_in_time, status, method         │
│ )                                        │
└────────┬─────────────────────────────────┘
         │
         ▼
┌────────────────────────────────────────────┐
│ Trigger: Recalculate Sadhu Streak          │
└────┬──────────────────────────────────────┘
     │
     ▼
┌──────────────────────────────────────────────┐
│ 1. Get Last Missed Attendance                │
│    SELECT MAX(session_date) as last_missed  │
│    FROM attendance_sessions                 │
│    WHERE member_id NOT IN (                 │
│      SELECT DISTINCT member_id             │
│      FROM attendance_records                │
│      WHERE attendance_session_id = ...      │
│    )                                        │
└────┬─────────────────────────────────────────┘
     │
     ▼
┌──────────────────────────────────────────────┐
│ 2. Count Consecutive Days from LAST_MISSED  │
│    SELECT COUNT(DISTINCT session_date)      │
│    FROM attendance_sessions                 │
│    WHERE session_date > last_missed_date    │
│    AND member_id IN (attendance_records)    │
└────┬─────────────────────────────────────────┘
     │
     ▼
┌──────────────────────────────────────────────┐
│ 3. Assign Tier if applicable                │
│    tier = CASE                              │
│      WHEN current_streak >= 50 THEN 'Arhat'│
│      WHEN current_streak >= 30 THEN 'Bodhi'│
│      ELSE NULL                              │
│    END                                      │
└────┬─────────────────────────────────────────┘
     │
     ▼
┌──────────────────────────────────────────────┐
│ 4. Update sadhu_streaks table                │
│    UPDATE sadhu_streaks                     │
│    SET current_streak_count = ?,            │
│    SET tier = ?,                            │
│    SET updated_at = NOW()                   │
│    WHERE member_id = ?                      │
└────┬─────────────────────────────────────────┘
     │
     ▼
┌──────────────────────────────────────────────┐
│ 5. Check if Tier Changed                    │
│    AND Trigger Achievement Badge            │
│    IF (old_tier != new_tier)                │
│      Email notification? Push notification? │
└────┬─────────────────────────────────────────┘
     │
     ▼
┌──────────────────────────────────────────────┐
│ ✓ Sadhu Streak Updated                      │
│ Dashboard reflects new streak immediately   │
└──────────────────────────────────────────────┘
```

---

### Flow 5: SERVICE POINTS AWARD & CLAIM

```
AWARD PHASE:
┌─────────────────────────────────┐
│ During Attendance Session       │
│ Admin navigates to:             │
│ /dashboard/service-points       │
│ Tab: "Add Points"               │
└────────────────┬────────────────┘
                 │
                 ▼
┌──────────────────────────────────────┐
│ Select 3 Leaders Form                │
│ ┌─────────────────────────────────┐  │
│ │ Leader 1: [Search box...]       │  │
│ │ Results: ☐ John, ☐ Sarah, ...  │  │
│ │                                 │  │
│ │ Leader 2: [Search box...]       │  │
│ │ Results: ☐ Michael, ☐ Lisa...  │  │
│ │                                 │  │
│ │ Leader 3: [Search box...]       │  │
│ │ Results: ☐ David, ☐ Emily...   │  │
│ │                                 │  │
│ │ [Award Points] [Cancel]         │  │
│ └─────────────────────────────────┘  │
└────────────────┬─────────────────────┘
                 │
                 ▼ (select all 3)
┌──────────────────────────────────────┐
│ FOR EACH selected_leader:             │
│   INSERT service_point_records (      │
│     member_id,                        │
│     points = 1,                       │
│     activity_date = TODAY(),          │
│     awarded_by = ADMIN_ID,            │
│     award_session_id = SESSION_ID     │
│   )                                   │
│                                       │
│   UPDATE service_points SET           │
│   points_earned = points_earned + 1   │
│   WHERE member_id = ?                 │
│                                       │
│   UPDATE service_points SET           │
│   total_points = earned - claimed     │
│   WHERE member_id = ?                 │
└────────────────┬─────────────────────┘
                 │
                 ▼
        ┌────────────────────┐
        │ Toast: "Points     │
        │ awarded!           │
        │ Each leader +1 pt" │
        └────────────────────┘

CLAIM PHASE:
┌─────────────────────────────────┐
│ Member navigates to:            │
│ /dashboard/service-points       │
│ Tab: "Claim Reward"             │
└────────────────┬────────────────┘
                 │
                 ▼
┌──────────────────────────────────────┐
│ Query: Available claimers (4+ pts)   │
│ SELECT member FROM service_points    │
│ WHERE total_points >= 4              │
│                                      │
│ Display: Dropdown of Members         │
│ ☐ John Dharma (6 points)             │
│ ☐ Sarah Wijaya (8 points)            │
│ ☐ Michael Chen (12 points)           │
└────────────────┬─────────────────────┘
                 │
                 ▼ (select member)
┌──────────────────────────────────────┐
│ Validate Points >= 4:                │
│ IF total_points < 4                  │
│   → Show Error: "Need 4 pts minimum" │
│ ELSE                                 │
│   → Proceed                          │
└────────────────┬─────────────────────┘
                 │
                 ▼
┌──────────────────────────────────────┐
│ INSERT reward_claims (               │
│   member_id,                         │
│   reward_type = 'lunch',             │
│   points_used = 4,                   │
│   claimed_date = NOW(),              │
│   status = 'claimed',                │
│   claimed_by = ADMIN_ID              │
│ )                                    │
│                                      │
│ UPDATE service_points SET            │
│ points_claimed = points_claimed + 4  │
│ WHERE member_id = ?                  │
│                                      │
│ UPDATE service_points SET            │
│ total_points = earned - claimed      │
│ WHERE member_id = ?                  │
└────────────────┬─────────────────────┘
                 │
                 ▼
        ┌────────────────────┐
        │ Toast: "Lunch      │
        │ reward claimed! -4 │
        │ pts deducted"      │
        └────────────────────┘
                 │
                 ▼
        ┌────────────────────┐
        │ Admin verifies &   │
        │ marks RECEIVED     │
        │ Status change      │
        └────────────────────┘
```

---

## 3. DATA FLOW DIAGRAM

```
┌─────────────────────────────────────────────────────────────────┐
│                  FRONTEND (React)                              │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Pages:                    Components:         Hooks:           │
│  - LoginPage               - Cards             - useState        │
│  - Dashboard               - Tables            - useNavigate     │
│  - AttendancePage          - Forms             - useEffect       │
│  - ScanQRPage              - Badges            - Custom hooks    │
│  - EventsPage              - Dialogs                            │
│  - ProfilePage             - Notifications                      │
│  - etc...                  - Charts                             │
│                                                                 │
└──────────────────────┬──────────────────────────────────────────┘
                       │
                       │ API Calls (Axios/Fetch)
                       │ /api/auth/login
                       │ /api/attendance/sessions
                       │ /api/attendance/records
                       │ /api/members
                       │ /api/events
                       │ /api/service-points
                       │ /api/donations
                       │ /api/inventory
                       │
                       ▼
┌─────────────────────────────────────────────────────────────────┐
│                  BACKEND (Node.js/Express)                      │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Routes:                   Middleware:                          │
│  - /auth/*                 - Authentication                     │
│  - /attendance/*           - Authorization                      │
│  - /events/*               - Validation                         │
│  - /members/*              - Error Handling                     │
│  - /service-points/*       - Logging                            │
│  - /donations/*            - CORS                               │
│  - /inventory/*            - Rate Limiting                      │
│                                                                 │
│  Controllers:              Services:                            │
│  - Handle requests         - Business Logic                     │
│  - Call services           - Data Processing                    │
│  - Send responses          - Calculations                       │
│                                                                 │
│  Repositories/Models:                                           │
│  - Database queries                                            │
│  - ORM (Sequelize/Prisma)                                      │
│                                                                 │
└──────────────────────┬──────────────────────────────────────────┘
                       │
                       │ SQL Queries
                       │ SELECT, INSERT, UPDATE, DELETE
                       │ Transactions
                       │ Stored Procedures (optional)
                       │
                       ▼
┌─────────────────────────────────────────────────────────────────┐
│                  MYSQL DATABASE                                 │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  18 Tables:                                                     │
│  - users                   - attendance_records                │
│  - member_profiles         - sadhu_streaks                     │
│  - events                  - service_points                    │
│  - attendance_sessions     - service_point_records             │
│  - event_registrations     - reward_claims                     │
│  - donations               - announcements                     │
│  - contact_persons         - gallery                           │
│  - event_publications      - inventory_items                   │
│  - borrow_logs             - activity_logs                     │
│                                                                 │
│  Indexes:                  Triggers:                           │
│  - Primary Keys            - Auto-calculate streaks           │
│  - Foreign Keys            - Update aggregates                │
│  - Search Indexes          - Soft delete handling             │
│  - Compound Indexes                                            │
│  - Full-text Indexes                                           │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## 4. FEATURE COMPLEXITY MATRIX

| Feature | Database Complexity | Frontend Complexity | Backend Complexity | Priority |
|---------|-------|-------|-------|----------|
| Login | Low | Low | Medium | **P0** |
| Member Profile View | Low | Low | Medium | **P0** |
| Attendance Manual | Medium | Low | High | **P0** |
| Attendance QR Scan | High | Medium | High | **P0** |
| Sadhu Streak | High | Medium | High | **P1** |
| Service Points | High | Medium | High | **P1** |
| Events Management | Medium | High | High | **P1** |
| Donations | Medium | Medium | Medium | **P2** |
| Inventory | High | Medium | Medium | **P2** |
| Content Manager | Medium | High | High | **P2** |
| Dashboard Analytics | High | Medium | High | **P1** |
| Borrow System | Medium | Medium | Medium | **P2** |

**Legend**: P0 = Critical, P1 = High, P2 = Medium, P3 = Low

---

## 5. SUMMARY

**Total Identified Features**: 50+  
**Complex Features**: 15  
**Simple Features**: 20+  
**Unimplemented Features**: 10+  

**Database Requirements**:
- ✓ 18 Tables identified
- ✓ 40+ Relationships defined
- ✓ 75+ Indexes recommended
- ✓ Soft deletes for audit trail
- ✓ Scalable for 250-500 members

**Ready for Backend Implementation** ✓
