'use strict';

/**
 * IND Clan – Command Server
 * Express backend: static serving, Territorial.io API proxy,
 * in-memory cache, rate limiting, security headers.
 */

require('dotenv').config();

/* ─── DEBUG: verify .env loaded ──────────────────────────────────────────── */
console.log('[DEBUG] ACCOUNT_NAME:', process.env.ACCOUNT_NAME);
console.log('[DEBUG] PASSWORD EXISTS:', !!process.env.PASSWORD);
console.log('[DEBUG] PORT:', process.env.PORT);

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const axios = require('axios');
const path = require('path');
const { Client, GatewayIntentBits } = require('discord.js');

/* ─── DISCORD CLIENT ─────────────────────────────────────────────────────── */
let discordReady = false;
const discordClient = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
    ],
});

discordClient.once('ready', () => {
    discordReady = true;
    console.log(`[DISCORD] Bot online as ${discordClient.user.tag}`);
});

discordClient.on('error', (err) => {
    console.error('[DISCORD] Client error:', err.message);
});

if (process.env.DISCORD_BOT_TOKEN) {
    discordClient.login(process.env.DISCORD_BOT_TOKEN).catch(err => {
        console.warn('[DISCORD] Login failed:', err.message);
    });
} else {
    console.warn('[DISCORD] No DISCORD_BOT_TOKEN — war feed will use mock data');
}

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

/* ─── CORS ───────────────────────────────────────────────────────────────── */
const allowedOrigins = (process.env.FRONTEND_ORIGIN || `http://localhost:${PORT}`)
    .split(',')
    .map(o => o.trim());

app.use(cors({
    origin: (origin, cb) => {
        if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
        cb(new Error(`CORS: origin ${origin} not allowed`));
    },
    methods: ['GET'],
    optionsSuccessStatus: 200,
}));

/* ─── SECURITY HEADERS ───────────────────────────────────────────────────── */
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'", "'unsafe-inline'", "https://cdn.jsdelivr.net"],
            styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
            fontSrc: ["'self'", "https://fonts.gstatic.com"],
            connectSrc: ["'self'"],
            imgSrc: ["'self'", "data:"],
        },
    },
    crossOriginEmbedderPolicy: false,
}));

app.use(express.json({ limit: '50kb' }));

/* ─── RATE LIMITING ──────────────────────────────────────────────────────── */
const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        error: 'Too many requests. Regroup and try again shortly.',
    },
});

/* ─── IN-MEMORY CACHE ────────────────────────────────────────────────────── */
const CACHE_TTL_MS = 60 * 1000;
const cache = {
    data: null,
    timestamp: null,
};

function isCacheFresh() {
    return cache.data !== null && (Date.now() - cache.timestamp) < CACHE_TTL_MS;
}

function setCache(data) {
    cache.data = data;
    cache.timestamp = Date.now();
}

/* ─── SERVE STATIC FRONTEND ──────────────────────────────────────────────── */
const publicDir = path.join(__dirname, '..', 'public');
app.use(express.static(publicDir));

/* ─── MOCK DATA GENERATOR ────────────────────────────────────────────────── */
function generateMockData() {
    const now = Date.now();
    const DAY = 86400000;
    const points = [];
    let rating = 1450 + Math.floor(Math.random() * 200);

    for (let i = 29; i >= 0; i--) {
        const delta = Math.floor(Math.random() * 60) - 25; // -25 to +35
        rating = Math.max(1100, Math.min(2200, rating + delta));
        points.push({
            time: now - (i * DAY),
            rating: rating,
        });
    }
    return points;
}

