"use client";
import { useEffect, useState } from "react";
import { SWRConfig } from "swr";
import {
  PanelLeft,
  LayoutDashboard,
  FolderClosed,
  FolderOpen,
  Search,
  ShieldCheck,
  LogOut,
  ChevronRight,
  Compass,
  X,
  Plus,
} from "lucide-react";
import { useStore, useData, type Project, go } from "@/store/useStore";
import { Busy, Brand, Dialog, Problem } from "@/components/Shared";
import SignIn from "@/components/SignIn";
import DashboardView from "@/components/DashboardView";
import ProjectsView, { ProjectForm } from "@/components/ProjectsView";
import ProjectWorkspaceView from "@/components/ProjectWorkspaceView";
import AdminView from "@/components/AdminView";

export default function Page() {
  const { ready, account, init, sample } = useStore();
  useEffect(() => {
    init();
  }, [init]);
  if (!ready)
    return (
      <div className="page-loading">
        <Busy />
      </div>
    );
  if (!account && !sample) return <SignIn />;
  return (
    <SWRConfig
      key={account?.user.id || "demo"}
      value={{ provider: () => new Map(), revalidateOnFocus: false }}
    >
      <Shell />
    </SWRConfig>
  );
}
function Shell() {
  const { logout, account, sample } = useStore();
  const user = account?.user;
  const { data: projects, error, mutate } = useData<Project[]>("projects/");
  const [route, setRoute] = useState(() => window.location.hash.slice(1));
  const [nav, setNav] = useState(false),
    [collapsed, setCollapsed] = useState(false);
  const [search, setSearch] = useState(false),
    [filter, setFilter] = useState(""),
    [creating, setCreating] = useState(false);
  const [, id, tab] = route.split("/");
  const project = projects?.find((p) => p.id === id);
  const admin = route === "admin" && user?.role === "admin";
  const isProjects = route.startsWith("projects");
  useEffect(() => {
    const navigate = () => {
      setRoute(location.hash.slice(1));
      setNav(false);
      setSearch(false);
      window.scrollTo(0, 0);
    };
    const keys = (e: KeyboardEvent) => {
      if (e.key === "Escape") setNav(false);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setFilter("");
        setSearch(true);
      }
    };
    window.addEventListener("hashchange", navigate);
    window.addEventListener("keydown", keys);
    return () => {
      window.removeEventListener("hashchange", navigate);
      window.removeEventListener("keydown", keys);
    };
  }, []);
  const name = user?.full_name || user?.email || "Sample workspace";
  const create = () => setCreating(true);
  return (
    <div
      className={`shell ${nav ? "drawer" : ""} ${collapsed ? "collapsed" : ""}`}
    >
      {nav && (
        <button
          className="shade"
          aria-label="Dismiss navigation"
          onClick={() => setNav(false)}
        />
      )}
      <aside>
        <div className="between">
          <Brand />
          <button
            className="icon mobile"
            aria-label="Close navigation"
            onClick={() => setNav(false)}
          >
            <X />
          </button>
        </div>
        <nav onClick={() => setNav(false)}>
          <a
            className={!isProjects && !admin ? "selected" : ""}
            href="#overview"
          >
            <LayoutDashboard />
            Overview
          </a>
          <a
            className={isProjects && !project ? "selected" : ""}
            href="#projects"
          >
            <FolderOpen />
            Projects<span className="count">{projects?.length}</span>
          </a>
          {user?.role === "admin" && (
            <a className={admin ? "selected" : ""} href="#admin">
              <ShieldCheck />
              Admin
            </a>
          )}
          <div className="between recent-title">
            Recent projects
            {!sample && (
              <button
                className="icon"
                aria-label="Add project"
                onClick={create}
              >
                <Plus />
              </button>
            )}
          </div>
          {projects?.slice(0, 6).map((p, i) => (
            <a
              key={p.id}
              href={`#projects/${p.id}`}
              className={p.id === id ? "selected" : ""}
            >
              <FolderClosed className={"color" + (i % 3)} />
              <span className="ellipsis">{p.name}</span>
            </a>
          ))}
        </nav>
        {sample && (
          <div className="sample-notice">
            <Compass />
            <strong>Sample workspace</strong>
            <p>
              Explore example papers. Sign in to upload and save your own work.
            </p>
            <button className="link" onClick={() => logout()}>
              Back to sign in <ChevronRight />
            </button>
          </div>
        )}
        <div className="profile">
          <span className="avatar">{sample ? "S" : name[0].toUpperCase()}</span>
          <div className="ellipsis">
            <strong>{sample ? "Guest" : name}</strong>
            <small>{user?.email || "Preview mode"}</small>
          </div>
          <button
            className="icon"
            aria-label="Sign out"
            title="Sign out"
            onClick={() => logout()}
          >
            <LogOut />
          </button>
        </div>
      </aside>
      <main className="app-main">
        <header>
          <button
            className="icon"
            aria-label="Toggle navigation"
            onClick={() =>
              matchMedia("(max-width: 960px)").matches
                ? setNav(!nav)
                : setCollapsed(!collapsed)
            }
          >
            <PanelLeft />
          </button>
          <span className="crumb">
            <a href={isProjects ? "#projects" : "#overview"}>
              {isProjects ? "Projects" : "Workspace"}
            </a>
            <ChevronRight />
          </span>
          <strong className="ellipsis">
            {project?.name ||
              (admin ? "Admin" : isProjects ? "All projects" : "Overview")}
          </strong>
          <button
            className="header-search"
            onClick={() => {
              setFilter("");
              setSearch(true);
            }}
            aria-label="Search projects"
          >
            <Search />
            <span>Search projects</span>
            <kbd>Ctrl K</kbd>
          </button>
        </header>
        <div className="content" key={id || route}>
          {error ? (
            <Problem error={error} retry={() => mutate()} />
          ) : !projects ? (
            <Busy />
          ) : project ? (
            <ProjectWorkspaceView project={project} tab={tab} />
          ) : isProjects ? (
            <ProjectsView projects={projects} create={create} />
          ) : admin ? (
            <AdminView />
          ) : (
            <DashboardView projects={projects} create={create} />
          )}
        </div>
      </main>
      {creating && <ProjectForm close={() => setCreating(false)} />}
      {search && (
        <Dialog title="Search projects" close={() => setSearch(false)}>
          <div className="input">
            <Search />
            <input
              autoFocus
              placeholder="Search by name or description"
              aria-label="Search by name or description"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </div>
          <div className="results">
            {projects
              ?.filter((p) =>
                (p.name + " " + (p.description || ""))
                  .toLowerCase()
                  .includes(filter.toLowerCase()),
              )
              .map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setSearch(false);
                    go("projects/" + p.id);
                  }}
                >
                  <FolderClosed />
                  {p.name}
                </button>
              ))}
          </div>
        </Dialog>
      )}
    </div>
  );
}
