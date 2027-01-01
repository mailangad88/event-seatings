import { describe, expect, it } from "vitest";
import { awaitingDeposit, depositLabel } from "@/lib/admin-view";
import type { Lead } from "@/lib/store";

const lead = (l: Partial<Lead>) => ({ id: "1", created_at: "2026-12-01", proposal_token: "t", fee_status: "unpaid", ...l }) as Lead;

describe("deposits still waiting to be paid", () => {
  it("counts an open quote, and not a lost, paid or refunded one", () => {
    expect(awaitingDeposit(lead({ status: "quote_sent" }))).toBe(true);
    expect(awaitingDeposit(lead({ status: "quote_sent", fee_status: undefined }))).toBe(true);
    expect(awaitingDeposit(lead({ status: "lost" }))).toBe(false);
    expect(awaitingDeposit(lead({ fee_status: "paid" }))).toBe(false);
    expect(awaitingDeposit(lead({ fee_status: "refunded" }))).toBe(false);
    expect(awaitingDeposit(lead({ proposal_token: undefined }))).toBe(false);
  });
  it("says nothing is owed on a lost request", () => {
    expect(depositLabel(lead({ status: "lost" }))).toBe("Nothing owed (request lost)");
    expect(depositLabel(lead({ status: "quote_sent" }))).toBe("Not paid");
  });
});