/* ─── GET /api/clan-stats ────────────────────────────────────────────────── */
app.get('/api/clan-stats', apiLimiter, async (req, res) => {
    try {
        // Serve from cache if still fresh
        if (isCacheFresh()) {
            console.log('[CACHE] Serving cached data');
            return res.json({
                success: true,
                cached: true,
                source: cache.source || 'live',
                cachedAt: cache.timestamp,
                payload: cache.data,
            });
        }

        // Validate credentials are configured
        const { ACCOUNT_NAME, PASSWORD } = process.env;
        if (!ACCOUNT_NAME || !PASSWORD) {
            console.warn('[WARN] No credentials — serving mock data');
            const mock = generateMockData();
            setCache(mock);
            cache.source = 'mock';
            return res.json({
                success: true,
                cached: false,
                source: 'mock',
                cachedAt: cache.timestamp,
                payload: mock,
            });
        }

        // Build request body
        const requestBody = {
            account_name: ACCOUNT_NAME,
            password: PASSWORD,
            clan: 'IND',
            timeframe: 'D1',
        };

        console.log('[API] Calling Territorial.io...');

        // Call Territorial.io API
        const upstream = await axios.post(
            'https://territorial.io/api/clan/stats/get',
            requestBody,
            {
                headers: { 'Content-Type': 'application/json' },
                timeout: 12000,
            }
        );

        console.log('[API] Response status:', upstream.status);
        console.log('[API] Response data (first 500 chars):', JSON.stringify(upstream.data).substring(0, 500));

        // Cache the fresh response
        setCache(upstream.data);
        cache.source = 'live';

        return res.json({
            success: true,
            cached: false,
            source: 'live',
            cachedAt: cache.timestamp,
            payload: upstream.data,
        });

    } catch (err) {
        const httpStatus = err.response?.status || 502;
        const responseData = err.response?.data;
        const message = responseData?.message || err.message || 'Upstream connection failed';

        console.error(`[API ERROR] HTTP ${httpStatus} — ${message}`);
        if (err.code) console.error('[API ERROR] Code:', err.code);

        // Serve stale cache if available
        if (cache.data) {
            console.log('[FALLBACK] Serving stale cache');
            return res.json({
                success: true,
                cached: true,
                stale: true,
                source: cache.source || 'live',
                cachedAt: cache.timestamp,
                payload: cache.data,
            });
        }

        // No cache available — serve mock data
        console.log('[FALLBACK] No cache, serving mock data');
        const mock = generateMockData();
        setCache(mock);
        cache.source = 'mock';

        return res.json({
            success: true,
            cached: false,
            source: 'mock',
            cachedAt: cache.timestamp,
            payload: mock,
        });
    }
});

/* ─── WAR FEED CACHE ─────────────────────────────────────────────────────── */
const WAR_CACHE_TTL = 30 * 1000; // 30 seconds
const warCache = { data: null, timestamp: null };

function isWarCacheFresh() {
    return warCache.data !== null && (Date.now() - warCache.timestamp) < WAR_CACHE_TTL;
}

/* ─── MOCK WAR DATA ──────────────────────────────────────────────────────── */
function generateMockWarData() {
    const maps = ['Europe', 'World Map', 'Asia Pacific', 'Americas', 'Africa', 'Europe Extended'];
    const now = Date.now();
    const DAY = 86400000;
    const entries = [];
    let rating = 12.4;

    for (let i = 0; i < 12; i++) {
        const delta = (Math.random() * 0.12 - 0.03).toFixed(5);
        const before = rating.toFixed(5);
        rating = Math.max(11, rating + parseFloat(delta));
        const after = rating.toFixed(5);
        const pts = Math.floor(Math.random() * 60) + 20;
        entries.push({
            clan: 'IND',
            map: maps[Math.floor(Math.random() * maps.length)],
            points: pts,
            ratingBefore: parseFloat(before),
            ratingAfter: parseFloat(after),
            delta: parseFloat((parseFloat(after) - parseFloat(before)).toFixed(5)),
            timestamp: now - (i * DAY * 0.8),
        });
    }
    return entries;
}

/* ─── PARSE WAR LOG MESSAGE ──────────────────────────────────────────────── */
const WAR_LOG_REGEX = /^(\S+)\s+(.+?)\s+(\d+)\s+\[([\d.]+)->([\d.]+)\]$/;

