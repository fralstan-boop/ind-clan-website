/* ═══════════════════════════════════════════════════════════
   IND CLAN – SCRIPT.JS  (v3 – Liquid Glass UI)
   Navbar · Parallax ambient lights · Scroll reveal ·
   Counters · Live stats fetch · Chart.js · Delta ·
   120s refresh · Glass micro-tilt · Discord redirect
═══════════════════════════════════════════════════════════ */

(function () {
    'use strict';

    /* ─── NAVBAR ───────────────────────────────────────────── */
    const navbar = document.getElementById('navbar');
    const hamburger = document.getElementById('hamburger');
    const navLinks = document.getElementById('navLinks');

    window.addEventListener('scroll', () => {
        navbar.classList.toggle('scrolled', window.scrollY > 50);
        applyParallax();
    }, { passive: true });

    hamburger.addEventListener('click', () => {
        const open = hamburger.classList.toggle('active');
        navLinks.classList.toggle('open', open);
        hamburger.setAttribute('aria-expanded', open);
    });

    navLinks.querySelectorAll('a').forEach(a => {
        a.addEventListener('click', () => {
            hamburger.classList.remove('active');
            navLinks.classList.remove('open');
            hamburger.setAttribute('aria-expanded', 'false');
        });
    });

    /* ─── ACTIVE NAV LINK ──────────────────────────────────── */
    const sections = document.querySelectorAll('section[id]');
    const navAs = document.querySelectorAll('.nav-links a[href^="#"]');

    function setActiveLink() {
        let current = '';
        sections.forEach(s => { if (window.scrollY >= s.offsetTop - 140) current = s.id; });
        navAs.forEach(a => a.classList.toggle('active', a.getAttribute('href') === `#${current}`));
    }
    window.addEventListener('scroll', setActiveLink, { passive: true });

    /* ─── PARALLAX — ambient lights shift softly ───────────── */
    const lightSaffron = document.querySelector('.light-saffron');
    const lightGreen = document.querySelector('.light-green');
    const lightPurple = document.querySelector('.light-purple');

    function applyParallax() {
        const y = window.scrollY;
        if (lightSaffron) lightSaffron.style.transform = `translateY(${y * 0.08}px)`;
        if (lightGreen) lightGreen.style.transform = `translateY(${-y * 0.06}px)`;
        if (lightPurple) lightPurple.style.transform = `translateX(-50%) translateY(${y * 0.04}px)`;
    }

    /* ─── HERO REVEAL (non-title parts used reveal-up + JS) ── */
    window.addEventListener('load', () => {
        document.querySelectorAll('#hero .reveal-up').forEach(el => {
            const delay = parseFloat(el.style.getPropertyValue('--delay') || '0') * 1000;
            setTimeout(() => el.classList.add('visible'), delay);
        });
    });

    /* ─── SCROLL REVEAL ────────────────────────────────────── */
    const revealEls = document.querySelectorAll(
        '.reveal-up:not(#hero .reveal-up), .reveal-left, .reveal-right'
    );
    const revealObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
                revealObserver.unobserve(entry.target);
            }
        });
    }, { threshold: 0.12, rootMargin: '0px 0px -60px 0px' });
    revealEls.forEach(el => revealObserver.observe(el));

    /* ─── ANIMATED NUMBER COUNTERS ─────────────────────────── */
    const statNumbers = document.querySelectorAll('.stat-number[data-target]');

    function easeOutExpo(t) { return t === 1 ? 1 : 1 - Math.pow(2, -10 * t); }

    function animateCounter(el) {
        const target = parseInt(el.dataset.target, 10);
        const suffix = el.dataset.suffix || '';
        const duration = 1800;
        const start = performance.now();
        (function tick(now) {
            const progress = Math.min((now - start) / duration, 1);
            el.textContent = Math.floor(easeOutExpo(progress) * target).toLocaleString() + suffix;
            if (progress < 1) requestAnimationFrame(tick);
        })(start);
    }

    const counterObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                animateCounter(entry.target);
                counterObserver.unobserve(entry.target);
            }
        });
    }, { threshold: 0.5 });
    statNumbers.forEach(el => counterObserver.observe(el));

    /* ─── GLASS CARD MICRO-TILT ────────────────────────────── */
    document.querySelectorAll('.glass-card').forEach(card => {
        card.addEventListener('mousemove', e => {
            const r = card.getBoundingClientRect();
            const dx = ((e.clientX - r.left) / r.width - 0.5) * 5;
            const dy = ((e.clientY - r.top) / r.height - 0.5) * 5;
            card.style.transform = `translateY(-4px) rotateX(${-dy}deg) rotateY(${dx}deg)`;
        });
        card.addEventListener('mouseleave', () => { card.style.transform = ''; });
    });

    /* ─── DISCORD — let the <a> tag work natively ─────────── */
    /* No JS override needed — the href + target="_blank" on the
       <a> tags handles navigation correctly. Popup blockers block
       window.open inside setTimeout, so we just let the browser
       handle it normally. */

    /* ═══════════════════════════════════════════════════════════
       LIVE TACTICAL INTEL – CHART.JS + API FETCH
    ═══════════════════════════════════════════════════════════ */

    const elLoading = document.getElementById('intelLoading');
    const elError = document.getElementById('intelError');
    const elData = document.getElementById('intelData');
    const elRating = document.getElementById('intelRating');
    const elTimestamp = document.getElementById('intelTimestamp');
    const elDelta = document.getElementById('deltaIndicator');
    const elPulse = document.getElementById('updatePulse');
    const elBadge = document.getElementById('sourceBadge');
    const retryBtn = document.getElementById('retryBtn');
    const elStatPeak = document.getElementById('statPeak');
    const elStatLow = document.getElementById('statLow');
    const elStatGrowth = document.getElementById('statGrowth');
    const timeframeSelect = document.getElementById('timeframeSelect');

    // Stat section cards (The Numbers)
    const elStatCurrentRating = document.getElementById('statCurrentRating');
    const elStatPeakRating = document.getElementById('statPeakRating');
    const elStatTotalGrowth = document.getElementById('statTotalGrowth');
    const elStatMomentum = document.getElementById('statMomentum');

    let ratingChart = null;
    let refreshTimer = null;
    let prevRatingValue = null; // for animated counter

    /* Safe number display — never show NaN */
    function safeFmt(value, prefix) {
        if (!Number.isFinite(value)) return '--';
        const sign = prefix && value >= 0 ? '+' : '';
        return `${sign}${value.toLocaleString()}`;
    }

    function showState(which) {
        [elLoading, elError, elData].forEach(el => el.classList.toggle('hidden', el !== which));
    }

    function fmtTime(ts) {
        const d = ts ? new Date(ts) : new Date();
        return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    }

    function parsePoints(payload) {
        if (!payload) return null;

        // Live API: payload.values is a flat array of rating numbers
        if (payload.values && Array.isArray(payload.values)) {
            const vals = payload.values;
            const now = Date.now();
            const DAY = 86400000;
            return vals.map((r, i) => ({
                t: now - (vals.length - 1 - i) * DAY,
                r: typeof r === 'number' ? r : parseFloat(r),
            })).filter(d => !isNaN(d.r));
        }

        // Mock data: array of {time, rating} objects
        if (Array.isArray(payload)) {
            return payload
                .map(d => ({ t: d.time ?? d.timestamp ?? d.t, r: d.rating ?? d.score ?? d.value ?? d.r }))
                .filter(d => d.t != null && d.r != null)
                .sort((a, b) => a.t - b.t);
        }
        if (payload.data) return parsePoints(payload.data);
        if (Array.isArray(payload.ratings) && Array.isArray(payload.times)) {
            return payload.times.map((t, i) => ({ t, r: payload.ratings[i] })).filter(d => d.r != null);
        }
        return null;
    }

    function fmtLabel(t) {
        const d = new Date(typeof t === 'number' && t < 1e12 ? t * 1000 : t);
        return d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
    }

    /* Animated counter */
    function animateCounter(el, from, to, duration = 600) {
        if (!el) return;
        const start = performance.now();
        const diff = to - from;
        function tick(now) {
            const elapsed = now - start;
            const progress = Math.min(elapsed / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
            el.textContent = Math.round(from + diff * eased).toLocaleString();
            if (progress < 1) requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
    }

    /* Stat cards — both sections */
    function renderStats(data) {
        if (!data || data.length === 0) {
            // Clear all to safe default
            [elStatPeak, elStatLow, elStatGrowth, elStatCurrentRating, elStatPeakRating, elStatTotalGrowth, elStatMomentum]
                .forEach(el => { if (el) el.textContent = '--'; });
            return;
        }

        const last = data[data.length - 1];
        const first = data[0];
        const peak = Math.max(...data);
        const low = Math.min(...data);
        const growth = last - first;
        const momentumIdx = Math.max(0, data.length - 6);
        const momentum = last - data[momentumIdx];

        // Intel section mini-cards
        if (elStatPeak) elStatPeak.textContent = safeFmt(peak);
        if (elStatLow) elStatLow.textContent = safeFmt(low);
        if (elStatGrowth) {
            elStatGrowth.textContent = safeFmt(growth, true);
            elStatGrowth.classList.toggle('negative-growth', growth < 0);
        }

        // Stat section big cards
        if (elStatCurrentRating) elStatCurrentRating.textContent = safeFmt(last);
        if (elStatPeakRating) elStatPeakRating.textContent = safeFmt(peak);
        if (elStatTotalGrowth) {
            elStatTotalGrowth.textContent = safeFmt(growth, true);
            elStatTotalGrowth.style.color = Number.isFinite(growth) && growth < 0 ? '#ef5350' : '';
        }
        if (elStatMomentum) {
            const arrow = Number.isFinite(momentum) ? (momentum >= 0 ? '▲ ' : '▼ ') : '';
            elStatMomentum.textContent = `${arrow}${safeFmt(momentum, true)}`;
            elStatMomentum.style.color = Number.isFinite(momentum) && momentum < 0 ? '#ef5350' : '';
        }
    }

    /* Find biggest spike index for annotation */
    function findSpikeIndex(data) {
        if (data.length < 2) return -1;
        let maxDelta = 0;
        let idx = -1;
        for (let i = 1; i < data.length; i++) {
            const d = Math.abs(data[i] - data[i - 1]);
            if (d > maxDelta) { maxDelta = d; idx = i; }
        }
        return idx;
    }

    function buildChart(labels, data) {
        const canvasEl = document.getElementById('ratingChart');
        if (!canvasEl) return;

        // Find spike for annotation
        const spikeIdx = findSpikeIndex(data);
        const spikeAnnotation = spikeIdx > 0 ? {
            type: 'point',
            xValue: labels[spikeIdx],
            yValue: data[spikeIdx],
            backgroundColor: 'rgba(255,183,77,0.35)',
            borderColor: 'rgba(255,183,77,0.6)',
            borderWidth: 2,
            radius: 6,
            label: {
                display: true,
                content: `Δ ${(data[spikeIdx] - data[spikeIdx - 1] >= 0 ? '+' : '')}${(data[spikeIdx] - data[spikeIdx - 1]).toLocaleString()}`,
                position: 'start',
                backgroundColor: 'rgba(31,36,48,0.9)',
                color: '#ffb74d',
                font: { family: 'Inter', size: 10, weight: 600 },
                padding: { top: 3, bottom: 3, left: 6, right: 6 },
                borderRadius: 4,
                yAdjust: -18,
            },
        } : null;

        if (ratingChart) {
            ratingChart.data.labels = labels;
            ratingChart.data.datasets[0].data = data;
            // Update annotation
            ratingChart.options.plugins.annotation = spikeAnnotation
                ? { annotations: { spike: spikeAnnotation } }
                : { annotations: {} };
            ratingChart.update('active');
            return;
        }

        ratingChart = new Chart(canvasEl, {
            type: 'line',
            data: {
                labels,
                datasets: [{
                    label: 'Rating',
                    data,
                    borderColor: '#26a69a',
                    backgroundColor: 'rgba(38,166,154,0.05)',
                    fill: true,
                    tension: 0.42,
                    pointRadius: 3,
                    pointHoverRadius: 5,
                    pointBackgroundColor: '#26a69a',
                    pointBorderColor: 'transparent',
                    borderWidth: 2,
                }],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: { duration: 900, easing: 'easeOutQuart' },
                interaction: { mode: 'index', intersect: false },
                scales: {
                    x: {
                        grid: { color: 'rgba(92,107,192,0.03)', drawBorder: false },
                        ticks: { color: '#5c6480', font: { family: 'Inter', size: 11 }, maxTicksLimit: 8 },
                    },
                    y: {
                        grid: { color: 'rgba(92,107,192,0.03)', drawBorder: false },
                        ticks: {
                            color: '#5c6480',
                            font: { family: 'Inter', size: 11 },
                            callback: v => v.toLocaleString(),
                        },
                    },
                },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: 'rgba(31,36,48,0.95)',
                        borderColor: 'rgba(92,107,192,0.15)',
                        borderWidth: 1,
                        titleColor: '#80cbc4',
                        bodyColor: '#9fa8c2',
                        padding: 10,
                        cornerRadius: 8,
                        callbacks: {
                            title: items => items[0].label,
                            label: item => `  Rating: ${item.parsed.y.toLocaleString()}`,
                        },
                    },
                    annotation: spikeAnnotation
                        ? { annotations: { spike: spikeAnnotation } }
                        : { annotations: {} },
                },
            },
        });
    }

    function renderDelta(points) {
        if (!elDelta || points.length < 2) { if (elDelta) elDelta.textContent = ''; return; }
        const prev = points[points.length - 2].r;
        const current = points[points.length - 1].r;
        const diff = current - prev;

        const clone = elDelta.cloneNode(false);
        elDelta.parentNode.replaceChild(clone, elDelta);

        if (diff > 0) {
            clone.className = 'delta-indicator delta-positive';
            clone.textContent = `▲ +${Math.abs(diff).toLocaleString()}`;
        } else if (diff < 0) {
            clone.className = 'delta-indicator delta-negative';
            clone.textContent = `▼ −${Math.abs(diff).toLocaleString()}`;
        } else {
            clone.className = 'delta-indicator delta-neutral';
            clone.textContent = '— No change';
        }
        Object.assign(elDelta, clone);
    }

    function showPulse() {
        if (!elPulse) return;
        elPulse.classList.remove('show');
        void elPulse.offsetWidth;
        elPulse.classList.add('show');
        const onEnd = () => { elPulse.classList.remove('show'); elPulse.removeEventListener('animationend', onEnd); };
        elPulse.addEventListener('animationend', onEnd);
    }

    async function fetchStats(isRefresh = false) {
        if (!isRefresh) showState(elLoading);
        try {
            const tf = timeframeSelect ? timeframeSelect.value : 'D1';
            const res = await fetch(`/api/clan-stats?timeframe=${tf}`, { cache: 'no-store' });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const json = await res.json();
            if (!json.success || !json.payload) throw new Error(json.error || 'Invalid clan stats format');

            const points = parsePoints(json.payload);
            if (!points || points.length === 0) throw new Error('No time-series data');

            const labels = points.map(p => fmtLabel(p.t));
            const data = points.map(p => p.r);
            const latest = data[data.length - 1];

            console.log('[IND Stats] values:', data.length, 'entries | latest:', latest, '| peak:', Math.max(...data));

            showState(elData);

            // Animated counter
            if (elRating) {
                const from = prevRatingValue ?? latest;
                animateCounter(elRating, from, latest);
                prevRatingValue = latest;
            }

            if (elTimestamp) elTimestamp.textContent = `Last updated: ${fmtTime(json.cachedAt || null)}`;

            // Source badge
            if (elBadge) {
                const isLive = json.source === 'live';
                elBadge.className = `source-badge ${isLive ? 'badge-live' : 'badge-mock'}`;
                elBadge.textContent = isLive ? '● LIVE DATA' : '◌ DEMO MODE';
            }

            renderDelta(points);
            renderStats(data);
            buildChart(labels, data);
            if (isRefresh) showPulse();
        } catch (err) {
            console.warn('[IND Intel]', err.message);
            if (!isRefresh) showState(elError);
        }
    }

    if (retryBtn) retryBtn.addEventListener('click', () => fetchStats(false));

    // Timeframe selector
    if (timeframeSelect) {
        timeframeSelect.addEventListener('change', () => {
            prevRatingValue = null; // reset animated counter on timeframe change
            fetchStats(false);
        });
    }

    function startBackgroundRefresh() {
        if (refreshTimer) clearInterval(refreshTimer);
        refreshTimer = setInterval(() => fetchStats(true), 120 * 1000);
    }

    const statsSection = document.getElementById('stats');
    const intelSection = document.getElementById('intel');
    let statsFetched = false;

    function triggerStatsFetch() {
        if (statsFetched) return;
        statsFetched = true;
        fetchStats(false);
        startBackgroundRefresh();
    }

    // Stats section is above intel — observe it first so cards populate early
    if (statsSection) {
        const statsObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    triggerStatsFetch();
                    statsObserver.unobserve(entry.target);
                }
            });
        }, { threshold: 0.1 });
        statsObserver.observe(statsSection);
    }

    // Also observe intel section as fallback
    if (intelSection) {
        const intelObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    triggerStatsFetch();
                    intelObserver.unobserve(entry.target);
                }
            });
        }, { threshold: 0.1 });
        intelObserver.observe(intelSection);
    }
    /* ═══════════════════════════════════════════════════════════
       WAR FEED — LIVE DISCORD ARCHIVE
    ═══════════════════════════════════════════════════════════ */
    const archiveBody = document.getElementById('archiveBody');
    const archiveLoading = document.getElementById('archiveLoading');
    const archiveError = document.getElementById('archiveError');
    const archiveEmpty = document.getElementById('archiveEmpty');
    const archiveFooter = document.getElementById('archiveFooter');
    const archiveTotal = document.getElementById('archiveTotal');
    const archiveAvgDelta = document.getElementById('archiveAvgDelta');
    const warSourceBadge = document.getElementById('warSourceBadge');
    const warTimeFilter = document.getElementById('warTimeFilter');
    const warRetryBtn = document.getElementById('warRetryBtn');

    let warFeedData = []; // raw data from API
    let warRefreshTimer = null;

    function showWarState(el) {
        [archiveLoading, archiveError, archiveEmpty].forEach(s => {
            if (s) s.classList.toggle('hidden', s !== el);
        });
        if (archiveBody) archiveBody.innerHTML = '';
        if (archiveFooter) archiveFooter.style.display = 'none';
    }

    function timeAgo(ts) {
        const diff = Date.now() - ts;
        const mins = Math.floor(diff / 60000);
        if (mins < 1) return 'Just now';
        if (mins < 60) return `${mins}m ago`;
        const hrs = Math.floor(mins / 60);
        if (hrs < 24) return `${hrs}h ago`;
        const days = Math.floor(hrs / 24);
        return `${days}d ago`;
    }

    function filterByTime(entries) {
        if (!warTimeFilter) return entries;
        const val = warTimeFilter.value;
        if (val === 'all') return entries;
        const now = Date.now();
        const cutoff = val === '24h' ? now - 86400000 : now - 7 * 86400000;
        return entries.filter(e => e.timestamp >= cutoff);
    }

    function renderWarRows(entries) {
        if (!archiveBody) return;
        const filtered = filterByTime(entries);

        if (filtered.length === 0) {
            showWarState(archiveEmpty);
            return;
        }

        // Hide all states
        [archiveLoading, archiveError, archiveEmpty].forEach(s => {
            if (s) s.classList.add('hidden');
        });

        archiveBody.innerHTML = '';

        filtered.forEach((entry, i) => {
            const row = document.createElement('div');
            row.className = 'archive-row';
            row.style.animationDelay = `${i * 0.04}s`;

            const deltaSign = entry.delta >= 0 ? '+' : '';
            const deltaClass = entry.delta >= 0 ? 'positive' : 'negative';

            row.innerHTML = `
                <span class="ar-clan">${entry.clan}</span>
                <span class="ar-map">${entry.map}</span>
                <span class="ar-points">${entry.points}</span>
                <span class="ar-delta ${deltaClass}">${deltaSign}${entry.delta.toFixed(5)}</span>
                <span class="ar-time">${timeAgo(entry.timestamp)}</span>
            `;
            archiveBody.appendChild(row);
        });

        // Update footer
        if (archiveFooter) archiveFooter.style.display = 'flex';
        if (archiveTotal) archiveTotal.textContent = `TOTAL: ${filtered.length}`;
        if (archiveAvgDelta) {
            const avg = filtered.reduce((s, e) => s + e.delta, 0) / filtered.length;
            const sign = avg >= 0 ? '+' : '';
            archiveAvgDelta.textContent = `AVG Δ: ${sign}${avg.toFixed(5)}`;
        }
    }

    async function fetchWarFeed(silent) {
        if (!silent) showWarState(archiveLoading);

        try {
            const res = await fetch('/api/war-feed');
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const json = await res.json();

            if (!json.success) throw new Error('API returned failure');

            warFeedData = json.data || [];

            // Source badge
            if (warSourceBadge) {
                const isLive = json.source === 'live';
                warSourceBadge.className = `war-source-badge ${isLive ? 'war-badge-live' : 'war-badge-mock'}`;
                warSourceBadge.textContent = isLive ? '● LIVE FEED' : '◌ DEMO DATA';
            }

            renderWarRows(warFeedData);

        } catch (err) {
            console.warn('[WAR-FEED]', err.message);
            if (!silent) showWarState(archiveError);
        }
    }

    // Filter change
    if (warTimeFilter) {
        warTimeFilter.addEventListener('change', () => {
            if (warFeedData.length > 0) renderWarRows(warFeedData);
        });
    }

    // Retry button
    if (warRetryBtn) warRetryBtn.addEventListener('click', () => fetchWarFeed(false));

    // Auto-refresh every 60s
    function startWarRefresh() {
        if (warRefreshTimer) clearInterval(warRefreshTimer);
        warRefreshTimer = setInterval(() => fetchWarFeed(true), 60000);
    }

    // Lazy load on scroll into view
    const archiveSection = document.getElementById('archive');
    let warFetched = false;
    if (archiveSection) {
        const archiveObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting && !warFetched) {
                    warFetched = true;
                    fetchWarFeed(false);
                    startWarRefresh();
                    archiveObserver.unobserve(entry.target);
                }
            });
        }, { threshold: 0.1 });
        archiveObserver.observe(archiveSection);
    }

})();
