# ResearchGPT – AI Research Paper Copilot

ResearchGPT is a production-grade full-stack AI platform designed to help researchers parse, index, search, compare, and analyze academic papers. It goes beyond basic PDF chatbots by incorporating a hybrid search engine (BM25 keyword search + dense vector indexing + re-ranking), a multi-agent LangGraph workflow for review writing, interactive knowledge graphs, and report exports.

---

## 🛠️ Technology Stack

- **Frontend**: Next.js 15 (App Router), TypeScript, Tailwind CSS, Zustand, Framer Motion
- **Backend**: FastAPI (Python 3.12), Pydantic v2, SQLAlchemy, PyMongo
- **Databases**:
  - PostgreSQL (Relational schema: Users, Projects, Metadata, Annotations, Chat Messages)
  - MongoDB (Document storage: Extracted text page-by-page, Sections index, Reviews, Slides)
  - Neo4j (Knowledge Graph nodes & relationships)
  - ChromaDB (Local dense vector embeddings)
- **AI Core**: LangGraph (Cooperative agents workspace), HuggingFace Sentence-Transformers, rank-bm25, Google Gemini API, OpenAI API

---

## 📂 Project Directory Structure

```
c:/Users/sirap/OneDrive/Desktop/python/Research_Rag/
├── backend/              # FastAPI Python Backend
│   ├── app/
│   │   ├── api/          # Route routers (auth, projects, papers, chat, reviews, graphs, slides)
│   │   ├── core/         # Config, security, LLM wrapper integrations
│   │   ├── db/           # Session connectors (PG, Mongo, Neo4j, Chroma)
│   │   ├── models/       # Relational database models (SQLAlchemy)
│   │   └── services/     # Parsing, chunking, hybrid search, agents, graph service
│   ├── requirements.txt  # Python requirements list
│   └── run.py            # Development server starter
├── frontend/             # Next.js 15 App
│   ├── src/
│   │   ├── app/          # App Router & Stylesheet
│   │   ├── components/   # Dashboard, Projects panel, workspace, slide generator, canvas graph
│   │   └── store/        # Zustand state store with auth context
│   ├── package.json      # Node package requirements
│   └── tsconfig.json     # TS config parameters
├── docker-compose.yml    # Database stack containers launcher
├── .env.example          # Environment variables template
└── README.md             # This file
```

---

## 🚀 Setup & Launch Instructions

### 1. Full-Stack Docker Launch (Recommended)
Launch the entire system (Frontend, Backend, PostgreSQL, MongoDB, Neo4j, and ChromaDB) with a single command:
```bash
docker-compose up -d --build
```
- **Web App UI**: `http://localhost:3000`
- **FastAPI API & Docs**: `http://localhost:8000/docs`
- **Neo4j Dashboard**: `http://localhost:7474` (User: `neo4j`, Password: `researchpassword`)

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and fill in your LLM API keys:
```bash
cp .env.example .env
```
Ensure you provide at least one key (e.g., `GEMINI_API_KEY`, `OPENAI_API_KEY`).

### 3. Run FastAPI Backend
1. Create a virtual environment and activate it:
   ```bash
   cd backend
   python -m venv venv
   # On Windows:
   .\venv\Scripts\activate
   # On macOS/Linux:
   source venv/bin/activate
   ```
2. Install python packages:
   ```bash
   pip install -r requirements.txt
   ```
3. Run the development server:
   ```bash
   python run.py
   ```
The backend server runs on: `http://localhost:8000`. API documentation is available at `http://localhost:8000/docs`.

### 4. Run Next.js Frontend
1. Navigate to the frontend directory and install Node dependencies:
   ```bash
   cd frontend
   npm install
   ```
2. Launch the developer server:
   ```bash
   npm run dev
   ```
The frontend is hosted on: `http://localhost:3000`.

---

## 🧪 Verification & Testing
To run backend unit and pipeline tests:
```bash
cd backend
pytest
```
To check TypeScript compiling on the frontend:
```bash
cd frontend
npm run build
```
