import { useState } from "react";
import Markdown from "react-markdown";
import {
  FileDown,
  Plus,
  Trash2,
  Files,
  Save,
  LoaderCircle,
} from "lucide-react";
import {
  api,
  useData,
  useStore,
  type Paper,
  download,
  errorText,
} from "@/store/useStore";
import { Busy, Problem, Remove, Action } from "./Shared";

type Slide = {
  title: string;
  text: string;
  speaker_notes?: string;
  layout: string;
};
type DocumentInfo = {
  review_id?: string;
  presentation_id?: string;
  title?: string;
  topic?: string;
};
type Result = DocumentInfo & { markdown_content?: string; slides?: Slide[] };
function key(item: DocumentInfo) {
  return (item.presentation_id || item.review_id)!;
}
export default function Studio({
  id,
  slides,
  papers,
}: {
  id: string;
  slides: boolean;
  papers: Paper[];
}) {
  const { sample } = useStore();
  const base = slides ? "slides/" : "reviews/",
    label = slides ? "presentation" : "review";
  const list = useData<DocumentInfo[]>(base + "?project_id=" + id);
  const [selection, select] = useState<string>();
  const current = selection ?? (list.data?.length ? key(list.data[0]) : "");
  const [ids, choose] = useState<string[]>([]);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [remove, deleting] = useState(false);
  const path = base + current;
  const result = useData<Result>(current ? path : null);
  const doc = result.data;
  return (
    <div className="studio">
      <section className="box library">
        <div className="between">
          <h3>Saved {slides ? "decks" : "reviews"}</h3>
          {!sample && (
            <button
              className="icon"
              aria-label={"New " + label}
              disabled={busy}
              onClick={() => select("")}
            >
              <Plus />
            </button>
          )}
        </div>
        {list.isLoading ? (
          <Busy />
        ) : (
          <Problem error={list.error} retry={() => list.mutate()} />
        )}
        {list.data?.length ? (
          list.data.map((item) => (
            <button
              key={key(item)}
              className={current === key(item) ? "selected" : ""}
              disabled={busy}
              onClick={() => select(key(item))}
            >
              <Files />
              {item.title || item.topic}
            </button>
          ))
        ) : (
          <p>No saved work yet.</p>
        )}
      </section>
      <section className="box studio-main">
        {current ? (
          result.error ? (
            <Problem error={result.error} retry={() => result.mutate()} />
          ) : !doc ? (
            <Busy />
          ) : (
            <>
              <div className="between wrap">
                <h2>{doc.title || doc.topic}</h2>
                {!sample && (
                  <div className="row wrap">
                    {(slides ? [] : ["pdf", "docx", "md"]).map((fmt) => (
                      <Action
                        key={fmt}
                        label={fmt.toUpperCase()}
                        icon={<FileDown />}
                        onClick={() =>
                          download(
                            path + "/export?format=" + fmt,
                            label + "." + fmt,
                          )
                        }
                      />
                    ))}
                    <button
                      className="icon"
                      aria-label={"Delete " + label}
                      onClick={() => deleting(true)}
                    >
                      <Trash2 />
                    </button>
                  </div>
                )}
              </div>
              {doc.slides?.length ? (
                <Deck
                  key={current}
                  doc={doc}
                  path={path}
                  saved={() => result.mutate()}
                />
              ) : (
                <div className="prose">
                  <Markdown
                    skipHtml
                    disallowedElements={["img", "a"]}
                    unwrapDisallowed
                  >
                    {doc.markdown_content}
                  </Markdown>
                </div>
              )}
            </>
          )
        ) : sample || list.isLoading ? (
          <Busy />
        ) : !papers.length ? (
          <p>Index a paper to start a new {label}.</p>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              setBusy(true);
              setError("");
              try {
                const item = await api<DocumentInfo>(
                  base + "generate",
                  "POST",
                  {
                    project_id: id,
                    paper_ids: ids,
                    ...Object.fromEntries(form),
                  },
                );
                await list.mutate();
                select(key(item));
                choose([]);
              } catch (e) {
                setError(errorText(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            <h2>New {slides ? "presentation" : "literature review"}</h2>
            <label>
              {slides ? "Presentation title" : "Research topic"}
              <input
                required
                name={slides ? "title" : "topic"}
                maxLength={240}
                placeholder="Enter your topic"
                pattern=".*\S.*"
              />
            </label>
            {!slides && (
              <label>
                Writing style
                <select name="style">
                  <option>Academic</option>
                  <option>Short</option>
                  <option>Detailed</option>
                </select>
              </label>
            )}
            <fieldset>
              <legend>Choose papers</legend>
              {papers.map((p) => (
                <label className="check" key={p.id}>
                  <input
                    type="checkbox"
                    checked={ids.includes(p.id)}
                    onChange={(e) =>
                      choose(
                        e.target.checked
                          ? [...ids, p.id]
                          : ids.filter((pid) => pid !== p.id),
                      )
                    }
                  />
                  {p.title}
                </label>
              ))}
            </fieldset>
            <Problem error={error} />
            <button className="primary" disabled={!ids.length || busy}>
              {busy ? (
                <>
                  <LoaderCircle className="spin" /> Preparing {label}…
                </>
              ) : (
                "Generate " + label
              )}
            </button>
          </form>
        )}
      </section>
      {remove && (
        <Remove
          label={label}
          description="This saved work will be removed."
          close={() => deleting(false)}
          remove={async () => {
            await api(path, "DELETE");
            await list.mutate();
            select("");
          }}
        />
      )}
    </div>
  );
}
function Deck({
  doc,
  path,
  saved,
}: {
  doc: Result;
  path: string;
  saved: () => Promise<unknown>;
}) {
  const { sample } = useStore();
  const [draft, edit] = useState(doc.slides!),
    [index, select] = useState(0);
  const slide = draft[index];
  const dirty = draft.some((slide, i) => {
    const original = doc.slides![i];
    return (
      slide.title !== original.title ||
      slide.text !== original.text ||
      (slide.speaker_notes ?? "") !== (original.speaker_notes ?? "")
    );
  });
  function update(fields: Partial<Slide>) {
    edit(draft.map((s, i) => (i === index ? { ...s, ...fields } : s)));
  }
  return (
    <div className="deck">
      <div className="row wrap">
        {draft.map((_, i) => (
          <button
            key={i}
            className={"icon " + (i === index ? "selected" : "")}
            onClick={() => select(i)}
            aria-label={"Slide " + (i + 1)}
          >
            {i + 1}
          </button>
        ))}
      </div>
      <div className="preview">
        <h2>{slide.title}</h2>
        <p>{slide.text}</p>
      </div>
      {!sample && (
        <>
          <label>
            Slide title
            <input
              value={slide.title}
              onChange={(e) => update({ title: e.target.value })}
            />
          </label>
          <label>
            Slide text
            <textarea
              rows={5}
              value={slide.text}
              onChange={(e) => update({ text: e.target.value })}
            />
          </label>
          <label>
            Speaker notes
            <textarea
              rows={2}
              value={slide.speaker_notes || ""}
              onChange={(e) => update({ speaker_notes: e.target.value })}
            />
          </label>
          <div className="row wrap">
            <Action
              label={dirty ? "Save changes" : "Saved"}
              primary
              icon={<Save />}
              disabled={!dirty}
              onClick={async () => {
                await api(path, "PUT", { title: doc.title, slides: draft });
                await saved();
              }}
            />
            <Action
              label="PPTX"
              icon={<FileDown />}
              disabled={dirty}
              onClick={() => download(path + "/export", "presentation.pptx")}
            />
            {dirty && (
              <small>Save changes before exporting or leaving this deck.</small>
            )}
          </div>
        </>
      )}
    </div>
  );
}
