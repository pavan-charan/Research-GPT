// Read-only fictional examples. Sample requests never touch an account or the API.
const examples = [
  {
    id: "alpine",
    name: "Alpine ecosystems",
    description: "How changing snow cover affects life at high elevations.",
    topic: "Snow cover",
    studies: [
      [
        "Snowmelt timing and alpine plant diversity",
        "L. Chen & N. Shah",
        "Earlier snowmelt extended the growing season on sheltered slopes. Plant diversity remained highest where pockets of snow persisted.",
      ],
      [
        "Microclimates across mountain ridges",
        "E. Martin",
        "Wind exposure changed the distribution of snow across the ridge. Sheltered areas retained deeper snow into spring.",
      ],
      [
        "Pollinator activity above the tree line",
        "R. Davis",
        "Flowering shifted earlier with the snowmelt. On exposed slopes, flowering peaked before the first recorded visits from pollinators.",
      ],
    ],
  },
  {
    id: "learning",
    name: "Machine learning",
    description: "Comparing methods for learning from small datasets.",
    topic: "Transfer learning",
    studies: [
      [
        "Transfer learning with limited labels",
        "T. Ito & M. Rao",
        "Using a pretrained model reduced the number of labels needed to classify leaf samples. Results varied by species.",
      ],
      [
        "Domain shift in field observations",
        "O. Williams",
        "Models trained on laboratory images were less accurate in the field. Adding field photographs to training improved performance.",
      ],
    ],
  },
  {
    id: "cities",
    name: "Urban resilience",
    description: "The relationship between tree cover and urban heat.",
    topic: "Urban heat",
    studies: [
      [
        "Mapping heat exposure in city blocks",
        "A. Park",
        "Blocks with connected tree canopies had lower midday surface temperatures. The difference was smallest after sunset.",
      ],
      [
        "Street trees and pedestrian comfort",
        "C. Silva",
        "On shaded streets, pedestrians reported higher comfort at midday. Wind patterns also affected comfort ratings.",
      ],
    ],
  },
];
const projects = examples.map(({ id, name, description, studies }, i) => ({
  id,
  name,
  description,
  paper_count: studies.length,
  created_at: `2026-05-${20 - i}T12:00:00`,
}));
const papers = examples.flatMap(({ id, studies, topic }, i) =>
  studies.map(([title, authors, text], j) => ({
    id: id + j,
    project_id: id,
    title,
    authors,
    text,
    topic,
    year: 2025 - j,
    created_at: `2026-05-${22 - i * 4 - j}T13:00:00`,
    status: "completed",
    size_bytes: text.length,
  })),
);
export function sampleData(path: string) {
  if (path === "projects/") return projects;
  if (path === "analytics/dashboard")
    return {
      recent_papers: papers.slice(0, 5),
      summary: {
        total_projects: projects.length,
        total_papers: papers.length,
        total_conversations: 3,
        total_queries: 3,
        ai_configured: false,
      },
      visuals: {
        methods: [],
        datasets: [],
        keywords: examples.map((p) => ({
          text: p.topic,
          value: p.studies.length,
        })),
        publication_years: [2023, 2024, 2025].map((year) => ({
          year,
          count: papers.filter((p) => p.year === year).length,
        })),
      },
    };
  if (path.startsWith("papers/") && path.endsWith("/details")) {
    const paper = papers.find((p) => p.id === path.split("/")[1])!;
    return {
      parsed_details: {
        pages: [{ page_number: 1, text: paper.text }],
        metadata: paper,
      },
    };
  }
  const example = examples.find((x) => path.includes(x.id))!;
  const { id, topic, name } = example;
  const group = papers.filter((p) => p.project_id === id);
  if (path.startsWith("papers/")) return group;
  if (path.startsWith("graphs/")) {
    const nodes = group.flatMap((p) => [
      { id: p.id, label: "Paper", properties: { name: p.title } },
      { id: p.authors, label: "Author", properties: { name: p.authors } },
    ]);
    return {
      nodes: [
        ...nodes,
        { id: topic, label: "Topic", properties: { name: topic } },
      ],
      edges: group.flatMap((p) => [
        { source: p.id, target: topic, type: "COVERS" },
        { source: p.id, target: p.authors, type: "AUTHORED_BY" },
      ]),
    };
  }
  const question = "What are the main findings?";
  if (path.endsWith("messages"))
    return [
      { id: "q", sender: "user", content: question },
      {
        id: "a",
        sender: "assistant",
        content: group
          .map((p, i) => p.text + " [" + (i + 1) + "]")
          .join("\n\n"),
        citations: group.map((p) => ({
          title: p.title,
          paper_id: p.id,
          page: 1,
          text: p.text,
        })),
      },
    ];
  if (path.startsWith("chat/")) return [{ id, title: question }];
  const item = path.startsWith("reviews/")
    ? {
        topic,
        review_id: id,
        markdown_content: group
          .map(
            (p) =>
              "## " + p.title + "\n\n" + p.text + "\n\n**" + p.authors + "**",
          )
          .join("\n\n"),
      }
    : {
        title: name,
        presentation_id: id,
        slides: group.map((p) => ({
          title: p.title,
          text: p.text,
          layout: "bullets",
        })),
      };
  return path.includes("?") ? [item] : item;
}
