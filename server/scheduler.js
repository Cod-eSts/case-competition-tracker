const cron = require('node-cron');
const { crawlAll } = require('./crawler');
const { sendEmailDigest, broadcastSSE } = require('./notifier');
const { loadCompetitions, saveCompetitions, addAlert } = require('./datastore');

let isRunning = false;
let lastCrawlTime = null;
let lastCrawlResults = null;

/**
 * Run a single crawl cycle
 */
async function runCrawl() {
  if (isRunning) {
    console.log('⚠️  Crawl already in progress, skipping...');
    return { skipped: true };
  }

  isRunning = true;
  broadcastSSE({ type: 'crawl_started', timestamp: new Date().toISOString() });

  try {
    const competitions = loadCompetitions();
    const { results, changes } = await crawlAll(competitions);

    // Apply changes to competitions data
    for (const result of results) {
      const comp = competitions.find(c => c.id === result.id);
      if (!comp) continue;

      comp.lastChecked = result.timestamp;

      if (result.unstopResult?.found) {
        // Update status if changed
        if (result.unstopResult.status !== 'unknown' && result.unstopResult.status !== comp.status) {
          comp.status = result.unstopResult.status;
        }

        // Update URL if we found one
        if (result.unstopResult.url) {
          comp.urls.latestListing = result.unstopResult.url;
        }

        // Add timeline events
        if (result.unstopResult.registrationDeadline) {
          const existing = comp.timeline.find(t => t.event === 'Registration Deadline');
          if (!existing) {
            comp.timeline.push({
              event: 'Registration Deadline',
              date: result.unstopResult.registrationDeadline,
              detectedAt: result.timestamp,
            });
          }
        }
        if (result.unstopResult.registrationStart) {
          const existing = comp.timeline.find(t => t.event === 'Registration Opens');
          if (!existing) {
            comp.timeline.push({
              event: 'Registration Opens',
              date: result.unstopResult.registrationStart,
              detectedAt: result.timestamp,
            });
          }
        }
      }
    }

    // Save updated data
    saveCompetitions(competitions);

    // Create alerts for changes
    for (const change of changes) {
      addAlert({
        type: change.type,
        message: change.message,
        competitionId: change.competitionId || null,
        timestamp: new Date().toISOString(),
        read: false,
      });
    }

    // Send email digest
    if (changes.length > 0) {
      await sendEmailDigest(changes, competitions);
    }

    // Broadcast to dashboard
    broadcastSSE({
      type: 'crawl_complete',
      timestamp: new Date().toISOString(),
      changesCount: changes.length,
      changes: changes,
    });

    lastCrawlTime = new Date().toISOString();
    lastCrawlResults = { changesCount: changes.length, changes };

    return { success: true, changesCount: changes.length, changes };
  } catch (err) {
    console.error('❌ Crawl error:', err);
    broadcastSSE({ type: 'crawl_error', error: err.message, timestamp: new Date().toISOString() });
    return { success: false, error: err.message };
  } finally {
    isRunning = false;
  }
}

/**
 * Start the weekly cron schedule
 * Runs every Monday at 9:00 AM IST (3:30 AM UTC)
 */
function startScheduler() {
  // Cron: minute hour day-of-month month day-of-week
  // 30 3 * * 1 = Every Monday at 03:30 UTC (09:00 IST)
  const cronExpression = process.env.CRON_SCHEDULE || '30 3 * * 1';
  
  console.log(`⏰ Scheduler started: ${cronExpression}`);
  console.log(`   Next crawl: Every Monday at 9:00 AM IST`);

  const task = cron.schedule(cronExpression, async () => {
    console.log('\n⏰ Scheduled crawl triggered!');
    await runCrawl();
  }, {
    timezone: 'Asia/Kolkata',
  });

  return task;
}

function getLastCrawlInfo() {
  return {
    lastCrawlTime,
    lastCrawlResults,
    isRunning,
  };
}

module.exports = { runCrawl, startScheduler, getLastCrawlInfo };
