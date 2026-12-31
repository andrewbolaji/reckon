/*
  Freshness banner.

  A dashboard that quietly serves last week's numbers as if they were current
  is worse than one that is down, because nobody checks. This band says how old
  the data is on every load, and escalates on the same thresholds the copilot
  refuses on and Dagster's mart freshness policies use: 24h warn, 48h stale.

  The describe/format helpers are exported and pure so the wording and the
  thresholds are testable without rendering anything.
*/

export const WARN_AFTER_HOURS = 24;
export const STALE_AFTER_HOURS = 48;

export function formatAge(hours) {
  if (hours == null) return "unknown";
  if (hours < 1) return "under an hour";
  const rounded = Math.round(hours);
  if (rounded < 48) return `${rounded} hour${rounded === 1 ? "" : "s"}`;
  const days = Math.round(hours / 24);
  return `${days} days`;
}

// Every source at the worst status. One failed load stops all three tables, so
// naming only the first would blame the wrong one.
function behind({ sources, status }) {
  return (sources || []).filter((s) => s.status === status).map((s) => s.name).join(", ");
}

/*
  Turn the /api/freshness payload into what the band should say.
  Returns null while the fetch is still in flight, so nothing flashes.
*/
export function describeFreshness(freshness) {
  if (!freshness || !freshness.status) return null;

  const age = formatAge(freshness.age_hours);
  const names = behind(freshness);

  if (freshness.status === "stale") {
    return {
      level: "stale",
      title: `Data is stale: ${age} old`,
      detail: names
        ? `Out of date: ${names}. These numbers are not current.`
        : "These numbers are not current.",
    };
  }

  if (freshness.status === "warn") {
    return {
      level: "warn",
      title: `Data is ${age} old`,
      detail: names
        ? `Behind: ${names}. The pipeline has not finished recently.`
        : "The pipeline has not finished recently.",
    };
  }

  return {
    level: "fresh",
    title: `Data is current, loaded ${age} ago`,
    detail: "",
  };
}

export default function FreshnessBanner({ freshness }) {
  const state = describeFreshness(freshness);
  if (!state) return null;

  return (
    <div className={`freshness freshness-${state.level}`} role="status">
      <span className="freshness-dot" aria-hidden="true" />
      <span className="freshness-title">{state.title}</span>
      {state.detail && <span className="freshness-detail">{state.detail}</span>}
    </div>
  );
}
