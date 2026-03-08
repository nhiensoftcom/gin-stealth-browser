# Stealth Browser API Reference

Base URL: `http://localhost:3721`

## Health Check

### GET /health

Check if the API server is running.

**Response:**
```json
{"ok": true, "uptime": 123.45}
```

---

## Session Management

### POST /session/create

Create a new browser session.

**Body:**
| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `connectReal` | boolean | `false` | `true` = reuse user's real Chrome (cookies, history, logged-in sessions). `false` = fresh stealth profile |
| `profileId` | string | none | Use a specific saved profile directory |

**Response:**
```json
{"ok": true, "id": "s_abc123", "mode": "real"}
```

**Example:**
```bash
curl -X POST http://localhost:3721/session/create \
  -H "Content-Type: application/json" \
  -d '{"connectReal": true}'
```

### POST /session/:id/destroy

Destroy a session and close its browser.

**Example:**
```bash
curl -X POST http://localhost:3721/session/s_abc123/destroy
```

**Response:**
```json
{"ok": true}
```

### GET /sessions

List all active sessions.

**Response:**
```json
{
  "sessions": [
    {"id": "s_abc123", "mode": "real", "created": "2025-01-01T00:00:00Z"}
  ]
}
```

---

## Browser Actions

All browser actions require a `session` field with a valid session ID.

### POST /browser/navigate

Navigate to a URL.

**Body:**
| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `session` | string | required | Session ID |
| `url` | string | required | URL to navigate to |
| `waitUntil` | string | `"domcontentloaded"` | Wait condition: `"load"`, `"domcontentloaded"`, `"networkidle"` |

**Example:**
```bash
curl -X POST http://localhost:3721/browser/navigate \
  -H "Content-Type: application/json" \
  -d '{"session":"s_abc123","url":"https://example.com"}'
```

**Response:**
```json
{"ok": true, "url": "https://example.com", "title": "Example Domain"}
```

### POST /browser/screenshot

Take a screenshot of the current page.

**Body:**
| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `session` | string | required | Session ID |

**Response:**
```json
{"ok": true, "path": "/tmp/screenshot-xxx.png", "base64": "iVBOR..."}
```

### POST /browser/extract

Extract content from the current page (title, text, links, images, metadata).

**Body:**
| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `session` | string | required | Session ID |

**Response:**
```json
{
  "ok": true,
  "title": "Page Title",
  "text": "Full page text content...",
  "links": [{"text": "Link", "href": "https://..."}],
  "images": [{"src": "https://...", "alt": "desc"}],
  "meta": {"description": "...", "author": "..."}
}
```

### POST /browser/click

Click an element on the page.

**Body:**
| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `session` | string | required | Session ID |
| `selector` | string | required | CSS selector of element to click |

**Example:**
```bash
curl -X POST http://localhost:3721/browser/click \
  -H "Content-Type: application/json" \
  -d '{"session":"s_abc123","selector":"button.submit"}'
```

### POST /browser/type

Type text into an input element.

**Body:**
| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `session` | string | required | Session ID |
| `selector` | string | required | CSS selector of input element |
| `text` | string | required | Text to type |

**Example:**
```bash
curl -X POST http://localhost:3721/browser/type \
  -H "Content-Type: application/json" \
  -d '{"session":"s_abc123","selector":"input[name=q]","text":"search query"}'
```

### POST /browser/scroll

Scroll the page by x/y pixels.

**Body:**
| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `session` | string | required | Session ID |
| `x` | number | `0` | Horizontal scroll pixels |
| `y` | number | `0` | Vertical scroll pixels |

### POST /browser/hover

Hover over an element.

**Body:**
| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `session` | string | required | Session ID |
| `selector` | string | required | CSS selector of element to hover |

### POST /browser/press

Press a keyboard key on an element.

**Body:**
| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `session` | string | required | Session ID |
| `selector` | string | required | CSS selector of element |
| `key` | string | required | Key to press (e.g. `"Enter"`, `"Tab"`, `"Escape"`) |

### POST /browser/evaluate

Execute JavaScript in the page context.

**Body:**
| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `session` | string | required | Session ID |
| `expression` | string | required | JavaScript expression to evaluate |

**Example:**
```bash
curl -X POST http://localhost:3721/browser/evaluate \
  -H "Content-Type: application/json" \
  -d '{"session":"s_abc123","expression":"document.title"}'
```

**Response:**
```json
{"ok": true, "result": "Page Title"}
```

### POST /browser/wait

Wait for a selector to appear or a fixed time.

**Body:**
| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `session` | string | required | Session ID |
| `selector` | string | none | CSS selector to wait for |
| `ms` | number | none | Milliseconds to wait (if no selector) |

### POST /browser/pdf

Generate a PDF of the current page.

**Body:**
| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `session` | string | required | Session ID |

**Response:**
```json
{"ok": true, "path": "/tmp/page-xxx.pdf", "base64": "JVBER..."}
```
