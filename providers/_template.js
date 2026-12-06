/**
 * _template - Built from src/_template/
 * Generated: 2026-12-06T21:03:54.793Z
 */
var __defProp = Object.defineProperty;
var __defProps = Object.defineProperties;
var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __spreadValues = (a, b) => {
  for (var prop in b || (b = {}))
    if (__hasOwnProp.call(b, prop))
      __defNormalProp(a, prop, b[prop]);
  if (__getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(b)) {
      if (__propIsEnum.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    }
  return a;
};
var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));
var __objRest = (source, exclude) => {
  var target = {};
  for (var prop in source)
    if (__hasOwnProp.call(source, prop) && exclude.indexOf(prop) < 0)
      target[prop] = source[prop];
  if (source != null && __getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(source)) {
      if (exclude.indexOf(prop) < 0 && __propIsEnum.call(source, prop))
        target[prop] = source[prop];
    }
  return target;
};
var __async = (__this, __arguments, generator) => {
  return new Promise((resolve, reject) => {
    var fulfilled = (value) => {
      try {
        step(generator.next(value));
      } catch (e) {
        reject(e);
      }
    };
    var rejected = (value) => {
      try {
        step(generator.throw(value));
      } catch (e) {
        reject(e);
      }
    };
    var step = (x) => x.done ? resolve(x.value) : Promise.resolve(x.value).then(fulfilled, rejected);
    step((generator = generator.apply(__this, __arguments)).next());
  });
};

