# 🎬 Matflix — Your Personal Netflix Hub

A sleek, Netflix-inspired streaming interface for your local video collection. Drop your movies and shows into the `videos/` folder and enjoy them with a premium, cinema-quality experience — right from your browser.

![Node.js](https://img.shields.io/badge/Node.js-14+-339933?logo=node.js&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-blue)
![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen)

---

## ✨ Features

| Feature | Description |
|---|---|
| 🎨 **Netflix-style UI** | Dark theme, smooth animations, carousels, hero billboard, and interactive video cards |
| 📽️ **Custom Video Player** | Full-featured player with progress bar, volume control, skip, playback speed, and quality selector |
| 🔄 **Multi-Quality Transcoding** | Auto-converts videos to 480p, 720p, 1080p, and 4K — based on source resolution |
| 🎨 **HDR10 Support** | Preserves HDR10 color metadata for supported displays |
| 🔊 **5.1 Surround Sound** | Dolby Digital Plus (E-AC3) for surround audio; smart downmix for lower qualities |
| 🖼️ **Auto Thumbnails** | Generates poster thumbnails from each video automatically |
| 🔍 **Search** | Instant search/filter across your entire library |
| 📱 **Responsive** | Works on desktop, tablet, and mobile with touch swipe support |
| ⚡ **Fast Streaming** | Range request support, gzip compression, ETag caching, and fast-start MP4s |
| ⌨️ **Keyboard Shortcuts** | Full keyboard control for power users |

---

## 🚀 Quick Start

### Prerequisites
- **Node.js** 14+ — [Download](https://nodejs.org/)
- **ffmpeg** (optional, for transcoding non-MP4 formats) — `brew install ffmpeg`

### 1. Clone the repo

```bash
git clone https://github.com/madhugoutham/matflix.git
cd matflix
```

### 2. Add your videos

Drop your video files (`.mp4`, `.mkv`, `.mov`, `.webm`, `.avi`, etc.) into the `videos/` folder.

### 3. Start the server

```bash
npm start
```

### 4. Open in browser

```
http://localhost:3000
```

The server will display your local network IP so you can also watch on your phone or other devices.

---

## ⌨️ Keyboard Shortcuts

| Key | Action |
|---|---|
| `Space` / `K` | Play / Pause |
| `F` | Toggle Fullscreen |
| `M` | Mute / Unmute |
| `←` / `→` | Skip Back / Forward 10s |
| `↑` / `↓` | Volume Up / Down |
| `0`–`9` | Jump to 0%–90% of video |
| `Escape` | Exit Fullscreen / Close Player |

---

## 📁 Project Structure

```
matflix/
├── index.html          # Main HTML page
├── server.js           # Node.js server (streaming, transcoding, API)
├── package.json        # Project metadata
├── css/
│   ├── variables.css   # Design tokens & CSS custom properties
│   ├── base.css        # CSS reset & base styles
│   ├── animations.css  # Keyframe animations
│   ├── components.css  # UI component styles
│   └── player.css      # Video player styles
├── js/
│   ├── data.js         # Video data management & scanning
│   ├── app.js          # App initialization & UI logic
│   ├── carousel.js     # Horizontal carousel component
│   └── player.js       # Custom video player class
└── videos/             # ← Your video files go here
```

---

## 🛠️ Tech Stack

- **Frontend:** Vanilla HTML, CSS, JavaScript — no frameworks, no build step
- **Backend:** Node.js (zero dependencies — only built-in modules)
- **Transcoding:** ffmpeg (optional, for non-MP4 formats)
- **Fonts:** [Inter](https://fonts.google.com/specimen/Inter) + [Bebas Neue](https://fonts.google.com/specimen/Bebas+Neue)

---

## 🎥 Supported Formats

| Format | Direct Play | Needs ffmpeg |
|---|---|---|
| `.mp4` (H.264) | ✅ | — |
| `.webm` (VP8/VP9) | ✅ | — |
| `.m4v` | ✅ | — |
| `.mkv` | — | ✅ Auto-converts |
| `.avi` | — | ✅ Auto-converts |
| `.mov` | — | ✅ Auto-converts |
| `.wmv` / `.flv` / `.ts` | — | ✅ Auto-converts |

---

## 📄 License

[MIT](LICENSE) — feel free to use, modify, and share.

---

Made with ❤️ by [madhugoutham](https://github.com/madhugoutham)
