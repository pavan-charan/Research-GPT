import { useSWRConfig } from "swr";
import { useEffect, useRef, useState } from "react";
import { Send, Plus, Trash2, MessageSquare, BookOpen } from "lucide-react";
import Markdown from "react-markdown";
import {
  api,
  useData,
  useStore,
  type Paper,
  type Citation,
  type Message,
  errorText,
} from "@/store/useStore";
import { Busy, Problem, Remove } from "./Shared";
import Reader from "./Reader";
type Conversation = { id: string; title: string };
export default function Chat({ id, papers }: { id: string; papers: Paper[] }) {
  const { sample } = useStore();
  const { mutate } = useSWRConfig();
  const base = "chat/conversations";
  const list = useData<Conversation[]>(base + "?project_id=" + id);
  const [selected, select] = useState<string>();
  const active = selected ?? list.data?.[0]?.id;
  const path = (cid: string) => base + "/" + cid;
  const messages = useData<Message[]>(
    active ? path(active) + "/messages" : null,
  );
  const [query, write] = useState(""),
    [pending, setPending] = useState(""),
    [error, setError] = useState("");
  const [source, read] = useState<Citation>(),
    [remove, setRemove] = useState(false);
  const paper = papers.find((p) => p.id === source?.paper_id);
  const history = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (history.current)
      history.current.scrollTop = history.current.scrollHeight;
  }, [messages.data, pending]);
  async function send() {
    const text = query.trim();
    if (!text || pending || sample) return;
    setPending(text);
    setError("");
    write("");
    try {
      let cid = active;
      if (!cid) {
        const created = await api<Conversation>(base, "POST", {
          project_id: id,
        });
        cid = created.id;
        await list.mutate((old) => [created, ...(old || [])], false);
        select(cid);
      }
      await api(path(cid) + "/query", "POST", { query: text });
      await Promise.all([list.mutate(), mutate(path(cid) + "/messages")]);
    } catch (e) {
      write(text);
      setError(errorText(e));
    } finally {
      setPending("");
    }
  }
  return (
    <section className="box chat">
      <div className="between chat-head">
        <div className="row">
          <MessageSquare />
          <select
            aria-label="Conversation"
            disabled={!!pending}
            value={active || ""}
            onChange={(e) => {
              select(e.target.value);
              setError("");
            }}
          >
            {!sample && <option value="">New conversation</option>}
            {list.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
        {!sample && (
          <div className="row">
            {active && (
              <button
                className="icon"
                disabled={!!pending}
                aria-label="Delete conversation"
                onClick={() => setRemove(true)}
              >
                <Trash2 />
              </button>
            )}
            <button
              className="secondary"
              disabled={!!pending}
              onClick={() => {
                select("");
                write("");
                setError("");
              }}
            >
              <Plus />
              New chat
            </button>
          </div>
        )}
      </div>
      <div className="history" ref={history}>
        <Problem
          error={list.error || messages.error}
          retry={() => {
            list.mutate();
            messages.mutate();
          }}
        />
        {messages.isLoading || list.isLoading ? (
          <Busy />
        ) : !messages.data?.length && !pending ? (
          <div className="blank">
            <BookOpen />
            <h2>
              {papers.length ? "Ask your papers" : "No indexed papers yet"}
            </h2>
            <p>
              {papers.length
                ? "Ask a question and open any citation to read the original passage."
                : "Upload a readable paper and wait for indexing to finish."}
            </p>
          </div>
        ) : null}
        {messages.data?.map((m) => (
          <div className={"bubble " + m.sender} key={m.id}>
            {m.sender === "assistant" ? (
              <>
                <strong>ResearchGPT</strong>
                <div className="prose">
                  <Markdown
                    skipHtml
                    allowedElements={[
                      "p",
                      "ul",
                      "ol",
                      "li",
                      "strong",
                      "em",
                      "code",
                      "pre",
                      "h2",
                      "h3",
                      "blockquote",
                    ]}
                    unwrapDisallowed
                  >
                    {m.content}
                  </Markdown>
                </div>
                <div className="row wrap">
                  {m.citations?.map((c, i) => (
                    <button
                      className="citation"
                      key={i}
                      disabled={!papers.some((p) => p.id === c.paper_id)}
                      onClick={() => read(c)}
                    >
                      [{c.marker || i + 1}] {c.title} · p. {c.page}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              m.content
            )}
          </div>
        ))}
        {pending && (
          <>
            <div className="bubble user">{pending}</div>
            <Busy />
          </>
        )}
      </div>
      {sample ? (
        <p className="sample-chat">
          Sample conversation · Select a citation to view the original passage.
        </p>
      ) : (
        <>
          <Problem error={error} />
          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <textarea
              rows={2}
              aria-label="Ask a question"
              placeholder="Ask a question about your papers…"
              maxLength={8000}
              value={query}
              disabled={!!pending || !papers.length}
              onChange={(e) => write(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  send();
                }
              }}
            />
            <button
              className="primary"
              aria-label="Send question"
              disabled={!query.trim() || !!pending || !papers.length}
            >
              <Send />
            </button>
          </form>
        </>
      )}
      {paper && source && (
        <Reader
          paper={paper}
          page={source.page}
          quote={source.text}
          close={() => read(undefined)}
        />
      )}
      {remove && active && (
        <Remove
          label="conversation"
          description="All messages in this chat will be removed."
          close={() => setRemove(false)}
          remove={async () => {
            await api(path(active), "DELETE");
            select("");
            await list.mutate();
          }}
        />
      )}
    </section>
  );
}