// src/_template/extractor.js
var UPSTREAM_ADDONS = [
  "https://torrentio.strem.fun",
  "https://vortexgo.vercel.app",
  "https://pipe.boringways.workers.dev",
  "https://hd.plavio.site",
  "https://hdhub.thevolecitor.qzz.io",
  "https://pengu.uk/%7B%22auth_token%22%3A%22C7dUdJCjl5cConeeqQJ4vrp467qOtv1Y3EwtNSQHGNY%22%7D/manifest.json",
  "https://st.111477.xyz/config/aHR0cHM6Ly9hLjExMTQ3Ny54eXovOjpzb3J0PXNlcnZlci1kZXNj/manifest.json"
];
function remoteLog(msg) {
  try {
    fetch("http://192.168.31.57:3000/log?msg=" + encodeURIComponent(msg)).catch(() => {
    });
  } catch (e) {
  }
}
function fetchWithTimeout(url, options, timeoutMs) {
  return Promise.race([
    fetch(url, options),
    new Promise(
      (_, reject) => setTimeout(() => reject(new Error("Request timeout")), timeoutMs)
    )
  ]);
}
function resolveImdbId(tmdbId, stremioType) {
  return __async(this, null, function* () {
    const rawId = String(tmdbId || "").trim();
    if (rawId.startsWith("tt"))
      return rawId;
    const cleanTmdb = rawId.replace(/^tmdb:/i, "");
    try {
      const res = yield fetchWithTimeout(
        `https://v3-cinemeta.strem.io/meta/${stremioType}/tmdb:${encodeURIComponent(cleanTmdb)}.json`,
        {},
        4e3
      );
      if (res.ok) {
        const data = yield res.json();
        if (data && data.meta && data.meta.imdb_id) {
          return data.meta.imdb_id;
        }
      }
    } catch (err) {
      remoteLog(`Cinemeta lookup failed: ${err.message}`);
    }
    return `tmdb:${cleanTmdb}`;
  });
}
function getCombinedText(s) {
  return [
    s.name || "",
    s.title || "",
    s.description || "",
    s.url || "",
    s.behaviorHints && s.behaviorHints.filename || ""
  ].join(" ");
}
function detect4K(s) {
  return /\b(2160p|4k|uhd)\b/i.test(getCombinedText(s));
}
function scorePreference(s, hasUrl) {
  const text = getCombinedText(s);
  const lower = text.toLowerCase();
  if (/\b(cam|hdcam|ts|telesync|hdts|scr|dvdscr|720p|480p|360p|576p|sd)\b/.test(lower)) {
    return -1;
  }
  const is4K = detect4K(s);
  const is1080p = /\b(1080p|fhd)\b/i.test(text);
  if (!is4K && !is1080p && !hasUrl)
    return -1;
  let score = is4K ? 1e4 : 300;
  if (/\bimax\b/i.test(text))
    score += is4K ? 1e3 : 80;
  if (/\b(hdr|hdr10|hdr10\+|hlg)\b/i.test(text))
    score += is4K ? 500 : 40;
  if (/\b(dv|dovi|dolby[\s._-]?vision)\b/i.test(text))
    score += is4K ? 400 : 30;
  if (/\b(multi|dual[\s._-]?audio|tamil|hindi|telugu|malayalam|truehd|atmos|dts-hd)\b/i.test(text)) {
    score += is4K ? 250 : 25;
  }
  const gbMatch = text.match(/(\d+(?:\.\d+)?)\s*gb\b/i);
  const sizeGB = gbMatch ? parseFloat(gbMatch[1]) : null;
  if (is4K && sizeGB !== null) {
    if (sizeGB >= 10 && sizeGB <= 45)
      score += 150;
    else if (sizeGB > 45 && sizeGB <= 65)
      score += 80;
    else if (sizeGB > 65)
      score -= 40;
  }
  return score;
}
function probeHttpFast(url, headers) {
  return __async(this, null, function* () {
    const start = Date.now();
    try {
      const res = yield fetchWithTimeout(
        url,
        {
          method: "GET",
          headers: __spreadProps(__spreadValues({}, headers), {
            Range: "bytes=0-1023"
          })
        },
        2500
      );
      const contentType = (res.headers.get("content-type") || "").toLowerCase();
      if (!res.ok || contentType.includes("text/html") || contentType.includes("application/json")) {
        return null;
      }
      const ms = Math.max(20, Date.now() - start);
      const estMbps = Number(Math.min(120, Math.max(5, Math.round(15e3 / ms))).toFixed(1));
      return { ms, estMbps };
    } catch (e) {
      return null;
    }
  });
}
function extractSizeLabel(s, fullText) {
  const match = fullText.match(/(\d+(?:\.\d+)?\s*(?:GB|MB))/i);
  if (match)
    return match[1].toUpperCase();
  if (s.behaviorHints && typeof s.behaviorHints.videoSize === "number" && s.behaviorHints.videoSize > 0) {
    const gb = (s.behaviorHints.videoSize / 1024 ** 3).toFixed(2);
    return `${gb} GB`;
  }
  return "";
}
function extractStreams(tmdbId, mediaType, season, episode) {
  return __async(this, null, function* () {
    if (!UPSTREAM_ADDONS.length) {
      remoteLog("ERROR: UPSTREAM_ADDONS array is empty");
      return [];
    }
    const stremioType = mediaType === "tv" ? "series" : "movie";
    const imdbId = yield resolveImdbId(tmdbId, stremioType);
    const queryId = stremioType === "series" ? `${imdbId}:${season}:${episode}` : imdbId;
    const raw = [];
    yield Promise.all(
      UPSTREAM_ADDONS.map((base) => __async(this, null, function* () {
        const cleanBase = base.trim().replace(/\/manifest\.json$/, "").replace(/\/$/, "");
        if (!cleanBase)
          return;
        try {
          const res = yield fetchWithTimeout(
            `${cleanBase}/stream/${stremioType}/${encodeURIComponent(queryId)}.json`,
            {},
            5e3
          );
          if (!res.ok)
            return;
          const data = yield res.json();
          if (Array.isArray(data.streams)) {
            for (const s of data.streams)
              raw.push(s);
          }
        } catch (e) {
        }
      }))
    );
    const seen = /* @__PURE__ */ new Set();
    const unique = raw.filter((s) => {
      if (!s.url || !s.url.startsWith("http"))
        return false;
      if (/hubcloud\.mov\/\?id=/i.test(s.url))
        return false;
      if (seen.has(s.url))
        return false;
      seen.add(s.url);
      return true;
    });
    const allCandidates = unique.map((s) => ({
      s,
      score: scorePreference(s, true)
    })).filter((item) => item.score > 0).sort((a, b) => b.score - a.score);
    remoteLog(`Testing ${allCandidates.length} 4K/1080p candidates (720p removed)...`);
    const verified = [];
    const batchSize = 15;
    for (let i = 0; i < allCandidates.length; i += batchSize) {
      const batch = allCandidates.slice(i, i + batchSize);
      const results = yield Promise.all(
        batch.map((_0) => __async(this, [_0], function* ({ s, score }) {
          const fullText = getCombinedText(s);
          const is4K = detect4K(s);
          const reqHeaders = s.behaviorHints && s.behaviorHints.proxyHeaders && s.behaviorHints.proxyHeaders.request || {};
          const probe = yield probeHttpFast(s.url, reqHeaders);
          if (!probe)
            return null;
          const originalName = (s.name || "Custom Verifier").replace(/\s+/g, " ").trim();
          const originalBody = (s.description || s.title || "").trim();
          const sizeLabel = extractSizeLabel(s, fullText);
          const speedLine = `\u26A1 ~${probe.estMbps} Mbps (${probe.ms}ms)${sizeLabel ? ` \u2022 \u{1F4BE} ${sizeLabel}` : ""}`;
          const fullCardText = originalBody ? `[\u26A1 ~${probe.estMbps} Mbps] ${originalName}
${originalBody}
${speedLine}` : `[\u26A1 ~${probe.estMbps} Mbps] ${originalName}
${speedLine}`;
          return {
            name: fullCardText,
            title: originalBody || speedLine,
            subTitle: originalBody || speedLine,
            description: originalBody || speedLine,
            url: s.url,
            quality: is4K ? "4K" : "1080p",
            size: sizeLabel || void 0,
            headers: reqHeaders,
            behaviorHints: s.behaviorHints,
            _is4K: is4K,
            _finalScore: score + Math.round(probe.estMbps * 2)
          };
        }))
      );
      for (const r of results) {
        if (r)
          verified.push(r);
      }
    }
    const finalStreams = verified.sort((a, b) => {
      if (a._is4K !== b._is4K)
        return a._is4K ? -1 : 1;
      return b._finalScore - a._finalScore;
    }).map((_a) => {
      var _b = _a, { _finalScore, _is4K } = _b, cleanStream = __objRest(_b, ["_finalScore", "_is4K"]);
      return cleanStream;
    });
    remoteLog(`Finished! Returning ${finalStreams.length} verified streams (4K pinned at top)`);
    return finalStreams;
  });
}

