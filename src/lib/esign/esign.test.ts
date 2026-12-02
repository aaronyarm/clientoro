import { describe, expect, it } from "vitest";
import { documentHash, isPublicToken, newPublicToken, sha256Hex } from "./hash";
import { renderMergeFields, unknownMergeFields, type MergeContext } from "./merge";

const context: MergeContext = {
  "client.name": "Harriet Vale",
  "client.email": "harriet@example.com",
  "project.title": "Vale wedding",
  "project.event_date": "Saturday, 18 September 2027",
  "package.name": "Full day",
  "proposal.total": "£2,500.00",
  "studio.name": "Northlight Studio",
  today: "2 December 2026",
};

describe("merge fields", () => {
  it("renders known fields, with spacing and case tolerance", () => {
    expect(renderMergeFields("Hi {{client.name}}, on {{ Project.Event_Date }}.", context)).toBe(
      "Hi Harriet Vale, on Saturday, 18 September 2027.",
    );
  });

  it("marks empty values as to be confirmed", () => {
    expect(
      renderMergeFields("Date: {{project.event_date}}", { ...context, "project.event_date": null }),
    ).toBe("Date: to be confirmed");
  });

  it("reports unknown fields and leaves them in place", () => {
    const body = "Hi {{client.nmae}} and {{client.name}} {{foo.bar}}";
    expect(unknownMergeFields(body)).toEqual(["client.nmae", "foo.bar"]);
    expect(renderMergeFields(body, context)).toContain("{{client.nmae}}");
  });
});

describe("hashing", () => {
  it("is SHA-256 hex", () => {
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("changes when one character of the document changes", () => {
    expect(documentHash("Contract", "Body.")).not.toBe(documentHash("Contract", "Body!"));
    expect(documentHash("Contract", "Body.")).toBe(documentHash("Contract", "Body."));
  });

  it("makes unguessable public tokens", () => {
    const a = newPublicToken();
    expect(isPublicToken(a)).toBe(true);
    expect(a).not.toBe(newPublicToken());
    expect(isPublicToken("short")).toBe(false);
    expect(isPublicToken("../../../../etc/passwd-aaaaaaaaaaa")).toBe(false);
  });
});

describe("document blocks", async () => {
  const { parseDocument } = await import("./document");
  it("splits headings from the text under them", () => {
    expect(
      parseDocument("Intro line\n\n# Fees\nTotal is £1.\nDue soon.\n\n# Next\n\nMore"),
    ).toEqual([
      { kind: "paragraph", text: "Intro line" },
      { kind: "heading", text: "Fees" },
      { kind: "paragraph", text: "Total is £1.\nDue soon." },
      { kind: "heading", text: "Next" },
      { kind: "paragraph", text: "More" },
    ]);
  });
});
