#!/usr/bin/env node

/**
 * crawl-once.js — Run a single crawl cycle from the command line.
 * Usage: node server/crawl-once.js
 *        npm run crawl
 */

require('dotenv').config();

const { crawlAll } = require('./crawler');
const { sendEmailDigest, broadcastSSE } = require('./notifier');
const { loadCompetitions, saveCompetitions, addAlert, addCrawlLog } = require('./datastore');

async function main() {
  console.log('\n🎯 Case Competition Tracker — One-Time Crawl');
  console.log('═'.repeat(50));

  const competitions = loadCompetitions();

  if (!competitions || competitions.length === 0) {
    console.error('❌ No competitions found in data/competitions.json');
    process.exit(1);
  }

  console.log(`📋 Found ${competitions.length} competitions to crawl\n`);

  try {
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
    console.log('💾 Competition data saved.');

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

    // Log crawl
    addCrawlLog({
      timestamp: new Date().toISOString(),
      changesCount: changes.length,
      competitionsChecked: results.length,
      errors: results.filter(r => r.error).length,
    });

    // Send email digest if there are changes
    if (changes.length > 0) {
      console.log(`\n📧 Sending email digest for ${changes.length} change(s)...`);
      const emailSent = await sendEmailDigest(changes, competitions);
      if (emailSent) {
        console.log('✅ Email sent successfully.');
      }
    } else {
      console.log('\n📧 No changes detected — email skipped.');
    }

    console.log(`\n${'═'.repeat(50)}`);
    console.log(`✅ Crawl complete. ${changes.length} change(s) detected.`);
    console.log(`${'═'.repeat(50)}\n`);

  } catch (err) {
    console.error('\n❌ Crawl failed:', err.message);
    console.error(err.stack);
    process.exit(1);
  }
}

main();
