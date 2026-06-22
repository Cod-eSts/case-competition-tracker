# 🎯 Case Competition Tracker — 2026

A web application that tracks **29 Indian MBA case competitions**, automatically crawls Unstop and company pages for timeline updates, and sends **weekly email alerts** when changes are detected.

![Dashboard](https://img.shields.io/badge/Dashboard-Dark_Mode-6366f1?style=flat-square)
![Node.js](https://img.shields.io/badge/Node.js-18+-339933?style=flat-square&logo=node.js)
![License](https://img.shields.io/badge/License-MIT-blue?style=flat-square)

## Features

- 📊 **Beautiful Dashboard** — Premium dark-mode UI with glassmorphic cards, real-time status updates, and competition timeline
- 🔍 **Automated Crawler** — Scrapes Unstop, company pages, and Google weekly (every Monday 9 AM IST)
- 📧 **Email Alerts** — Sends styled HTML email digests when competition statuses change
- 🔔 **Real-time SSE** — Live dashboard updates via Server-Sent Events
- 🎛️ **Manual Controls** — Trigger crawls, update statuses, filter & search competitions
- ☁️ **Deploy Ready** — One-click deploy to Render via `render.yaml`

## Tracked Competitions

| # | Company | Competition | Est. Launch |
|---|---------|-------------|-------------|
| 1 | Airtel | iCreate | Jul–Aug |
| 2 | Godrej | LOUD | Jul–Sep |
| 3 | Flipkart | WiRED | Jul–Aug |
| 4 | Cipla | Ascend | Aug–Sep |
| 5 | Accenture | B-School Challenge | Jul–Aug |
| 6 | HDFC Life | Aspire | Sep–Oct |
| 7 | Castrol | Power Up 2.0 | Aug–Sep |
| 8 | TVS Credit | E.P.I.C | Jul–Aug |
| 9 | Asian Paints | Canvas | Aug–Sep |
| 10 | UltraTech | UltraQuest | Jan–Feb ✅ |
| 11 | Dr. Reddy's | Destination | Aug–Oct |
| 12 | Reliance | TUP X | Oct–Nov |
| 13 | Nomura | Nav Nirmaan | Sep–Nov |
| 14 | J&J | Imagivators | Aug–Sep |
| 15 | Cummins | Redefine | Sep–Oct |
| 16 | V-Guard | Big Idea | Jul–Aug |
| 17 | Kenvue | Future Leader | Aug–Sep |
| 18 | Greaves Cotton | Think Beyond | Sep–Oct |
| 19 | ACT Fibernet | ACTapult | Aug–Sep |
| 20 | Reckitt | Career Compass | Jun–Jul |
| 21 | ABG | Stratos | Aug–Sep |
| 22 | Marico | Over The Wall | Aug–Sep |
| 23 | Xiaomi | Summit | Aug–Oct |
| 24 | L'Oréal | Brandstorm | Jul–Sep |
| 25 | ITC | Interrobang | Aug–Sep |
| 26 | Pidilite | Bond/Challenge | Sep–Oct |
| 27 | EY-Parthenon | Quest | Sep–Nov |
| 28 | IndiGo | Aspiring Leaders | Sep–Oct |

## Quick Start

### 1. Clone & Install

```bash
git clone https://github.com/YOUR_USERNAME/case-competition-tracker.git
cd case-competition-tracker
npm install
```

### 2. Configure Email (Optional)

```bash
cp .env.example .env
# Edit .env with your Gmail credentials
```

For Gmail, you need an **App Password**:
1. Go to [Google Account → Security](https://myaccount.google.com/security)
2. Enable 2-Step Verification
3. Go to App Passwords → Generate for "Mail"
4. Use the 16-char password in `.env`

### 3. Run

```bash
npm start
# Open http://localhost:3000
```

## Deploy to Render

1. Push this repo to GitHub
2. Go to [render.com](https://render.com) → New → Blueprint
3. Connect your GitHub repo
4. Render will auto-detect `render.yaml`
5. Add your SMTP environment variables in the Render dashboard
6. Deploy! 🚀

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/competitions` | All competitions + meta stats |
| `GET` | `/api/alerts` | Recent alert notifications |
| `POST` | `/api/crawl` | Trigger a manual crawl |
| `POST` | `/api/competitions/:id/status` | Update competition status |
| `GET` | `/api/events/stream` | SSE stream for real-time updates |
| `GET` | `/api/health` | Health check |

## Project Structure

```
case-competition-tracker/
├── server/
│   ├── server.js          # Express app + routes
│   ├── crawler.js         # Web scraping engine
│   ├── scheduler.js       # Cron job manager
│   ├── notifier.js        # Email + SSE notifications
│   └── datastore.js       # JSON data access layer
├── public/
│   ├── index.html         # Dashboard UI
│   ├── styles.css         # Dark mode design system
│   └── app.js             # Frontend logic
├── data/
│   ├── competitions.json  # Competition data store
│   ├── alerts.json        # Alert history
│   └── crawl-log.json     # Crawl execution log
├── .env.example           # Environment template
├── render.yaml            # Render deploy config
└── package.json
```

## License

MIT
