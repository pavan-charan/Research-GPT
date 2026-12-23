import { useData } from "@/store/useStore";
import { Busy, Problem } from "./Shared";
export default function AdminView() {
  const { data, error, mutate } =
    useData<Record<string, number>>("analytics/admin");
  return (
    <>
      <h1>System overview</h1>
      <p>Totals across all accounts</p>
      {error ? (
        <Problem error={error} retry={() => mutate()} />
      ) : !data ? (
        <Busy />
      ) : (
        <div className="stats">
          {Object.entries({
            users: "Registered users",
            projects: "Projects",
            papers: "Papers",
            failed: "Failed imports",
          }).map(([key, label]) => (
            <div key={key}>
              {label}
              <b>{data[key]}</b>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
