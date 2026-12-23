import { useState, useRef, useEffect, useId, type ReactNode } from "react";
import {
  X,
  LoaderCircle,
  AlertCircle,
  FileText,
  ArrowUpRight,
} from "lucide-react";
import { errorText, type Paper, date } from "@/store/useStore";

export function Brand() {
  return (
    <div className="brand">
      <svg
        width="36"
        height="36"
        viewBox="0 0 40 40"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M2 8C9 8 15 11 19 16V35C14 30 8 28 2 28zM38 8C31 8 25 11 21 16V35C26 30 32 28 38 28zM20 1Q21 8 27 8Q21 9 20 15Q19 9 13 8Q19 8 20 1" />
      </svg>
      ResearchGPT
    </div>
  );
}
export function Busy() {
  return (
    <span className="busy" role="status">
      <LoaderCircle className="spin" /> Loading…
    </span>
  );
}
export function Problem({
  error,
  retry,
}: {
  error: unknown;
  retry?: () => void;
}) {
  if (!error) return null;
  return (
    <div role="alert" className="problem">
      <AlertCircle />
      {typeof error === "string" ? error : errorText(error)}
      {retry && <button onClick={retry}>Retry</button>}
    </div>
  );
}
export function Dialog({
  title,
  close,
  children,
  wide = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      className={wide ? "wide" : ""}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      aria-labelledby={id}
    >
      <div className="dialog-body">
        <div className="between">
          <h2 id={id}>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Action({
  label,
  onClick,
  icon,
  primary = false,
  disabled = false,
}: {
  label: string;
  onClick: () => Promise<unknown>;
  icon?: ReactNode;
  primary?: boolean;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <>
      <button
        className={primary ? "primary" : "secondary"}
        disabled={busy || disabled}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            await onClick();
          } catch (e) {
            setError(errorText(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? <LoaderCircle className="spin" /> : icon}
        {label}
      </button>
      <Problem error={error} />
    </>
  );
}
export function Remove({
  label,
  close,
  remove,
  description,
}: {
  label: string;
  close: () => void;
  remove: () => Promise<void>;
  description: string;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <Dialog title={`Delete ${label}?`} close={() => !busy && close()}>
      <p>{description} This can’t be undone.</p>
      <Problem error={error} />
      <div className="end">
        <button className="secondary" onClick={close} disabled={busy}>
          Cancel
        </button>
        <button
          className="danger"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await remove();
              close();
            } catch (e) {
              setError(errorText(e));
              setBusy(false);
            }
          }}
        >
          Delete
        </button>
      </div>
    </Dialog>
  );
}
export function PaperRow({
  paper,
  open,
  context,
}: {
  paper: Paper;
  open: () => void;
  context?: string;
}) {
  return (
    <button className="paper-row" onClick={open}>
      <span className="file">
        <FileText />
      </span>
      <span className="ellipsis">
        <strong>{paper.title}</strong>
        <small>
          {paper.error_message ||
            context ||
            paper.authors ||
            date(paper.created_at)}
        </small>
      </span>
      <span className={`status ${paper.status}`}>
        {paper.status === "completed" ? "Indexed" : paper.status}
      </span>
      <ArrowUpRight />
    </button>
  );
}
