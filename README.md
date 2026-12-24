# Nostalgia Studio

Type a strange rule for a funny "In this town" story, or a memory, press one button, and get a finished vertical video. Everything is made on your own Mac with free AI models. **No paid services and no online services.**

1. Choose **Funny weird story** or **A memory**, type your idea, pick a look, and choose **Make my video**, or **Show me the pictures first** to check them before the slower part.
2. The app writes the shots, makes each one, and joins everything with voice, captions and sound into a 1080×1920 MP4. The **Blocky 3D world** and **Cube 3D world** looks are real 3D scenes drawn by the page itself, so it has to stay open while they are drawn. The other looks use the AI picture and video models.
3. Change any shot. In the 3D looks, choose another place, camera, action or face, and dress the characters. In the others, ask for a change in plain words, try another picture, use your own photo, edit the words, or use your own voice instead of the narrator. Under **Voice, music and look** you can choose how high the voice is; new stories start with a fast, high one. **Update my video** makes only what changed.
4. **Save to Downloads** when you like it.

## Install or update on a Mac

Paste this into Terminal once. It puts a Nostalgia Studio icon on the Desktop, and after that a double-click is enough:

```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/augustinegovffl-lang/nostaglia-studio/main/mac/install.sh)"
```

To install another branch, add `_ branch-name` after the closing quote. Videos are kept in `~/NostalgiaLocal/app-data` and survive updates.

The app expects these tools in `~/NostalgiaLocal`, and tells you if one is missing:

| Tool | Used for |
| --- | --- |
| ComfyUI with the mflux Runner and ltx2-mlx add-ons | Runs the picture and video models, which the 3D looks don't need. The app starts and stops it by itself |
| FLUX.2 klein 4B (8-bit) | Pictures |
| LTX-2.3 distilled (8-bit) | Clips with natural sound |
| Kokoro voice "Adam" (Apache 2.0) through sherpa-onnx | The town narrator. The installer adds it, about 350 MB. Without it, the app uses the Mac's own voices |
| NVIDIA Parakeet 110M (CC BY 4.0) through sherpa-onnx | Hears the words in your own clips for the captions. The installer adds it, about 100 MB |
| YuNet face finder (MIT) through OpenCV | Checks your pictures for people. Comes with the app |
| Gemma 3 12B (4-bit) | Writes the shots. Without it, the app uses a simple template and says so |

The app itself never downloads models; only the installer adds the narrator's voice and the caption listener. Check the LTX-2.3 licence before using it in a product for customers.

## Run it from the source folder

Needs Node.js 20 or newer and FFmpeg. There are no npm packages to install.

```bash
npm start   # http://127.0.0.1:5173
```

| Setting | Meaning |
| --- | --- |
| `PORT` | Another port |
| `NOSTALGIA_DATA_DIR` | Where projects and videos are kept (default `./data`) |
| `NOSTALGIA_LOCAL_DIR` | Where the AI tools are (default `~/NostalgiaLocal`) |
| `COMFY_URL` | A ComfyUI that already runs somewhere else |
| `FFMPEG_PATH` | An FFmpeg that isn't on your `PATH`. `ffprobe` must be next to it |

The server listens on `127.0.0.1` only, so other devices on your network can't reach it.

## Run the tests

```bash
npm test
```

The tests need FFmpeg, and Python 3 with Pillow. They make real videos in a throwaway folder, with small stand-ins for ComfyUI, Gemma and the Mac voice (`test/fake-ai.js`), so they do not check the AI models themselves.

## Cost controls

Nothing in this version costs money. These controls exist so that adding a paid AI service later is safe from day one. The page shows only the limit; approvals are available through the API.

- **Hard cap.** `hardCapUsd` in `config/budget.json` (default **$5.00**) is the most that can ever be spent or reserved. The page can't change it; only editing the file can. The server checks it three times: when approval is requested, when it's approved, and right before a paid run.
- **Estimates.** `/api/budget` reports the cap, what's spent, reserved and left. `/api/projects/:id/estimate` says what the storyboard would cost with a paid service.
- **Prices.** The numbers in `config/budget.json` → `prices` are **placeholders**. Replace them with your provider's real prices before relying on the estimates.
- **Approval step.** A paid run needs an approval request for its exact estimate. Someone then approves it by typing the exact dollar amount. If the storyboard later costs more than was approved, the run is refused and a new approval is needed.
- **Off by default.** `paidGenerationEnabled` is `false` and `paidProvider` is `null`. No paid provider is implemented, so even an approved run stops with "Nothing was charged."

