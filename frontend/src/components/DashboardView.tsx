"use client";

import { useEffect } from "react";
import { useStore } from "@/store/useStore";
import { BarChart3, Database, Cpu, Calendar, FileText, Layers, MessageSquare, ArrowRight } from "lucide-react";

export default function DashboardView({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const { analytics, fetchAnalytics, loading } = useStore();

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const summary = analytics?.summary || {
    total_projects: 0,
    total_papers: 0,
    total_conversations: 0,
    total_queries: 0
  };

  const visuals = analytics?.visuals || {
    methods: [],
    datasets: [],
    keywords: [],
    publication_years: []
  };

  return (
    <div className="space-y-8 animate-float">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-100">Research Overview</h1>
        <p className="text-sm text-textSecondary mt-1">
          Aggregated analytics across your projects, research papers, and copilot interactions.
        </p>
      </div>

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {[
          { title: "Active Projects", value: summary.total_projects, icon: Layers, color: "text-brandPurple", bg: "bg-brandPurple/10", border: "border-brandPurple/20" },
          { title: "Uploaded Papers", value: summary.total_papers, icon: FileText, color: "text-brandBlue", bg: "bg-brandBlue/10", border: "border-brandBlue/20" },
          { title: "Chat Conversations", value: summary.total_conversations, icon: MessageSquare, color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/20" },
          { title: "Queries Asked", value: summary.total_queries, icon: Cpu, color: "text-amber-400", bg: "bg-amber-500/10", border: "border-amber-500/20" }
        ].map((card, i) => (
          <div key={i} className={`glass-card p-6 rounded-xl border ${card.border} flex items-center justify-between hover:scale-[1.02] transition-transform`}>
            <div>
              <p className="text-xs text-textSecondary uppercase font-bold tracking-wider">{card.title}</p>
              <h3 className="text-3xl font-black mt-2 text-slate-100">{card.value}</h3>
            </div>
            <div className={`w-12 h-12 rounded-xl ${card.bg} flex items-center justify-center`}>
              <card.icon className={`w-6 h-6 ${card.color}`} />
            </div>
          </div>
        ))}
      </div>

      {/* Visual Analytics Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Core Methodologies & Datasets */}
        <div className="glass-card p-6 rounded-xl space-y-6">
          <div className="flex items-center gap-2 border-b border-slate-800/40 pb-4">
            <Cpu className="w-5 h-5 text-brandBlue" />
            <h2 className="text-lg font-bold text-slate-200">Top Research Methodologies</h2>
          </div>
          
          <div className="space-y-4">
            {visuals.methods.map((m: any, idx: number) => (
              <div key={idx} className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded bg-slate-800 flex items-center justify-center text-xs font-bold text-brandBlue border border-slate-700">
                    {idx + 1}
                  </span>
                  <span className="text-sm font-semibold text-slate-300">{m.name}</span>
                </div>
                <div className="flex items-center gap-4 flex-1 justify-end ml-4">
                  <div className="w-32 bg-slate-800 h-2 rounded-full overflow-hidden hidden sm:block">
                    <div 
                      className="bg-brandBlue h-full rounded-full" 
                      style={{ width: `${Math.min(100, (m.value / (summary.total_papers || 1)) * 100)}%` }} 
                    />
                  </div>
                  <span className="text-xs font-bold text-textSecondary uppercase tracking-wider">{m.value} papers</span>
                </div>
              </div>
            ))}
            {visuals.methods.length === 0 && (
              <p className="text-sm text-textSecondary">Upload papers to analyze methodologies.</p>
            )}
          </div>
        </div>

        {/* Evaluated Datasets */}
        <div className="glass-card p-6 rounded-xl space-y-6">
          <div className="flex items-center gap-2 border-b border-slate-800/40 pb-4">
            <Database className="w-5 h-5 text-brandPurple" />
            <h2 className="text-lg font-bold text-slate-200">Common Evaluation Databases</h2>
          </div>

          <div className="space-y-4">
            {visuals.datasets.map((d: any, idx: number) => (
              <div key={idx} className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded bg-slate-800 flex items-center justify-center text-xs font-bold text-brandPurple border border-slate-700">
                    {idx + 1}
                  </span>
                  <span className="text-sm font-semibold text-slate-300">{d.name}</span>
                </div>
                <span className="text-xs font-bold text-textSecondary uppercase tracking-wider">{d.value} runs</span>
              </div>
            ))}
            {visuals.datasets.length === 0 && (
              <p className="text-sm text-textSecondary">Upload papers to index evaluation datasets.</p>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Research Keywords tag cloud */}
        <div className="glass-card p-6 rounded-xl space-y-6">
          <div className="flex items-center gap-2 border-b border-slate-800/40 pb-4">
            <BarChart3 className="w-5 h-5 text-emerald-400" />
            <h2 className="text-lg font-bold text-slate-200">Domain Research Areas</h2>
          </div>
          
          <div className="flex flex-wrap gap-2.5">
            {visuals.keywords.map((kw: any, idx: number) => (
              <span 
                key={idx} 
                className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-slate-800/60 border border-slate-700 text-slate-300 hover:border-brandBlue/30 hover:text-brandBlue cursor-default transition-all"
              >
                {kw.text} <span className="text-[10px] text-textSecondary ml-1">({kw.value})</span>
              </span>
            ))}
            {visuals.keywords.length === 0 && (
              <p className="text-sm text-textSecondary">No keywords detected yet.</p>
            )}
          </div>
        </div>

        {/* Publication Timeline */}
        <div className="glass-card p-6 rounded-xl space-y-6">
          <div className="flex items-center gap-2 border-b border-slate-800/40 pb-4">
            <Calendar className="w-5 h-5 text-amber-400" />
            <h2 className="text-lg font-bold text-slate-200">Publication Year Distribution</h2>
          </div>

          <div className="flex items-end justify-between h-32 pt-4 px-2">
            {visuals.publication_years.map((y: any, idx: number) => {
              const maxCount = Math.max(...visuals.publication_years.map((item: any) => item.count), 1);
              const pct = (y.count / maxCount) * 100;
              return (
                <div key={idx} className="flex flex-col items-center flex-1 space-y-2">
                  <span className="text-[10px] font-bold text-brandBlue">{y.count}</span>
                  <div className="w-8 bg-slate-800 rounded-t overflow-hidden flex items-end h-20">
                    <div 
                      className="w-full bg-gradient-to-t from-brandBlue to-brandPurple rounded-t" 
                      style={{ height: `${pct}%` }} 
                    />
                  </div>
                  <span className="text-[10px] font-bold text-textSecondary">{y.year}</span>
                </div>
              );
            })}
            {visuals.publication_years.length === 0 && (
              <p className="text-sm text-textSecondary w-full text-center">No publications indexed.</p>
            )}
          </div>
        </div>
      </div>

      {/* Quick Action Navigation CTA */}
      <div className="glass-card p-6 rounded-xl flex flex-col sm:flex-row items-center justify-between border-brandBlue/10 bg-glow-gradient">
        <div>
          <h3 className="font-extrabold text-slate-100">Ready to explore research?</h3>
          <p className="text-xs text-textSecondary mt-0.5">Create a project workspace and drag-and-drop your papers to start indexing.</p>
        </div>
        <button 
          onClick={() => onNavigate("projects")}
          className="mt-4 sm:mt-0 px-5 py-2.5 rounded-lg text-xs font-bold text-black btn-glow-blue flex items-center gap-2"
        >
          Go to Workspace
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
