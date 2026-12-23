import { useState } from "react";
import { ChevronRight, ChevronLeft } from "lucide-react";
import {
  api,
  useStore,
  useData,
  type Paper,
  type Details,
} from "@/store/useStore";
import { Busy, Dialog, Problem, Action } from "./Shared";
export default function Reader({
  paper,
  close,
  page = 1,
  quote,
}: {
  paper: Paper;
  close: () => void;
  page?: number;
  quote?: string;
}) {
  const [number, set] = useState(page),
    [text, write] = useState("");
  const path = "papers/" + paper.id;
  const { sample } = useStore();
  const { data, error, mutate } = useData<Details>(path + "/details");
  const notes = useData<{ id: string; page_number: number; content: string }[]>(
    !sample ? path + "/annotations" : null,
  );
  const pages = data?.parsed_details?.pages || [];
  const meta = data?.parsed_details?.metadata;
  const fields = [
    "journal",
    "doi",
    "keywords",
    "methodology",
    "datasets",
    "metrics",
    "results",
    "limitations",
  ].filter((k) => meta?.[k]);
  const passage = pages[number - 1]?.text || "";
  const position = quote ? passage.indexOf(quote) : -1;
  return (
    <Dialog title={paper.title} close={close} wide>
      {error ? (
        <Problem error={error} retry={() => mutate()} />
      ) : !data ? (
        <Busy />
      ) : !data.parsed_details ? (
        <p>
          {paper.error_message ||
            "This paper is still being indexed. Reopen it when it’s ready."}
        </p>
      ) : (
        <>
          <div className="between">
            <p>
              {[paper.authors, paper.year].filter(Boolean).join(" · ") ||
                "Extracted text"}
            </p>
            <div className="row pager">
              <button
                className="icon"
                aria-label="Previous page"
                disabled={number <= 1}
                onClick={() => set(number - 1)}
              >
                <ChevronLeft />
              </button>
              {number} / {pages.length}
              <button
                className="icon"
                aria-label="Next page"
                disabled={number >= pages.length}
                onClick={() => set(number + 1)}
              >
                <ChevronRight />
              </button>
            </div>
          </div>
          {meta && fields.length > 0 && (
            <details>
              <summary>Paper details</summary>
              <dl>
                {fields.map((key) => (
                  <div key={key}>
                    <dt>{key === "doi" ? "DOI" : key}</dt>
                    <dd>{String(meta[key])}</dd>
                  </div>
                ))}
              </dl>
            </details>
          )}
          <div className="reading" key={number}>
            {position >= 0 && quote ? (
              <>
                {passage.slice(0, position)}
                <mark
                  ref={(el) => {
                    el?.scrollIntoView({ block: "nearest" });
                  }}
                >
                  {quote}
                </mark>
                {passage.slice(position + quote.length)}
              </>
            ) : (
              passage || "No text on this page."
            )}
          </div>
          {!sample && (
            <>
              <h3>Notes on page {number}</h3>
              <Problem error={notes.error} />
              {notes.data
                ?.filter((n) => n.page_number === number)
                .map((n) => (
                  <div key={n.id} className="note">
                    {n.content}
                  </div>
                ))}
              <div className="row wrap">
                <input
                  aria-label="Page note"
                  placeholder="Add a note to this page"
                  value={text}
                  onChange={(e) => write(e.target.value)}
                />
                <Action
                  disabled={!text.trim()}
                  label="Save note"
                  onClick={async () => {
                    await api(path + "/annotations", "POST", {
                      content: text,
                      page_number: number,
                    });
                    write("");
                    await notes.mutate();
                  }}
                />
              </div>
            </>
          )}
        </>
      )}
    </Dialog>
  );
}
