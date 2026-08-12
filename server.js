const express = require("express");
const channels = require("./channels");
const fetchers = require("./fetchers");

const app = express();
const PORT = process.env.PORT || 3000;
const STREAM_PORT = process.env.STREAM_PORT || 3210;

const fetcherMap = {
    prima: fetchers.primaFetcher,
    nova: fetchers.novaFetcher,
    ct: fetchers.ctFetcher,
};

// Helper to find channel by name
function findChannel(name) {
    return channels.find((ch) => ch.tvgId.toLowerCase() === name.toLowerCase());
}

// Stream endpoint - fetches actual stream URL and forwards playlist with absolute URLs
app.get("/stream/:channelName", async (req, res) => {
    const channel = findChannel(req.params.channelName);
    if (!channel) {
        return res.status(404).send("Channel not found");
    }

    const fn = fetcherMap[channel.fetcher];
    if (!fn) {
        return res.status(500).send("No fetcher for this channel");
    }

    try {
        const streamUrl = await fn(channel.id);
        if (!streamUrl) {
            return res.status(500).send("Failed to fetch stream URL");
        }

        // Fetch the playlist
        const playlistResp = await fetch(streamUrl);
        if (!playlistResp.ok) {
            return res.status(500).send("Failed to fetch playlist");
        }

        const contentType = playlistResp.headers.get("content-type") || "";
        const playlistText = await playlistResp.text();

        // If MPD (DASH), just forward without modification
        if (contentType.includes("application/dash+xml") || streamUrl.includes(".mpd")) {
            res.set("Content-Type", contentType || "application/dash+xml");
            return res.send(playlistText);
        }

        // For m3u8, make relative URLs absolute
        const baseUrl = streamUrl.substring(0, streamUrl.lastIndexOf("/") + 1);
        const modifiedPlaylist = playlistText.split("\n").map(line => {
            // Skip m3u8 tags and empty lines
            if (line.startsWith("#") || line === "" || line.startsWith("http")) {
                return line;
            }
            // Make relative URL absolute
            if (!line.startsWith("http://") && !line.startsWith("https://")) {
                return baseUrl + line;
            }
            return line;
        }).join("\n");

        res.set("Content-Type", "application/x-mpegurl");
        res.send(modifiedPlaylist);
    } catch (e) {
        res.status(500).send("Error fetching stream: " + e.message);
    }
});

app.get("/m3u", async (req, res) => {
    const lines = ["#EXTM3U"];

    for (const ch of channels) {
        const fn = fetcherMap[ch.fetcher];
        if (!fn) continue;

        // Escape quotes
        const name = ch.name.replace(/"/g, '\\"');
        const tvgName = (ch.tvgName || ch.name).replace(/"/g, '\\"');
        const tvgLogo = ch.tvgLogo || "";
        const tvgId = ch.tvgId || ch.id || "";
        const tvgCountry = ch.tvgCountry || "";
        const group = ch.groupTitle || ch.group || "";

        const attrs = [];
        if (tvgName) attrs.push(`tvg-name="${tvgName}"`);
        if (tvgLogo) attrs.push(`tvg-logo="${tvgLogo}"`);
        if (tvgId) attrs.push(`tvg-id="${tvgId}"`);
        if (tvgCountry) attrs.push(`tvg-country="${tvgCountry}"`);
        if (group) attrs.push(`group-title="${group}"`);

        // Generate localhost stream link instead of direct URL
        const streamUrl = `http://localhost:${STREAM_PORT}/stream/${encodeURIComponent(ch.tvgId)}`;

        lines.push(`#EXTINF:-1 ${attrs.join(" ")} ,${name}`);
        lines.push(streamUrl);
    }

    res.set("Content-Type", "application/x-mpegurl");
    res.send(lines.join("\n"));
});

app.get("/", (req, res) => res.send("Live TV M3U generator. Visit /m3u"));

app.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
});
