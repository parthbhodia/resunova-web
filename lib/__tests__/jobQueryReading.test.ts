import { afterEach, describe, expect, it, vi } from "vitest";

const apiFetch = vi.fn();
vi.mock("@/lib/apiClient", () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args) }));

import { describeFilters, fetchQueryReading } from "@/lib/jobQueryReading";

afterEach(() => apiFetch.mockReset());

const ok = (body: unknown) => ({ ok: true, json: async () => body });

describe("describeFilters", () => {
  it("labels each filter the API read, in a fixed order", () => {
    expect(
      describeFilters({
        location: "austin, TX",
        sponsor: true,
        workModels: ["remote", "hybrid"],
        salaryMin: 200000,
        employmentType: "contract",
        experience: "entry",
        clearance: "exclude",
        maxAgeDays: 7,
      }),
    ).toEqual([
      "$200k+ pay",
      "Remote",
      "Hybrid",
      "Contract",
      "Entry level",
      "In Austin, TX",
      "H-1B sponsors",
      "No clearance needed",
      "Posted in the last 7 days",
    ]);
  });

  it("writes amounts the way people type them", () => {
    expect(describeFilters({ salaryMin: 187500 })).toEqual(["$187.5k+ pay"]);
    expect(describeFilters({ salaryMin: 1200000 })).toEqual(["$1.2M+ pay"]);
    expect(describeFilters({ location: "new york" })).toEqual(["In New York"]);
    expect(describeFilters({ maxAgeDays: 1 })).toEqual(["Posted today"]);
    expect(describeFilters({ clearance: "required" })).toEqual(["Clearance required"]);
  });

  it("leaves out a value it does not know instead of guessing", () => {
    expect(describeFilters({ workModels: ["moon"], employmentType: "gig", clearance: "maybe", salaryMin: 0 })).toEqual([]);
    expect(describeFilters(null)).toEqual([]);
    expect(describeFilters(undefined)).toEqual([]);
  });
});

describe("fetchQueryReading", () => {
  it("returns the labels, the remaining text and the pay warning", async () => {
    apiFetch.mockResolvedValue(ok({ text: "software engineer", filters: { salaryMin: 200000, workModels: ["remote"] } }));
    expect(await fetchQueryReading("  software engineer over 200k remote ")).toEqual({
      text: "software engineer",
      labels: ["$200k+ pay", "Remote"],
      hidesUnpaid: true,
    });
    expect(apiFetch).toHaveBeenCalledWith("/api/jobs/parse-query?q=software%20engineer%20over%20200k%20remote");
  });

  it("does not warn about pay when no pay floor was read", async () => {
    apiFetch.mockResolvedValue(ok({ text: "nurse", filters: { location: "texas" } }));
    expect(await fetchQueryReading("nurse in texas")).toEqual({ text: "nurse", labels: ["In Texas"], hidesUnpaid: false });
  });

  it("shows nothing for a plain search", async () => {
    apiFetch.mockResolvedValue(ok({ text: "contracts manager", filters: {} }));
    expect(await fetchQueryReading("contracts manager")).toBeNull();
  });

  it("shows nothing when the endpoint is missing, fails or answers with junk", async () => {
    apiFetch.mockResolvedValue({ ok: false, json: async () => ({}) });
    expect(await fetchQueryReading("remote engineer")).toBeNull();
    apiFetch.mockRejectedValue(new Error("offline"));
    expect(await fetchQueryReading("remote engineer")).toBeNull();
    apiFetch.mockResolvedValue(ok("not an object"));
    expect(await fetchQueryReading("remote engineer")).toBeNull();
  });

  it("does not call the API for an empty or two-letter search", async () => {
    expect(await fetchQueryReading("")).toBeNull();
    expect(await fetchQueryReading(" qa ")).toBeNull();
    expect(apiFetch).not.toHaveBeenCalled();
  });
});
