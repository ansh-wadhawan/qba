# QBA — Quicktec Bus App

A full-stack web application for managing campus bus schedules at IIIT Nagpur. Students submit their daily departure and return times, Class Representatives (CRs) set default weekly timetables, and administrators view aggregated demand analytics.

## Features

- **Google OAuth** — Institutional sign-in restricted to `@iiitn.ac.in` emails
- **Student Dashboard** — Drag-to-select times on a visual Gantt chart
- **CR Timetable Editor** — Set a default weekly class schedule (Mon–Sun)
- **Admin Demand Dashboard** — Grouped bar chart of departures vs returns per time slot
- **Admin User Management** — Search, filter, change roles, ban, and delete users
- **Registration Control** — Admins can open/close new user sign-ups
- **Automatic Cleanup** — Stale timeline entries are removed daily

## Tech Stack

| Layer      | Technology                              |
|------------|------------------------------------------|
| Frontend   | React 19, Vite 7, React Router 7        |
| Styling    | Vanilla CSS (dark theme, mobile-first)   |
| Charts     | Recharts                                 |
| Icons      | Lucide React                             |
| Backend    | Node.js, Express 5                       |
| Database   | MongoDB Atlas (Mongoose 9)               |
| Auth       | Google Identity Services + JWT           |

## Project Structure

```
QBA/
├── config/
│   └── db.js                  # MongoDB connection
├── controllers/
│   ├── adminController.js     # Demand analytics + user management
│   ├── settingsController.js  # Registration toggle
│   ├── timelineController.js  # Student daily schedule CRUD
│   └── timetableController.js # CR weekly timetable CRUD
├── middleware/
│   ├── auth.js                # JWT authentication
│   ├── errorHandler.js        # Centralized error handler
│   ├── role.js                # Role-based access control
│   └── validateObjectId.js    # MongoDB ObjectId validator
├── models/
│   ├── SystemSettings.js      # Global settings (singleton)
│   ├── Timeline.js            # Daily student schedules
│   ├── Timetable.js           # Weekly class timetables
│   └── User.js                # User accounts
├── routes/
│   ├── admin.js               # Admin-only endpoints
│   ├── auth.js                # Google OAuth + class selection
│   ├── timeline.js            # Timeline CRUD routes
│   └── timetable.js           # Timetable CRUD routes
├── services/
│   ├── googleAuth.js          # Google ID token verification
│   └── jwtService.js          # JWT generation/verification
├── server.js                  # Express app entry point
├── package.json
├── .env.example               # Environment variable template
├── .gitignore
│
└── qba-app/                   # Frontend (Vite + React)
    ├── src/
    │   ├── App.jsx            # Root component (auth, routing, layout)
    │   ├── App.css            # Login screen styles
    │   ├── index.css          # Global design tokens & shared styles
    │   ├── main.jsx           # React entry point
    │   ├── utils/
    │   │   └── timeSlots.js   # Shared time slot constants & helpers
    │   └── pages/
    │       ├── StudentHome.jsx        # Student/CR schedule submission
    │       ├── CRTimetable.jsx        # CR weekly timetable editor
    │       ├── CROnboarding.jsx       # CR section selection
    │       ├── StudentOnboarding.jsx   # Student class selection
    │       ├── AdminDashboard.jsx     # Demand analytics chart
    │       ├── AdminUsers.jsx         # User management panel
    │       └── AdminSettings.jsx      # Registration toggle
    ├── index.html
    ├── vite.config.js
    └── package.json
```

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) v18+
- [MongoDB Atlas](https://www.mongodb.com/atlas) account (or local MongoDB)
- [Google Cloud Console](https://console.cloud.google.com/) project with OAuth 2.0 Client ID

### Installation

```bash
# Clone the repository
git clone https://github.com/your-username/qba.git
cd qba

# Install backend dependencies
npm install

# Install frontend dependencies
npm install --prefix qba-app
```

### Environment Variables

Copy the template and fill in your values:

```bash
cp .env.example .env
```

| Variable         | Required | Description                                  |
|------------------|----------|----------------------------------------------|
| `MONGO_URI`      | Yes      | MongoDB connection string                    |
| `JWT_SECRET`     | Yes      | Random 64+ character hex string for JWT      |
| `GOOGLE_CLIENT_ID` | Yes   | Google OAuth Client ID                        |
| `CORS_ORIGIN`    | No       | Allowed CORS origin (defaults to `*`)         |
| `PORT`           | No       | Backend port (defaults to `5000`)             |

### Running the App

```bash
# Start both backend and frontend (development mode)
npm run dev

# Or start them separately:
npm run server    # Backend only (with file watching)
npm run client    # Frontend only (Vite dev server)
```

- **Backend** runs on `http://localhost:5000`
- **Frontend** runs on `http://localhost:5173` (Vite proxies API calls to the backend)

### First-Time Setup

1. Start the app with `npm run dev`
2. Visit `http://localhost:5173`
3. Sign in with your `@iiitn.ac.in` Google account
4. New users are created as `student` by default
5. To make a user an admin or CR, update their role in MongoDB:
   ```js
   db.users.updateOne({ email: "your@iiitn.ac.in" }, { $set: { role: "admin" } })
   ```

## API Overview

| Method   | Endpoint                         | Auth   | Role        | Description                    |
|----------|----------------------------------|--------|-------------|--------------------------------|
| POST     | `/auth/google`                   | —      | —           | Google OAuth login             |
| PATCH    | `/auth/class`                    | JWT    | Any         | Set class/section              |
| GET      | `/timeline/today`                | JWT    | student, cr | Get today's schedule           |
| POST     | `/timeline`                      | JWT    | student, cr | Submit/update today's schedule |
| DELETE   | `/timeline/today`                | JWT    | student, cr | Delete today's schedule        |
| GET      | `/timetable`                     | JWT    | student, cr | Get class weekly timetable     |
| POST     | `/timetable`                     | JWT    | cr          | Save class weekly timetable    |
| GET      | `/admin/demand`                  | JWT    | admin       | Demand analytics for today     |
| GET      | `/admin/users`                   | JWT    | admin       | List all users                 |
| PATCH    | `/admin/users/:id/role`          | JWT    | admin       | Change user role               |
| PATCH    | `/admin/users/:id/ban`           | JWT    | admin       | Ban user for 7 days            |
| DELETE   | `/admin/users/:id`               | JWT    | admin       | Delete user                    |
| GET      | `/admin/settings/registrations`  | JWT    | admin       | Get registration status        |
| PATCH    | `/admin/settings/registrations`  | JWT    | admin       | Toggle registrations           |
| GET      | `/health`                        | —      | —           | Health check                   |

## License

MIT
