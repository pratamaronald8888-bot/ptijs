# PTIJS Backend API

Backend Express + MySQL untuk PTIJS.

Catatan:
- README ini diringkas agar sesuai kondisi project saat ini
- untuk alur full-stack dan Docker, lihat README root project

## Project Structure

```
backend/
├── src/
│   ├── config/
│   │   └── database.js           # MySQL connection setup
│   ├── controllers/
│   │   ├── authController.js     # Login & registration logic
│   │   └── userController.js     # User CRUD operations
│   ├── routes/
│   │   ├── authRoutes.js         # Auth endpoints
│   │   └── userRoutes.js         # User endpoints
│   ├── middlewares/
│   │   ├── authMiddleware.js     # JWT verification
│   │   ├── roleMiddleware.js     # Role-based access control
│   │   └── errorHandler.js       # Error handling
│   ├── utils/
│   │   └── validators.js         # Input validation functions
│   ├── app.js                    # Express app configuration
│   └── server.js                 # Server startup file
├── .env.example                  # Environment variables template
├── .gitignore
├── package.json
└── README.md                      # This file
```

## Prerequisites

Before running the backend, make sure you have:

1. **Node.js** (v18+ disarankan) - [Download](https://nodejs.org/)
2. **MySQL 8** running locally (Docker is recommended in this repo)
3. **Database** already created with all tables
4. **npm** (comes with Node.js)

## Setup Instructions

### Step 1: Masuk ke folder backend

```bash
cd backend
```

### Step 2: Install Dependencies

```bash
npm install
```

This installs all required packages:
- express
- mysql2
- dotenv
- jsonwebtoken
- bcryptjs
- cors

### Step 3: Configure Environment Variables

1. Copy `.env.example` to `.env`
   ```bash
   cp .env.example .env
   ```

2. Edit `.env` with your MySQL credentials:
   ```env
   DB_HOST=127.0.0.1
   DB_USER=ptijs_user
   DB_PASSWORD=ptijs_pass
   DB_NAME=ptijs
   DB_PORT=3307
   ```

**Untuk setup Docker Compose repo ini:**
- MySQL host is `127.0.0.1`
- MySQL port is `3307`
- Database is `ptijs`
- App user is `ptijs_user`
- App password is `ptijs_pass`
- phpMyAdmin runs at `http://localhost:8081`

### Step 4: Verify Database Tables

Make sure these tables exist in your MySQL database:
- `users`
- `member_profiles`
- `attendance_sessions`
- `attendance_records`
- `sadhu_streaks`
- `service_points`
- `service_point_records`
- `donations`
- `gallery`

If tables don't exist, create them first using phpMyAdmin.

### Step 5: Start the Server

**For Development (with auto-reload):**
```bash
npm run dev
```

**For Production / container runtime:**
```bash
npm start
```

You should see:
```
╔═════════════════════════════════════════════════════════╗
║   Pemuda Tridharma Indonesia Jakarta Selatan Backend API║
║   Port: 5000                                            ║
║   Environment: development                             ║
║   Database: vihara_dharma_prabha                        ║
╚═════════════════════════════════════════════════════════╝
```

## Important Runtime Notes

- `JWT_SECRET` sekarang wajib ada; backend akan gagal start jika env ini kosong
- `FRONTEND_URL` dan `FRONTEND_URLS` perlu sesuai origin frontend yang diizinkan
- di production, error 500 tidak akan membocorkan object error mentah

Contoh env:

```env
DB_HOST=127.0.0.1
DB_PORT=3307
DB_NAME=ptijs
DB_USER=ptijs_user
DB_PASSWORD=ptijs_pass

PORT=5000
NODE_ENV=development

JWT_SECRET=ganti-dengan-secret-yang-panjang-dan-aman
JWT_EXPIRE=7d

FRONTEND_URL=http://localhost:5173
FRONTEND_URLS=http://localhost:3000,http://localhost:5173,http://localhost:4173
```

## API Endpoints

### Health Check
```
GET /health
```
**Response:**
```json
{
  "success": true,
  "message": "API is running",
  "timestamp": "2026-03-24T..."
}
```

### Authentication Endpoints

#### 1. Login
```
POST /api/auth/login
```

**Request Body:**
```json
{
  "email": "admin@example.com",
  "password": "password123"
}
```

**Success Response (200):**
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": 1,
      "email": "admin@example.com",
      "full_name": "John Admin",
      "phone": "+62812345678",
      "role": "admin"
    }
  }
}
```

#### 2. Register
```
POST /api/auth/register
```

**Request Body:**
```json
{
  "email": "newuser@example.com",
  "password": "password123",
  "full_name": "Saman Dharma",
  "phone": "+6281234567890",
  "date_of_birth": "2000-05-20",
  "role": "member"
}
```

Catatan:
- `date_of_birth` wajib untuk registrasi member baru
- format harus `YYYY-MM-DD`
- tanggal tidak boleh di masa depan

**Success Response (201):**
```json
{
  "success": true,
  "message": "Account created successfully. You can now log in.",
  "data": {
    "user": {
      "id": 2,
      "email": "newuser@example.com",
      "full_name": "Saman Dharma",
      "phone": "+6281234567890",
      "role": "member"
    }
  }
}
```

### User Endpoints

All user endpoints require **JWT token**. Add to request headers:
```
Authorization: Bearer YOUR_JWT_TOKEN
```

#### 1. Get My Profile
```
GET /api/users/me
Headers: Authorization: Bearer {token}
```

**Response:**
```json
{
  "success": true,
  "message": "Profile retrieved successfully",
  "data": {
    "user": {
      "id": 1,
      "email": "admin@example.com",
      "full_name": "John Admin",
      "phone": "+62812345678",
      "role": "admin",
      "status": "active",
      "last_login_at": "2026-03-24T10:30:00Z",
      "created_at": "2026-03-20T08:15:00Z"
    }
  }
}
```

#### 2. Get All Users (Admin Only)
```
GET /api/users?search=john&role=member&status=active
Headers: Authorization: Bearer {token}
```

**Query Parameters:**
- `search` - Search by name or email
- `role` - Filter by role (admin, member, etc.)
- `status` - Filter by status (active, inactive)

**Response:**
```json
{
  "success": true,
  "message": "Users retrieved successfully",
  "data": {
    "count": 2,
    "users": [
      {
        "id": 1,
        "email": "admin@example.com",
        "full_name": "John Admin",
        "phone": "+62812345678",
        "role": "admin",
        "status": "active",
        "last_login_at": "2026-03-24T10:30:00Z",
        "created_at": "2026-03-20T08:15:00Z"
      }
    ]
  }
}
```

#### 3. Get User by ID
```
GET /api/users/:id
Headers: Authorization: Bearer {token}
```

**Response:** Same as Get My Profile

#### 4. Create User (Admin Only)
```
POST /api/users
Headers: Authorization: Bearer {token}
Content-Type: application/json
```

**Request Body:**
```json
{
  "email": "newadmin@example.com",
  "password": "secure123",
  "full_name": "Sarah Admin",
  "phone": "+62812222222",
  "date_of_birth": "1998-08-12",
  "role": "admin"
}
```

Catatan:
- untuk create account member oleh admin, kirim `date_of_birth` agar profil member lengkap
- sistem donor minimal yang memakai `allow_minimal_identity` tetap kompatibel dan tidak dipaksa mengisi tanggal lahir

#### 5. Update User
```
PUT /api/users/:id
Headers: Authorization: Bearer {token}
```

**Request Body (all optional):**
```json
{
  "full_name": "John Updated",
  "phone": "+62899999999",
  "password": "newpassword123"
}
```

#### 6. Deactivate User (Admin Only)
```
PUT /api/users/:id/deactivate
Headers: Authorization: Bearer {token}
```

### Admin Member Endpoints

#### 1. Upcoming Birthdays (Admin Only)
```
GET /api/admin/members/upcoming-birthdays?limit=7
Headers: Authorization: Bearer {token}
```

Catatan privacy:
- endpoint ini tidak mengirim tanggal lahir lengkap
- response hanya berisi nama, bulan/hari ulang tahun, jumlah hari menuju ulang tahun, dan usia berikutnya

**Response:**
```json
{
  "success": true,
  "message": "Upcoming birthdays retrieved successfully",
  "data": {
    "count": 2,
    "birthdays": [
      {
        "id": 12,
        "full_name": "Saman Dharma",
        "birthday_label": "20 Mei",
        "birthday_month": 5,
        "birthday_day": 20,
        "days_until_birthday": 4,
        "next_age": 26
      }
    ]
  }
}
```

## Testing with Postman/Insomnia

1. Import requests into Postman
2. Create environment variables:
   - `base_url` = http://localhost:5000
   - `token` = (will be set after login)
3. Login first to get JWT token
4. Use token in subsequent requests

### Example Postman Collection

```json
{
  "info": {
    "name": "Pemuda Tridharma Indonesia Jakarta Selatan",
    "version": "1.0.0"
  },
  "item": [
    {
      "name": "Health Check",
      "request": {
        "method": "GET",
        "url": "{{base_url}}/health"
      }
    },
    {
      "name": "Login",
      "request": {
        "method": "POST",
        "url": "{{base_url}}/api/auth/login",
        "body": {
          "raw": "{\"email\": \"admin@example.com\", \"password\": \"password123\"}"
        }
      }
    }
  ]
}
```

## Error Responses

All endpoints return standardized error responses:

```json
{
  "success": false,
  "message": "Error description here"
}
```

**Common Status Codes:**
- `200` - Success
- `201` - Created
- `400` - Bad Request (validation error)
- `401` - Unauthorized (missing/invalid token)
- `403` - Forbidden (insufficient permissions)
- `404` - Not Found
- `409` - Conflict (e.g., duplicate email)
- `500` - Server Error

## Important Notes

### JWT Token
- Token expires after 7 days (configurable in `.env`)
- Frontend saat ini menyimpan token di `sessionStorage` sebagai mitigasi minimal; target production ideal tetap migrasi ke `httpOnly secure cookie`
- Send in every authenticated request as: `Authorization: Bearer {token}`
- If token expires, user must login again

### Password Security
- Passwords are hashed with bcryptjs (10 rounds)
- Minimum 6 characters required
- Never store plain text passwords

### Database Design
- `deleted_at` for soft deletes (data not actually removed)
- `updated_at` automatically updated on record changes
- `created_at` immutable timestamp

### Member IDs
- Auto-generated in format: `PTIJS-HTTS-NNN` (e.g., PTIJS-HTTS-001)
- Created automatically when member registers

## Troubleshooting

### "Cannot connect to database"
1. Check MySQL container is running
2. Verify DB credentials in `.env`
3. Check database name matches

### "Port 5000 already in use"
```bash
# Change port in .env
PORT=5001
```

### "Permission denied" errors
```bash
# Make sure file permissions are correct
chmod -R 755 backend/
```

### "Token invalid/expired"
- Token expires after 7 days
- Login again to get new token
- Check system time is correct

## Full-Stack Docker

Untuk jalankan full stack dari root project:

```bash
docker compose up --build
```

Endpoint hasil:
- Frontend: `http://localhost:8080`
- Backend: `http://localhost:5001`
- phpMyAdmin: `http://localhost:8081`
