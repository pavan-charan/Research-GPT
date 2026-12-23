import { create } from "zustand";
import useSWR from "swr";

type User = { id: string; email: string; full_name: string; role: string };
type Account = { user: User; access_token: string };
export type Project = {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  paper_count: number;
};
export type Paper = {
  id: string;
  project_id: string;
  title: string;
  authors: string | null;
  status: string;
  year: number | null;
  size_bytes: number;
  created_at: string;
  error_message?: string | null;
};
export type Details = {
  parsed_details: null | {
    pages: { page_number: number; text: string }[];
    metadata: Record<string, string | null>;
  };
};
export type Citation = {
  marker?: number;
  paper_id: string;
  title: string;
  page: number;
  text: string;
};
export type Message = {
  id: string;
  sender: string;
  content: string;
  citations?: Citation[];
};
export type Graph = {
  nodes: { id: string; label: string; properties: { name: string } }[];
  edges: { source: string; target: string; type: string }[];
};
export type Analytics = {
  recent_papers: Paper[];
  summary: {
    total_papers: number;
    total_projects: number;
    total_conversations: number;
    total_queries: number;
    ai_configured: boolean;
  };
  visuals: {
    methods: { name: string; value: number }[];
    datasets: { name: string; value: number }[];
    keywords: { text: string; value: number }[];
    publication_years: { year: string; count: number }[];
  };
};

type Session = {
  account: Account | null;
  sample: boolean;
  ready: boolean;
  notice: string;
  init: () => void;
  enter: (a: Account) => void;
  explore: () => void;
  logout: (notice?: string) => void;
};
const tokenKey = "research_gpt_token",
  userKey = "research_gpt_user";
export const useStore = create<Session>((set) => ({
  account: null,
  sample: false,
  ready: false,
  notice: "",
  init() {
    try {
      const access_token = localStorage.getItem(tokenKey);
      const user = JSON.parse(localStorage.getItem(userKey) || "null");
      if (access_token && user?.id && user.email)
        set({ account: { user, access_token } });
      else if (sessionStorage.getItem("research_sample")) set({ sample: true });
    } catch {
      set({
        notice: "Your previous session could not be restored. Sign in again.",
      });
    } finally {
      set({ ready: true });
    }
  },
  enter(account) {
    try {
      localStorage.setItem(tokenKey, account.access_token);
      localStorage.setItem(userKey, JSON.stringify(account.user));
    } catch {
      /* Session still works in this tab. */
    }
    set({ account, sample: false, notice: "" });
  },
  explore() {
    try {
      sessionStorage.setItem("research_sample", "1");
    } catch {}
    set({ sample: true, notice: "" });
  },
  logout(notice = "") {
    try {
      localStorage.removeItem(tokenKey);
      localStorage.removeItem(userKey);
      sessionStorage.removeItem("research_sample");
    } catch {}
    history.replaceState(null, "", location.pathname);
    set({ account: null, sample: false, notice });
  },
}));

function base() {
  const url =
    process.env.NEXT_PUBLIC_API_URL ||
    `${location.protocol}//${location.hostname}:8000`;
  return url.replace(/\/(api\/v1\/?)?$/, "") + "/api/v1/";
}
export const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong. Please retry.";
async function request(path: string, method: string, body?: unknown) {
  const { account, logout, sample } = useStore.getState();
  if (sample) throw new Error("Sign in to save changes in your own workspace.");
  const headers: Record<string, string> = {};
  if (account) headers.Authorization = "Bearer " + account.access_token;
  const form = body instanceof FormData;
  if (body && !form) headers["Content-Type"] = "application/json";
  let response: Response;
  try {
    response = await fetch(base() + path, {
      method,
      headers,
      body: form ? body : JSON.stringify(body),
    });
  } catch {
    throw new Error(
      "Couldn’t reach the research server. Check the connection and try again.",
    );
  }
  if (!response.ok) {
    if (
      response.status === 401 &&
      account &&
      account === useStore.getState().account
    )
      logout("Session expired. Please sign in again.");
    const { detail } = await response.json().catch(() => ({}));
    throw new Error(
      typeof detail === "string"
        ? detail
        : detail?.[0]?.msg || "Request failed. Please try again.",
    );
  }
  return response;
}
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  if (useStore.getState().sample && method === "GET") {
    const { sampleData } = await import("./sample");
    return sampleData(path) as T;
  }
  return (await request(path, method, body)).json();
}
export async function authenticate(
  email: string,
  password: string,
  full_name?: string,
) {
  const credentials = { email: email.trim(), password };
  if (full_name)
    await api("auth/register", "POST", {
      ...credentials,
      full_name: full_name.trim(),
    });
  useStore
    .getState()
    .enter(await api<Account>("auth/login-json", "POST", credentials));
}
export async function download(path: string, filename: string) {
  const url = URL.createObjectURL(await (await request(path, "GET")).blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function useData<T>(
  path: string | null,
  refreshInterval?: (data?: T) => number,
) {
  return useSWR<T>(path, (key: string) => api<T>(key), {
    shouldRetryOnError: false,
    refreshInterval,
    dedupingInterval: 600,
  });
}
export const paperPath = (id: string) => "papers/?project_id=" + id;
export const date = (value: string) =>
  new Date(
    /Z$|[+-]\d\d:\d\d$/.test(value) ? value : value + "Z",
  ).toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export const pending = (p: Paper) =>
  !["completed", "failed"].includes(p.status);
export const go = (path: string) => {
  location.hash = path;
};
