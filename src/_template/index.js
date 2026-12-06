/**
 * Preference-Ranked Stream Verifier Provider
 * Main entry point for Nuvio with live server log bridge
 */

import { extractStreams } from './extractor.js';

function remoteLog(msg) {
    try {
        fetch('http://192.168.31.57:3000/log?msg=' + encodeURIComponent(msg)).catch(() => {});
    } catch (e) {}
}

async function handleRequest(arg1, arg2, arg3, arg4) {
    try {
        remoteLog(`Hook triggered | arg1=${JSON.stringify(arg1)} | arg2=${arg2}`);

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

        const streams = await extractStreams(id, type, season, episode);
        remoteLog(`Completed | id=${id} | returning ${streams.length} streams`);
        return streams;
    } catch (error) {
        remoteLog(`ERROR: ${error && error.message ? error.message : String(error)}`);
        return [];
    }
}

globalThis.scrape = handleRequest;
globalThis.getStreams = handleRequest;
module.exports = { getStreams: handleRequest, scrape: handleRequest };

