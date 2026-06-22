const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const COMPETITIONS_FILE = path.join(DATA_DIR, 'competitions.json');
const ALERTS_FILE = path.join(DATA_DIR, 'alerts.json');
const CRAWL_LOG_FILE = path.join(DATA_DIR, 'crawl-log.json');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Initialize alerts file if not exists
if (!fs.existsSync(ALERTS_FILE)) {
  fs.writeFileSync(ALERTS_FILE, '[]', 'utf8');
}

// Initialize crawl log if not exists
if (!fs.existsSync(CRAWL_LOG_FILE)) {
  fs.writeFileSync(CRAWL_LOG_FILE, '[]', 'utf8');
}

/**
 * Load competitions from JSON file
 */
function loadCompetitions() {
  try {
    const raw = fs.readFileSync(COMPETITIONS_FILE, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    console.error('Error loading competitions:', err.message);
    return [];
  }
}

/**
 * Save competitions to JSON file
 */
function saveCompetitions(competitions) {
  try {
    fs.writeFileSync(COMPETITIONS_FILE, JSON.stringify(competitions, null, 2), 'utf8');
  } catch (err) {
    console.error('Error saving competitions:', err.message);
  }
}

/**
 * Load alerts
 */
function loadAlerts() {
  try {
    const raw = fs.readFileSync(ALERTS_FILE, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    return [];
  }
}

/**
 * Add a new alert
 */
function addAlert(alert) {
  const alerts = loadAlerts();
  alerts.unshift(alert); // Add to beginning
  // Keep only last 100 alerts
  const trimmed = alerts.slice(0, 100);
  fs.writeFileSync(ALERTS_FILE, JSON.stringify(trimmed, null, 2), 'utf8');
  return alert;
}

/**
 * Mark alerts as read
 */
function markAlertsRead(alertIds) {
  const alerts = loadAlerts();
  for (const alert of alerts) {
    if (alertIds.includes(alert.timestamp) || alertIds.includes('all')) {
      alert.read = true;
    }
  }
  fs.writeFileSync(ALERTS_FILE, JSON.stringify(alerts, null, 2), 'utf8');
}

/**
 * Add a crawl log entry
 */
function addCrawlLog(entry) {
  try {
    const log = JSON.parse(fs.readFileSync(CRAWL_LOG_FILE, 'utf8'));
    log.unshift(entry);
    const trimmed = log.slice(0, 50); // Keep last 50 entries
    fs.writeFileSync(CRAWL_LOG_FILE, JSON.stringify(trimmed, null, 2), 'utf8');
  } catch (err) {
    console.error('Error saving crawl log:', err.message);
  }
}

/**
 * Update a single competition's status
 */
function updateCompetitionStatus(id, status, notes) {
  const competitions = loadCompetitions();
  const comp = competitions.find(c => c.id === id);
  if (!comp) return null;

  comp.status = status;
  if (notes !== undefined) {
    comp.notes = notes;
  }
  comp.timeline.push({
    event: `Manual status update: ${status}`,
    date: new Date().toISOString().split('T')[0],
    detectedAt: new Date().toISOString(),
  });

  saveCompetitions(competitions);
  return comp;
}

/**
 * Update a single competition's notes
 */
function updateCompetitionNotes(id, notes) {
  const competitions = loadCompetitions();
  const comp = competitions.find(c => c.id === id);
  if (!comp) return null;

  comp.notes = notes;
  saveCompetitions(competitions);
  return comp;
}

module.exports = {
  loadCompetitions,
  saveCompetitions,
  loadAlerts,
  addAlert,
  markAlertsRead,
  addCrawlLog,
  updateCompetitionStatus,
  updateCompetitionNotes,
};
