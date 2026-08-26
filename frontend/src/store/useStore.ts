import { create } from "zustand";

const API_BASE = "http://localhost:8000/api/v1";

interface UserInfo {
  id: string;
  email: string;
  full_name: string;
  role: string;
}

interface ProjectInfo {
  id: string;
  name: string;
  description: string;
}

interface PaperInfo {
  id: string;
  title: string;
  authors: string;
  year: number;
  status: string;
  size_bytes: number;
}

interface Message {
  id: string;
  sender: string;
  content: string;
  citations?: Array<{
    paper_id: string;
    title: string;
    page: number;
    text: string;
  }>;
  created_at: string;
}

interface StoreState {
  token: string | null;
  user: UserInfo | null;
  projects: ProjectInfo[];
  currentProject: ProjectInfo | null;
  papers: PaperInfo[];
  conversations: any[];
  currentConversationId: string | null;
  messages: Message[];
  analytics: any | null;
  loading: boolean;
  error: string | null;
  
  // Actions
  init: () => void;
  setError: (msg: string | null) => void;
  login: (email: string, password: string) => Promise<boolean>;
  register: (email: string, password: string, fullName: string) => Promise<boolean>;
  logout: () => void;
  
  fetchProjects: () => Promise<void>;
  createProject: (name: string, description: string) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  setCurrentProject: (proj: ProjectInfo | null) => void;
  
  fetchPapers: (projectId: string) => Promise<void>;
  uploadPaper: (projectId: string, file: File) => Promise<void>;
  deletePaper: (paperId: string) => Promise<void>;
  
  fetchConversations: (projectId: string) => Promise<void>;
  createConversation: (projectId: string, title?: string) => Promise<string | null>;
  fetchMessages: (convId: string) => Promise<void>;
  sendMessage: (convId: string, query: string) => Promise<void>;
  
  fetchAnalytics: () => Promise<void>;
}

// Helper headers
export const getHeaders = (token: string | null) => {
  const h: any = { "Content-Type": "application/json" };
  if (token) {
    h["Authorization"] = `Bearer ${token}`;
  }
  return h;
};

