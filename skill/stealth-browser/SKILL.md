---
name: stealth-browser
description: Control a local stealth anti-detect browser via REST API (port 3721). Use when user asks to: crawl websites, take screenshots, bypass bot detection (Cloudflare, DataDome), extract article content, interact with web pages (click, type, scroll), read Reddit/CNN/paywalled sites, or automate browser tasks. Requires Stealth Browser app running on localhost:3721.
---

# Stealth Browser

REST API on `http://localhost:3721`. Always check health first.

## Quick Start

```bash
# 1. Check API
curl http://localhost:3721/health

# 2. Create session (use real Chrome = bypass bot detection)
curl -X POST http://localhost:3721/session/create \
  -H "Content-Type: application/json" \
  -d '{"connectReal": true}'
# → {"ok":true,"id":"s_xxx","mode":"real"}

# 3. Navigate
curl -X POST http://localhost:3721/browser/navigate \
  -H "Content-Type: application/json" \
  -d '{"session":"s_xxx","url":"https://example.com"}'

# 4. Extract content
curl -X POST http://localhost:3721/browser/extract \
  -H "Content-Type: application/json" \
  -d '{"session":"s_xxx"}'

# 5. Destroy session
curl -X POST http://localhost:3721/session/s_xxx/destroy
```

## All Endpoints

See references/api.md for full API reference.

## Tips
- `connectReal: true` → reuse user's Chrome session (cookies/history) = bypasses Reddit, CNN, Cloudflare
- `connectReal: false` → fresh stealth Chrome profile
- Always destroy session when done
- For Reddit: navigate to `.json` URL for raw data
