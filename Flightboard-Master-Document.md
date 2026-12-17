# Flightboard — Master Project Document
**Last Updated:** December 17, 2026 (split-flap rebuild)
**Developer:** Chris Stinson, CHS Consulting, LLC
**Client / Owner:** Personal project — Chris Stinson

**Chat Series Note:** Always confirm chat number when uploading a session summary.

---

## What This Project Does

A live flight information display board for any airport, designed to be shown on a large TV screen. The flight board should mimic a split-flap-style information board, commonly found in European railway stations and airports. It pulls real-time departures and arrivals from the AviationStack API and displays airline logos, flight numbers, routes, gate info, and status. The primary use case is to show near real-time flight arrival and departure information for a given airport on a large display. It replaces the need for expensive commercial flight board software by using a free API tier with smart rate-limit controls.

---

## Key Stakeholders

| Name | Role |
|------|------|
| Chris Stinson | Owner / Developer (personal project, no client) |

---

## Current Tech Stack

| Component | Technology | Notes |
|-----------|-----------|-------|
| Frontend | Pure HTML/CSS/JavaScript | Single-file app (`index.html`), no build process |
| Styling | HTML canvas + CSS | The canvas draws every flap; CSS covers the controls only |
| Fonts | Google Fonts | Roboto Condensed Bold |
| Flight Data | AviationStack API (Free tier) | 100 requests/month (official pricing page, checked December 2026) |
| Sound | Web Audio API | Every click is synthesised; there are no audio files |
| API Proxy | Cloudflare Worker `aviationstack-proxy` | Adds the API key and shares each result between all visitors for 25 minutes (KV namespace `flightboard-cache`, bound as `FLIGHT_CACHE`). Source: `worker/aviationstack-proxy.js` |
| Airline Logos | Kiwi.com Images API | Free, no key — `https://images.kiwi.com/airlines/128x128/{IATA}.png` |
| Hosting | GitHub Pages | https://flightboard.chs-consulting.com |
| Version Control | GitHub Desktop | Chris uses GUI — do NOT suggest CLI git |
| Code Editor | VS Code | Primary development environment |

**Board Colors:** (`COLORS` in the script)
```
#000000  ← Page background. Pure black, always (TV and OLED)
#f4f1e8  ← White flaps: times, places, gates, normal remarks
#f2b81b  ← Amber: title, flight numbers, column labels, delayed, diverted
#63d267  ← Green: in air, departed, landed
#ff5a4d  ← Red: cancelled
```

**API key:** a secret in the Cloudflare Worker. It must never go back into `index.html`.

**Local dev:** Open `index.html` directly in browser, or `python -m http.server 8000` → http://localhost:8000


**Live URL:** https://flightboard.chs-consulting.com

---

## What's Working Right Now

- ✅ Split-flap board: every character is its own module that flips forwards through a fixed drum until it reaches its letter
- ✅ Split-flap sound, matched to the flaps that are falling (browsers need one click or key press first)
- ✅ Flap title, city and clock; the clock shows the airport's local time
- ✅ Departures, Arrivals and All flights views, in time order
- ✅ Old flights drop off every minute without an API call
- ✅ Codeshares merged into the flight that operates them
- ✅ Regional flights shown under the airline on the ticket (OH5390 appears as AA 5390)
- ✅ Delays of 15 minutes or more show the new time
- ✅ "Show departed" adds flights that have left to the departures view (off by default)
- ✅ "Military / Gen Aviation" checkbox (on by default) shows or hides flights with no airline code, plus NetJets, Flexjet and Jet Linx
- ✅ Page buttons when there are more flights than rows
- ✅ Full screen mode hides the controls and pointer after 5 seconds
- ✅ Nearest-airport suggestions from the browser's location
- ✅ Results shared between all visitors for 25 minutes; if the API refuses, results up to 24 hours old are used and "Updated" shows their real time
- ✅ 5-minute in-memory cache, 10-second gap between API loads
- ✅ Auto-refresh toggle (default OFF), every 30 minutes when ON
- ✅ XX flights displayed as "Military / Gen Aviation" (Charleston-specific context)
- ✅ Phone layout with fewer columns
- ✅ Hidden table with the same content for screen readers