export const useStore = create<StoreState>((set, get) => ({
  token: null,
  user: null,
  projects: [],
  currentProject: null,
  papers: [],
  conversations: [],
  currentConversationId: null,
  messages: [],
  analytics: null,
  loading: false,
  error: null,

  init: () => {
    if (typeof window !== "undefined") {
      const storedToken = localStorage.getItem("research_gpt_token");
      const storedUser = localStorage.getItem("research_gpt_user");
      if (storedToken && storedUser) {
        set({ token: storedToken, user: JSON.parse(storedUser) });
      }
    }
  },

  setError: (msg) => set({ error: msg }),

  login: async (email, password) => {
    set({ loading: true, error: null });
    try {
      const res = await fetch(`${API_BASE}/auth/login-json`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.detail || "Authentication failed.");
      }
      const data = await res.json();
      localStorage.setItem("research_gpt_token", data.access_token);
      localStorage.setItem("research_gpt_user", JSON.stringify(data.user));
      set({ token: data.access_token, user: data.user, loading: false });
      return true;
    } catch (err: any) {
      set({ error: err.message, loading: false });
      return false;
    }
  },

  register: async (email, password, fullName) => {
    set({ loading: true, error: null });
    try {
      const res = await fetch(`${API_BASE}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, full_name: fullName })
      });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.detail || "Registration failed.");
      }
      set({ loading: false });
      return true;
    } catch (err: any) {
      set({ error: err.message, loading: false });
      return false;
    }
  },

  logout: () => {
    localStorage.removeItem("research_gpt_token");
    localStorage.removeItem("research_gpt_user");
    set({ token: null, user: null, projects: [], currentProject: null, papers: [], conversations: [], messages: [] });
  },

  fetchProjects: async () => {
    const { token } = get();
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE}/projects/`, {
        headers: getHeaders(token)
      });
      if (res.ok) {
        const list = await res.json();
        set({ projects: list });
      }
    } catch (err) {
      console.error(err);
    }
  },

  createProject: async (name, description) => {
    const { token } = get();
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE}/projects/`, {
        method: "POST",
        headers: getHeaders(token),
        body: JSON.stringify({ name, description })
      });
      if (res.ok) {
        get().fetchProjects();
      }
    } catch (err) {
      console.error(err);
    }
  },

  deleteProject: async (id) => {
    const { token } = get();
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE}/projects/${id}`, {
        method: "DELETE",
        headers: getHeaders(token)
      });
      if (res.ok) {
        get().fetchProjects();
        if (get().currentProject?.id === id) {
          set({ currentProject: null });
        }
      }
    } catch (err) {
      console.error(err);
    }
  },

  setCurrentProject: (proj) => set({ currentProject: proj }),

  fetchPapers: async (projectId) => {
    const { token } = get();
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE}/papers/?project_id=${projectId}`, {
        headers: getHeaders(token)
      });
      if (res.ok) {
        const list = await res.json();
        set({ papers: list });
      }
    } catch (err) {
      console.error(err);
    }
  },

  uploadPaper: async (projectId, file) => {
    const { token } = get();
    if (!token) return;
    try {
      const formData = new FormData();
      formData.append("project_id", projectId);
      formData.append("file", file);

      const res = await fetch(`${API_BASE}/papers/upload`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}` }, // Form data should let browser set Content-Type boundaries
        body: formData
      });
      if (res.ok) {
        get().fetchPapers(projectId);
      }
    } catch (err) {
      console.error(err);
    }
  },

  deletePaper: async (paperId) => {
    const { token, currentProject } = get();
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE}/papers/${paperId}`, {
        method: "DELETE",
        headers: getHeaders(token)
      });
      if (res.ok && currentProject) {
        get().fetchPapers(currentProject.id);
      }
    } catch (err) {
      console.error(err);
    }
  },

  fetchConversations: async (projectId) => {
    const { token } = get();
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE}/chat/conversations?project_id=${projectId}`, {
        headers: getHeaders(token)
      });
      if (res.ok) {
        const list = await res.json();
        set({ conversations: list });
      }
    } catch (err) {
      console.error(err);
    }
  },

  createConversation: async (projectId, title) => {
    const { token } = get();
    if (!token) return null;
    try {
      const res = await fetch(`${API_BASE}/chat/conversations`, {
        method: "POST",
        headers: getHeaders(token),
        body: JSON.stringify({ project_id: projectId, title })
      });
      if (res.ok) {
        const data = await res.json();
        get().fetchConversations(projectId);
        return data.id;
      }
    } catch (err) {
      console.error(err);
    }
    return null;
  },

  fetchMessages: async (convId) => {
    const { token } = get();
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE}/chat/conversations/${convId}/messages`, {
        headers: getHeaders(token)
      });
      if (res.ok) {
        const list = await res.json();
        set({ messages: list, currentConversationId: convId });
      }
    } catch (err) {
      console.error(err);
    }
  },

  sendMessage: async (convId, query) => {
    const { token, messages } = get();
    if (!token) return;
    
    // Optimistic user update
    const tempUserMsg: Message = {
      id: Math.random().toString(),
      sender: "user",
      content: query,
      created_at: new Date().toISOString()
    };
    set({ messages: [...messages, tempUserMsg] });

    try {
      const res = await fetch(`${API_BASE}/chat/conversations/${convId}/query`, {
        method: "POST",
        headers: getHeaders(token),
        body: JSON.stringify({ query })
      });
      if (res.ok) {
        get().fetchMessages(convId);
        // Refresh conversations in case title was updated from default
        if (get().currentProject) {
          get().fetchConversations(get().currentProject!.id);
        }
      }
    } catch (err) {
      console.error(err);
    }
  },

  fetchAnalytics: async () => {
    const { token } = get();
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE}/analytics/dashboard`, {
        headers: getHeaders(token)
      });
      if (res.ok) {
        const data = await res.json();
        set({ analytics: data });
      }
    } catch (err) {
      console.error(err);
    }
  }
}));
