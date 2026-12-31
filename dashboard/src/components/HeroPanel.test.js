import { expect, it } from "vitest";
import { dateRange } from "./HeroPanel.jsx";

it("names the dates the revenue covers", () => {
  const rows = [{ payment_date: "2026-06-15" }, { payment_date: "2026-07-16" }];
  expect(dateRange(rows)).toBe("Jun 15 to Jul 16");
  expect(dateRange([])).toBe("no data yet");
});
