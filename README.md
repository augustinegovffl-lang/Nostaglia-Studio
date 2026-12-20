# Nostalgia Studio

A small, local-first web app for making nostalgia-style vertical videos:

1. Type a nostalgia idea (for example, *"Saturday morning cartoons in 1996"*).
2. Get a scene-by-scene storyboard and edit it: titles, narration, visual notes, seconds per scene, colors, order.
3. Preview the scenes as vertical 9:16 cards, or play them as a slideshow.
4. Export a **free** silent 720×1280 MP4 test video, made with FFmpeg from local placeholder images.

Everything runs on your computer. **No paid APIs and no network calls.** The storyboard comes from a built-in template, not from AI.

## Requirements

- **Node.js 20 or newer** (`node -v`). There are no npm packages to install.
- **FFmpeg** on your `PATH` (`ffmpeg -version`), only needed for video export:
  - macOS: `brew install ffmpeg`
  - Ubuntu/Debian: `sudo apt install ffmpeg`
  - Windows: `winget install ffmpeg`

  If your FFmpeg build has no font support, export still works, but the cards have no text on them.

## Run it

```bash
npm start
```

Open http://127.0.0.1:5173. To use another port, set `PORT`:

```bash
PORT=8080 npm start
```

The server listens on `127.0.0.1` only, so other devices on your network can't reach it.

Projects, rendered frames and exported videos are saved in `./data/` (ignored by git). To keep them somewhere else, set `NOSTALGIA_DATA_DIR`. To use an FFmpeg that isn't on your `PATH`, set `FFMPEG_PATH`.

## Run the tests

```bash
npm test
```

The tests use a throwaway data folder and budget. If FFmpeg is installed, they also render a real video and check its size and length with `ffprobe`.

## Cost controls

Nothing in this version costs money. The free export shows **$0.00**. The cost panel exists so that adding a paid AI service later is safe from day one.

- **Hard cap.** `hardCapUsd` in `config/budget.json` (default **$5.00**) is the most that can ever be spent or reserved. The page can't change it; only editing the file can. The server checks it three times: when approval is requested, when it's approved, and right before a paid run.
- **Cost panel.** Shows the cap, what's spent, what's reserved by approved requests, and what's left. It also estimates what the current storyboard would cost to generate with a paid service: images per scene, video per second, voiceover per 1,000 characters.
- **Prices.** The numbers in `config/budget.json` → `prices` are **placeholders**. Replace them with your provider's real prices before relying on the estimates.
- **Approval step.** A paid run needs an approval request for its exact estimate. Someone then approves it by typing the exact dollar amount. If the storyboard later costs more than was approved, the run is refused and a new approval is needed.
- **Off by default.** `paidGenerationEnabled` is `false` and `paidProvider` is `null`. No paid provider is implemented, so even an approved run stops with "Nothing was charged."

### Adding a paid provider later

Put the provider call in `runPaidGeneration()` in `src/budget.js`, after all the existing checks. Record the real charge with `recordSpend(approvalId, cents)`. It refuses charges above the approved amount and marks the approval as used. Keep API keys in environment variables, never in `config/budget.json` or the repository.

## Project layout

```
server.js            HTTP server and API routes (Node built-ins only)
src/storyboard.js    Template storyboard generator and input validation
src/budget.js        Estimates, hard cap, approvals, spend ledger
src/video.js         FFmpeg placeholder images and MP4 export
src/storage.js       JSON files under ./data
public/              The page (HTML, CSS, plain JS, no build step)
config/budget.json   Hard cap, prices, paid-generation switch
test/                node:test tests
```

## API

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/api/projects` | List projects |
| POST | `/api/projects` | Create from `{ idea, sceneCount }` |
| GET / PUT / DELETE | `/api/projects/:id` | Read, update `{ title, scenes }`, delete |
| POST | `/api/projects/:id/regenerate` | Rebuild scenes from the idea |
| POST | `/api/projects/:id/export` | Render the free test MP4 |
| GET | `/api/projects/:id/estimate` | Paid-generation estimate |
| GET | `/api/budget` | Cap, spent, reserved, remaining, approvals |
| POST | `/api/projects/:id/approvals` | Request approval for the current estimate |
| POST | `/api/approvals/:id/decide` | `{ decision: "approve", confirmAmountUsd }` or `{ decision: "reject" }` |
| POST | `/api/projects/:id/paid-generate` | `{ approvalId }`: always refused in this version |

Write requests must send `Content-Type: application/json`.
