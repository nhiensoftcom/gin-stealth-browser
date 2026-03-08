# 🐟 Gin Stealth Browser

<div align="center">
  <img src="public/images/logo.png" alt="Gin Stealth Browser" width="120" />
  
  **Anti-detect browser manager with REST API — built with Tauri + React**

  ![Version](https://img.shields.io/badge/version-0.1.0-blue?style=flat-square)
  ![License](https://img.shields.io/badge/license-MIT-green?style=flat-square)
  ![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-lightgrey?style=flat-square)
  ![Tauri](https://img.shields.io/badge/Tauri-2.0-orange?style=flat-square)
</div>

---

## ✨ Features

- 🎭 **Anti-detect profiles** — Quản lý nhiều browser profile với fingerprint độc lập
- 🔌 **REST API** — Điều khiển browser sessions qua HTTP API
- 🌐 **Proxy support** — Mỗi profile gắn proxy riêng (SOCKS5/HTTP)
- 🔥 **Profile warming** — Tự động warm-up profile để tăng độ tin cậy
- 📡 **CDP support** — Chrome DevTools Protocol (port tùy chỉnh)
- 🎨 **Dark/Light mode** — Theme toggle tích hợp sẵn
- 📊 **Live dashboard** — Monitor sessions và API status realtime

---

## 🚀 Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) v18+
- [pnpm](https://pnpm.io/) v8+
- [Rust](https://rustup.rs/) (stable)
- Google Chrome / Chromium

### Installation

```bash
# Clone repo
git clone https://github.com/nhiensoftcom/gin-stealth-browser.git
cd gin-stealth-browser

# Install dependencies
pnpm install

# Copy env
cp .env.example .env
# Điền API key vào .env
```

### Development

```bash
pnpm tauri dev
```

### Build

```bash
pnpm tauri build
```

---

## ⚙️ Configuration

Tạo file `.env` từ `.env.example`:

```env
KIE_AI_API_KEY=your_kie_ai_api_key_here
```

Trong app, vào **Settings** để cấu hình:

| Setting | Mô tả | Default |
|---------|-------|---------|
| `port` | Port REST API chạy | `3000` |
| `chrome_path` | Đường dẫn Chrome/Chromium | auto-detect |
| `profiles_dir` | Thư mục lưu profiles | `~/.stealth-profiles` |
| `auto_start` | Tự khởi động API khi mở app | `false` |

---

## 📡 REST API

Sau khi khởi động API server (trong Dashboard → Start API), các endpoints sau sẽ khả dụng tại `http://localhost:<port>`:

### Sessions

| Method | Endpoint | Mô tả |
|--------|----------|-------|
| `POST` | `/sessions/create` | Tạo browser session mới |
| `DELETE` | `/sessions/{id}` | Đóng và xóa session |
| `GET` | `/sessions` | Liệt kê tất cả sessions |

**Create session example:**
```json
POST /sessions/create
{
  "profile": "my-profile",
  "proxy": "socks5://host:port",
  "cdpPort": 9222
}

Response:
{
  "id": "abc123",
  "mode": "stealth",
  "port": 9222
}
```

### Profiles

| Method | Endpoint | Mô tả |
|--------|----------|-------|
| `GET` | `/profiles` | Liệt kê tất cả profiles |
| `POST` | `/profiles` | Tạo profile mới |
| `DELETE` | `/profiles/{id}` | Xóa profile |

---

## 📁 Project Structure

```
gin-stealth-browser/
├── src/                    # React frontend
│   ├── pages/
│   │   ├── Dashboard.tsx   # Trang chủ — monitor & control
│   │   ├── Profiles.tsx    # Quản lý browser profiles
│   │   ├── Settings.tsx    # Cấu hình app & API
│   │   ├── ApiDocs.tsx     # API documentation & live terminal
│   │   └── Setup.tsx       # First-time setup wizard
│   ├── components/         # UI components (shadcn/ui)
│   └── store.ts            # Global state (Zustand)
├── src-tauri/              # Rust backend
│   ├── src/
│   │   └── lib.rs          # Tauri commands & business logic
│   └── resources/          # Stealth scripts (JS)
│       ├── api.js           # REST API server
│       ├── manager.js       # Browser manager
│       ├── warmer.js        # Profile warmer
│       └── stealth-v3.js   # Anti-detect fingerprint scripts
└── public/
    └── images/             # App assets
```

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Desktop framework | [Tauri 2.0](https://tauri.app/) (Rust) |
| Frontend | React 18 + TypeScript |
| UI Components | [shadcn/ui](https://ui.shadcn.com/) + Tailwind CSS |
| State management | Zustand |
| Build tool | Vite |
| Package manager | pnpm |

---

## 🔒 Security

- API keys và secrets **không bao giờ** được commit vào git
- Luôn dùng `.env` (đã có trong `.gitignore`)
- Xem `.env.example` để biết các biến cần thiết

---

## 📄 License

MIT © [vuduynhien](https://github.com/nhiensoftcom)
