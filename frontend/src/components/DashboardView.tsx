import {
  ArrowRight,
  BookOpen,
  MessagesSquare,
  FolderOpen,
  MessageCircleQuestion,
} from "lucide-react";
import { useState } from "react";
import {
  useData,
  type Analytics,
  type Project,
  type Paper,
  pending,
} from "@/store/useStore";
import { ProjectGrid, Create } from "./ProjectsView";
import { Busy, Problem, PaperRow } from "./Shared";
import Reader from "./Reader";

export default function DashboardView({
  projects,
  create,
}: {
  projects: Project[];
  create: () => void;
}) {
  const { data, error, mutate } = useData<Analytics>(
    "analytics/dashboard",
    (data) => (data?.recent_papers?.some(pending) ? 2000 : 0),
  );
  const [paper, setPaper] = useState<Paper>();
  const summary = data?.summary,
    v = data?.visuals;
  const metrics = [
    { name: "Projects", value: projects.length, Icon: FolderOpen },
    { name: "Papers", value: summary?.total_papers, Icon: BookOpen },
    {
      name: "Conversations",
      value: summary?.total_conversations,
      Icon: MessagesSquare,
    },
    {
      name: "Questions",
      value: summary?.total_queries,
      Icon: MessageCircleQuestion,
    },
  ];
  return (
    <>
      <div className="between title">
        <div>
          <h1>Research overview</h1>
          <p>Your projects, papers, and activity at a glance.</p>
        </div>
        {projects.length > 0 && <Create create={create} />}
      </div>
      {error ? (
        <Problem error={error} retry={() => mutate()} />
      ) : !summary ? (
        <Busy />
      ) : (
        <div className="stats">
          {metrics.map(({ name, value, Icon }) => (
            <div key={name}>
              <span>
                <Icon />
                {name}
              </span>
              <b>{value}</b>
            </div>
          ))}
        </div>
      )}
      {projects.length > 0 && (
        <div className="between section-title">
          <h2>Recent projects</h2>
          <a className="link" href="#projects">
            View all <ArrowRight />
          </a>
        </div>
      )}
      <ProjectGrid projects={projects.slice(0, 3)} create={create} />
      {!!data?.recent_papers?.length && (
        <>
          <h2 className="section-title">Recent papers</h2>
          <div className="box">
            {data.recent_papers.map((p) => (
              <PaperRow
                key={p.id}
                paper={p}
                open={() => setPaper(p)}
                context={
                  projects.find((project) => project.id === p.project_id)?.name
                }
              />
            ))}
          </div>
        </>
      )}
      {paper && <Reader paper={paper} close={() => setPaper(undefined)} />}
      {v && Object.values(v).some((a) => a.length > 0) && (
        <>
          <h2 className="section-title">Library insights</h2>
          <div className="insights">
            {[
              [
                "Keywords",
                v.keywords.map((k) => ({ name: k.text, value: k.value })),
              ],
              [
                "Publication years",
                v.publication_years.map((y) => ({
                  name: y.year,
                  value: y.count,
                })),
              ],
              ["Methods", v.methods],
              ["Datasets", v.datasets],
            ].map(([label, list]) => {
              if (!Array.isArray(list) || !list.length) return null;
              return (
                <div className="box" key={String(label)}>
                  <h3>{String(label)}</h3>
                  {list.map((item) => (
                    <div className="row" key={item.name}>
                      <span className="ellipsis">{item.name}</span>
                      <meter
                        value={item.value}
                        min={0}
                        max={Math.max(...list.map((x) => x.value))}
                      />
                      {item.value}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}
