"use client";

import { useState } from "react";
import { useStore } from "@/store/useStore";
import { Folder, Plus, Trash2, ArrowRight, X, Loader2 } from "lucide-react";

export default function ProjectsView({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const { projects, createProject, deleteProject, setCurrentProject } = useStore();
  const [showModal, setShowModal] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [projectDesc, setProjectDesc] = useState("");
  const [loading, setLoading] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectName.trim()) return;
    
    setLoading(true);
    await createProject(projectName, projectDesc);
    setLoading(false);
    
    setProjectName("");
    setProjectDesc("");
    setShowModal(false);
  };

  const handleOpen = (proj: any) => {
    setCurrentProject(proj);
    onNavigate(`project-workspace:${proj.id}`);
  };

  return (
    <div className="space-y-8 animate-float">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-100">Projects Workspace</h1>
          <p className="text-sm text-textSecondary mt-1">
            Organize research papers, agent configurations, and literature summaries.
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="px-4 py-2.5 rounded-lg text-xs font-bold text-black btn-glow-blue flex items-center gap-2"
        >
          <Plus className="w-4 h-4 text-black" />
          Create New Project
        </button>
      </div>

      {/* Projects Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {projects.map((proj) => (
          <div 
            key={proj.id} 
            className="glass-card p-6 rounded-xl border border-slate-800/60 flex flex-col justify-between hover:border-brandPurple/30 transition-colors group relative"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-lg bg-brandPurple/10 border border-brandPurple/20 flex items-center justify-center text-brandPurple group-hover:scale-105 transition-transform">
                  <Folder className="w-5 h-5" />
                </div>
                <button
                  onClick={() => deleteProject(proj.id)}
                  className="text-textSecondary hover:text-red-400 p-1.5 rounded-md hover:bg-red-500/10 opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-200 truncate">{proj.name}</h3>
                <p className="text-xs text-textSecondary mt-2 line-clamp-2 h-8">
                  {proj.description || "No description provided."}
                </p>
              </div>
            </div>
            
            <button
              onClick={() => handleOpen(proj)}
              className="mt-6 w-full py-2.5 rounded-lg border border-slate-700 hover:border-brandPurple bg-slate-800/40 text-xs font-bold flex items-center justify-center gap-2 hover:bg-brandPurple/5 hover:text-brandPurple transition-all"
            >
              Open Project
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}

        {projects.length === 0 && (
          <div className="col-span-full py-16 text-center glass-card rounded-xl border border-dashed border-slate-700">
            <Folder className="w-12 h-12 text-textSecondary mx-auto mb-4 opacity-50" />
            <h3 className="font-bold text-slate-300">No projects created yet</h3>
            <p className="text-xs text-textSecondary mt-1">Get started by creating your first research project.</p>
            <button
              onClick={() => setShowModal(true)}
              className="mt-6 px-4 py-2.5 rounded-lg text-xs font-bold text-black btn-glow-blue inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4 text-black" />
              New Project
            </button>
          </div>
        )}
      </div>

      {/* Creation Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="glass-card w-full max-w-md p-6 rounded-xl space-y-6 relative border border-slate-850">
            <button
              onClick={() => setShowModal(false)}
              className="absolute top-4 right-4 text-textSecondary hover:text-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
            <div>
              <h2 className="text-lg font-bold text-slate-200">Start Research Project</h2>
              <p className="text-xs text-textSecondary">Initialize a workspace to collect papers and chats.</p>
            </div>
            
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider block mb-1">Project Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Neural Machine Translation"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  className="glass-input w-full px-4 py-2.5 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider block mb-1">Description</label>
                <textarea
                  placeholder="Summarize your research goals or objectives..."
                  value={projectDesc}
                  onChange={(e) => setProjectDesc(e.target.value)}
                  rows={3}
                  className="glass-input w-full px-4 py-2.5 rounded-lg text-sm resize-none"
                />
              </div>
              <div className="flex gap-3 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2.5 rounded-lg border border-slate-700 text-xs font-bold hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2.5 rounded-lg text-xs font-bold text-black btn-glow-blue flex items-center gap-1.5"
                >
                  {loading && <Loader2 className="w-3 h-3 animate-spin text-black" />}
                  Create Folder
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
