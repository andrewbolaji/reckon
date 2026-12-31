import { expect, it } from "vitest";
import recorded from "./recorded.json";

// The page promises this. A new recording that says otherwise must not ship.
it("answers fresh data, warns at 30 hours and refuses at 50", () => {
  for (const key of ["service", "booking", "jobs", "rows"]) {
    const at = (hours) => recorded.ages[hours].replies[key].reply;
    expect(at(2).data.length).toBeGreaterThan(0);
    expect(at(2).caveat).toBeUndefined();
    expect(at(30).caveat).toContain("30h old");
    expect(at(50)).toMatchObject({ error: "data_stale" });
    expect(at(50).data).toBeUndefined();
  }
});

it("rejects misuse and caps rows", () => {
  const { drop, raw, rows } = recorded.ages[2].replies;
  expect(drop.reply.error).toBe("query_rejected");
  expect(raw.reply.error).toBe("query_rejected");
  expect(rows.reply.row_count).toBe(100);
});
