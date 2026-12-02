import { describe, expect, it } from "vitest";
import {
  clientInputSchema,
  fieldErrors,
  inquiryInputSchema,
  projectInputSchema,
} from "./validation";

describe("client input", () => {
  it("trims, lowercases email and turns blanks into null", () => {
    const parsed = clientInputSchema.parse({
      name: "  Ada Fernsby ",
      email: " Ada@Example.COM ",
      phone: "",
      address: "   ",
    });
    expect(parsed).toEqual({
      name: "Ada Fernsby",
      email: "ada@example.com",
      phone: null,
      address: null,
      notes: null,
    });
  });

  it("reports one message per bad field", () => {
    const result = clientInputSchema.safeParse({ name: " ", email: "not-an-email" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(fieldErrors(result.error)).toEqual({
        name: "Enter a name.",
        email: "Enter a valid email address.",
      });
    }
  });
});

describe("project input", () => {
  it("accepts an empty event date and defaults the stage", () => {
    expect(projectInputSchema.parse({ title: "Spring wedding", eventDate: "" })).toEqual({
      title: "Spring wedding",
      eventDate: null,
      stage: "inquiry",
      status: "active",
    });
  });

  it("rejects an impossible date", () => {
    expect(projectInputSchema.safeParse({ title: "x", eventDate: "2027-02-30" }).success).toBe(
      false,
    );
  });

  it("parses an inquiry", () => {
    const parsed = inquiryInputSchema.parse({
      clientName: "Jo Marsh",
      email: "",
      title: "Family portraits",
      eventDate: "2027-05-01",
      message: "Hi! Are you free in May?",
    });
    expect(parsed.email).toBeNull();
    expect(parsed.eventDate).toBe("2027-05-01");
  });
});
