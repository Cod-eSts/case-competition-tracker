/* ═══════════════════════════════════════════════════════════════
   CASE COMPETITION TRACKER — FRONTEND APPLICATION
   ═══════════════════════════════════════════════════════════════ */

(() => {
  'use strict';

  // ── STATE ────────────────────────────────────────────────────
  let allCompetitions = [];
  let currentFilter = 'all';
  let alertsData = [];
  let sseSource = null;
  let refreshInterval = null;

  // ── CONSTANTS ────────────────────────────────────────────────
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTH_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  const STATUS_LABELS = {
    not_announced: 'Not Announced',
    registration_open: 'Registration Open',
    in_progress: 'In Progress',
    completed: 'Completed',
    unknown: 'Unknown',
  };

  const COMPANY_COLORS = {};
  const COLOR_PALETTE = [
    '#6366f1', '#8b5cf6', '#a855f7', '#ec4899', '#f43f5e',
    '#ef4444', '#f97316', '#f59e0b', '#eab308', '#84cc16',
    '#22c55e', '#14b8a6', '#06b6d4', '#0ea5e9', '#3b82f6',
    '#6366f1', '#a78bfa', '#c084fc', '#e879f9', '#f472b6',
  ];

  const REFRESH_MS = 5 * 60 * 1000; // 5 minutes

  // ── HELPERS ──────────────────────────────────────────────────
  function getCompanyColor(company) {
    if (!COMPANY_COLORS[company]) {
      let hash = 0;
      for (let i = 0; i < company.length; i++) {
        hash = company.charCodeAt(i) + ((hash << 5) - hash);
      }
      COMPANY_COLORS[company] = COLOR_PALETTE[Math.abs(hash) % COLOR_PALETTE.length];
    }
    return COMPANY_COLORS[company];
  }

  function formatDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    const now = new Date();
    const diffMs = now - d;
    const diffMin = Math.floor(diffMs / 60000);
    const diffHr = Math.floor(diffMs / 3600000);

    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHr < 24) return `${diffHr}h ago`;
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  function formatLaunchWindow(est) {
    if (!est || est.start == null) return '—';
    const startMonth = MONTHS[est.start - 1] || '?';
    const endMonth = est.end ? MONTHS[est.end - 1] : null;
    if (endMonth && est.end !== est.start) {
      return `${startMonth} – ${endMonth} 2026`;
    }
    return `${startMonth} 2026`;
  }

  function getCountdownText(comp) {
    if (comp.status === 'registration_open') return { text: 'Registration Open!', className: 'live' };
    if (comp.status === 'in_progress') return { text: 'Competition In Progress', className: 'live' };
    if (comp.status === 'completed') return { text: 'Completed', className: '' };

    if (!comp.estimatedLaunch || comp.estimatedLaunch.start == null) {
      return { text: 'Launch TBD', className: '' };
    }

    const now = new Date();
    const launchDate = new Date(2026, comp.estimatedLaunch.start - 1, 1);
    const diffMs = launchDate - now;

    if (diffMs <= 0) return { text: 'Expected to launch soon', className: '' };

    const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    if (diffDays <= 7) return { text: `Launches in ~${diffDays} day${diffDays !== 1 ? 's' : ''}`, className: '' };
    if (diffDays <= 30) return { text: `Launches in ~${diffDays} days`, className: '' };
    const diffWeeks = Math.floor(diffDays / 7);
    if (diffDays <= 90) return { text: `Launches in ~${diffWeeks} week${diffWeeks !== 1 ? 's' : ''}`, className: '' };
    const diffMonths = Math.floor(diffDays / 30);
    return { text: `Launches in ~${diffMonths} month${diffMonths !== 1 ? 's' : ''}`, className: '' };
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str || '';
    return div.innerHTML;
  }

  // ── RENDER SKELETON ──────────────────────────────────────────
  function renderSkeletons(count = 6) {
    const grid = document.getElementById('competition-grid');
    grid.innerHTML = Array.from({ length: count }, () => `
      <div class="skeleton">
        <div class="skeleton__line skeleton__line--avatar"></div>
        <div class="skeleton__line skeleton__line--medium"></div>
        <div class="skeleton__line skeleton__line--short"></div>
        <div class="skeleton__line skeleton__line--full" style="margin-top:20px"></div>
        <div class="skeleton__line skeleton__line--medium"></div>
        <div class="skeleton__line skeleton__line--short"></div>
      </div>
    `).join('');
  }

  // ── RENDER COMPETITIONS ──────────────────────────────────────
  function renderCompetitions(data) {
    const grid = document.getElementById('competition-grid');
    const empty = document.getElementById('grid-empty');

    if (!data || data.length === 0) {
      grid.innerHTML = '';
      empty.style.display = 'block';
      return;
    }

    empty.style.display = 'none';

    grid.innerHTML = data.map((comp, idx) => {
      const color = getCompanyColor(comp.company || 'Unknown');
      const initial = (comp.company || '?')[0].toUpperCase();
      const countdown = getCountdownText(comp);
      const statusClass = comp.status || 'unknown';

      const unstopUrl = comp.urls?.unstop || '#';
      const companyUrl = comp.urls?.company || '#';

      return `
        <div class="comp-card" style="animation-delay:${idx * 0.05}s">
          <div class="comp-card__header">
            <div class="comp-card__avatar" style="background:${color}">${initial}</div>
            <div class="comp-card__info">
              <div class="comp-card__name" title="${escapeHtml(comp.name)}">${escapeHtml(comp.name)}</div>
              <div class="comp-card__company">${escapeHtml(comp.company || '—')}
                <span class="comp-card__platform">${escapeHtml(comp.platform || '')}</span>
              </div>
            </div>
            <div class="status-badge status-badge--${statusClass}">
              <span class="status-badge__dot"></span>
              ${STATUS_LABELS[comp.status] || 'Unknown'}
            </div>
          </div>

          <div class="comp-card__body">
            <div class="comp-card__row">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/>
                <line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
              </svg>
              <span>${formatLaunchWindow(comp.estimatedLaunch)}</span>
            </div>
            <div class="comp-card__row comp-card__row--countdown ${countdown.className}">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
              </svg>
              <span>${countdown.text}</span>
            </div>
          </div>

          <div class="comp-card__notes">
            <textarea
              class="comp-card__notes-input"
              placeholder="Add notes…"
              data-id="${comp.id}"
              oninput="saveNotes(this)"
              rows="1"
            >${escapeHtml(comp.notes || '')}</textarea>
          </div>

          <div class="comp-card__footer">
            <div class="comp-card__links">
              ${unstopUrl && unstopUrl !== '#' ? `
                <a href="${unstopUrl}" target="_blank" rel="noopener" class="comp-card__link">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
                    <polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>
                  </svg>
                  Unstop
                </a>
              ` : ''}
              ${companyUrl && companyUrl !== '#' ? `
                <a href="${companyUrl}" target="_blank" rel="noopener" class="comp-card__link">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/>
                    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
                  </svg>
                  Website
                </a>
              ` : ''}
            </div>
            <div class="comp-card__last-checked">
              Checked ${formatDate(comp.lastChecked)}
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  // ── RENDER TIMELINE ──────────────────────────────────────────
  function renderTimeline(data) {
    const timeline = document.getElementById('timeline');
    if (!timeline) return;

    const now = new Date();
    const currentMonth = now.getFullYear() === 2026 ? now.getMonth() : -1; // 0-indexed

    // Group competitions by their estimated launch start month
    const monthBuckets = Array.from({ length: 12 }, () => []);
    (data || []).forEach(comp => {
      if (comp.estimatedLaunch && comp.estimatedLaunch.start) {
        const mi = comp.estimatedLaunch.start - 1; // 0-indexed
        if (mi >= 0 && mi < 12) {
          monthBuckets[mi].push(comp);
        }
        // Also populate end month range
        if (comp.estimatedLaunch.end && comp.estimatedLaunch.end !== comp.estimatedLaunch.start) {
          for (let m = comp.estimatedLaunch.start; m < comp.estimatedLaunch.end; m++) {
            if (m >= 0 && m < 12 && m !== mi) {
              monthBuckets[m].push(comp);
            }
          }
        }
      }
    });

    const monthWidth = 110;

    timeline.innerHTML = MONTHS.map((month, mi) => {
      const isCurrent = mi === currentMonth;
      const comps = monthBuckets[mi];

      const dots = comps.map(c => {
        const statusClass = c.status || 'unknown';
        return `
          <div class="timeline__dot" title="${escapeHtml(c.name)} — ${escapeHtml(c.company)}">
            <span class="timeline__dot-circle timeline__dot-circle--${statusClass}"></span>
            <span>
              <div class="timeline__dot-label">${escapeHtml(c.name)}</div>
              <div class="timeline__dot-company">${escapeHtml(c.company || '')}</div>
            </span>
          </div>
        `;
      }).join('');

      // "Now" marker
      let nowMarker = '';
      if (isCurrent) {
        const dayOfMonth = now.getDate();
        const daysInMonth = new Date(2026, mi + 1, 0).getDate();
        const offsetPx = Math.round((dayOfMonth / daysInMonth) * monthWidth);
        nowMarker = `
          <div class="timeline__now-line" style="left:${offsetPx}px">
            <div class="timeline__now-label">Today</div>
          </div>
        `;
      }

      return `
        <div class="timeline__month">
          <div class="timeline__month-label ${isCurrent ? 'timeline__month-label--current' : ''}">${month}</div>
          <div class="timeline__track">
            ${nowMarker}
            ${dots || '<div style="height:20px"></div>'}
          </div>
        </div>
      `;
    }).join('');

    // Scroll to current month
    if (currentMonth >= 0) {
      const scrollEl = document.getElementById('timeline-scroll');
      if (scrollEl) {
        setTimeout(() => {
          scrollEl.scrollLeft = Math.max(0, currentMonth * monthWidth - scrollEl.clientWidth / 2 + monthWidth / 2);
        }, 300);
      }
    }
  }

  // ── UPDATE STATS ─────────────────────────────────────────────
  function updateStats(data) {
    const total = data.length;
    const upcoming = data.filter(c => c.status === 'not_announced').length;
    const live = data.filter(c => c.status === 'registration_open' || c.status === 'in_progress').length;
    const completed = data.filter(c => c.status === 'completed').length;

    animateNumber('stat-total', total);
    animateNumber('stat-upcoming', upcoming);
    animateNumber('stat-live', live);
    animateNumber('stat-completed', completed);
  }

  function animateNumber(elId, target) {
    const el = document.getElementById(elId);
    if (!el) return;
    const current = parseInt(el.textContent) || 0;
    if (current === target) { el.textContent = target; return; }

    const duration = 600;
    const startTime = performance.now();

    function tick(now) {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
      el.textContent = Math.round(current + (target - current) * eased);
      if (progress < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  // ── POPULATE CATEGORIES ──────────────────────────────────────
  function populateCategories(data) {
    const select = document.getElementById('category-select');
    if (!select) return;

    const categories = [...new Set(data.map(c => c.category).filter(Boolean))].sort();
    const currentVal = select.value;

    // Keep "All Categories" option
    select.innerHTML = '<option value="all">All Categories</option>';
    categories.forEach(cat => {
      const opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = cat;
      select.appendChild(opt);
    });

    select.value = currentVal || 'all';
  }

  // ── FILTER ───────────────────────────────────────────────────
  function filterCompetitions() {
    const searchTerm = (document.getElementById('search-input')?.value || '').toLowerCase().trim();
    const category = document.getElementById('category-select')?.value || 'all';

    let filtered = allCompetitions;

    // Status filter
    if (currentFilter !== 'all') {
      filtered = filtered.filter(c => c.status === currentFilter);
    }

    // Category filter
    if (category !== 'all') {
      filtered = filtered.filter(c => c.category === category);
    }

    // Search
    if (searchTerm) {
      filtered = filtered.filter(c =>
        (c.name || '').toLowerCase().includes(searchTerm) ||
        (c.company || '').toLowerCase().includes(searchTerm) ||
        (c.category || '').toLowerCase().includes(searchTerm) ||
        (c.platform || '').toLowerCase().includes(searchTerm) ||
        (c.id || '').toLowerCase().includes(searchTerm)
      );
    }

    renderCompetitions(filtered);
  }

  // ── STATUS FILTER PILLS ──────────────────────────────────────
  window.setStatusFilter = function(btn) {
    document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('filter-pill--active'));
    btn.classList.add('filter-pill--active');
    currentFilter = btn.dataset.status;
    filterCompetitions();
  };

  // ── FETCH DATA ───────────────────────────────────────────────
  async function fetchCompetitions() {
    try {
      const res = await fetch('/api/competitions');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { competitions, meta } = await res.json();
      allCompetitions = competitions || [];

      updateStats(allCompetitions);
      populateCategories(allCompetitions);
      filterCompetitions();
      renderTimeline(allCompetitions);

      // Update footer with meta info
      if (meta?.lastCrawl) {
        const lastCrawlEl = document.getElementById('footer-last-crawl');
        if (lastCrawlEl) lastCrawlEl.textContent = `Last crawl: ${formatDate(meta.lastCrawl)}`;
      }
    } catch (err) {
      console.error('Failed to fetch competitions:', err);
      const grid = document.getElementById('competition-grid');
      const empty = document.getElementById('grid-empty');
      if (grid) {
        grid.innerHTML = `
          <div style="grid-column: 1 / -1; text-align: center; padding: 60px 20px;">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="width:48px;height:48px;margin-bottom:12px;opacity:.4;color:#ef4444">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
              <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
            </svg>
            <p style="color:#9ca3af;margin-bottom:16px">Failed to load competitions. Is the server running?</p>
            <button onclick="fetchCompetitions()" class="btn btn--crawl" style="margin:0 auto">
              <span class="btn__label">Retry</span>
            </button>
          </div>
        `;
      }
      if (empty) empty.style.display = 'none';
      showToast('Failed to load competitions. Retrying in 10s…', 'error');
      setTimeout(fetchCompetitions, 10000);
    }
  }

  // ── SSE (Server-Sent Events) ─────────────────────────────────
  function setupSSE() {
    if (sseSource) {
      sseSource.close();
    }

    const sseDot = document.querySelector('.footer__sse-dot');
    const sseLabel = document.getElementById('footer-sse');

    try {
      sseSource = new EventSource('/api/events/stream');

      sseSource.onopen = () => {
        sseDot?.classList.add('footer__sse-dot--connected');
        sseDot?.classList.remove('footer__sse-dot--error');
        if (sseLabel) sseLabel.innerHTML = '<span class="footer__sse-dot footer__sse-dot--connected"></span> Live connected';
      };

      sseSource.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          handleSSEEvent(data);
        } catch {
          // Non-JSON message, maybe a heartbeat
        }
      };

      sseSource.onerror = () => {
        sseDot?.classList.remove('footer__sse-dot--connected');
        sseDot?.classList.add('footer__sse-dot--error');
        if (sseLabel) sseLabel.innerHTML = '<span class="footer__sse-dot footer__sse-dot--error"></span> Reconnecting…';
        // EventSource auto-reconnects
      };
    } catch (err) {
      console.warn('SSE not available:', err);
    }
  }

  function handleSSEEvent(data) {
    if (data.type === 'status_change') {
      showToast(`${data.competition || 'Competition'}: ${STATUS_LABELS[data.newStatus] || data.newStatus}`, 'info');
      fetchCompetitions();
    } else if (data.type === 'crawl_complete') {
      showToast('Crawl completed! Data refreshed.', 'success');
      fetchCompetitions();
    } else if (data.type === 'alert') {
      showToast(data.message || 'New alert received', data.level || 'info');
    }
  }

  // ── TRIGGER CRAWL ────────────────────────────────────────────
  window.triggerCrawl = async function() {
    const btn = document.getElementById('btn-crawl');
    if (btn.classList.contains('loading')) return;

    btn.classList.add('loading');
    showToast('Starting crawl…', 'info');

    try {
      const res = await fetch('/api/crawl', { method: 'POST' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      showToast(data.message || 'Crawl triggered successfully!', 'success');
      // Refresh data after a delay for crawl to complete
      setTimeout(fetchCompetitions, 3000);
    } catch (err) {
      console.error('Crawl failed:', err);
      showToast('Crawl failed. Please try again.', 'error');
    } finally {
      btn.classList.remove('loading');
    }
  };

  // ── UPDATE STATUS ────────────────────────────────────────────
  window.updateStatus = async function(id, status) {
    try {
      const res = await fetch(`/api/competitions/${id}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      showToast('Status updated!', 'success');
      fetchCompetitions();
    } catch (err) {
      console.error('Status update failed:', err);
      showToast('Failed to update status.', 'error');
    }
  };

  // ── SAVE NOTES ───────────────────────────────────────────────
  // Debounce timer for notes saving
  let notesTimers = {};

  window.saveNotes = function(textarea) {
    const id = textarea.dataset.id;
    const notes = textarea.value;

    // Optimistic local update
    const comp = allCompetitions.find(c => c.id === id);
    if (comp) comp.notes = notes;

    // Debounce: wait 800ms after user stops typing before saving
    if (notesTimers[id]) clearTimeout(notesTimers[id]);
    notesTimers[id] = setTimeout(async () => {
      try {
        const res = await fetch(`/api/competitions/${id}/notes`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ notes }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
      } catch (err) {
        console.error('Failed to save notes:', err);
        showToast('Failed to save notes.', 'error');
      }
    }, 800);
  };

  // ── TOAST NOTIFICATIONS ─────────────────────────────────────
  window.showToast = function(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const icons = { info: 'ℹ️', success: '✅', warning: '⚠️', error: '❌' };

    const toast = document.createElement('div');
    toast.className = `toast toast--${type}`;
    toast.innerHTML = `
      <span class="toast__icon">${icons[type] || icons.info}</span>
      <span class="toast__message">${escapeHtml(message)}</span>
      <button class="toast__close" onclick="dismissToast(this.parentElement)">✕</button>
    `;

    container.appendChild(toast);

    // Auto-dismiss after 5 seconds
    setTimeout(() => dismissToast(toast), 5000);
  };

  window.dismissToast = function(toast) {
    if (!toast || toast.classList.contains('toast--removing')) return;
    toast.classList.add('toast--removing');
    setTimeout(() => toast.remove(), 300);
  };

  // ── ALERTS ───────────────────────────────────────────────────
  window.toggleAlerts = async function() {
    const dropdown = document.getElementById('alert-dropdown');
    const isOpen = dropdown.classList.contains('open');

    if (isOpen) {
      dropdown.classList.remove('open');
      return;
    }

    // Fetch alerts
    try {
      const res = await fetch('/api/alerts');
      if (res.ok) {
      const data = await res.json();
        alertsData = data.alerts || [];
      }
    } catch {
      alertsData = [];
    }

    renderAlerts(alertsData);
    dropdown.classList.add('open');

    // Update badge
    const badge = document.getElementById('alert-badge');
    if (badge) {
      badge.textContent = '0';
      badge.dataset.count = '0';
    }
  };

  function renderAlerts(alerts) {
    const list = document.getElementById('alert-list');
    if (!list) return;

    if (!alerts || alerts.length === 0) {
      list.innerHTML = '<div class="alert-dropdown__empty">No new notifications</div>';
      return;
    }

    list.innerHTML = alerts.map(a => `
      <div class="alert-item">
        <div class="alert-item__icon">${a.type === 'status_change' ? '🔄' : a.type === 'new_competition' ? '🆕' : '🔔'}</div>
        <div class="alert-item__body">
          <div class="alert-item__text">${escapeHtml(a.message || 'Notification')}</div>
          <div class="alert-item__time">${formatDate(a.timestamp || a.created)}</div>
        </div>
      </div>
    `).join('');
  }

  window.clearAlerts = function() {
    alertsData = [];
    renderAlerts([]);
    const badge = document.getElementById('alert-badge');
    if (badge) {
      badge.textContent = '0';
      badge.dataset.count = '0';
    }
  };

  // Close dropdown when clicking outside
  document.addEventListener('click', (e) => {
    const bell = document.getElementById('alert-bell');
    const dropdown = document.getElementById('alert-dropdown');
    if (bell && dropdown && !bell.contains(e.target)) {
      dropdown.classList.remove('open');
    }
  });

  // ── FOOTER CRAWL TIMES ──────────────────────────────────────
  function updateFooterTimes() {
    const lastCrawl = document.getElementById('footer-last-crawl');
    const nextCrawl = document.getElementById('footer-next-crawl');

    // Try to determine from competition data
    if (allCompetitions.length > 0) {
      const lastCheckedDates = allCompetitions
        .map(c => c.lastChecked)
        .filter(Boolean)
        .map(d => new Date(d))
        .sort((a, b) => b - a);

      if (lastCheckedDates.length > 0) {
        const last = lastCheckedDates[0];
        lastCrawl.textContent = `Last crawl: ${formatDate(last.toISOString())}`;

        // Next crawl = last + 6 hours (assumed schedule)
        const next = new Date(last.getTime() + 6 * 60 * 60 * 1000);
        const diff = next - new Date();
        if (diff > 0) {
          const mins = Math.floor(diff / 60000);
          const hrs = Math.floor(mins / 60);
          nextCrawl.textContent = `Next crawl: in ${hrs}h ${mins % 60}m`;
        } else {
          nextCrawl.textContent = 'Next crawl: soon';
        }
      }
    }
  }

  // ── INTERSECTION OBSERVER FOR SCROLL ANIMATIONS ──────────────
  function setupScrollAnimations() {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            entry.target.classList.add('animate-in');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -40px 0px' }
    );

    // Observe sections
    document.querySelectorAll('.timeline-section, .section-header').forEach(el => {
      observer.observe(el);
    });
  }

  // ── INITIALIZATION ───────────────────────────────────────────
  function init() {
    renderSkeletons(6);
    fetchCompetitions();
    fetchAlertCount();
    setupSSE();
    setupScrollAnimations();

    // Auto-refresh every 5 minutes
    refreshInterval = setInterval(() => {
      fetchCompetitions();
      updateFooterTimes();
    }, REFRESH_MS);

    // Update footer times periodically
    setInterval(updateFooterTimes, 60000);
  }

  // Fetch alert count on page load
  async function fetchAlertCount() {
    try {
      const res = await fetch('/api/alerts');
      if (!res.ok) return;
      const data = await res.json();
      const unread = (data.alerts || []).filter(a => !a.read).length;
      const badge = document.getElementById('alert-badge');
      if (badge) {
        badge.textContent = String(unread);
        badge.dataset.count = String(unread);
      }
    } catch {
      // Silently fail — non-critical
    }
  }

  // ── BOOT ─────────────────────────────────────────────────────
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // Expose for external usage if needed
  window.filterCompetitions = filterCompetitions;
  window.fetchCompetitions = fetchCompetitions;

})();
