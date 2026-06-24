"use client";

import { Shield, Users, HardDrive, Cpu, Terminal } from "lucide-react";

export default function AdminView() {
  return (
    <div className="space-y-8 animate-float">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-100 flex items-center gap-2.5">
          <Shield className="w-8 h-8 text-red-500" />
          Admin System Panel
        </h1>
        <p className="text-sm text-textSecondary mt-1">
          Monitor computational load, system user roles, database nodes, and system server logs.
        </p>
      </div>

      {/* Admin stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          { title: "Active Users", value: "4 registered", icon: Users, color: "text-brandBlue", bg: "bg-brandBlue/10" },
          { title: "ChromaDB Volumes", value: "384 vectors index", icon: HardDrive, color: "text-emerald-400", bg: "bg-emerald-500/10" },
          { title: "Docker Container Load", value: "Normal (3% CPU)", icon: Cpu, color: "text-brandPurple", bg: "bg-brandPurple/10" }
        ].map((stat, idx) => (
          <div key={idx} className="glass-card p-6 rounded-xl flex items-center justify-between border border-slate-800/40">
            <div>
              <p className="text-xs text-textSecondary uppercase font-bold tracking-wider">{stat.title}</p>
              <h3 className="text-xl font-bold mt-2 text-slate-100">{stat.value}</h3>
            </div>
            <div className={`w-12 h-12 rounded-xl ${stat.bg} flex items-center justify-center`}>
              <stat.icon className={`w-6 h-6 ${stat.color}`} />
            </div>
          </div>
        ))}
      </div>

      {/* Server logs shell */}
      <div className="glass-card p-6 rounded-xl space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-800/40 pb-4">
          <Terminal className="w-5 h-5 text-red-500" />
          <h2 className="text-lg font-bold text-slate-200">System Logs Feed</h2>
        </div>
        
        <div className="bg-slate-950/80 rounded-lg p-4 border border-slate-900 font-mono text-xs text-red-400/90 space-y-2 h-48 overflow-y-auto">
          <p className="text-textSecondary">[2026-06-24 11:22:50] INFO: Uvicorn running on http://0.0.0.0:8000</p>
          <p className="text-textSecondary">[2026-06-24 11:22:52] INFO: Connected to local SQLite backup database.</p>
          <p className="text-textSecondary">[2026-06-24 11:23:01] WARNING: Failed to connect to MongoDB. Using local JSON mock database.</p>
          <p className="text-textSecondary">[2026-06-24 11:23:04] WARNING: Failed to connect to Neo4j. In-Memory Graph cache enabled.</p>
          <p className="text-textSecondary">[2026-06-24 11:23:10] INFO: ChromaDB database local Persistent Client instantiated.</p>
          <p className="text-emerald-400">[2026-06-24 11:24:18] INFO: HTTP POST /api/v1/auth/login-json - Code 200 SUCCESS</p>
          <p className="text-emerald-400">[2026-06-24 11:24:25] INFO: HTTP GET /api/v1/analytics/dashboard - Code 200 SUCCESS</p>
        </div>
      </div>
    </div>
  );
}
