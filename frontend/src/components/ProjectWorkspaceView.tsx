"use client";

import { useEffect, useState, useRef } from "react";
import { useStore, getHeaders } from "@/store/useStore";
import { 
  ArrowLeft, MessageSquare, BookOpen, Layers, Sparkles, Database, FileText, 
  Upload, Trash2, Send, Download, Loader2, Edit3, Save, ZoomIn, Play 
} from "lucide-react";

export default function ProjectWorkspaceView({ projectId, onBack }: { projectId: string; onBack: () => void }) {
  const { 
    currentProject, papers, conversations, messages, fetchPapers, fetchConversations, 
    fetchMessages, createConversation, sendMessage, uploadPaper, deletePaper 
  } = useStore();

  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState<"chat" | "review" | "graph" | "slides">("chat");

  useEffect(() => {
    if (projectId) {
      fetchPapers(projectId);
      fetchConversations(projectId);
    }
  }, [projectId, fetchPapers, fetchConversations]);

  return (
    <div className="space-y-6 h-[calc(100vh-120px)] flex flex-col min-w-0">
      {/* Workspace Header */}
      <div className="flex items-center justify-between border-b border-slate-800/40 pb-4">
        <div className="flex items-center gap-3">
          <button 
            onClick={onBack}
            className="p-2 rounded-lg border border-slate-850 hover:bg-slate-800 text-textSecondary hover:text-slate-100"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <span className="text-[10px] text-brandBlue uppercase font-bold tracking-wider">Research Folder</span>
            <h1 className="text-xl font-extrabold text-slate-100">{currentProject?.name}</h1>
          </div>
        </div>

        {/* Tab Selection */}
        <div className="flex bg-slate-900/60 p-1 rounded-xl border border-slate-800/40">
          {[
            { id: "chat", label: "Paper Chat", icon: MessageSquare },
            { id: "review", label: "Literature Studio", icon: Sparkles },
            { id: "graph", label: "Knowledge Graph", icon: Database },
            { id: "slides", label: "Slides Generator", icon: Layers }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveWorkspaceTab(tab.id as any)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                activeWorkspaceTab === tab.id
                  ? "bg-slate-800 text-brandBlue shadow-sm"
                  : "text-textSecondary hover:text-slate-200"
              }`}
            >
              <tab.icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Panels */}
      <div className="flex-1 min-h-0 relative">
        {activeWorkspaceTab === "chat" && <ChatAndLibraryPanel projectId={projectId} />}
        {activeWorkspaceTab === "review" && <ReviewStudioPanel projectId={projectId} />}
        {activeWorkspaceTab === "graph" && <GraphStudioPanel projectId={projectId} />}
        {activeWorkspaceTab === "slides" && <SlidesPresentationPanel projectId={projectId} />}
      </div>
    </div>
  );
}

// ==========================================
// 1. CHAT & LIBRARY PANEL
// ==========================================
function ChatAndLibraryPanel({ projectId }: { projectId: string }) {
  const { 
    papers, conversations, messages, uploadPaper, deletePaper, 
    createConversation, fetchMessages, sendMessage 
  } = useStore();

  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [uploading, setUploading] = useState(false);
  const [activePaperForReading, setActivePaperForReading] = useState<any | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (conversations.length > 0 && !activeConvId) {
      setActiveConvId(conversations[0].id);
      fetchMessages(conversations[0].id);
    }
  }, [conversations, activeConvId, fetchMessages]);

  const handleSelectConv = (id: string) => {
    setActiveConvId(id);
    fetchMessages(id);
  };

  const handleCreateConv = async () => {
    const newId = await createConversation(projectId);
    if (newId) {
      setActiveConvId(newId);
      fetchMessages(newId);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim() || !activeConvId) return;
    const currentQuery = query;
    setQuery("");
    await sendMessage(activeConvId, currentQuery);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    await uploadPaper(projectId, file);
    setUploading(false);
  };

  // Triggers visual citation preview on the right panel
  const handleCitationClick = async (citation: any) => {
    setActivePaperForReading({
      id: citation.paper_id,
      title: citation.title,
      highlightPage: citation.page,
      highlightText: citation.text
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-full min-h-0">
      {/* Sidebar: Conversations & Library list */}
      <div className="lg:col-span-3 flex flex-col gap-4 h-full min-h-0 border-r border-slate-800/40 pr-4">
        {/* Paper Library Upload Section */}
        <div className="glass-card p-4 rounded-xl flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">Indexed Papers ({papers.length})</h3>
            <button 
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-brandBlue transition-colors border border-slate-700"
            >
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            </button>
            <input 
              type="file" 
              ref={fileInputRef} 
              onChange={handleFileUpload} 
              accept=".pdf,.docx,.txt" 
              className="hidden" 
            />
          </div>

          <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
            {papers.map((p) => (
              <div 
                key={p.id} 
                className={`p-2.5 rounded-lg border text-left flex items-start justify-between gap-2 group cursor-pointer ${
                  activePaperForReading?.id === p.id 
                    ? "bg-brandPurple/5 border-brandPurple/40" 
                    : "bg-slate-900/40 border-slate-850 hover:bg-slate-800/20"
                }`}
                onClick={() => setActivePaperForReading(p)}
              >
                <div className="truncate flex-1">
                  <p className="text-xs font-semibold text-slate-200 truncate">{p.title}</p>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-textSecondary">
                    {p.status}
                  </span>
                </div>
                <button
                  onClick={(e) => { e.stopPropagation(); deletePaper(p.id); if (activePaperForReading?.id === p.id) setActivePaperForReading(null); }}
                  className="text-textSecondary hover:text-red-400 opacity-0 group-hover:opacity-100 p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            {papers.length === 0 && (
              <p className="text-[11px] text-textSecondary text-center py-4">Drag PDFs here to start.</p>
            )}
          </div>
        </div>

        {/* Chats History list */}
        <div className="glass-card p-4 rounded-xl flex-1 flex flex-col min-h-0 gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">Conversation Logs</h3>
            <button 
              onClick={handleCreateConv}
              className="text-[10px] font-bold text-brandBlue hover:underline"
            >
              + New Chat
            </button>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 pr-1">
            {conversations.map((c) => (
              <button
                key={c.id}
                onClick={() => handleSelectConv(c.id)}
                className={`w-full p-2.5 rounded-lg text-left text-xs font-semibold truncate border ${
                  activeConvId === c.id
                    ? "bg-brandBlue/10 border-brandBlue/30 text-brandBlue font-bold"
                    : "bg-slate-900/40 border-slate-850 hover:bg-slate-800/30 text-textSecondary hover:text-slate-200"
                }`}
              >
                {c.title}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Mid: Interactive Chat Panel */}
      <div className="lg:col-span-5 flex flex-col h-full min-h-0 glass-card rounded-xl p-4">
        {/* Messages Stream */}
        <div className="flex-1 overflow-y-auto space-y-4 pr-2 pb-4">
          {messages.map((m) => (
            <div key={m.id} className={`flex ${m.sender === "user" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] p-3.5 rounded-xl text-sm leading-relaxed ${
                m.sender === "user" 
                  ? "bg-brandBlue text-black font-semibold rounded-br-none" 
                  : "bg-slate-900 border border-slate-800 text-slate-100 rounded-bl-none space-y-3"
              }`}>
                <p className="whitespace-pre-line">{m.content}</p>
                
                {/* Citations badges */}
                {m.sender === "assistant" && m.citations && m.citations.length > 0 && (
                  <div className="pt-2 border-t border-slate-800 flex flex-wrap gap-2">
                    {m.citations.map((cit, idx) => (
                      <button
                        key={idx}
                        onClick={() => handleCitationClick(cit)}
                        className="px-2 py-1 bg-slate-850 hover:bg-brandBlue/20 border border-slate-700 hover:border-brandBlue/50 text-[10px] text-brandBlue font-bold rounded flex items-center gap-1 transition-all"
                      >
                        <FileText className="w-3 h-3" />
                        [{idx + 1}] {cit.title.slice(0, 15)}... (p.{cit.page})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
          {messages.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-center p-8">
              <MessageSquare className="w-10 h-10 text-brandBlue opacity-30 mb-2" />
              <p className="text-sm font-semibold text-slate-400">Ask any query on uploaded papers</p>
              <p className="text-xs text-textSecondary mt-1 max-w-xs">Enter your thesis question below. The copilot indexes details with active citations.</p>
            </div>
          )}
        </div>

        {/* Input Bar */}
        <form onSubmit={handleSend} className="flex gap-2 pt-3 border-t border-slate-800">
          <input
            type="text"
            placeholder={activeConvId ? "Query methodologies, results, or data splits..." : "Please initialize a chat session..."}
            disabled={!activeConvId}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="glass-input flex-1 px-4 py-2.5 rounded-lg text-sm"
          />
          <button
            type="submit"
            disabled={!activeConvId || !query.trim()}
            className="p-2.5 rounded-lg text-black bg-brandBlue btn-glow-blue disabled:opacity-50 disabled:pointer-events-none"
          >
            <Send className="w-4 h-4 text-black" />
          </button>
        </form>
      </div>

      {/* Right: PDF Reader / Selected paper details viewer */}
      <div className="lg:col-span-4 glass-card rounded-xl p-4 flex flex-col h-full min-h-0">
        {activePaperForReading ? (
          <PaperInteractiveReader paper={activePaperForReading} onClose={() => setActivePaperForReading(null)} />
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center p-8">
            <BookOpen className="w-10 h-10 text-brandPurple opacity-30 mb-2" />
            <p className="text-sm font-semibold text-slate-400">Interactive Document Viewer</p>
            <p className="text-xs text-textSecondary mt-1 max-w-xs">Select a paper or click an assistant citation from the chat stream to open full paragraphs, coordinates, and highlighting.</p>
          </div>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------
// Sub-Panel: Dynamic Document Reader
// ------------------------------------------
function PaperInteractiveReader({ paper, onClose, highlightPage, highlightText }: { paper: any; onClose: () => void; highlightPage?: number; highlightText?: string }) {
  const [details, setDetails] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [currentViewPage, setCurrentViewPage] = useState(1);
  const { token } = useStore();

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`http://localhost:8000/api/v1/papers/${paper.id}/details`, {
          headers: getHeaders(token)
        });
        if (res.ok) {
          const data = await res.json();
          setDetails(data);
          // If citation jump page is given, open that
          if (paper.highlightPage) {
            setCurrentViewPage(paper.highlightPage);
          }
        }
      } catch (err) {
        console.error(err);
      }
      setLoading(false);
    }
    load();
  }, [paper, token]);

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-brandPurple" />
      </div>
    );
  }

  const metadata = details?.parsed_details?.metadata || {};
  const sections = details?.parsed_details?.sections || [];
  const pagesCount = details?.parsed_details?.pages_count || 1;

  return (
    <div className="h-full flex flex-col min-h-0 space-y-4">
      {/* Title Header */}
      <div className="flex items-start justify-between border-b border-slate-800 pb-2">
        <div className="truncate pr-4">
          <h3 className="font-extrabold text-slate-200 truncate text-sm">{details?.title || paper.title}</h3>
          <span className="text-[10px] text-brandPurple font-bold">Metadata Synthesized</span>
        </div>
        <button onClick={onClose} className="text-textSecondary hover:text-slate-100 text-xs font-bold">Close</button>
      </div>

      {/* Tabs inner: Metadata vs Page Viewer */}
      <div className="flex-1 overflow-y-auto space-y-4 pr-1 text-xs">
        {/* Citation Highlight Indicator */}
        {paper.highlightText && (
          <div className="p-3 bg-brandBlue/10 border border-brandBlue/30 text-brandBlue rounded-lg font-medium animate-pulse">
            <p className="font-bold text-[10px] uppercase tracking-wider mb-1">Source Paragraph Highlight (Page {paper.highlightPage}):</p>
            <p className="italic leading-relaxed">&ldquo;{paper.highlightText}&rdquo;</p>
          </div>
        )}

        {/* Structured Meta Fields card */}
        <div className="glass-card p-4 rounded-lg space-y-3 bg-slate-950/20 border border-slate-850">
          <p className="font-bold text-slate-300">Methodology Outline:</p>
          <p className="text-textSecondary leading-relaxed">{metadata.methodology || "No outline available."}</p>
          
          <p className="font-bold text-slate-300 mt-2">Datasets Evaluated:</p>
          <p className="text-textSecondary leading-relaxed">{metadata.datasets || "Not specified."}</p>

          <p className="font-bold text-slate-300 mt-2">Metrics Achieved:</p>
          <p className="text-textSecondary leading-relaxed">{metadata.metrics || "Not specified."}</p>
        </div>

        {/* Outline Section navigation */}
        <div className="space-y-2">
          <p className="font-bold text-slate-300">Document Sections Outline:</p>
          <div className="grid grid-cols-2 gap-2">
            {sections.map((sect: any, index: number) => (
              <div 
                key={index} 
                className="p-2 rounded bg-slate-900 border border-slate-850 flex items-center justify-between text-[10px]"
              >
                <span className="font-semibold text-slate-300 truncate">{sect.name}</span>
                <span className="text-brandBlue font-bold">Page {sect.start_page}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ==========================================
// 2. LITERATURE REVIEW STUDIO
// ==========================================
function ReviewStudioPanel({ projectId }: { projectId: string }) {
  const { papers, token } = useStore();
  const [selectedPaperIds, setSelectedPaperIds] = useState<string[]>([]);
  const [topic, setTopic] = useState("");
  const [style, setStyle] = useState("Academic");
  const [logs, setLogs] = useState<string[]>([]);
  const [generating, setGenerating] = useState(false);
  const [generatedReview, setGeneratedReview] = useState<any | null>(null);

  const togglePaperSelection = (pid: string) => {
    if (selectedPaperIds.includes(pid)) {
      setSelectedPaperIds(selectedPaperIds.filter(id => id !== pid));
    } else {
      setSelectedPaperIds([...selectedPaperIds, pid]);
    }
  };

  const handleGenerate = async () => {
    if (!topic.trim()) return;
    if (selectedPaperIds.length === 0) return;

    setGenerating(true);
    setLogs(["Initializing Orchestrator Agent..."]);
    
    // Simulate live agent feedback delays
    const logTimeline = [
      "Invoking Paper Reader Agent: scanning Claim structures...",
      "Methodology Analyst: extracting math models and structures...",
      "Dataset Expert: compiling datasets, splits, and baseline metrics...",
      "Critique Agent: evaluating flaws, claims, and limitations...",
      "Research Gap Agent: outlining controversial theories and directions...",
      "Literature Review Agent: structuring final markdown report..."
    ];

    let tIndex = 0;
    const interval = setInterval(() => {
      if (tIndex < logTimeline.length) {
        setLogs(prev => [...prev, logTimeline[tIndex]]);
        tIndex++;
      } else {
        clearInterval(interval);
      }
    }, 1500);

    try {
      const res = await fetch(`http://localhost:8000/api/v1/reviews/generate`, {
        method: "POST",
        headers: getHeaders(token),
        body: JSON.stringify({
          project_id: projectId,
          paper_ids: selectedPaperIds,
          topic: topic,
          style: style
        })
      });
      clearInterval(interval);
      if (res.ok) {
        const data = await res.json();
        setLogs(prev => [...prev, "Review generated successfully. Fetching report document..."]);
        
        // Fetch complete review text
        const revRes = await fetch(`http://localhost:8000/api/v1/reviews/${data.review_id}`, {
          headers: getHeaders(token)
        });
        if (revRes.ok) {
          const revData = await revRes.json();
          setGeneratedReview(revData);
        }
      } else {
        const err = await res.json();
        setLogs(prev => [...prev, `Error: ${err.detail || "Synthesis failed."}`]);
      }
    } catch (e: any) {
      clearInterval(interval);
      setLogs(prev => [...prev, `Error: ${e.message}`]);
    }
    setGenerating(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-full min-h-0">
      {/* Left Settings & Logs */}
      <div className="lg:col-span-4 flex flex-col gap-4 h-full min-h-0 pr-4 border-r border-slate-800/40">
        <div className="glass-card p-4 rounded-xl space-y-4">
          <h3 className="text-sm font-bold text-slate-200">Synthesis Context Configuration</h3>
          
          <div className="space-y-2">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">1. Focus Topic</label>
            <input
              type="text"
              placeholder="e.g. Robustness in RAG vector search"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="glass-input w-full px-3 py-2 rounded-lg text-xs"
            />
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">2. Review Style</label>
            <select
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              className="glass-input w-full px-3 py-2 rounded-lg text-xs"
            >
              <option value="Academic">Academic Paper Layout</option>
              <option value="Short">Executive Summary Outline</option>
              <option value="Detailed">Technical Breakdown Analysis</option>
            </select>
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">3. Select Papers to Compare</label>
            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {papers.map((p) => (
                <button
                  key={p.id}
                  onClick={() => togglePaperSelection(p.id)}
                  className={`w-full p-2 rounded text-left text-xs font-semibold truncate border flex items-center justify-between ${
                    selectedPaperIds.includes(p.id)
                      ? "bg-brandPurple/10 border-brandPurple/30 text-brandPurple"
                      : "bg-slate-900 border-slate-850 text-textSecondary"
                  }`}
                >
                  <span className="truncate">{p.title}</span>
                  {selectedPaperIds.includes(p.id) && <span className="text-[9px] font-black uppercase text-brandPurple">Selected</span>}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={handleGenerate}
            disabled={generating || !topic.trim() || selectedPaperIds.length === 0}
            className="w-full py-2.5 rounded-lg text-xs font-bold text-black btn-glow-blue flex items-center justify-center gap-2"
          >
            {generating ? <Loader2 className="w-4.5 h-4.5 animate-spin" /> : <Play className="w-4 h-4 text-black" />}
            Trigger LangGraph Reviewer
          </button>
        </div>

        {/* Live Logs panel */}
        {(generating || logs.length > 0) && (
          <div className="glass-card p-4 rounded-xl flex-1 flex flex-col min-h-0 bg-slate-950/40 border border-slate-850">
            <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Agent Execution Traces</h4>
            <div className="flex-1 overflow-y-auto font-mono text-[10px] text-green-400 space-y-1.5 pr-1">
              {logs.map((log, idx) => (
                <div key={idx} className="leading-normal flex items-start gap-1">
                  <span className="text-textSecondary select-none">&gt;</span>
                  <span>{log}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Right Generated Markdown Viewer */}
      <div className="lg:col-span-8 glass-card rounded-xl p-6 flex flex-col h-full min-h-0">
        {generatedReview ? (
          <div className="h-full flex flex-col min-h-0 space-y-4">
            {/* Download/Export buttons */}
            <div className="flex items-center justify-between border-b border-slate-850 pb-3">
              <div>
                <h3 className="font-extrabold text-slate-200">{generatedReview.topic}</h3>
                <p className="text-[10px] text-textSecondary uppercase font-bold tracking-wider mt-0.5">Style: {generatedReview.style} Review</p>
              </div>
              <div className="flex gap-2">
                {["docx", "pdf", "markdown"].map((fmt) => (
                  <a
                    key={fmt}
                    href={`http://localhost:8000/api/v1/reviews/${generatedReview.review_id}/export?format=${fmt}`}
                    download
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 flex items-center gap-1.5 transition-colors border border-slate-750"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {fmt.toUpperCase()}
                  </a>
                ))}
              </div>
            </div>

            {/* Markdown Body */}
            <div className="flex-1 overflow-y-auto pr-2 text-slate-300 space-y-4 font-normal text-sm leading-relaxed whitespace-pre-wrap select-text">
              {generatedReview.markdown_content}
            </div>
          </div>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center p-8">
            <Sparkles className="w-12 h-12 text-brandBlue opacity-30 mb-2 animate-pulse" />
            <h3 className="font-bold text-slate-300">Literature Review Synthesis Studio</h3>
            <p className="text-xs text-textSecondary mt-1 max-w-md">Configure your research topic, choose multiple papers, and trigger the multi-agent pipeline to generate comprehensive, publication-grade literature reviews with comparisons, trends, limitations, and future steps.</p>
          </div>
        )}
      </div>
    </div>
  );
}

// ==========================================
// 3. KNOWLEDGE GRAPH EXPLORER
// ==========================================
function GraphStudioPanel({ projectId }: { projectId: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [graphData, setGraphData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [selectedNode, setSelectedNode] = useState<any | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const { token } = useStore();

  useEffect(() => {
    async function fetchGraph() {
      setLoading(true);
      try {
        const res = await fetch(`http://localhost:8000/api/v1/graphs/?project_id=${projectId}`, {
          headers: getHeaders(token)
        });
        if (res.ok) {
          const data = await res.json();
          setGraphData(data);
        }
      } catch (err) {
        console.error(err);
      }
      setLoading(false);
    }
    fetchGraph();
  }, [projectId, token]);

  // Render nodes on HTML5 Canvas using a lightweight force-directed physics layout
  useEffect(() => {
    if (!graphData || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Node & Edge structures with canvas position parameters
    let nodes = graphData.nodes.map((n: any) => ({
      ...n,
      x: Math.random() * (canvas.width - 100) + 50,
      y: Math.random() * (canvas.height - 100) + 50,
      vx: 0,
      vy: 0,
      radius: n.label === "Paper" ? 22 : 14
    }));

    const nodeMap = new Map();
    nodes.forEach((n: any) => nodeMap.set(n.id, n));

    const edges = graphData.edges.map((e: any) => ({
      ...e,
      sourceNode: nodeMap.get(e.source),
      targetNode: nodeMap.get(e.target)
    })).filter((e: any) => e.sourceNode && e.targetNode);

    let animationFrameId: number;
    let isDragging = false;
    let draggedNode: any = null;

    // Physics constants
    const repulsion = 1200;
    const attraction = 0.035;
    const centerAttraction = 0.015;
    const damping = 0.85;

    const runSimulation = () => {
      // 1. Repulsion between all nodes
      for (let i = 0; i < nodes.length; i++) {
        const n1 = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const n2 = nodes[j];
          const dx = n2.x - n1.x;
          const dy = n2.y - n1.y;
          const distSq = dx * dx + dy * dy + 0.1;
          const dist = Math.sqrt(distSq);
          
          if (dist < 250) {
            const force = repulsion / distSq;
            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;
            
            n1.vx -= fx;
            n1.vy -= fy;
            n2.vx += fx;
            n2.vy += fy;
          }
        }
      }

      // 2. Attraction along edges
      edges.forEach((e: any) => {
        const n1 = e.sourceNode;
        const n2 = e.targetNode;
        const dx = n2.x - n1.x;
        const dy = n2.y - n1.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 0.1;
        
        // Target rest length = 120px
        const force = (dist - 120) * attraction;
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;

        n1.vx += fx;
        n1.vy += fy;
        n2.vx -= fx;
        n2.vy -= fy;
      });

      // 3. Center gravity force
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      nodes.forEach((n: any) => {
        n.vx += (cx - n.x) * centerAttraction;
        n.vy += (cy - n.y) * centerAttraction;
      });

      // 4. Update coordinates
      nodes.forEach((n: any) => {
        if (n === draggedNode) return;
        n.vx *= damping;
        n.vy *= damping;
        n.x += n.vx;
        n.y += n.vy;
        
        // Keep bounds
        n.x = Math.max(n.radius, Math.min(canvas.width - n.radius, n.x));
        n.y = Math.max(n.radius, Math.min(canvas.height - n.radius, n.y));
      });

      // 5. Drawing Loop
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Draw Edges
      ctx.lineWidth = 1.2;
      edges.forEach((e: any) => {
        ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
        ctx.beginPath();
        ctx.moveTo(e.sourceNode.x, e.sourceNode.y);
        ctx.lineTo(e.targetNode.x, e.targetNode.y);
        ctx.stroke();

        // Edge label text midpoint
        const midX = (e.sourceNode.x + e.targetNode.x) / 2;
        const midY = (e.sourceNode.y + e.targetNode.y) / 2;
        ctx.font = "8px monospace";
        ctx.fillStyle = "rgba(148, 163, 184, 0.4)";
        ctx.textAlign = "center";
        ctx.fillText(e.type, midX, midY - 2);
      });

      // Draw Nodes
      nodes.forEach((n: any) => {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius, 0, 2 * Math.PI);
        
        // Colorful accent borders matching labels
        let color = "#94A3B8";
        if (n.label === "Paper") color = "#00E5FF";
        else if (n.label === "Method") color = "#D500F9";
        else if (n.label === "Dataset") color = "#10B981";
        else if (n.label === "Author") color = "#F59E0B";

        // Highlight matching queries
        const isMatch = searchQuery && n.properties?.name?.toLowerCase().includes(searchQuery.toLowerCase());
        const isSelected = selectedNode?.id === n.id;

        ctx.fillStyle = isSelected ? color : "rgba(17, 23, 38, 0.9)";
        ctx.strokeStyle = color;
        ctx.lineWidth = isMatch ? 4.5 : 2;
        ctx.fill();
        ctx.stroke();

        // Add node title text
        ctx.font = "bold 9px 'Inter', sans-serif";
        ctx.fillStyle = isSelected ? "#090D1A" : "#F8FAFC";
        ctx.textAlign = "center";
        const labelText = n.properties?.name || n.properties?.title || n.label;
        const truncated = labelText.length > 10 ? labelText.slice(0, 8) + ".." : labelText;
        ctx.fillText(truncated, n.x, n.y + 3);

        // Small tag above node representing entity type
        if (isSelected) {
          ctx.font = "8px monospace";
          ctx.fillStyle = color;
          ctx.fillText(n.label.toUpperCase(), n.x, n.y - n.radius - 4);
        }
      });

      animationFrameId = requestAnimationFrame(runSimulation);
    };

    runSimulation();

    // Mouse interactions (Dragging & Clicks)
    const handleMouseDown = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      // Find if clicked node
      for (const n of nodes) {
        const dist = Math.sqrt((n.x - mx) ** 2 + (n.y - my) ** 2);
        if (dist <= n.radius) {
          isDragging = true;
          draggedNode = n;
          setSelectedNode(n);
          break;
        }
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging || !draggedNode) return;
      const rect = canvas.getBoundingClientRect();
      draggedNode.x = e.clientX - rect.left;
      draggedNode.y = e.clientY - rect.top;
    };

    const handleMouseUp = () => {
      isDragging = false;
      draggedNode = null;
    };

    canvas.addEventListener("mousedown", handleMouseDown);
    canvas.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);

    return () => {
      cancelAnimationFrame(animationFrameId);
      canvas.removeEventListener("mousedown", handleMouseDown);
      canvas.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [graphData, selectedNode, searchQuery]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-full min-h-0">
      {/* Visual Canvas Node field */}
      <div className="lg:col-span-8 flex flex-col h-full min-h-0 glass-card rounded-xl p-4 relative">
        <div className="flex items-center justify-between border-b border-slate-850 pb-3 mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-200">Interactive Research Map</h3>
            <p className="text-[10px] text-textSecondary uppercase font-bold tracking-wider">Drag nodes to explore entities</p>
          </div>
          <input
            type="text"
            placeholder="Search nodes..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="glass-input px-3 py-1.5 rounded-lg text-xs w-48"
          />
        </div>

        <div className="flex-1 bg-slate-950/40 rounded-lg relative overflow-hidden border border-slate-900 flex items-center justify-center">
          {loading ? (
            <Loader2 className="w-8 h-8 animate-spin text-brandBlue" />
          ) : graphData && graphData.nodes?.length > 0 ? (
            <canvas 
              ref={canvasRef} 
              width={750} 
              height={450} 
              className="cursor-grab active:cursor-grabbing w-full h-full"
            />
          ) : (
            <p className="text-xs text-textSecondary">Upload documents to extract graph entity relationships.</p>
          )}
        </div>
      </div>

      {/* Right details sidebar panel */}
      <div className="lg:col-span-4 glass-card rounded-xl p-4 flex flex-col h-full min-h-0 space-y-4">
        {selectedNode ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div>
                <span className="text-[9px] font-bold uppercase tracking-wider text-brandBlue">{selectedNode.label} Node</span>
                <h4 className="font-extrabold text-slate-100">{selectedNode.properties?.name || selectedNode.properties?.title || selectedNode.label}</h4>
              </div>
              <button 
                onClick={() => setSelectedNode(null)}
                className="text-xs font-bold text-textSecondary hover:text-slate-100"
              >
                Clear
              </button>
            </div>
            
            <div className="space-y-3 text-xs bg-slate-900/60 p-4 rounded-lg border border-slate-850">
              <h5 className="font-bold text-slate-300">Entity Details:</h5>
              <div className="space-y-2 text-textSecondary leading-normal">
                {Object.entries(selectedNode.properties || {}).map(([k, v]: any) => (
                  <div key={k} className="flex justify-between">
                    <span className="capitalize text-slate-400 font-medium">{k.replace("_", " ")}:</span>
                    <span className="font-bold text-slate-200 max-w-[180px] truncate">{String(v)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center p-8">
            <Database className="w-10 h-10 text-brandBlue opacity-30 mb-2" />
            <p className="text-sm font-semibold text-slate-400">Node Properties Inspector</p>
            <p className="text-xs text-textSecondary mt-1 max-w-xs">Click on any entity in the network model (e.g. Paper, Author, Method, Dataset) to inspect properties and graph connections.</p>
          </div>
        )}
      </div>
    </div>
  );
}

// ==========================================
// 4. SLIDES GENERATOR PRESENTATION PANEL
// ==========================================
function SlidesPresentationPanel({ projectId }: { projectId: string }) {
  const { papers, token } = useStore();
  const [selectedPaperIds, setSelectedPaperIds] = useState<string[]>([]);
  const [slideTitle, setSlideTitle] = useState("");
  const [generating, setGenerating] = useState(false);
  const [presentation, setPresentation] = useState<any | null>(null);
  const [selectedSlideIndex, setSelectedSlideIndex] = useState(0);
  const [editTitle, setEditTitle] = useState("");
  const [editText, setEditText] = useState("");

  const togglePaperSelection = (pid: string) => {
    if (selectedPaperIds.includes(pid)) {
      setSelectedPaperIds(selectedPaperIds.filter(id => id !== pid));
    } else {
      setSelectedPaperIds([...selectedPaperIds, pid]);
    }
  };

  const handleGenerate = async () => {
    if (!slideTitle.trim() || selectedPaperIds.length === 0) return;
    setGenerating(true);
    try {
      const res = await fetch(`http://localhost:8000/api/v1/slides/generate`, {
        method: "POST",
        headers: getHeaders(token),
        body: JSON.stringify({
          project_id: projectId,
          paper_ids: selectedPaperIds,
          title: slideTitle
        })
      });
      if (res.ok) {
        const data = await res.json();
        setPresentation(data);
        setSelectedSlideIndex(0);
        if (data.slides.length > 0) {
          setEditTitle(data.slides[0].title);
          setEditText(data.slides[0].text);
        }
      }
    } catch (err) {
      console.error(err);
    }
    setGenerating(false);
  };

  const handleSlideSelect = (idx: number) => {
    setSelectedSlideIndex(idx);
    const slide = presentation.slides[idx];
    setEditTitle(slide.title);
    setEditText(slide.text);
  };

  const handleSaveSlide = async () => {
    if (!presentation) return;
    const updatedSlides = [...presentation.slides];
    updatedSlides[selectedSlideIndex] = {
      ...updatedSlides[selectedSlideIndex],
      title: editTitle,
      text: editText
    };
    
    // Save to server
    try {
      const res = await fetch(`http://localhost:8000/api/v1/slides/${presentation.presentation_id}`, {
        method: "PUT",
        headers: getHeaders(token),
        body: JSON.stringify({
          title: presentation.title,
          slides: updatedSlides
        })
      });
      if (res.ok) {
        setPresentation({ ...presentation, slides: updatedSlides });
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-full min-h-0">
      {/* Left Settings Panel */}
      <div className="lg:col-span-3 glass-card p-4 rounded-xl flex flex-col gap-4 h-full min-h-0 border-r border-slate-800/40">
        <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">Slide Configuration</h3>
        
        <div className="space-y-2">
          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Presentation Title</label>
          <input
            type="text"
            placeholder="e.g. Robust Machine Learning baselines"
            value={slideTitle}
            onChange={(e) => setSlideTitle(e.target.value)}
            className="glass-input w-full px-3 py-2 rounded-lg text-xs"
          />
        </div>

        <div className="space-y-2">
          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Source Documents</label>
          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
            {papers.map((p) => (
              <button
                key={p.id}
                onClick={() => togglePaperSelection(p.id)}
                className={`w-full p-2 rounded text-left text-xs font-semibold truncate border flex items-center justify-between ${
                  selectedPaperIds.includes(p.id)
                    ? "bg-brandBlue/10 border-brandBlue/30 text-brandBlue"
                    : "bg-slate-900 border-slate-850 text-textSecondary"
                }`}
              >
                <span className="truncate">{p.title}</span>
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={handleGenerate}
          disabled={generating || !slideTitle.trim() || selectedPaperIds.length === 0}
          className="w-full py-2.5 rounded-lg text-xs font-bold text-black btn-glow-blue flex items-center justify-center gap-1.5"
        >
          {generating && <Loader2 className="w-4 h-4 animate-spin" />}
          Generate Slide Deck
        </button>
      </div>

      {/* Mid: Slide Deck List & Details */}
      <div className="lg:col-span-9 flex flex-col h-full min-h-0 gap-6">
        {presentation ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-full min-h-0">
            {/* Widescreen slides sidebar list preview */}
            <div className="lg:col-span-4 flex flex-col gap-3 overflow-y-auto pr-2">
              {presentation.slides.map((s: any, idx: number) => (
                <div
                  key={idx}
                  onClick={() => handleSlideSelect(idx)}
                  className={`p-3 rounded-lg border text-left cursor-pointer transition-all space-y-1 ${
                    selectedSlideIndex === idx
                      ? "bg-slate-800 border-brandBlue"
                      : "bg-slate-900 border-slate-850 hover:bg-slate-800/40"
                  }`}
                >
                  <span className="text-[9px] uppercase font-bold text-textSecondary tracking-wider">Slide {idx + 1} ({s.layout})</span>
                  <h4 className="text-xs font-extrabold text-slate-200 truncate">{s.title}</h4>
                </div>
              ))}
            </div>

            {/* Slide Editor Panel */}
            <div className="lg:col-span-8 flex flex-col gap-4 h-full min-h-0 glass-card rounded-xl p-6">
              <div className="flex items-center justify-between border-b border-slate-855 pb-2">
                <span className="text-xs font-bold text-slate-300">Edit Selected Slide Content</span>
                <div className="flex gap-2">
                  <button
                    onClick={handleSaveSlide}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 flex items-center gap-1 border border-slate-700"
                  >
                    <Save className="w-3.5 h-3.5 text-brandBlue" />
                    Save Slide Text
                  </button>
                  <a
                    href={`http://localhost:8000/api/v1/slides/${presentation.presentation_id}/export`}
                    download
                    className="px-3 py-1.5 rounded-lg text-xs font-bold text-black btn-glow-blue flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export PPTX
                  </a>
                </div>
              </div>

              {/* Text Fields Editor inputs */}
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Slide Title</label>
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="glass-input w-full px-4 py-2.5 rounded-lg text-sm font-semibold"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Slide Text (Enter lists line-by-line)</label>
                  <textarea
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    rows={6}
                    className="glass-input w-full px-4 py-2.5 rounded-lg text-sm font-normal leading-relaxed resize-none"
                  />
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center p-8 glass-card rounded-xl">
            <Layers className="w-12 h-12 text-brandBlue opacity-30 mb-2 animate-pulse" />
            <h3 className="font-bold text-slate-300">Slide Presentation Generator</h3>
            <p className="text-xs text-textSecondary mt-1 max-w-md font-medium">Select multiple papers and define a slide topic to compile formatted PPTX decks. Edit slide points, slide types, and export slide layout models directly.</p>
          </div>
        )}
      </div>
    </div>
  );
}