---

## Known Limits

- ❌ One API call returns at most 100 rows, and codeshares use up many of them. In a test on December 17, 2026, Charleston returned 63 real flights and Frankfurt 37, so busy airports are incomplete
- ❌ The API never reports "boarding", so the board does not show it

---

## Architecture Notes

- **Single-file app** — all HTML, CSS, and JS lives in `index.html`. This is intentional. Do not suggest splitting into separate files or adding a build process.
- **No backend beyond the Worker** — the Cloudflare Worker exists only to hide the API key. Do not add other servers or a database.
- **Times are airport-local** — AviationStack labels local times `+00:00`. Never pass them to `new Date()` and read local hours; use `wallTime()` and `wallNow()`.
- **Auto-refresh defaults to OFF** — this is intentional to protect the 100 requests/month API quota. Do not change the default.
- **XX flight codes are NOT errors** — Charleston shares runways with Joint Base Charleston. ~16% of operations are military (C-17s and other military aircraft). These show as "XX" in the civilian AviationStack API. This is normal and expected. Do not filter them out.

---

## File Structure

```
flightboard/
  index.html     ← Complete application (renamed from airport-ticker.html in Chat 1) ✅
  .gitignore     ← Excludes .DS_Store
  README.md      ← Basic project description
  worker/        ← Reference copy of the Cloudflare Worker. Pushing does NOT deploy it: paste it into the Cloudflare editor
```

**Deleted:**
- `airport-ticker.html` — renamed to `index.html` so GitHub Pages serves it at the root URL

---

## AviationStack API — Key Details

- **Free tier:** 100 requests/month. The Worker calls it over HTTP
- **API Key:** Worker secret `AVIATIONSTACK_KEY`
- **Endpoint:** `http://api.aviationstack.com/v1/flights`
- **Limit param:** 100 per call. "All flights" makes two calls

**Flight status values from the API:**
| API Value | Displayed As | Color |
|-----------|-------------|-------|
| `active` | Departed (departures) or In Air (arrivals) | Green |
| `landed` | Landed, for 30 minutes | Green |
| `cancelled` | Cancelled | Red |
| `incident` | Delayed | Amber |
| `diverted` | Diverted | Amber |
| `scheduled` or empty | Scheduled | White |
| Delay of 15 minutes or more | Delayed, with the new time | Amber |

**Null field handling:**
- No gate → blank. The gate is always the one at the airport on the board
- No airline → "Military / Gen Aviation", flight "XX"

---

## What Was Tried and Abandoned

| Approach | Why Abandoned |
|----------|--------------|
| `airport-ticker.html` as filename | GitHub Pages requires `index.html` at root to serve the base URL |
| Three public CORS proxies | They exposed the API key; replaced by the Cloudflare Worker |
| One panel per field with a painted split line | Nothing flipped and there was no sound; replaced by one module per character |
| 2-minute auto-refresh (120 sec interval) | Would burn through 100/month API quota in ~7 hours of use; replaced with a 30-min interval defaulting to OFF |

---

## What NOT to Suggest (Explicitly Ruled Out)

1. Converting to React, Vue, or any JS framework
2. Adding a build process (Webpack, Vite, etc.)
3. Creating a backend server (the existing Cloudflare Worker is the one exception)
4. Upgrading to AviationStack paid plan
5. Using `localStorage` or `sessionStorage`
6. Switching from GitHub Pages to another host
7. CLI git commands — Chris uses GitHub Desktop
8. Automated testing
9. Removing or filtering "XX" / military flights
10. Setting auto-refresh default to ON
11. Adding gradient backgrounds or animated backgrounds — pure black is required for TV display
12. Treating "XX" airline code as an error or unknown

---

## Immediate Next Steps

None outstanding. See the Task Tracker in Notion.

---

## How Chris Works (Important for Future Sessions)

- **Not a software engineer by trade** — always provide step-by-step instructions with exact clicks and keystrokes
- Has **VS Code** for editing and **GitHub Desktop** for commits/pushes but does not know HTML
- Uses **Mac** (not confirmed — default to cross-platform instructions)
- Appreciates knowing the *why* behind decisions, not just the *what*
