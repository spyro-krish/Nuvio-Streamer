/**
 * Cross-Platform Entry Point (Windows Desktop & iPadOS Hermes/QuickJS)
 */

import { extractStreams } from './extractor.js';

async function handleRequest(arg1, arg2, arg3, arg4) {
    try {
        let id, type, season, episode;

        if (arg1 && typeof arg1 === 'object') {
            id = arg1.imdbId || arg1.tmdbId || arg1.id;
            type = arg1.type || arg1.mediaType || 'movie';
            season = arg1.season;
            episode = arg1.episode;
        } else {
            id = arg1;
            type = arg2 || 'movie';
            season = arg3;
            episode = arg4;
        }

        if (!id) return [];
        const streams = await extractStreams(id, type, season, episode);
        return Array.isArray(streams) ? streams : [];
    } catch (error) {
        return [];
    }
}

globalThis.scrape = handleRequest;
globalThis.getStreams = handleRequest;

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getStreams: handleRequest, scrape: handleRequest };
}