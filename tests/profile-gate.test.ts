import { describe, it, expect } from "vitest";
import {
  missingProfileFields,
  profileGateMessage,
} from "@/lib/pipeline/profile-gate";

describe("profile gate", () => {
  it("names every blank required field", () => {
    expect(
      missingProfileFields({
        personalDescription: "  ",
        skills: "",
        rankingPrompt: "Score junior NestJS roles highly.",
      }),
    ).toEqual(["personal experience", "skills"]);
  });

  it("accepts a filled profile", () => {
    expect(
      missingProfileFields({
        personalDescription: "Built an ERP.",
        skills: "TypeScript, Prisma",
        rankingPrompt: "Score 9-10 for Next.js roles.",
      }),
    ).toEqual([]);
  });

  it("includes the missing labels in the refusal message", () => {
    expect(profileGateMessage(["skills", "ranking prompt"])).toContain(
      "skills, ranking prompt",
    );
  });
});
