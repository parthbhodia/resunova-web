/**
 * Migration 079 queues the sign-up welcome from a trigger on auth.users.
 * Two failure modes are silent, so they are pinned here: a second row for one
 * account (a second welcome), and a trigger error that refuses the sign-up
 * itself ("Database error saving new user"). The behaviour was also checked by
 * a rolled-back dry run on production.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const dir = join(__dirname, "..", "..", "db", "migrations");
const sql = readFileSync(join(dir, "079_outbox_signup_welcome.sql"), "utf8");
const code = sql
  .split("\n")
  .filter((line) => !line.trim().startsWith("--"))
  .join("\n");

const kinds = (text: string) => {
  const m = text.match(/check \(kind in \(([^)]*)\)\)/);
  expect(m).not.toBeNull();
  return m![1].split(",").map((k) => k.trim().replace(/'/g, ""));
};

describe("079 sign-up welcome trigger", () => {
  it("queues once per account: one dedupe key per user, conflicts ignored", () => {
    expect(code).toMatch(/'signup_welcome:' \|\| new\.id::text/);
    expect(code).toMatch(/on conflict \(dedupe_key\) do nothing/);
  });

  it("can never refuse a sign-up", () => {
    expect(code).toMatch(/exception when others then\s+[^;]*raise warning/);
    expect(code).not.toMatch(/raise exception/);
    expect(code).toMatch(/security definer/);
    expect(code).toMatch(/set search_path to 'public'/);
  });

  it("waits an hour and leaves the address to send time", () => {
    expect(code).toMatch(/now\(\) \+ interval '1 hour'/);
    expect(code).toMatch(/new\.id, null,/);
  });

  it("fires after insert on auth.users only", () => {
    expect(code).toMatch(/after insert on auth\.users/);
    expect(code).not.toMatch(/after (update|delete)/);
  });

  it("keeps every kind 078 allowed and adds signup_welcome", () => {
    const before = kinds(readFileSync(join(dir, "078_outbox_first_scan_jobs.sql"), "utf8"));
    const after = kinds(code);
    for (const k of before) expect(after).toContain(k);
    expect(after).toEqual([...before, "signup_welcome"]);
  });
});
