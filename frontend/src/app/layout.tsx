"use client";

import { useEffect, useState } from "react";
import { useStore } from "@/store/useStore";
import { Folder, Home, Settings, ShieldAlert, LogOut, Loader2, BookOpen, User } from "lucide-react";
import "@/app/globals.css";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const { token, user, init, logout, projects, fetchProjects } = useStore();
  const [initialized, setInitialized] = useState(false);
  const [activeTab, setActiveTab] = useState("dashboard");
  const [showRegister, setShowRegister] = useState(false);
  
  // Auth Form states
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    init();
    setInitialized(true);
  }, [init]);

  useEffect(() => {
    if (token) {
      fetchProjects();
    }
  }, [token, fetchProjects]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    const { login } = useStore.getState();
    const success = await login(email, password);
    setAuthLoading(false);
    if (!success) {
      setAuthError(useStore.getState().error || "Login failed.");
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    const { register } = useStore.getState();
    const success = await register(email, password, fullName);
    setAuthLoading(false);
    if (success) {
      setShowRegister(false);
      setAuthError("Registration successful! Please login.");
    } else {
      setAuthError(useStore.getState().error || "Registration failed.");
    }
  };

  if (!initialized) {
    return (
      <html lang="en">
        <body className="bg-background flex items-center justify-center h-screen">
          <Loader2 className="w-8 h-8 text-brandBlue animate-spin" />
        </body>
      </html>
    );
  }

  return (
    <html lang="en">
      <body className="bg-background min-h-screen text-slate-100">
        {/* Soft Ambient glowing nodes */}
        <div className="ambient-glow bg-brandBlue top-0 left-0" />
        <div className="ambient-glow bg-brandPurple bottom-0 right-0" />

        {!token ? (
          /* Premium Futuristic Login / Register Portal */
          <div className="min-h-screen flex items-center justify-center p-4 relative z-10">
            <div className="glass-card w-full max-w-md p-8 rounded-2xl flex flex-col items-center">
              <div className="w-16 h-16 rounded-2xl bg-glow-gradient flex items-center justify-center border border-brandBlue/20 mb-6 shadow-[0_0_15px_rgba(0,229,255,0.2)] animate-float">
                <BookOpen className="w-8 h-8 text-brandBlue" />
              </div>
              <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-brandBlue to-brandPurple bg-clip-text text-transparent mb-1">
                ResearchGPT
              </h1>
              <p className="text-sm text-textSecondary mb-8 font-medium">Your AI Research Copilot</p>
              
              {authError && (
                <div className="w-full mb-4 p-3 rounded-lg bg-red-950/40 border border-red-500/30 text-red-300 text-xs text-center font-medium">
                  {authError}
                </div>
              )}

              <form className="w-full space-y-4" onSubmit={showRegister ? handleRegister : handleLogin}>
                {showRegister && (
                  <div>
                    <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider block mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Dr. Jane Doe"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="glass-input w-full px-4 py-2.5 rounded-lg text-sm"
                    />
                  </div>
                )}
                <div>
                  <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider block mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    placeholder="you@institution.edu"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="glass-input w-full px-4 py-2.5 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider block mb-1">Password</label>
                  <input
                    type="password"
                    required
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="glass-input w-full px-4 py-2.5 rounded-lg text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className={`w-full py-3 mt-4 rounded-lg font-bold text-sm text-black flex items-center justify-center gap-2 ${showRegister ? "btn-glow-purple text-white" : "btn-glow-blue"}`}
                >
                  {authLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin text-black" />
                  ) : showRegister ? (
                    "Create Academic Account"
                  ) : (
                    "Authorize & Enter"
                  )}
                </button>
              </form>

              <div className="mt-6 text-xs text-textSecondary">
                {showRegister ? (
                  <p>
                    Already have an account?{" "}
                    <button onClick={() => { setShowRegister(false); setAuthError(null); }} className="text-brandBlue font-semibold hover:underline">
                      Sign In
                    </button>
                  </p>
                ) : (
                  <p>
                    New researcher?{" "}
                    <button onClick={() => { setShowRegister(true); setAuthError(null); }} className="text-brandPurple font-semibold hover:underline">
                      Register Here
                    </button>
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Dashboard Workspace Layout */
          <div className="min-h-screen flex relative z-10">
            {/* Sidebar Navigation */}
            <aside className="w-64 glass-card border-r border-slate-800 flex flex-col justify-between p-6">
              <div className="space-y-8">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-glow-gradient flex items-center justify-center border border-brandBlue/10 shadow-[0_0_10px_rgba(0,229,255,0.1)]">
                    <BookOpen className="w-5 h-5 text-brandBlue" />
                  </div>
                  <div>
                    <h2 className="font-bold text-sm tracking-wide bg-gradient-to-r from-brandBlue to-brandPurple bg-clip-text text-transparent">
                      ResearchGPT
                    </h2>
                    <span className="text-[10px] text-textSecondary uppercase font-bold tracking-wider">
                      Copilot v1.0
                    </span>
                  </div>
                </div>

                <nav className="space-y-2">
                  <button
                    onClick={() => setActiveTab("dashboard")}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-semibold transition-all ${
                      activeTab === "dashboard"
                        ? "bg-brandBlue/10 text-brandBlue border-l-2 border-brandBlue"
                        : "text-textSecondary hover:bg-slate-800/40 hover:text-slate-100"
                    }`}
                  >
                    <Home className="w-4 h-4" />
                    Dashboard
                  </button>
                  <button
                    onClick={() => setActiveTab("projects")}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-semibold transition-all ${
                      activeTab === "projects" || activeTab.startsWith("project-workspace")
                        ? "bg-brandPurple/10 text-brandPurple border-l-2 border-brandPurple"
                        : "text-textSecondary hover:bg-slate-800/40 hover:text-slate-100"
                    }`}
                  >
                    <Folder className="w-4 h-4" />
                    Projects ({projects.length})
                  </button>
                  {user?.role === "admin" && (
                    <button
                      onClick={() => setActiveTab("admin")}
                      className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-semibold transition-all ${
                        activeTab === "admin"
                          ? "bg-red-500/10 text-red-400 border-l-2 border-red-500"
                          : "text-textSecondary hover:bg-slate-800/40 hover:text-slate-100"
                      }`}
                    >
                      <ShieldAlert className="w-4 h-4" />
                      Admin Control
                    </button>
                  )}
                </nav>
              </div>

              <div className="space-y-4">
                <div className="flex items-center gap-3 px-2">
                  <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-xs font-bold text-brandBlue border border-slate-700">
                    {user?.full_name?.charAt(0).toUpperCase() || "R"}
                  </div>
                  <div className="truncate max-w-[130px]">
                    <p className="text-xs font-bold text-slate-200 truncate">{user?.full_name}</p>
                    <span className="text-[9px] text-textSecondary uppercase font-bold tracking-wider">{user?.role}</span>
                  </div>
                </div>
                
                <button
                  onClick={logout}
                  className="w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-xs font-bold text-red-400/80 hover:text-red-400 hover:bg-red-950/20 transition-all border border-transparent hover:border-red-950/40"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Logout Session
                </button>
              </div>
            </aside>

            {/* Main Page Area */}
            <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
              <header className="h-16 border-b border-slate-800/40 flex items-center justify-end px-8 glass-card">
                <div className="flex items-center gap-4 text-xs font-medium text-textSecondary">
                  <span>Connection: <span className="text-green-400 font-bold">Online</span></span>
                  <div className="h-3 w-[1px] bg-slate-700" />
                  <span>Host: <span className="text-brandBlue">FastAPI v1.0</span></span>
                </div>
              </header>
              <div className="p-8 flex-1 relative">
                {activeTab === "dashboard" && <DashboardView onNavigate={(tab) => setActiveTab(tab)} />}
                {activeTab === "projects" && <ProjectsView onNavigate={(tab) => setActiveTab(tab)} />}
                {activeTab.startsWith("project-workspace") && (
                  <ProjectWorkspaceView projectId={activeTab.split(":")[1]} onBack={() => setActiveTab("projects")} />
                )}
                {activeTab === "admin" && <AdminView />}
              </div>
            </main>
          </div>
        )}
      </body>
    </html>
  );
}

// Deferred placeholder components
import DashboardView from "@/components/DashboardView";
import ProjectsView from "@/components/ProjectsView";
import ProjectWorkspaceView from "@/components/ProjectWorkspaceView";
import AdminView from "@/components/AdminView";