function parseWarMessage(msg) {
    const match = msg.content.trim().match(WAR_LOG_REGEX);
    if (!match) return null;
    const rBefore = parseFloat(match[4]);
    const rAfter = parseFloat(match[5]);
    return {
        clan: match[1],
        map: match[2].trim(),
        points: parseInt(match[3], 10),
        ratingBefore: rBefore,
        ratingAfter: rAfter,
        delta: parseFloat((rAfter - rBefore).toFixed(5)),
        timestamp: msg.createdTimestamp,
    };
}

/* ─── GET /api/war-feed ──────────────────────────────────────────────────── */
app.get('/api/war-feed', apiLimiter, async (req, res) => {
    try {
        // Serve from cache
        if (isWarCacheFresh()) {
            return res.json({ success: true, cached: true, source: warCache.source, data: warCache.data });
        }

        // Check Discord availability
        const channelId = process.env.DISCORD_CHANNEL_ID;
        if (!discordReady || !channelId) {
            console.log('[WAR-FEED] Discord not ready — serving mock data');
            const mock = generateMockWarData();
            warCache.data = mock;
            warCache.timestamp = Date.now();
            warCache.source = 'mock';
            return res.json({ success: true, cached: false, source: 'mock', data: mock });
        }

        // Fetch from Discord
        const channel = await discordClient.channels.fetch(channelId);
        if (!channel) {
            throw new Error('Channel not found');
        }

        const messages = await channel.messages.fetch({ limit: 50 });
        const parsed = [];

        messages.forEach(msg => {
            // Accept bot messages only
            if (!msg.author.bot) return;
            const entry = parseWarMessage(msg);
            if (entry) parsed.push(entry);
        });

        // Sort newest first, keep only latest 15
        parsed.sort((a, b) => b.timestamp - a.timestamp);
        const latest = parsed.slice(0, 15);

        warCache.data = latest;
        warCache.timestamp = Date.now();
        warCache.source = 'live';

        console.log(`[WAR-FEED] Fetched ${parsed.length} total, returning ${latest.length} latest entries`);
        return res.json({ success: true, cached: false, source: 'live', data: latest });

    } catch (err) {
        console.error('[WAR-FEED ERROR]', err.message);

        // Serve stale cache
        if (warCache.data) {
            return res.json({ success: true, cached: true, stale: true, source: warCache.source, data: warCache.data });
        }

        // Fallback to mock
        const mock = generateMockWarData();
        warCache.data = mock;
        warCache.timestamp = Date.now();
        warCache.source = 'mock';
        return res.json({ success: true, cached: false, source: 'mock', data: mock });
    }
});

/* ─── HEALTH CHECK ───────────────────────────────────────────────────────── */
app.get('/api/health', (req, res) => {
    res.json({
        status: 'operational',
        server: 'IND Command Server',
        discord: discordReady ? 'connected' : 'disconnected',
        cacheAge: cache.timestamp ? Math.floor((Date.now() - cache.timestamp) / 1000) + 's' : 'empty',
        warCacheAge: warCache.timestamp ? Math.floor((Date.now() - warCache.timestamp) / 1000) + 's' : 'empty',
    });
});

/* ─── CATCH-ALL → SPA ────────────────────────────────────────────────────── */
app.get('*', (_req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
});

/* ─── BOOT ───────────────────────────────────────────────────────────────── */
app.listen(PORT, () => {
    console.log(`
  ██╗███╗   ██╗██████╗
  ██║████╗  ██║██╔══██╗
  ██║██╔██╗ ██║██║  ██║
  ██║██║╚██╗██║██║  ██║
  ██║██║ ╚████║██████╔╝
  ╚═╝╚═╝  ╚═══╝╚═════╝

   🟧  IND Command Server  →  http://localhost:${PORT}
   ⚙️   API endpoint        →  http://localhost:${PORT}/api/clan-stats
   🎮  War feed            →  http://localhost:${PORT}/api/war-feed
   🤖  Discord bot         →  ${process.env.DISCORD_BOT_TOKEN ? '✓ token set' : '✗ no token — mock mode'}
   🔒  Credentials         →  ${process.env.ACCOUNT_NAME ? '✓ configured' : '✗ MISSING – check .env'}
   `);
});
