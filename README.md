# Ocarina Hero

WebHID + Web MIDI companion and practice app for the **HORI NSX-261 Electric Ocarina of Time**.

> Requires **desktop Chrome or Edge** (WebHID + Web MIDI).

## Local Setup

```bash
npm install
npm run dev
```

### macOS MIDI Routing (IAC Driver)

1. Open **Audio MIDI Setup** → **Window** → **Show MIDI Studio**.
2. Double-click **IAC Driver** and check **Device is online**.
3. In Ocarina Hero, click the top-right MIDI dot (or pick the output in `/settings`).

## GitHub Pages Deployment

The repo includes [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), configured with `fallback: '404.html'` and `BASE_PATH="/<repo>"` for static SvelteKit hosting on GitHub Pages.

In your GitHub repository: **Settings → Pages → Source: GitHub Actions**.
