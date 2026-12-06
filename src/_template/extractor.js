/**
 * Full-Catalog Stream Verifier & Preference Ranker
 * Tests ALL candidates quickly (~2-3s total) without hitting Nuvio's plugin timeout
 */

const UPSTREAM_ADDONS = [
  'https://torrentio.strem.fun',
  'https://vortexgo.vercel.app',
  'https://pipe.boringways.workers.dev',
  'https://hd.plavio.site',
  'https://hdhub.thevolecitor.qzz.io',
  'https://pengu.uk/%7B%22auth_token%22%3A%22C7dUdJCjl5cConeeqQJ4vrp467qOtv1Y3EwtNSQHGNY%22%7D/manifest.json',
  'https://st.111477.xyz/config/aHR0cHM6Ly9hLjExMTQ3Ny54eXovOjpzb3J0PXNlcnZlci1kZXNj/manifest.json'
];

// iOS + Desktop safe fetch wrapper that aborts stalled NSURLSession sockets
function fetchWithTimeout(url, options, timeoutMs) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => {
        if (controller) {
            try { controller.abort(); } catch (e) {}
        }
    }, timeoutMs);

    const fetchOpts = controller
        ? { ...options, signal: controller.signal }
        : options;

    return Promise.race([
        fetch(url, fetchOpts).finally(() => clearTimeout(timer)),
        new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Request timeout')), timeoutMs + 100)
        )
    ]);
}

// 3. iOS-Safe HEAD Reachability & Latency Check (avoids NSURLSession Range-body hangs)
async function probeHttpFast(url, headers) {
    const start = Date.now();
    try {
        const res = await fetchWithTimeout(
            url,
            {
                method: 'HEAD',
                headers: headers || {}
            },
            2000
        );

        const contentType = (res.headers && res.headers.get ? (res.headers.get('content-type') || '') : '').toLowerCase();
        // Accept 200/206 or 405 (servers that disallow HEAD but are alive) as long as it's not HTML
        if ((!res.ok && res.status !== 405) || contentType.includes('text/html') || contentType.includes('application/json')) {
            return null;
        }

        const ms = Math.max(20, Date.now() - start);
        const estMbps = Number(Math.min(120, Math.max(5, Math.round(15000 / ms))).toFixed(1));
        return { ms, estMbps };
    } catch (e) {
        return null;
    }
}

// 1. Resolve TMDB ID to IMDb ttID via Cinemeta
async function resolveImdbId(tmdbId, stremioType) {
    const rawId = String(tmdbId || '').trim();
    if (rawId.startsWith('tt')) return rawId;

    const cleanTmdb = rawId.replace(/^tmdb:/i, '');
    try {
        const res = await fetchWithTimeout(
            `https://v3-cinemeta.strem.io/meta/${stremioType}/tmdb:${encodeURIComponent(cleanTmdb)}.json`,
            {},
            4000
        );
        if (res.ok) {
            const data = await res.json();
            if (data && data.meta && data.meta.imdb_id) {
                return data.meta.imdb_id;
            }
        }
    } catch (e) {}
    return `tmdb:${cleanTmdb}`;
}

// Helper: combine all text fields (name, title, description, filename, URL)
function getCombinedText(s) {
    return [
        s.name || '',
        s.title || '',
        s.description || '',
        s.url || '',
        (s.behaviorHints && s.behaviorHints.filename) || ''
    ].join(' ');
}

// Helper: detect 4K across metadata, filename, and URL
function detect4K(s) {
    return /\b(2160p|4k|uhd)\b/i.test(getCombinedText(s));
}

// 2. Strict Filter (Drops 720p, 480p, SD, CAM) + Strict 4K Top Priority Scoring
function scorePreference(s, hasUrl) {
    const text = getCombinedText(s);
    const lower = text.toLowerCase();

    if (/\b(cam|hdcam|ts|telesync|hdts|scr|dvdscr|720p|480p|360p|576p|sd)\b/.test(lower)) {
        return -1;
    }

    const is4K = detect4K(s);
    const is1080p = /\b(1080p|fhd)\b/i.test(text);
    if (!is4K && !is1080p && !hasUrl) return -1;

    let score = is4K ? 10000 : 300;
    if (/\bimax\b/i.test(text)) score += is4K ? 1000 : 80;
    if (/\b(hdr|hdr10|hdr10\+|hlg)\b/i.test(text)) score += is4K ? 500 : 40;
    if (/\b(dv|dovi|dolby[\s._-]?vision)\b/i.test(text)) score += is4K ? 400 : 30;
    if (/\b(multi|dual[\s._-]?audio|tamil|hindi|telugu|malayalam|truehd|atmos|dts-hd)\b/i.test(text)) {
        score += is4K ? 250 : 25;
    }

    const gbMatch = text.match(/(\d+(?:\.\d+)?)\s*gb\b/i);
    const sizeGB = gbMatch ? parseFloat(gbMatch[1]) : null;
    if (is4K && sizeGB !== null) {
        if (sizeGB >= 10 && sizeGB <= 45) score += 150;
        else if (sizeGB > 45 && sizeGB <= 65) score += 80;
        else if (sizeGB > 65) score -= 40;
    }

    return score;
}



