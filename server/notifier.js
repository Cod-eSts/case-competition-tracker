const nodemailer = require('nodemailer');

let sseClients = [];

/**
 * Create email transporter based on environment variables
 */
function createTransporter() {
  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = parseInt(process.env.SMTP_PORT || '587');
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!user || !pass) {
    console.warn('⚠️  Email not configured. Set SMTP_USER and SMTP_PASS in .env file.');
    return null;
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
}

/**
 * Send email digest with crawl results
 */
async function sendEmailDigest(changes, competitions) {
  const transporter = createTransporter();
  if (!transporter) {
    console.log('📧 Email skipped (not configured)');
    return false;
  }

  const recipientEmail = process.env.ALERT_EMAIL || process.env.SMTP_USER;
  
  if (changes.length === 0) {
    console.log('📧 No changes to report via email.');
    return true;
  }

  // Build HTML email
  const changesHtml = changes.map(change => {
    const comp = competitions.find(c => c.id === change.competitionId) || {};
    const icon = change.type === 'status_change' ? '🔄' : 
                 change.type === 'new_deadline' ? '📅' : '📢';
    return `
      <tr>
        <td style="padding: 12px 16px; border-bottom: 1px solid #2a2a3a;">
          <span style="font-size: 18px;">${icon}</span>
        </td>
        <td style="padding: 12px 16px; border-bottom: 1px solid #2a2a3a;">
          <strong style="color: #e0e0ff;">${change.message}</strong>
          ${change.date ? `<br><span style="color: #888; font-size: 13px;">Date: ${change.date}</span>` : ''}
        </td>
      </tr>
    `;
  }).join('');

  // Competition status summary
  const statusCounts = {
    not_announced: competitions.filter(c => c.status === 'not_announced').length,
    registration_open: competitions.filter(c => c.status === 'registration_open').length,
    in_progress: competitions.filter(c => c.status === 'in_progress').length,
    completed: competitions.filter(c => c.status === 'completed').length,
  };

  const upcomingComps = competitions
    .filter(c => c.status === 'not_announced')
    .sort((a, b) => a.estimatedLaunch.start - b.estimatedLaunch.start)
    .slice(0, 5);

  const monthNames = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const upcomingHtml = upcomingComps.map(comp => `
    <tr>
      <td style="padding: 8px 16px; border-bottom: 1px solid #2a2a3a; color: #e0e0ff;">
        ${comp.company} — ${comp.name}
      </td>
      <td style="padding: 8px 16px; border-bottom: 1px solid #2a2a3a; color: #a78bfa;">
        ${monthNames[comp.estimatedLaunch.start]} – ${monthNames[comp.estimatedLaunch.end]} 2026
      </td>
    </tr>
  `).join('');

  const html = `
    <!DOCTYPE html>
    <html>
    <head><meta charset="utf-8"></head>
    <body style="margin: 0; padding: 0; background-color: #0a0a0f; font-family: 'Segoe UI', Arial, sans-serif;">
      <div style="max-width: 600px; margin: 0 auto; padding: 24px;">
        
        <!-- Header -->
        <div style="background: linear-gradient(135deg, #6366f1, #a855f7); border-radius: 12px; padding: 24px; text-align: center; margin-bottom: 24px;">
          <h1 style="color: white; margin: 0; font-size: 22px;">🎯 Case Competition Tracker</h1>
          <p style="color: rgba(255,255,255,0.8); margin: 8px 0 0;">Weekly Status Report — ${new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
        </div>

        <!-- Changes Section -->
        <div style="background: #12121a; border: 1px solid #2a2a3a; border-radius: 12px; padding: 20px; margin-bottom: 20px;">
          <h2 style="color: #a78bfa; font-size: 16px; margin: 0 0 16px;">🔔 ${changes.length} Change${changes.length !== 1 ? 's' : ''} Detected</h2>
          <table style="width: 100%; border-collapse: collapse;">
            ${changesHtml}
          </table>
        </div>

        <!-- Quick Stats -->
        <div style="display: flex; gap: 12px; margin-bottom: 20px;">
          <div style="flex: 1; background: #12121a; border: 1px solid #2a2a3a; border-radius: 12px; padding: 16px; text-align: center;">
            <div style="font-size: 24px; font-weight: bold; color: #22c55e;">${statusCounts.registration_open}</div>
            <div style="color: #888; font-size: 12px;">Open Now</div>
          </div>
          <div style="flex: 1; background: #12121a; border: 1px solid #2a2a3a; border-radius: 12px; padding: 16px; text-align: center;">
            <div style="font-size: 24px; font-weight: bold; color: #f59e0b;">${statusCounts.in_progress}</div>
            <div style="color: #888; font-size: 12px;">In Progress</div>
          </div>
          <div style="flex: 1; background: #12121a; border: 1px solid #2a2a3a; border-radius: 12px; padding: 16px; text-align: center;">
            <div style="font-size: 24px; font-weight: bold; color: #6b7280;">${statusCounts.not_announced}</div>
            <div style="color: #888; font-size: 12px;">Upcoming</div>
          </div>
        </div>

        <!-- Next Up -->
        <div style="background: #12121a; border: 1px solid #2a2a3a; border-radius: 12px; padding: 20px; margin-bottom: 20px;">
          <h2 style="color: #a78bfa; font-size: 16px; margin: 0 0 16px;">⏰ Next Up</h2>
          <table style="width: 100%; border-collapse: collapse;">
            ${upcomingHtml}
          </table>
        </div>

        <!-- Footer -->
        <div style="text-align: center; padding: 16px; color: #555; font-size: 12px;">
          <p>Crawled at ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</p>
          <p>Next crawl: ${getNextCrawlDate()}</p>
        </div>
      </div>
    </body>
    </html>
  `;

  try {
    await transporter.sendMail({
      from: `"Case Competition Tracker" <${process.env.SMTP_USER}>`,
      to: recipientEmail,
      subject: `🎯 ${changes.length} Update${changes.length !== 1 ? 's' : ''} — Case Competition Tracker`,
      html,
    });
    console.log(`📧 Email sent to ${recipientEmail}`);
    return true;
  } catch (err) {
    console.error(`📧 Email failed: ${err.message}`);
    return false;
  }
}

