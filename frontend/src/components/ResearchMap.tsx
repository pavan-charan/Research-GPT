import { useMemo, useState } from "react";
import {
  forceSimulation,
  forceLink,
  forceCenter,
  forceManyBody,
  forceCollide,
  type SimulationNodeDatum,
  type SimulationLinkDatum,
} from "d3-force";
import { useData, type Graph, type Paper } from "@/store/useStore";
import { Busy, Problem } from "./Shared";
import { Search, RotateCcw } from "lucide-react";
type Node = SimulationNodeDatum & Graph["nodes"][number];
export default function ResearchMap({
  id,
  papers,
}: {
  id: string;
  papers: Paper[];
}) {
  const { data, error, mutate } = useData<Graph>(
    "graphs/?project_id=" + id + "&ready=" + papers.length,
  );
  const [picked, pick] = useState(""),
    [filter, search] = useState("");
  const [positions, move] = useState<Record<string, { x: number; y: number }>>(
    {},
  );
  function point(n: Node) {
    return positions[n.id] || { x: n.x!, y: n.y! };
  }
  const map = useMemo(() => {
    if (!data?.nodes.length) return;
    const nodes: Node[] = data.nodes.map((n) => ({ ...n }));
    const links: SimulationLinkDatum<Node>[] = data.edges.map((e) => ({
      ...e,
    }));
    const simulation = forceSimulation(nodes)
      .force(
        "links",
        forceLink<Node, SimulationLinkDatum<Node>>(links)
          .id((n) => n.id)
          .distance(168),
      )
      .force("charge", forceManyBody().strength(-550))
      .force("collision", forceCollide(74))
      .force("center", forceCenter(0, 0))
      .stop();
    simulation.tick(150);
    const w = Math.max(280, ...nodes.map((n) => Math.abs(n.x!) + 76)),
      h = Math.max(180, ...nodes.map((n) => Math.abs(n.y!) + 54));
    return { nodes, links, w, h, viewBox: [-w, -h, 2 * w, 2 * h].join(" ") };
  }, [data]);
  if (error) return <Problem error={error} retry={() => mutate()} />;
  if (!data) return <Busy />;
  if (!map)
    return <p>Indexed papers and their extracted topics will appear here.</p>;
  const node = map.nodes.find((n) => n.id === picked);
  const neighbors = data.edges.filter((e) =>
    [e.source, e.target].includes(picked),
  );
  const matches = (n: Node) =>
    n.properties.name.toLowerCase().includes(filter.toLowerCase());
  return (
    <section className="box research-map">
      <div className="plot">
        {Object.keys(positions).length > 0 && (
          <button
            className="icon"
            aria-label="Reset layout"
            onClick={() => move({})}
          >
            <RotateCcw />
          </button>
        )}
        <svg viewBox={map.viewBox} aria-label="Project connections">
          {map.links.map((link, i) => {
            const a = link.source as Node,
              b = link.target as Node;
            return (
              <line
                key={i}
                x1={point(a).x}
                x2={point(b).x}
                y1={point(a).y}
                y2={point(b).y}
                stroke={[a.id, b.id].includes(picked) ? "#354ffd" : "#c2cce6"}
                strokeWidth={2}
              />
            );
          })}
          {map.nodes.map((n) => (
            <g
              key={n.id}
              transform={`translate(${point(n).x},${point(n).y})`}
              opacity={matches(n) ? 1 : 0.24}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                pick(n.id);
              }}
              onPointerMove={(event) => {
                if (!event.currentTarget.hasPointerCapture(event.pointerId))
                  return;
                const matrix =
                  event.currentTarget.ownerSVGElement?.getScreenCTM();
                if (!matrix) return;
                const pos = new DOMPoint(
                  event.clientX,
                  event.clientY,
                ).matrixTransform(matrix.inverse());
                move((previous) => ({
                  ...previous,
                  [n.id]: {
                    x: Math.min(map.w - 60, Math.max(60 - map.w, pos.x)),
                    y: Math.min(map.h - 40, Math.max(23 - map.h, pos.y)),
                  },
                }));
              }}
            >
              <circle
                r={n.label === "Paper" ? 19 : 12}
                fill={n.label === "Paper" ? "#3658de" : "#219381"}
                stroke={n.id === picked ? "#162448" : "white"}
                strokeWidth={4}
              />
              <text y={38} fontSize={14} textAnchor="middle">
                {n.properties.name.length > 15
                  ? n.properties.name.slice(0, 14) + "…"
                  : n.properties.name}
              </text>
              <title>{n.properties.name}</title>
            </g>
          ))}
        </svg>
      </div>
      <div className="library">
        {node && (
          <div>
            <small>
              {node.label} · {neighbors.length} connections
            </small>
            <h3>{node.properties.name}</h3>
            {neighbors.map((e) => (
              <p key={e.source + e.target}>
                {e.type.replaceAll("_", " ")} ·{" "}
                {
                  map.nodes.find(
                    (n) => n.id === (e.source === picked ? e.target : e.source),
                  )?.properties.name
                }
              </p>
            ))}
          </div>
        )}
        <div className="input">
          <Search />
          <input
            aria-label="Find a node"
            placeholder={`Search ${papers.length} papers & topics`}
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        {map.nodes.filter(matches).map((n) => (
          <button
            key={n.id}
            className={picked === n.id ? "selected" : ""}
            onClick={() => pick(n.id)}
          >
            {n.properties.name}
          </button>
        ))}
      </div>
    </section>
  );
}
