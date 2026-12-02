import { describe, expect, it } from "vitest";
import { contractSentEmail, proposalSentEmail } from "./documents";

describe("document emails", () => {
  it("renders HTML and plain text with the link", async () => {
    const email = await proposalSentEmail({
      studioName: "Northlight Studio",
      clientName: "Harriet",
      title: "Vale wedding",
      total: "£2,500.00",
      url: "https://example.test/p/proposal/abc",
    });
    expect(email.subject).toContain("Vale wedding");
    expect(email.html).toContain("https://example.test/p/proposal/abc");
    expect(email.text).toContain("£2,500.00");
  });

  it("escapes names", async () => {
    const email = await contractSentEmail({
      studioName: "S",
      clientName: "<script>x</script>",
      title: "T",
      url: "https://example.test",
    });
    expect(email.html).not.toContain("<script>x");
  });
});
