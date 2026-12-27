# MeetMind AI

Records browser meetings and YouTube lectures with your permission, transcribes them, and produces
summaries, action items, study material and a chat that answers from the transcript.

## What has and has not been tested

Tested while building (Linux, Python 3.13, Node 22):
- 15 backend tests and 3 frontend tests, and the frontend production build.
- The web app in Chrome: register, record a tab, chunked upload, worker, transcript, demo, chat.
  Speech recognition was a **stand-in** and the database was **in memory**.
- The extension in Chromium: it loads, logs in, and its upload queue reaches the API.

**Not tested yet, so check these first:**
- Real faster-whisper transcription (including Hindi and Indian English accuracy)
- Real Gemini or OpenAI calls
- A real MongoDB server
- Extension tab capture (it needs a real click) on Google Meet, Zoom Web, Teams Web and YouTube
- YouTube captions, pyannote speaker labels, S3 storage, Docker, Windows 11

## Setup on Windows 11

Install **Python 3.11** (tick "Add to PATH"), **Node.js 22 LTS**, **Chrome**, and either
[MongoDB Community Server](https://www.mongodb.com/try/download/community) (install as a service)
or a free MongoDB Atlas cluster.

### 1. Backend

```powershell
cd meetmind-ai\backend
py -3.11 -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt -r requirements-dev.txt
copy .env.example .env
python -c "import secrets;print(secrets.token_urlsafe(48))"
```

Edit `.env`:
- `JWT_SECRET`: paste the value printed above. The server will not start without it.
- `MONGODB_URI`: keep the default, or paste your Atlas link.
- `GEMINI_API_KEY`: from Google AI Studio. For OpenAI set `LLM_PROVIDER=openai`,
  `OPENAI_API_KEY` and `OPENAI_MODEL`.

```powershell
pytest
uvicorn app.main:app --reload --port 8000
```

API documentation: http://localhost:8000/docs
The first transcription downloads the Whisper model, and the first chat downloads the embedding
model, so both need internet and take a while.

### 2. Frontend (second terminal)

```powershell
cd meetmind-ai\frontend
npm install
copy .env.example .env
npm run dev
```

Open http://localhost:5173.

### 3. Chrome extension

1. Open `chrome://extensions` and turn on **Developer mode**.
2. **Load unpacked** and choose the `extension` folder.
3. Pin it, open a meeting or video tab, click the icon, log in, tick consent, **Start Listening**.
4. For your own voice, tick the microphone box and allow it in the tab that opens.

macOS or Linux: use `python3 -m venv .venv && source .venv/bin/activate` and `cp` instead of `copy`.

## Two ways to record

| | Extension | Dashboard button |
|---|---|---|
| How | Click the icon on the tab | Start, then pick a tab and enable "Also share tab audio" |
| Keeps going if you close the dashboard | Yes | No |
| Offline audio | Saved in the browser (IndexedDB) | Held in the open tab only |

Desktop Zoom or Teams apps are **not** supported. That needs a separate Windows program using WASAPI
loopback that sends chunks to the same `/api/audio/upload` endpoint.

## Testing with audio

- **Demo mode** (Settings, or "Watch Demo"): pre-written sample data, no API calls. It has no audio file.
- **Real audio:** record 30 to 60 seconds of yourself with Windows Sound Recorder, naming two tasks and a
  deadline, then use **Upload audio file** on the Live Meeting page. Use only audio you may use.

## Speaker labels (optional)

1. Install FFmpeg, then `pip install -r requirements-diarization.txt`.
2. Accept the terms of `pyannote/speaker-diarization-community-1` on Hugging Face and create a token.
3. Set `ENABLE_DIARIZATION=true` and `HF_TOKEN=...`.

Labels are added after Stop. Your mic and the tab are mixed, so overlapping voices are harder.

## How it works

1. Each 15-second chunk is uploaded with a sequence number, so retries create no duplicates.
2. A worker with a MongoDB job queue transcribes it and retries temporary failures.
3. After Stop: speaker labels, then summary and tasks (if an AI key is set).
4. Long transcripts are summarised in windows that are then merged.
5. Chat embeds overlapping passages into ChromaDB, filtered by user and recording.

An assignee or deadline is kept only if those words appear in the transcript. This reduces invented
values but cannot prove the right person was chosen, so review tasks. Summaries can also be wrong.

## Layout

```
backend/app/  api/ services/ workers/ utils/ schemas/ tests/ main.py config.py database.py deps.py
frontend/src/ pages/ components/ lib/ types.ts App.tsx
extension/    manifest.json background.js offscreen.js popup.js uploadQueue.js
```

Differences from the original specification: the extension is JavaScript (no build step); database
documents are plain dictionaries with request schemas in one file; transcript segments have their own
collection; RAG is a small custom pipeline without LangChain.

## Production deployment

Quick local container run: create `backend/.env`, then `docker compose up --build`.

For a public server:
1. Serve both over **HTTPS** (tab capture needs a secure page), for example behind Caddy or Nginx with
   WebSocket upgrade enabled.
2. Build the frontend with `VITE_API_URL=https://api.yourdomain.com`; set `CORS_ORIGINS` to the site URL.
3. Add the API address to `host_permissions` in `extension/manifest.json`, and enter it in the popup.
4. Use MongoDB with authentication (or Atlas), and persistent disk or `STORAGE_BACKEND=s3`.
5. Run **one** backend instance: the worker and ChromaDB are local to it.
6. Use a paid AI tier for private meetings; free tiers may use your content to improve their products.
7. Add rate limiting at the proxy, and back up the database.

Set `RETENTION_DAYS` to delete old audio automatically (transcripts stay until you delete the recording).

## Privacy

Recording starts only after you act and tick consent, and a recording indicator stays visible.
Tell everyone in a meeting before recording, and follow your local rules.

## Troubleshooting

| Problem | Fix |
|---|---|
| "Database unavailable" | Start the MongoDB service, check `MONGODB_URI` |
| "No audio was shared" | Choose a **tab** and enable "Also share tab audio" |
| Extension cannot capture | Click the icon while on the meeting tab; `chrome://` pages are blocked |
| Very slow transcription | `WHISPER_MODEL=base`, or an NVIDIA GPU with `WHISPER_DEVICE=cuda`, `WHISPER_COMPUTE_TYPE=float16` |
| AI buttons return an error | Add a key to `.env` and restart |
