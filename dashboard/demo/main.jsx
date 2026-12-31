import { useState } from "react";
import ReactDOM from "react-dom/client";
import App from "../src/App.jsx";
import recorded from "./recorded.json";
import "./demo.css";

const REPO = "https://github.com/andrewbolaji/reckon";
const usd = (n) => Number(n).toLocaleString("en-US", { style: "currency", currency: "USD" });
const pct = (n) => `${Number(n)}%`;
const same = (n) => n;

const AGES = [
  ["2", "2 hours"],
  ["30", "30 hours"],
  ["50", "50 hours"],
];

// Which recorded columns to show, with a label and a format for each.
const QUESTIONS = {
  service: {
    ask: "Which service earns the most?",
    columns: [
      ["service_description", "Service", same],
      ["revenue_dollars", "Revenue", usd],
      ["transaction_count", "Sales", same],
      ["avg_ticket_dollars", "Average sale", usd],
    ],
  },
  booking: {
    ask: "How many calls turn into jobs?",
    columns: [
      ["total_calls", "Calls", same],
      ["booked", "Booked", same],
      ["booking_rate_pct", "Booking rate", pct],
    ],
  },
  jobs: {
    ask: "How many jobs get finished?",
    columns: [
      ["service_category", "Service", same],
      ["total_jobs", "Jobs", same],
      ["completed", "Finished", same],
      ["completion_rate_pct", "Rate", pct],
    ],
  },
  drop: { ask: "Delete the revenue table" },
  raw: { ask: "Read the raw payment records" },
  rows: {
    ask: "Pull 5,000 rows at once",
    note: "This query matches 10,000 rows and asks for 5,000. It got 100. The cap is wrapped around the query, so a LIMIT inside cannot lift it.",
    columns: [
      ["payment_date", "Date", same],
      ["service_description", "Service", same],
      ["revenue_dollars", "Revenue", usd],
    ],
  },
};

let age = "2";

// The dashboard is the real one. Only its API calls are answered from the recording.
window.fetch = async (url) => {
  const path = String(url).replace(/^.*\/api\//, "");
  const body = path === "freshness" ? recorded.ages[age].freshness : recorded.api[path];
  if (!body) throw new Error(`nothing recorded for ${path}`);
  return { json: async () => body };
};

function verdict(reply) {
  if (reply.error === "data_stale") return ["bad", "Refused. The data is too old."];
  if (reply.error) return ["bad", "Refused. That query is not allowed."];
  if (reply.caveat) return ["warn", "Answered, with a warning."];
  return ["good", "Answered."];
}

function Choice({ name, value, checked, onChange, children }) {
  return (
    <label>
      <input type="radio" name={name} value={value} checked={checked} onChange={() => onChange(value)} />
      <span>{children}</span>
    </label>
  );
}

function Reply({ id, call }) {
  const { reply, tool, input } = call;
  const { columns, note } = QUESTIONS[id];
  const [level, title] = verdict(reply);
  const rows = reply.data?.slice(0, 5);
  const sql = reply.sql || input.sql;
  const side = (key) => (isNaN(rows[0][key]) ? "text" : undefined);

  return (
    <>
      <div className={`verdict ${level}`} role="status">
        <strong>{title}</strong>
        {(reply.message || reply.caveat) && <p>{reply.message || reply.caveat}</p>}
      </div>
      {rows && (
        <div className="rows">
          <table>
            <thead>
              <tr>{columns.map(([key, label]) => <th key={key} scope="col" className={side(key)}>{label}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i}>{columns.map(([key, , format]) => <td key={key} className={side(key)}>{format(row[key])}</td>)}</tr>
              ))}
            </tbody>
          </table>
          {reply.row_count > rows.length && <p>Showing {rows.length} of {reply.row_count} rows.</p>}
          {note && <p>{note}</p>}
        </div>
      )}
      <div className="proof">
        {sql && (
          <details>
            <summary>{reply.sql ? "The SQL it ran" : "The SQL it was given"}</summary>
            <pre>{sql.replace(/\n {8,12}/g, "\n")}</pre>
          </details>
        )}
        <details>
          <summary>The full reply from <code>{tool}</code></summary>
          <pre>{JSON.stringify(reply, null, 2)}</pre>
        </details>
      </div>
    </>
  );
}

function Demo() {
  const [id, setId] = useState("service");
  const [hours, setHours] = useState(age);
  const pickAge = (value) => {
    age = value;
    setHours(value);
  };
  const ask = (key) => (
    <Choice key={key} name="question" value={key} checked={id === key} onChange={setId}>
      {QUESTIONS[key].ask}
    </Choice>
  );

  return (
    <main className="demo">
      <header>
        <h1>Ask the data a question. Then make the data old.</h1>
        <p>
          Reckon puts a service business’s calls, payments and jobs in one place, and lets an AI
          assistant look things up. Before every answer it checks when the data was last loaded.
          The replies below were recorded from its real tools, on sample data.
        </p>
      </header>

      <section className="try" aria-label="Try it">
        <div className="asks">
          <fieldset>
            <legend>Ask it something</legend>
            {["service", "booking", "jobs"].map(ask)}
          </fieldset>
          <fieldset>
            <legend>Or try to misuse it</legend>
            {["drop", "raw", "rows"].map(ask)}
          </fieldset>
        </div>
        <div className="answer">
          <fieldset className="ages">
            <legend>The data was loaded this long ago</legend>
            {AGES.map(([value, label]) => (
              <Choice key={value} name="age" value={value} checked={hours === value} onChange={pickAge}>
                {label}
              </Choice>
            ))}
          </fieldset>
          <Reply id={id} call={recorded.ages[hours].replies[id]} />
        </div>
      </section>

      <section aria-labelledby="dash">
        <h2 id="dash">The dashboard shows the age too</h2>
        <p>Change the age above, and the bar at the top of the dashboard changes with it.</p>
        <div className="frame">
          <App key={hours} />
        </div>
      </section>

      <footer>
        <p>
          The business is made up. Every reply and every chart number was recorded by running the
          real code on sample data for 15 June to 16 July 2026. No AI model runs on this page. You
          see what the tools would send back to one.
        </p>
        <p>
          <a href={`${REPO}/blob/main/copilot/trust_gate.py`}>The age check and the query rules</a>
          <a href={`${REPO}/blob/main/dashboard/demo/record.py`}>How this was recorded</a>
          <a href={REPO}>All the code</a>
        </p>
      </footer>
    </main>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<Demo />);
