const cheerio = require('cheerio');

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';

/**
 * Searches Unstop for a competition and extracts relevant info.
 * Returns an object with: found, title, status, registrationDeadline, url, description
 */
async function scrapeUnstop(competition) {
  const results = [];

  for (const keyword of competition.searchKeywords) {
    try {
      const searchUrl = `https://unstop.com/api/public/opportunity/search-new?searchQuery=${encodeURIComponent(keyword)}&opportunity=all&per_page=10`;
      
      const response = await fetch(searchUrl, {
        headers: {
          'User-Agent': USER_AGENT,
          'Accept': 'application/json',
        },
        signal: AbortSignal.timeout(15000),
      });

      if (!response.ok) {
        console.log(`  [Unstop API] HTTP ${response.status} for "${keyword}"`);
        // Fallback: try scraping the HTML search page
        const htmlResult = await scrapeUnstopHTML(keyword);
        if (htmlResult) results.push(htmlResult);
        continue;
      }

      const data = await response.json();
      
      if (data?.data?.data && data.data.data.length > 0) {
        for (const item of data.data.data) {
          const title = item.title || '';
          const companyName = competition.company.split(' ')[0].toLowerCase();
          const competitionName = competition.name.toLowerCase();
          
          // Check relevance
          if (title.toLowerCase().includes(companyName) || 
              title.toLowerCase().includes(competitionName)) {
            results.push({
              found: true,
              title: item.title,
              status: parseUnstopStatus(item),
              registrationDeadline: item.end_date || item.regnRequirements?.end_date || null,
              registrationStart: item.start_date || null,
              url: `https://unstop.com/${item.type}/${item.public_url || item.slug || item.id}`,
              description: item.seo_details?.description || item.subtitle || '',
              organization: item.organisation?.name || '',
              type: item.type || 'competition',
              isPast: item.is_expired || false,
            });
          }
        }
      }
    } catch (err) {
      console.log(`  [Unstop] Error searching "${keyword}": ${err.message}`);
    }
  }

  // Deduplicate and get most recent/relevant result
  if (results.length === 0) {
    return { found: false };
  }

  // Prefer non-expired results, then most recent
  const active = results.filter(r => !r.isPast);
  return active.length > 0 ? active[0] : results[0];
}

/**
 * Fallback: scrape Unstop HTML search page
 */
async function scrapeUnstopHTML(keyword) {
  try {
    const url = `https://unstop.com/competitions?searchQuery=${encodeURIComponent(keyword)}`;
    const response = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) return null;
    
    const html = await response.text();
    const $ = cheerio.load(html);

    // Try to extract competition cards from the HTML
    const cards = [];
    // Unstop uses Angular, so rendered HTML may have competition cards
    $('a[href*="/competition"], a[href*="/hackathon"]').each((i, el) => {
      const title = $(el).find('.title, h3, h4, .opportunity-title').text().trim();
      const href = $(el).attr('href');
      if (title && href) {
        cards.push({
          found: true,
          title,
          url: href.startsWith('http') ? href : `https://unstop.com${href}`,
          status: 'unknown',
          description: $(el).find('.description, .subtitle, p').text().trim(),
        });
      }
    });

    return cards.length > 0 ? cards[0] : null;
  } catch (err) {
    console.log(`  [Unstop HTML] Error: ${err.message}`);
    return null;
  }
}

/**
 * Parse competition status from Unstop API item
 */
function parseUnstopStatus(item) {
  if (item.is_expired) return 'completed';
  
  const now = new Date();
  const startDate = item.start_date ? new Date(item.start_date) : null;
  const endDate = item.end_date ? new Date(item.end_date) : null;
  const regEnd = item.regnRequirements?.end_date ? new Date(item.regnRequirements.end_date) : null;

  if (regEnd && now < regEnd) return 'registration_open';
  if (startDate && endDate && now >= startDate && now <= endDate) return 'in_progress';
  if (startDate && now < startDate) return 'not_announced';
  
  return 'unknown';
}

/**
 * Scrape a generic company page for competition-related keywords
 */
async function scrapeCompanyPage(url, keywords) {
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) return { found: false, error: `HTTP ${response.status}` };

    const html = await response.text();
    const $ = cheerio.load(html);
    const text = $('body').text().toLowerCase();

    const matches = keywords.filter(kw => text.includes(kw.toLowerCase()));

    return {
      found: matches.length > 0,
      matchedKeywords: matches,
      title: $('title').text().trim(),
      pageLength: text.length,
    };
  } catch (err) {
    return { found: false, error: err.message };
  }
}

