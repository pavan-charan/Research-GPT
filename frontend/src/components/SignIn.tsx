import { useState } from "react";
import Image from "next/image";
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  UserRound,
  LoaderCircle,
} from "lucide-react";
import { useStore, authenticate, errorText } from "@/store/useStore";
import { Brand, Problem } from "./Shared";
import summit from "../../public/summit.png";

const features = [
  [
    "Turn papers into",
    "perspective.",
    "Ask questions, trace citations, and connect ideas across your research.",
  ],
  [
    "Follow every",
    "citation.",
    "Open the passage behind an answer and add your own notes as you read.",
  ],
  [
    "Share what you",
    "discover.",
    "Turn selected papers into a literature review or an editable slide deck.",
  ],
];
export default function SignIn() {
  const { notice, explore } = useStore();
  const [index, setIndex] = useState(0),
    [register, setRegister] = useState(false),
    [show, setShow] = useState(false);
  const [error, setError] = useState(notice),
    [busy, setBusy] = useState(false);
  const [heading, accent, body] = features[index];
  return (
    <main className="auth">
      <section className="cover" aria-label="ResearchGPT features">
        <Image
          src={summit}
          alt=""
          priority
          fill
          sizes="(max-width: 800px) 100vw, 50vw"
          quality={88}
        />
        <Brand />
        <div className="cover-copy">
          <div key={index} aria-live="polite">
            <h2>
              {heading}
              <br />
              <em>{accent}</em>
            </h2>
            <p>{body}</p>
          </div>
          <div className="between">
            <div className="ticks">
              {features.map(([name], i) => (
                <button
                  key={name}
                  aria-label={`Feature ${i + 1}`}
                  aria-pressed={i === index}
                  onClick={() => setIndex(i)}
                />
              ))}
            </div>
            <div className="row">
              <button
                className="circle"
                aria-label="Previous feature"
                onClick={() => setIndex((index + 2) % 3)}
              >
                <ArrowLeft />
              </button>
              <button
                className="circle"
                aria-label="Next feature"
                onClick={() => setIndex((index + 1) % 3)}
              >
                <ArrowRight />
              </button>
            </div>
          </div>
        </div>
      </section>
      <section className="auth-main">
        <div className="auth-box">
          <h1>{register ? "Create your account" : "Welcome back"}</h1>
          <p>
            {register
              ? "Start organizing your research in one place."
              : "Sign in to your research workspace."}
          </p>
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              if (busy) return;
              const data = new FormData(event.currentTarget);
              setBusy(true);
              setError("");
              try {
                await authenticate(
                  String(data.get("email")),
                  String(data.get("password")),
                  register ? String(data.get("name")) : undefined,
                );
              } catch (e) {
                setError(errorText(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {register && (
              <label>
                Full name
                <div className="input">
                  <UserRound />
                  <input
                    required
                    autoComplete="name"
                    name="name"
                    placeholder="Full name"
                    maxLength={255}
                    pattern=".*\S.*"
                  />
                </div>
              </label>
            )}
            <label>
              Email address
              <div className="input">
                <Mail />
                <input
                  type="email"
                  autoComplete="email"
                  name="email"
                  placeholder="you@university.edu"
                  required
                />
              </div>
            </label>
            <div>
              <label htmlFor="password">Password</label>
              <div className="input">
                <LockKeyhole />
                <input
                  id="password"
                  type={show ? "text" : "password"}
                  name="password"
                  required
                  minLength={register ? 8 : 1}
                  autoComplete={register ? "new-password" : "current-password"}
                  placeholder={
                    register ? "At least 8 characters" : "Enter your password"
                  }
                />
                <button
                  type="button"
                  aria-label={show ? "Hide password" : "Show password"}
                  onClick={() => setShow(!show)}
                >
                  {show ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </div>
            <Problem error={error} />
            <button className="primary" disabled={busy}>
              {busy ? (
                <LoaderCircle className="spin" />
              ) : (
                <>
                  {register ? "Create account" : "Sign in"} <ArrowRight />
                </>
              )}
            </button>
          </form>
          <div className="divider">or</div>
          <button className="secondary" onClick={explore} disabled={busy}>
            <Compass /> Explore sample workspace
          </button>
          <p className="auth-switch">
            {register ? "Already have an account?" : "Don’t have an account?"}{" "}
            <button
              className="link"
              disabled={busy}
              onClick={() => {
                setRegister(!register);
                setError("");
                setShow(false);
              }}
            >
              {register ? "Sign in" : "Create account"}
            </button>
          </p>
        </div>
      </section>
    </main>
  );
}
