import { useState, useRef } from "react";
import {
  BookOpen,
  MessagesSquare,
  Network,
  FileText,
  Presentation,
  Upload,
  Trash2,
  FileUp,
  LoaderCircle,
} from "lucide-react";
import { useSWRConfig } from "swr";
import {
  api,
  useData,
  useStore,
  pending,
  errorText,
  paperPath,
  type Project,
  type Paper,
} from "@/store/useStore";
import { Busy, Problem, PaperRow, Remove } from "./Shared";
import Reader from "./Reader";
import Chat from "./Chat";
import ResearchMap from "./ResearchMap";
import Studio from "./Studio";

const tabs = [
  { id: "papers", label: "Papers", Icon: BookOpen },
  { id: "chat", label: "Chat", Icon: MessagesSquare },
  { id: "graph", label: "Knowledge graph", Icon: Network },
  { id: "reviews", label: "Literature reviews", Icon: FileText },
  { id: "slides", label: "Slides", Icon: Presentation },
];
export default function ProjectWorkspaceView({
  project,
  tab,
}: {
  project: Project;
  tab?: string;
}) {
  const { sample } = useStore();
  const { id } = project;
  const active = tabs.find((t) => t.id === tab)?.id || "papers";
  const { mutate } = useSWRConfig();
  const papers = useData<Paper[]>(paperPath(id), (data) =>
    data?.some(pending) ? 1500 : 0,
  );
  const [reading, setReading] = useState<Paper>(),
    [target, setTarget] = useState<Paper>();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const ready = papers.data?.filter((p) => p.status === "completed") || [];
  async function refresh() {
    await Promise.all([
      papers.mutate(),
      mutate("projects/"),
      mutate("analytics/dashboard"),
    ]);
  }
  async function upload(files: FileList | null) {
    if (!files?.length || busy || sample) return;
    const batch = Array.from(files);
    setBusy(true);
    setError("");
    const failures: string[] = [];
    for (const item of batch) {
      const data = new FormData();
      data.append("file", item);
      data.append("project_id", id);
      try {
        await api("papers/upload", "POST", data);
      } catch (e) {
        failures.push(item.name + " — " + errorText(e));
      }
    }
    if (file.current) file.current.value = "";
    await refresh();
    setError(failures.join(" "));
    setBusy(false);
  }
  return (
    <>
      <div className="between title">
        <div>
          <h1>{project.name}</h1>
          <p>{project.description || "Project workspace"}</p>
        </div>
        {!sample && (
          <>
            <input
              hidden
              multiple
              type="file"
              ref={file}
              accept=".txt,.pdf,.docx"
              aria-label="Select papers"
              onChange={(e) => upload(e.target.files)}
            />
            <button
              className="primary"
              disabled={busy}
              onClick={() => file.current?.click()}
            >
              {busy ? <LoaderCircle className="spin" /> : <Upload />}
              {busy ? "Uploading…" : "Upload papers"}
            </button>
          </>
        )}
      </div>
      <div className="tabs">
        {tabs.map(({ id: key, label, Icon }) => (
          <a
            key={key}
            href={`#projects/${id}/${key}`}
            aria-label={label}
            aria-current={active === key ? "page" : undefined}
          >
            <Icon />
            <span className="tab-name">{label}</span>
            <span className="tab-short">
              {key === "graph"
                ? "Graph"
                : key === "reviews"
                  ? "Reviews"
                  : label}
            </span>
          </a>
        ))}
      </div>
      <Problem error={error} />
      {papers.error ? (
        <Problem error={papers.error} retry={() => papers.mutate()} />
      ) : !papers.data ? (
        <Busy />
      ) : active === "papers" ? (
        <>
          {!sample && (
            <button
              className="dropzone"
              disabled={busy}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                upload(e.dataTransfer.files);
              }}
              onClick={() => file.current?.click()}
            >
              <FileUp />
              <span>
                <strong>
                  Drop papers here or <span className="link">browse files</span>
                </strong>
                <small>PDF, DOCX, or UTF-8 text</small>
              </span>
            </button>
          )}
          <h2 className="section-title">
            Project papers <span className="muted">{papers.data.length}</span>
          </h2>
          {papers.data.length ? (
            <div className="box">
              {papers.data.map((p) => (
                <div className="paper-line" key={p.id}>
                  <PaperRow paper={p} open={() => setReading(p)} />
                  {!sample && (
                    <button
                      className="icon"
                      aria-label={"Delete " + p.title}
                      disabled={pending(p)}
                      onClick={() => setTarget(p)}
                    >
                      <Trash2 />
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p>Upload your first paper to start exploring this project.</p>
          )}
          {target && (
            <Remove
              label="paper"
              description={`“${target.title}” and its annotations will be removed.`}
              close={() => setTarget(undefined)}
              remove={async () => {
                await api("papers/" + target.id, "DELETE");
                await refresh();
              }}
            />
          )}
          {reading && (
            <Reader paper={reading} close={() => setReading(undefined)} />
          )}
        </>
      ) : active === "chat" ? (
        <Chat id={id} papers={ready} />
      ) : active === "graph" ? (
        <ResearchMap id={id} papers={ready} />
      ) : (
        <Studio
          key={active}
          id={id}
          slides={active === "slides"}
          papers={ready}
        />
      )}
    </>
  );
}
