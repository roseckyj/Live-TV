const express = require("express");
const channels = require("./channels");
const fetchers = require("./fetchers");

const app = express();
const PORT = process.env.PORT || 3000;

const fetcherMap = {
    prima: fetchers.primaFetcher,
    nova: fetchers.novaFetcher,
    ct: fetchers.ctFetcher,
};

app.get("/m3u", async (req, res) => {
    const lines = ["#EXTM3U"];

    // Fetch streams in parallel but don't fail whole playlist if some fail
    const promises = channels.map(async (ch) => {
        const fn = fetcherMap[ch.fetcher];
        if (!fn) return null;
        try {
            const url = await fn(ch.id);
            if (!url) return null;
            return { ch, url };
        } catch (e) {
            return null;
        }
    });

    const results = await Promise.all(promises);
    for (const r of results) {
        if (!r) continue;
        const ch = r.ch;
        // Escape quotes
        const name = ch.name.replace(/"/g, '\\"');
        const tvgName = (ch.tvgName || ch.name).replace(/"/g, '\\"');
        const tvgLogo = ch.tvgLogo || "";
        const tvgId = ch.tvgId || ch.id || "";
        const tvgChno = ch.tvgChno || "";
        const tvgCountry = ch.tvgCountry || "";
        const group = ch.groupTitle || ch.group || "";

        const attrs = [];
        if (tvgName) attrs.push(`tvg-name="${tvgName}"`);
        if (tvgLogo) attrs.push(`tvg-logo="${tvgLogo}"`);
        if (tvgId) attrs.push(`tvg-id="${tvgId}"`);
        if (tvgChno) attrs.push(`tvg-chno="${tvgChno}"`);
        if (tvgCountry) attrs.push(`tvg-country="${tvgCountry}"`);
        if (group) attrs.push(`group-title="${group}"`);

        lines.push(`#EXTINF:-1 ${attrs.join(" ")} ,${name}`);
        lines.push(r.url);
    }

    res.set("Content-Type", "application/x-mpegurl");
    res.send(lines.join("\n"));
});

app.get("/", (req, res) => res.send("Live TV M3U generator. Visit /m3u"));

app.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
});
