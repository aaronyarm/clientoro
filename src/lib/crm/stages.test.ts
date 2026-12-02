import { describe, expect, it } from "vitest";
import { canMoveStage, isProjectStage, nextStage, PROJECT_STAGES } from "./stages";

describe("pipeline stages", () => {
  it("allows any move to a different stage, forward or back", () => {
    for (const from of PROJECT_STAGES) {
      for (const to of PROJECT_STAGES) {
        expect(canMoveStage(from, to)).toBe(from !== to);
      }
    }
  });

  it("rejects unknown stages", () => {
    expect(isProjectStage("lost")).toBe(false);
    expect(canMoveStage("inquiry", "lost" as never)).toBe(false);
  });

  it("knows the next working stage", () => {
    expect(nextStage("inquiry")).toBe("proposal");
    expect(nextStage("booked")).toBe("delivered");
    expect(nextStage("delivered")).toBeNull();
    expect(nextStage("archived")).toBeNull();
  });
});