### Adding a paid provider later

Put the provider call in `runPaidGeneration()` in `src/budget.js`, after all the existing checks. Record the real charge with `recordSpend(approvalId, cents)`. It refuses charges above the approved amount and marks the approval as used. Keep API keys in environment variables, never in `config/budget.json` or the repository.

## Project layout

```
server.js            HTTP server and API routes (Node built-ins only)
src/runs.js          Work queue: write, pictures, clips, join; one job at a time
src/writer.js        Idea to shots, with the local Gemma 3 model
src/stories.js       "In this town" stories: writing rules, ideas, pacing
src/huss.js          The ready-made huss story, with its scenes
src/ready-stories.js Finished scripts behind "Surprise me"
public/stage-moments.js  Big moments in 3D: crash, chase, wall, rain, grab, dive, stare, 67, explosion, door
src/sounds.js        Piano tune and the sounds of the big moments, all made in code
src/comfy.js         Sends picture and clip jobs to ComfyUI
src/local.js         Finds the AI tools, starts and stops ComfyUI
src/media.js         Versions of each picture and clip, and what needs making again
src/draw.js          Receives the 3D shots that the page draws, and saves them as clips
src/film.js          Joins clips, voice, captions and music with FFmpeg
src/storyboard.js    Options, prompts, validation and the built-in template
src/budget.js        Estimates, hard cap, approvals, spend ledger
src/video.js         FFmpeg helpers and the coloured card test
src/storage.js       JSON files in the data folder
scripts/             Python helpers, run with the AI tools' own Python
public/              The page (HTML, CSS, plain JS, no build step)
  stage.js           3D characters, places, things and movement, all original designs
  stage-words.js     Every choice a 3D shot can use, and its validation
  blocks.js          Shot previews, and drawing shots for the video
  vendor/three/      three.js r188 (MIT licence)
mac/                 Installer and the Desktop icon's launcher
config/budget.json   Hard cap, prices, paid-generation switch
test/                node:test tests
```

## API

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/api/status` | AI tools and the current work |
| GET | `/api/projects` | List projects |
| POST | `/api/projects` | Create from `{ idea, sceneCount, then, options }`. `then` is `video`, `pictures` or empty |
| GET / PUT / DELETE | `/api/projects/:id` | Read, update `{ title, scenes, cast, options }`, delete |
| POST | `/api/projects/:id/runs` | Start `{ kind, sceneId, instruction }`. `kind` is `write`, `pictures`, `video`, `picture`, `clip` or `join` |
| GET | `/api/draw` | The page asks for the next 3D shot to draw. It sends the frames to `/api/draw/:id/frames` |
| POST | `/api/projects/:id/stop` | Stop the current work |
| POST | `/api/projects/:id/shots/:shot/picture` | Use an uploaded picture |
| POST / DELETE | `/api/projects/:id/shots/:shot/recording` | Add or remove a voice recording |
| POST | `/api/projects/:id/shots/:shot/version` | Go back to `{ kind, file }` |
| POST / DELETE | `/api/projects/:id/music` | Add or remove music |
| POST | `/api/projects/:id/export` | Silent test video with coloured cards |
| POST | `/api/quit` | Close the app |
| GET | `/api/projects/:id/estimate` | Paid-generation estimate |
| GET | `/api/budget` | Cap, spent, reserved, remaining, approvals |
| POST | `/api/projects/:id/approvals` | Request approval for the current estimate |
| POST | `/api/approvals/:id/decide` | `{ decision: "approve", confirmAmountUsd }` or `{ decision: "reject" }` |
| POST | `/api/projects/:id/paid-generate` | `{ approvalId }`: always refused in this version |

Write requests must send `Content-Type: application/json`, or the file's own `image/` or `audio/` type for uploads.
