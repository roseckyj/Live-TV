// fetchers.js - ported from fetcher.php
const fetch = global.fetch || require("node-fetch");

const DEFAULT_TIMEOUT = 15000;

async function curlFetch(url, referer = "") {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT);
    const headers = {
        "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    };
    if (referer) headers.Referer = referer;

    try {
        const resp = await fetch(url, {
            headers,
            redirect: "follow",
            signal: controller.signal,
        });
        clearTimeout(id);
        if (!resp.ok) return null;
        return await resp.text();
    } catch (e) {
        return null;
    }
}

async function primaFetcher(id) {
    const resp = await curlFetch(
        `https://api.play-backend.iprima.cz/api/v1/products/${id}/play`,
    );
    if (!resp) return null;
    try {
        const json = JSON.parse(resp);
        const url = json?.streamInfos?.[0]?.url ?? null;
        return url ? url.replace("lq.m3u8", "hd.m3u8") : null;
    } catch (e) {
        return null;
    }
}

async function novaFetcher(id) {
    if (id === "tnlive") {
        const apiUrl =
            "https://tn.nova.cz/api/v1/tnlive/livestream?tnlive_channel_id=4";
        const apiResp = await curlFetch(apiUrl, "https://tn.nova.cz/");
        if (!apiResp) return null;
        try {
            const data = JSON.parse(apiResp);
            if (data.short) id = data.short + "_tn";
            else return null;
        } catch (e) {
            return null;
        }
    }

    let resp;
    if (id.includes("_tn")) {
        const realId = id.replace("_tn", "");
        resp = await curlFetch(
            `https://mediatn.cms.nova.cz/embed/${realId}?autoplay=1`,
            "https://mediatn.cms.nova.cz/",
        );
    } else {
        resp = await curlFetch(
            `https://media.cms.nova.cz/embed/${id}live?autoplay=1`,
            "https://media.cms.nova.cz/",
        );
    }
    if (!resp) return null;
    const m = resp.match(/\[\{"src":"([^"]+)"/);
    if (m && m[1]) return m[1].replace(/\\\\/g, "");
    return null;
}

async function ctFetcher(id) {
    const url = `https://api.ceskatelevize.cz/video/v1/playlist-live/v1/stream-data/channel/${id}?canPlayDrm=false&streamType=dash&quality=1080p`;
    const resp = await curlFetch(url);
    if (!resp) return null;
    try {
        const json = JSON.parse(resp);
        return json?.streamUrls?.main ?? null;
    } catch (e) {
        return null;
    }
}

module.exports = {
    curlFetch,
    primaFetcher,
    novaFetcher,
    ctFetcher,
};