/**
 * Send email when a specific competition status changes
 */
async function sendStatusChangeEmail(competition, change) {
  const transporter = createTransporter();
  if (!transporter) return false;

  const recipientEmail = process.env.ALERT_EMAIL || process.env.SMTP_USER;

  const statusEmoji = {
    'not_announced': '⏳',
    'registration_open': '🟢',
    'in_progress': '🔵',
    'completed': '✅',
  };

  const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; background: #0a0a0f; padding: 24px;">
      <div style="max-width: 500px; margin: 0 auto; background: #12121a; border: 1px solid #2a2a3a; border-radius: 12px; padding: 24px;">
        <h2 style="color: #a78bfa; margin: 0;">
          ${statusEmoji[change.to] || '📢'} ${competition.company} — ${competition.name}
        </h2>
        <p style="color: #e0e0ff; font-size: 16px; margin: 16px 0;">
          ${change.message}
        </p>
        ${competition.urls.unstop ? `<a href="${competition.urls.unstop}" style="display: inline-block; background: linear-gradient(135deg, #6366f1, #a855f7); color: white; padding: 10px 20px; border-radius: 8px; text-decoration: none; margin-top: 8px;">View on Unstop →</a>` : ''}
        <p style="color: #555; font-size: 12px; margin-top: 16px;">
          Detected at ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
        </p>
      </div>
    </div>
  `;

  try {
    await transporter.sendMail({
      from: `"Case Competition Tracker" <${process.env.SMTP_USER}>`,
      to: recipientEmail,
      subject: `${statusEmoji[change.to] || '📢'} ${competition.company} ${competition.name} — ${formatStatus(change.to)}`,
      html,
    });
    return true;
  } catch (err) {
    console.error(`📧 Status email failed: ${err.message}`);
    return false;
  }
}

function formatStatus(status) {
  const map = {
    'not_announced': 'Not Yet Announced',
    'registration_open': 'Registration Open!',
    'in_progress': 'In Progress',
    'completed': 'Completed',
    'unknown': 'Unknown',
  };
  return map[status] || status;
}

function getNextCrawlDate() {
  const now = new Date();
  const next = new Date(now);
  // Next Monday at 9 AM IST (3:30 AM UTC)
  next.setDate(now.getDate() + ((1 + 7 - now.getDay()) % 7 || 7));
  next.setHours(3, 30, 0, 0); // 3:30 UTC = 9:00 IST
  return next.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
}

// ===== SSE (Server-Sent Events) for real-time dashboard updates =====

function addSSEClient(res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'Access-Control-Allow-Origin': '*',
  });
  res.write(`data: ${JSON.stringify({ type: 'connected', timestamp: new Date().toISOString() })}\n\n`);
  
  sseClients.push(res);
  
  res.on('close', () => {
    sseClients = sseClients.filter(client => client !== res);
  });
}

function broadcastSSE(event) {
  const data = `data: ${JSON.stringify(event)}\n\n`;
  sseClients.forEach(client => {
    try {
      client.write(data);
    } catch (err) {
      // Client disconnected
    }
  });
}

module.exports = {
  sendEmailDigest,
  sendStatusChangeEmail,
  addSSEClient,
  broadcastSSE,
  formatStatus,
};
