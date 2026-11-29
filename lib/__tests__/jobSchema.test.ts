import { describe, expect, it } from "vitest";
import { schemaCountry, schemaEmploymentType } from "@/lib/jobSchema";

describe("schemaEmploymentType", () => {
  it.each([
    ["full_time", "FULL_TIME"],
    ["part_time", "PART_TIME"],
    ["contract", "CONTRACTOR"],
    ["internship", "INTERN"],
    ["temporary", "TEMPORARY"],
    ["Full-Time", "FULL_TIME"],
  ])("maps %s to %s", (raw, expected) => {
    expect(schemaEmploymentType(raw)).toBe(expected);
  });

  it("claims nothing for a missing or unknown type", () => {
    expect(schemaEmploymentType(null)).toBeUndefined();
    expect(schemaEmploymentType("seasonal ambassador")).toBeUndefined();
  });
});

// Strings taken from live postings that the API had not marked as foreign.
describe("schemaCountry", () => {
  it.each([
    "Austin, TX",
    "Columbia, MD 21046",
    "Denver, Colorado",
    "Chicago, IL, United States",
    "Seattle, Washington, USA",
    "United States",
    "Remote - US",
    "Remote, USA",
    "US - Remote",
    "United States (Remote)",
    "US, CA, Santa Clara",
    "US-MA-REMOTE",
    "(USA) MO RAYMORE 08243 SAM'S CLUB",
    "New York",
    "San Francisco, CA, US; Remote, US",
    "Denver, CO 80222 | 39.672486734 | -104.92707847",
  ])("reads %s as US", (location) => {
    expect(schemaCountry(location)).toBe("US");
  });

  it.each([
    "Giza",
    "Bari",
    "Brasil",
    "Remote",
    "Remote (Worldwide)",
    "Remote, Serbia",
    "Madrid, MD, Spain",
    "Simcoe, ON",
    "Tunisie, TN",
    "Vancouver, BC OR Bay Area, CA",
    "(CAN) ON BRANTFORD 03005 WM SUPERCENTER",
    "Bengaluru, IN",
    "Berlin, DE",
    "Tbilisi, Georgia",
    "Los Cabos, Baja California Sur, Mexico",
    "Tallinn, Spain (Remote), UK (Remote), USA (Remote)",
    "Chicago, IL; Toronto, Canada",
    "",
  ])("does not claim a country for %s", (location) => {
    expect(schemaCountry(location)).toBeUndefined();
  });
});
