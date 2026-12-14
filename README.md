# 🩸 City Blood Management System (CBMS)

**A centralized digital platform for managing blood inventory, blood requests, donor coordination, and blood distribution across healthcare institutions.**

## 📌 Overview

The **City Blood Management System (CBMS)** is a web-based platform designed to improve the management and distribution of blood supplies across a city.

The system connects blood banks, hospitals, clinics, and blood donors through a centralized platform, making it easier to monitor blood availability, manage inventory, process blood requests, and coordinate blood transfers between healthcare institutions.

Its primary goal is to improve the efficiency, transparency, and organization of blood management while helping healthcare institutions respond more effectively to blood shortages and emergency requirements.

## 🎯 Objectives

- Centralize blood inventory management.
- Improve communication between blood banks, hospitals, and clinics.
- Simplify blood request and allocation processes.
- Monitor blood availability by blood group.
- Track blood expiration dates and prevent expired stock from being distributed.
- Coordinate blood transfers between healthcare institutions.
- Improve donor coordination and communication.
- Provide secure access based on organizational roles and permissions.

## ✨ Key Features

### 1. Blood Inventory Management
- Register and manage blood units.
- Monitor available blood quantities.
- Categorize blood according to blood groups.
- Track collection and expiration dates.
- Monitor inventory levels.
- Identify low-stock and expiring blood units.

### 2. Blood Request Management
- Allow hospitals and clinics to submit blood requests.
- Specify required blood groups and quantities.
- Manage incoming and outgoing requests.
- Track request statuses.
- Approve, reject, or process requests based on permissions and availability.

### 3. Blood Reservation and Allocation
- Check blood availability before allocation.
- Reserve available blood units for approved requests.
- Track allocated blood units.
- Prevent conflicting allocations.

### 4. Blood Transfer Management
- Coordinate blood transfers between healthcare institutions.
- Record transfer details.
- Track transfer status.
- Maintain transfer history.

### 5. Donor Management
- Maintain donor information and records.
- Organize donor information by blood group.
- Coordinate donor communication.
- Support donor identification when additional blood supplies are needed.

### 6. Organization Management
- Manage multiple blood banks, hospitals, and clinics.
- Maintain organization profiles.
- Manage organization-specific inventory and requests.
- Coordinate activities across participating institutions.

### 7. Role-Based Access Control (RBAC)
- Provide different permissions for different user roles.
- Restrict access to authorized operations.
- Protect sensitive organizational information.

### 8. Dashboard and Reporting
- Display blood inventory summaries.
- Monitor pending blood requests.
- Track blood distribution activities.
- Provide an overview of system operations.

## 🛠️ Technology Stack

The project uses the following technologies:

| Technology | Purpose |
|---|---|
| React | Frontend development |
| TypeScript | Type-safe development |
| Tailwind CSS | UI styling |
| Node.js | Backend runtime |
| Express.js | Backend API |
| PostgreSQL | Relational database |
| Prisma ORM | Database management |
| Redis | Caching and background processing infrastructure |
| Docker | Containerization |

## 🏗️ System Architecture

The system follows a client-server architecture.

```text
              ┌──────────────────────┐
              │       Users          │
              │                      │
              │ Hospitals            │
              │ Clinics              │
              │ Blood Banks          │
              │ Administrators       │
              │ Donor Coordinators   │
              └──────────┬───────────┘
                         │
                         ▼
              ┌──────────────────────┐
              │   React Frontend     │
              │   TypeScript         │
              │   Tailwind CSS       │
              └──────────┬───────────┘
                         │
                      HTTP API
                         │
                         ▼
              ┌──────────────────────┐
              │   Express Backend    │
              │   Node.js            │
              │   Business Logic     │
              │   Authentication     │
              │   Authorization      │
              └──────────┬───────────┘
                         │
                         ▼
              ┌──────────────────────┐
              │   Prisma ORM         │
              └──────────┬───────────┘
                         │
                         ▼
              ┌──────────────────────┐
              │   PostgreSQL         │
              │   Database           │
              └──────────────────────┘
```

Redis and Docker support the application's infrastructure where configured.

## 👥 Main User Roles

The system is designed to support different categories of users:

| Role | Responsibilities |
|---|---|
| System Administrator | Manages users, organizations, and system-wide settings. |
| Blood Bank | Manages blood inventory, requests, reservations, and transfers. |
| Hospital | Requests blood and monitors request status. |
| Clinic | Submits blood requests and coordinates with blood banks. |
| Donor Coordinator | Coordinates donor information and communication. |

Actual permissions are controlled by the system's role-based access policies.

## ⚙️ Installation and Setup

### Prerequisites

Make sure you have installed:

- Node.js
- npm
- PostgreSQL
- Docker
- Git

### 1. Clone the Repository

```bash
git clone <YOUR_REPOSITORY_URL>
```

### 2. Navigate to the Project

```bash
cd <PROJECT_DIRECTORY>
```

### 3. Install Dependencies

Install the frontend and backend dependencies according to their respective project directories.

```bash
npm install
```

### 4. Configure Environment Variables

Create the required `.env` file using the project's environment variable template.

Example database configuration:

```env
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/cbms"
```

Configure other required environment variables according to the application configuration.

**Important:** Never commit actual passwords, database credentials, API keys, or other secrets to GitHub.

### 5. Configure the Database

Make sure PostgreSQL is running and the required database has been created.

Run the Prisma commands from the backend project directory:

```bash
npx prisma generate
```

Apply the project's migrations:

```bash
npx prisma migrate deploy
```

For local development, use the migration workflow defined by the project.

### 6. Start the Application

Start the backend and frontend using their respective development scripts.

```bash
npm run dev
```

The exact command depends on the scripts configured in each project's `package.json`.

## 🔒 Security Considerations

- Role-based access control.
- Secure authentication and authorization.
- Protection of sensitive organizational information.
- Input validation and error handling.
- Secure database credential management.
- Controlled access to blood inventory and distribution operations.

## 🗺️ Future Improvements

Potential future enhancements include:

- Real-time blood inventory updates.
- Automated blood shortage notifications.
- Advanced blood demand analytics.
- Geographic visualization of blood availability.
- SMS and email notifications.
- Advanced donor matching.
- Detailed operational reports.
- Integration with external healthcare systems.

## 🌍 Project Impact

The City Blood Management System aims to support a more organized and coordinated blood supply network.

By connecting healthcare institutions and improving visibility into blood inventory, the platform can help reduce information gaps, improve resource allocation, and support faster responses to blood requests.

The system is intended to support healthcare professionals and institutions in managing blood resources more efficiently.

## 👨‍💻 Development Status

**Status:** Under Development

This project is being developed incrementally, with features and functionality implemented and tested throughout the development process.

## 📄 License

A license has not yet been specified. All rights are reserved unless a license is added to this repository.

---

**City Blood Management System (CBMS)**

*Better Blood Management. Better Coordination. Better Healthcare.*
