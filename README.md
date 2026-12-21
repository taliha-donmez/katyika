# KatYıka — Dormitory Laundry Appointment System

A lightweight, student-focused web application designed to organize shared dormitory laundry room usage, prevent scheduling conflicts, and reduce waiting times across dormitory blocks and floors.

**Live Demo:** [katyika.vercel.app](https://katyika.vercel.app/)

---

## Features

- **Streamlined Student Check-In:** Students log in with their first name, last name, and validated room number, using SHA-256 hashed student keys (`Web Crypto API`) without complex registration flows.
- **Block & Floor Scheduling:** Supports multi-block dormitory layouts (`A–D`, 7 floors, 20 machines per floor) with automatic room-to-block validation and operating-hour enforcement (09:00–00:00 TR time).
- **Conflict-Free Booking Rules:** Uses SQLite `UNIQUE(area, machine, slot)` constraints and per-student active booking limits (max 2 concurrent slots/machines) to prevent double bookings.
- **Full Machine Lifecycle Tracking:** Tracks washing sessions across `reserved`, `running` (with timer & remaining-time sync), `ready`, `collect`, and `cancel` states.
- **Zero-Dependency Local Mode:** Runs locally with Node.js built-in `node:sqlite` and `node:http` modules, and deploys cleanly to Vercel.

---

## Tech Stack

- **Frontend:** HTML, CSS, Vanilla JavaScript
- **Backend:** Node.js (ES Modules), Web Crypto API (SHA-256)
- **Database:** SQLite (`node:sqlite` locally / Cloudflare D1 in production)
- **Deployment:** Vercel

---

## Running Locally

Requires Node.js 22+ (with built-in `node:sqlite`):

```bash
git clone https://github.com/taliha-donmez/katyika.git
cd katyika
node local.mjs
```

Then open [http://127.0.0.1:3875](http://127.0.0.1:3875) in your browser.