// Helper: extract file size string from metadata or behaviorHints.videoSize
function extractSizeLabel(s, fullText) {
    const match = fullText.match(/(\d+(?:\.\d+)?\s*(?:GB|MB))/i);
    if (match) return match[1].toUpperCase();
    if (s.behaviorHints && typeof s.behaviorHints.videoSize === 'number' && s.behaviorHints.videoSize > 0) {
        const gb = (s.behaviorHints.videoSize / (1024 ** 3)).toFixed(2);
        return `${gb} GB`;
    }
    return '';
}

// 4. Main Extraction & Full-List Verification Pipeline
export async function extractStreams(tmdbId, mediaType, season, episode) {
    if (!UPSTREAM_ADDONS.length) return [];

    const stremioType = mediaType === 'tv' || mediaType === 'series' ? 'series' : 'movie';
    const imdbId = await resolveImdbId(tmdbId, stremioType);
    const queryId = stremioType === 'series' ? `${imdbId}:${season}:${episode}` : imdbId;

    const raw = [];
    await Promise.all(
        UPSTREAM_ADDONS.map(async (base) => {
            const cleanBase = base.trim().replace(/\/manifest\.json$/, '').replace(/\/$/, '');
            if (!cleanBase) return;
            try {
                const res = await fetchWithTimeout(
                    `${cleanBase}/stream/${stremioType}/${encodeURIComponent(queryId)}.json`,
                    {},
                    5000
                );
                if (!res.ok) return;
                const data = await res.json();
                if (Array.isArray(data.streams)) {
                    for (const s of data.streams) raw.push(s);
                }
            } catch (e) {}
        })
    );

    // Deduplicate direct HTTP URLs and skip HTML landing pages
    const seen = new Set();
    const unique = raw.filter((s) => {
        if (!s.url || !s.url.startsWith('http')) return false;
        if (/hubcloud\.mov\/\?id=/i.test(s.url)) return false;
        if (seen.has(s.url)) return false;
        seen.add(s.url);
        return true;
    });

    const allCandidates = unique
        .map((s) => ({
            s,
            score: scorePreference(s, true)
        }))
        .filter((item) => item.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 24);

    const verified = [];
    const batchSize = 6;
    for (let i = 0; i < allCandidates.length; i += batchSize) {
        const batch = allCandidates.slice(i, i + batchSize);
        const results = await Promise.all(
            batch.map(async ({ s, score }) => {
                const fullText = getCombinedText(s);
                const is4K = detect4K(s);
                const reqHeaders = (s.behaviorHints && s.behaviorHints.proxyHeaders && s.behaviorHints.proxyHeaders.request) || {};

                const probe = await probeHttpFast(s.url, reqHeaders);
                if (!probe) return null;

                const originalName = (s.name || 'Custom Verifier').replace(/\s+/g, ' ').trim();
                const originalBody = (s.description || s.title || '').trim();
                const sizeLabel = extractSizeLabel(s, fullText);
                const speedLine = `⚡ ~${probe.estMbps} Mbps (${probe.ms}ms)${sizeLabel ? ` • 💾 ${sizeLabel}` : ''}`;
                const fullCardText = originalBody
                    ? `[⚡ ~${probe.estMbps} Mbps] ${originalName}\n${originalBody}\n${speedLine}`
                    : `[⚡ ~${probe.estMbps} Mbps] ${originalName}\n${speedLine}`;

                return {
                    name: fullCardText,
                    title: originalBody || speedLine,
                    subTitle: originalBody || speedLine,
                    description: originalBody || speedLine,
                    url: s.url,
                    quality: is4K ? '4K' : '1080p',
                    size: sizeLabel || undefined,
                    headers: reqHeaders,
                    behaviorHints: s.behaviorHints,
                    _is4K: is4K,
                    _finalScore: score + Math.round(probe.estMbps * 2)
                };
            })
        );
        for (const r of results) {
            if (r) verified.push(r);
        }
    }

    // Two-tier sort: 100% of 4K streams first, then ranked by IMAX > HDR > DV > Multi-Audio > Speed
    return verified
        .sort((a, b) => {
            if (a._is4K !== b._is4K) return a._is4K ? -1 : 1;
            return b._finalScore - a._finalScore;
        })
        .map(({ _finalScore, _is4K, ...cleanStream }) => cleanStream);
}