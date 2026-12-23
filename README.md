# ResearchGPT

Organize papers by project, ask questions with page citations, and turn selected sources into literature reviews or editable slide decks.

![ResearchGPT sample dashboard](docs/dashboard.png)

[Sign-in screen](docs/signin.png) · [Mobile workspace](docs/mobile.png) · [Knowledge graph](docs/graph.png)

## Try the interface

Use Node.js 22 or 24 and npm. From the repo root, start the Next.js app.

```sh
cd frontend
npm ci
npm run dev
```

Open [ResearchGPT](http://127.0.0.1:3000) and choose **Explore sample workspace**. This read-only tour uses fictional examples in the browser. Try opening a citation, dragging nodes in the graph, or searching for a project with Ctrl+K.

## Run your own workspace

Start the API in another terminal from the repo root. Python 3.11 and 3.12 are supported.

```sh
cd backend
python -m venv .venv
```

Activate the environment with `.\.venv\Scripts\Activate.ps1` in PowerShell or `source .venv/bin/activate` on macOS and Linux. Then run the following commands.

```sh
python -m pip install -r requirements.txt
python run.py
```

The [API documentation](http://127.0.0.1:8000/docs) is available when the server is ready. Choose **Create account**, start a project, and add PDFs, DOCX files or UTF-8 text. The default limit is 25 MB per upload and 4 MB of extracted UTF-8 text. Image-only scans need OCR before import. PDF citations follow the original pages. Word and text documents use approximate 2,000-character pages.

- **Papers** shows import status, extracted text, paper details and page notes.
- **Chat** saves conversations per project. Select a citation to open its passage.
- **Knowledge graph** connects papers through authors, keywords and other extracted entities.
- **Literature reviews** supports selected sources and exports to PDF, DOCX and Markdown.
- **Slides** saves title, content and speaker notes. Save edits before leaving the deck or exporting to PowerPoint.

## Data and model configuration

Local mode uses SQLite, JSON documents and uploads under `backend/data/`. No database services, model keys or model downloads are needed for this mode. Search uses BM25. Without a working model, chat returns matching passages, reviews collect excerpts, and slide decks use source text. These results are labeled in the interface.

Copy [the environment template](.env.example) to `.env` at the repository root for optional overrides. Restart the API after changing settings.

| Setting | Effect |
| --- | --- |
| `JWT_SECRET` | Supply a unique random signing key of at least 32 characters for sessions to survive process restarts. An empty value generates a temporary key. |
| `DATABASE_URL`, `MONGODB_URL`, `NEO4J_URI` | Select external stores. Preserve the original connection values when upgrading an existing installation. The API stops on a configured SQL or MongoDB startup failure. |
| `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ZAI_API_KEY`, `ANTHROPIC_API_KEY` | Enable model-backed metadata, graph extraction, answers, reviews and slides. Configured providers are tried in that order. Questions and paper excerpts can be sent to them. Review generated claims against the sources. |
| `EMBEDDING_PROVIDER` | Default `keyword`. For hybrid retrieval, install `pip install -r requirements-vectors.txt` from the backend directory and choose `local`, `openai` or `gemini`. Local embeddings download the configured model on first use. Cloud embeddings send document chunks to the selected provider. |
| `CHROMA_HOST`, `CHROMA_PORT` | Optional Chroma server. With no host, vector mode stores its index in `data/chromadb`. If vector retrieval fails, keyword retrieval remains available. |
| `NEXT_PUBLIC_API_URL` | Browser-facing API URL, defaulting to the browser’s host on port 8000. For native Next.js, set it in `frontend/.env.local` before building. For Compose, use the root `.env`. |
| `FRONTEND_ORIGINS` | Comma-separated browser origins accepted by FastAPI. Defaults to localhost and 127.0.0.1 on port 3000. |

Existing administrator accounts retain access to aggregate system counts. New registrations receive the researcher role. The first registration no longer receives automatic administrator access.

### Upgrading

Back up database volumes, documents and uploaded files before changing stores. Existing PostgreSQL or MongoDB data is not copied into local mode automatically. Earlier mock metadata, generated answers and reports are not rewritten. To refresh earlier extracts or change embedding models, import the original documents into a new project and check the results before removing any old project. Existing Chroma server volumes are separate from the new embedded index.

## Docker Compose

Use a current Docker Compose v2 installation. Stop the native servers first to free ports 3000 and 8000.

```sh
docker compose config -q
docker compose up --build -d
```

The local Compose setup runs Next.js, FastAPI, PostgreSQL, MongoDB and Neo4j with persistent data volumes. Vector dependencies are installed when building with an embedding provider other than `keyword`. Rebuild after changing providers. Compose binds published ports to loopback. Its database defaults are for local development. Configure your own credentials, signing key, HTTPS routing and origins before exposing a deployment.

## Verification

With the backend environment activated, run `python -m pytest -q` from `backend/`. The suite uses temporary stores, generated documents and simulated model responses. Optional Python linting uses `ruff check app tests`.

From `frontend/`, keep that environment active so the browser tests can launch their own isolated API on port 8012. Stop the development server before building.

```sh
npm run lint
npm run build
npm run typecheck
npx playwright install chromium
npm run test:e2e
```

To use an installed Chrome browser instead of downloading Chromium, set `PW_CHANNEL=chrome` in the terminal environment. Playwright uses the local app at 127.0.0.1 on port 3000 or starts it if needed. Run with the default local API URL. The tests cover desktop and mobile navigation, sample data, account creation, upload, citations, notes, reviews, slide persistence, deletion and recovery from connection errors.