/**
 * Run a Google search to find recent mentions of a competition
 */
async function searchGoogle(query) {
  try {
    // Use a simple Google search scrape (limited, but free)
    const url = `https://www.google.com/search?q=${encodeURIComponent(query)}&num=5`;
    const response = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'text/html',
      },
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) return [];

    const html = await response.text();
    const $ = cheerio.load(html);
    const results = [];

    $('div.g, div[data-sokoban-container]').each((i, el) => {
      const title = $(el).find('h3').first().text().trim();
      const link = $(el).find('a').first().attr('href');
      const snippet = $(el).find('.VwiC3b, .IsZvec').text().trim();

      if (title && link && !link.startsWith('/search')) {
        results.push({ title, link, snippet });
      }
    });

    return results.slice(0, 5);
  } catch (err) {
    console.log(`  [Google] Error: ${err.message}`);
    return [];
  }
}

/**
 * Main crawl function for a single competition
 */
async function crawlCompetition(competition) {
  console.log(`\n🔍 Crawling: ${competition.company} ${competition.name}`);
  
  const result = {
    id: competition.id,
    timestamp: new Date().toISOString(),
    changes: [],
    unstopResult: null,
    companyResult: null,
    googleResults: [],
  };

  // 1. Search Unstop
  console.log(`  Searching Unstop...`);
  result.unstopResult = await scrapeUnstop(competition);
  
  if (result.unstopResult.found) {
    console.log(`  ✅ Found on Unstop: ${result.unstopResult.title}`);
    
    // Check for status change
    if (result.unstopResult.status !== competition.status && result.unstopResult.status !== 'unknown') {
      result.changes.push({
        type: 'status_change',
        from: competition.status,
        to: result.unstopResult.status,
        message: `${competition.company} ${competition.name}: Status changed from "${competition.status}" to "${result.unstopResult.status}"`,
      });
    }

    // Check for new registration deadline
    if (result.unstopResult.registrationDeadline && !competition.timeline.some(t => t.event === 'Registration Deadline')) {
      result.changes.push({
        type: 'new_deadline',
        date: result.unstopResult.registrationDeadline,
        message: `${competition.company} ${competition.name}: Registration deadline found: ${result.unstopResult.registrationDeadline}`,
      });
    }
  } else {
    console.log(`  ⏳ Not yet found on Unstop`);
  }

  // 2. Check company page (if URL available and different from Unstop)
  if (competition.urls.company) {
    console.log(`  Checking company page...`);
    result.companyResult = await scrapeCompanyPage(
      competition.urls.company, 
      [competition.name, '2026', 'registration', 'apply']
    );
    if (result.companyResult.found) {
      console.log(`  ✅ Keywords found on company page`);
    }
  }

  // 3. Google search for very recent mentions
  console.log(`  Searching Google...`);
  const googleQuery = `${competition.company} ${competition.name} 2026 registration`;
  result.googleResults = await searchGoogle(googleQuery);
  console.log(`  📎 ${result.googleResults.length} Google results`);

  // Add small delay to be respectful
  await new Promise(r => setTimeout(r, 2000));

  return result;
}

/**
 * Run full crawl across all competitions
 */
async function crawlAll(competitions) {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`🚀 Starting full crawl at ${new Date().toISOString()}`);
  console.log(`   Checking ${competitions.length} competitions...`);
  console.log(`${'='.repeat(60)}`);

  const results = [];
  const allChanges = [];

  for (const competition of competitions) {
    try {
      const result = await crawlCompetition(competition);
      results.push(result);
      allChanges.push(...result.changes);
    } catch (err) {
      console.error(`  ❌ Error crawling ${competition.id}: ${err.message}`);
      results.push({
        id: competition.id,
        timestamp: new Date().toISOString(),
        changes: [],
        error: err.message,
      });
    }
  }

  console.log(`\n${'='.repeat(60)}`);
  console.log(`✅ Crawl complete. ${allChanges.length} changes detected.`);
  console.log(`${'='.repeat(60)}\n`);

  return { results, changes: allChanges };
}

module.exports = { crawlAll, crawlCompetition, scrapeUnstop, scrapeCompanyPage, searchGoogle };