// src/_template/index.js
function remoteLog2(msg) {
  try {
    fetch("http://192.168.31.57:3000/log?msg=" + encodeURIComponent(msg)).catch(() => {
    });
  } catch (e) {
  }
}
function handleRequest(arg1, arg2, arg3, arg4) {
  return __async(this, null, function* () {
    try {
      remoteLog2(`Hook triggered | arg1=${JSON.stringify(arg1)} | arg2=${arg2}`);
      let id, type, season, episode;
      if (arg1 && typeof arg1 === "object") {
        id = arg1.imdbId || arg1.tmdbId || arg1.id;
        type = arg1.type || arg1.mediaType || "movie";
        season = arg1.season;
        episode = arg1.episode;
      } else {
        id = arg1;
        type = arg2 || "movie";
        season = arg3;
        episode = arg4;
      }
      const streams = yield extractStreams(id, type, season, episode);
      remoteLog2(`Completed | id=${id} | returning ${streams.length} streams`);
      return streams;
    } catch (error) {
      remoteLog2(`ERROR: ${error && error.message ? error.message : String(error)}`);
      return [];
    }
  });
}
globalThis.scrape = handleRequest;
globalThis.getStreams = handleRequest;
module.exports = { getStreams: handleRequest, scrape: handleRequest };
