import { useState } from "react";
import {
  ArrowUpRight,
  FolderPlus,
  Files,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import {
  api,
  useStore,
  useData,
  date,
  errorText,
  go,
  type Project,
} from "@/store/useStore";
import { Dialog, Problem, Remove } from "./Shared";

export function ProjectForm({ close }: { close: () => void }) {
  const { mutate } = useData<Project[]>("projects/");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <Dialog title="New project" close={() => !busy && close()}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            const p = await api<Project>(
              "projects/",
              "POST",
              Object.fromEntries(new FormData(e.currentTarget)),
            );
            await mutate((items) => [p, ...(items || [])], false);
            close();
            go("projects/" + p.id);
          } catch (e) {
            setError(errorText(e));
            setBusy(false);
          }
        }}
      >
        <label>
          Project name
          <input
            name="name"
            placeholder="e.g. Climate adaptation"
            required
            maxLength={255}
            autoFocus
            pattern=".*\S.*"
          />
        </label>
        <label>
          Description <span className="muted">(optional)</span>
          <textarea
            name="description"
            placeholder="What are you studying?"
            rows={4}
          />
        </label>
        <Problem error={error} />
        <div className="end">
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={close}
          >
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            {busy ? "Creating…" : "Create project"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export function Create({ create }: { create: () => void }) {
  const { sample } = useStore();
  return sample ? null : (
    <button className="primary" onClick={create}>
      <Plus />
      New project
    </button>
  );
}

function Terrain({ index }: { index: number }) {
  const variants = [
    ["#e3ebff", "#526fd5"],
    ["#e3f4ed", "#25847b"],
    ["#f3e7ff", "#9259b5"],
  ];
  const [bg, ink] = variants[index % 3];
  return (
    <svg
      className="terrain"
      viewBox="0 0 400 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      style={{ background: bg, color: ink }}
    >
      {Array.from({ length: 38 }, (_, i) => {
        const points = Array.from({ length: 81 }, (_, j) => {
          const x = j * 5,
            phase = index * 1.84;
          const y =
            60 +
            i * 1.5 +
            Math.sin(j * 0.083 + phase + i * 0.043) * 30 +
            Math.cos(j * 0.13 + i * 0.067 + phase) * 16 +
            Math.sin(j * 0.24 + phase) * 4;
          return x + "," + y.toFixed(1);
        });
        return (
          <polyline
            key={i}
            fill="none"
            stroke="currentColor"
            strokeWidth=".8"
            opacity={0.42 + i * 0.013}
            points={points.join(" ")}
          />
        );
      })}
    </svg>
  );
}
export function ProjectGrid({
  projects,
  create,
  allowDelete = false,
}: {
  projects: Project[];
  create: () => void;
  allowDelete?: boolean;
}) {
  const { sample } = useStore();
  const [target, setTarget] = useState<Project>();
  const { mutate } = useData<Project[]>("projects/");
  if (!projects.length)
    return (
      <div className="blank">
        <FolderPlus />
        <h2>Start your first project</h2>
        <p>Group your papers by topic to ask questions and compare findings.</p>
        <Create create={create} />
      </div>
    );
  return (
    <div className="project-grid">
      {projects.map((project, i) => (
        <article key={project.id} className="project">
          <a href={"#projects/" + project.id}>
            <Terrain index={i} />
            <div>
              <div className="between">
                <h3 className="ellipsis">{project.name}</h3>
                <ArrowUpRight />
              </div>
              {allowDelete && <p>{project.description || "No description"}</p>}
              <div className="row muted">
                <Files />
                {project.paper_count}{" "}
                {project.paper_count === 1 ? "paper" : "papers"}
                <span>·</span>
                {date(project.created_at)}
              </div>
            </div>
          </a>
          {allowDelete && !sample && (
            <button
              className="icon"
              onClick={() => setTarget(project)}
              aria-label={"Delete " + project.name}
            >
              <Trash2 />
            </button>
          )}
        </article>
      ))}
      {target && (
        <Remove
          label="project"
          close={() => setTarget(undefined)}
          description={`All papers, conversations and generated work in “${target.name}” will be removed.`}
          remove={async () => {
            await api("projects/" + target.id, "DELETE");
            await mutate();
          }}
        />
      )}
    </div>
  );
}
export default function ProjectsView({
  projects,
  create,
}: {
  projects: Project[];
  create: () => void;
}) {
  const [filter, setFilter] = useState("");
  const results = projects.filter((p) =>
    p.name.toLowerCase().includes(filter.toLowerCase()),
  );
  return (
    <>
      <div className="between title">
        <h1>Projects</h1>
        {projects.length > 0 && <Create create={create} />}
      </div>
      {projects.length > 0 && (
        <div className="input filter">
          <Search />
          <input
            placeholder="Filter projects"
            aria-label="Filter projects"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>
      )}
      {filter && !results.length ? (
        <p>No matching projects.</p>
      ) : (
        <ProjectGrid projects={results} create={create} allowDelete />
      )}
    </>
  );
}
