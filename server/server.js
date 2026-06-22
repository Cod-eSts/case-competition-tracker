require('dotenv').config();

const express = require('express');
const path = require('path');
const { loadCompetitions, loadAlerts, markAlertsRead, updateCompetitionStatus, updateCompetitionNotes } = require('./datastore');
const { addSSEClient, broadcastSSE } = require('./notifier');
const { runCrawl, startScheduler, getLastCrawlInfo } = require('./scheduler');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// ===== API Routes =====

/**
 * GET /api/competitions
 * Returns all competitions with their current status
 */
app.get('/api/competitions', (req, res) => {
  const competitions = loadCompetitions();
  const crawlInfo = getLastCrawlInfo();
  res.json({
    competitions,
    meta: {
      total: competitions.length,
      lastCrawl: crawlInfo.lastCrawlTime,
      isRunning: crawlInfo.isRunning,
      statusCounts: {
        not_announced: competitions.filter(c => c.status === 'not_announced').length,
        registration_open: competitions.filter(c => c.status === 'registration_open').length,
        in_progress: competitions.filter(c => c.status === 'in_progress').length,
        completed: competitions.filter(c => c.status === 'completed').length,
        unknown: competitions.filter(c => c.status === 'unknown').length,
      },
    },
  });
});

/**
 * GET /api/alerts
 * Returns recent alerts
 */
app.get('/api/alerts', (req, res) => {
  const alerts = loadAlerts();
  res.json({ alerts });
});

/**
 * POST /api/alerts/read
 * Mark alerts as read
 */
app.post('/api/alerts/read', (req, res) => {
  const { ids } = req.body;
  markAlertsRead(ids || ['all']);
  res.json({ success: true });
});

/**
 * POST /api/crawl
 * Manually trigger a crawl
 */
app.post('/api/crawl', async (req, res) => {
  const crawlInfo = getLastCrawlInfo();
  if (crawlInfo.isRunning) {
    return res.status(409).json({ error: 'Crawl already in progress' });
  }

  // Start crawl in background, respond immediately
  res.json({ started: true, message: 'Crawl started. You will receive updates via SSE.' });
  
  // Run crawl asynchronously
  runCrawl().catch(err => {
    console.error('Background crawl error:', err);
  });
});

/**
 * POST /api/competitions/:id/status
 * Manually update a competition's status
 */
app.post('/api/competitions/:id/status', (req, res) => {
  const { id } = req.params;
  const { status, notes } = req.body;

  const validStatuses = ['not_announced', 'registration_open', 'in_progress', 'completed', 'unknown'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` });
  }

  const updated = updateCompetitionStatus(id, status, notes);
  if (!updated) {
    return res.status(404).json({ error: 'Competition not found' });
  }

  broadcastSSE({
    type: 'status_updated',
    competitionId: id,
    status,
    timestamp: new Date().toISOString(),
  });

  res.json({ success: true, competition: updated });
});

/**
 * POST /api/competitions/:id/notes
 * Update a competition's notes
 */
app.post('/api/competitions/:id/notes', (req, res) => {
  const { id } = req.params;
  const { notes } = req.body;

  if (typeof notes !== 'string') {
    return res.status(400).json({ error: 'notes must be a string' });
  }

  const updated = updateCompetitionNotes(id, notes);
  if (!updated) {
    return res.status(404).json({ error: 'Competition not found' });
  }

  res.json({ success: true, competition: updated });
});

/**
 * GET /api/events/stream
 * SSE endpoint for real-time updates
 */
app.get('/api/events/stream', (req, res) => {
  addSSEClient(res);
});

/**
 * GET /api/health
 * Health check endpoint
 */
app.get('/api/health', (req, res) => {
  const crawlInfo = getLastCrawlInfo();
  res.json({
    status: 'ok',
    uptime: process.uptime(),
    lastCrawl: crawlInfo.lastCrawlTime,
    isRunning: crawlInfo.isRunning,
  });
});

// Fallback: serve index.html for any unmatched routes
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// ===== Start Server =====
app.listen(PORT, () => {
  console.log(`\n${'═'.repeat(50)}`);
  console.log(`  🎯 Case Competition Tracker`);
  console.log(`  📡 Server running at http://localhost:${PORT}`);
  console.log(`  📊 Dashboard: http://localhost:${PORT}`);
  console.log(`${'═'.repeat(50)}\n`);

  // Start the weekly cron scheduler
  startScheduler();

  // Check if email is configured
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    console.log('⚠️  Email not configured. To enable email alerts:');
    console.log('   1. Copy .env.example to .env');
    console.log('   2. Set SMTP_USER and SMTP_PASS (Gmail app password)');
    console.log('   3. Restart the server\n');
  } else {
    console.log(`📧 Email alerts enabled → ${process.env.ALERT_EMAIL || process.env.SMTP_USER}\n`);
  }
});
