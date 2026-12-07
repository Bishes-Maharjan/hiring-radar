import { describe, it, expect } from "vitest";
import { generateDigestHtml } from "@/lib/email/template";
import { sanitizeMailAddresses } from "@/lib/pipeline/digest-email";
import { Post, PostStatus } from "@prisma/client";

describe("Email Digest Generation", () => {
  const mockPost: Post = {
    id: "post_1",
    dedupeKey: "act_123",
    url: "https://www.linkedin.com/posts/necojobs-activity-7528429822944120833",
    urlKind: "linkedin",
    snippet: "WE ARE HIRING | Node.js Backend Developer. Apply hr@necojobs.com",
    postedAt: new Date("2026-11-17T12:00:00Z"),
    foundAt: new Date("2026-11-20T12:00:00Z"),
    sourceQuery: "site:linkedin.com/posts hiring backend Nepal",
    isHiringPost: true,
    role: "Junior Backend Developer",
    company: "Necojobs Tech",
    location: "Kathmandu, Nepal",
    workMode: "hybrid",
    experienceLevel: "junior",
    applyType: "email",
    applyValue: "hr@necojobs.com",
    fitScore: 9,
    reason: "Great match for NestJS, Node, and PostgreSQL experience.",
    draftSubject: "Application: Junior Backend Developer - Bishes Maharjan",
    draftBody: "Dear Hiring Team, I am writing to apply...",
    status: PostStatus.NEW,
    emailedAt: null,
  };

  it("generates valid mobile-friendly HTML digest containing post details", () => {
    const html = generateDigestHtml([mockPost], "http://localhost:3000");

    expect(html).toContain("Hiring Radar Daily Digest");
    expect(html).toContain("Junior Backend Developer");
    expect(html).toContain("Necojobs Tech");
    expect(html).toContain("Kathmandu, Nepal");
    expect(html).toContain("9/10");
    expect(html).toContain("mailto:hr@necojobs.com");
    expect(html).toContain(
      "Great match for NestJS, Node, and PostgreSQL experience.",
    );
  });

  it("generates 1-Click Apply mailto: URL when draftSubject and draftBody are present", () => {
    const html = generateDigestHtml([mockPost], "http://localhost:3000");

    expect(html).toContain("1-Click Apply (Email)");
    expect(html).toContain("mailto:hr@necojobs.com?");
    expect(html).toContain("subject=");
    expect(html).toContain("body=");
  });

  it("renders clean empty state when no posts are provided", () => {
    const html = generateDigestHtml([], "http://localhost:3000");

    expect(html).toContain("No new high-match hiring posts found today");
  });

  it("renders other scanned leads when provided", () => {
    const otherLeads = [
      {
        url: "https://www.linkedin.com/posts/example-lead-1",
        snippet: "Looking for software engineering opportunities in Nepal.",
        sourceQuery: "site:linkedin.com/posts hiring backend Nepal",
      },
      {
        url: "https://www.linkedin.com/posts/example-lead-2",
        snippet: "Excited to share our new boot camp cohort details!",
      },
    ];

    const html = generateDigestHtml([], "http://localhost:3000", otherLeads);

    expect(html).toContain("Other Scanned Leads (2)");
    expect(html).toContain("Looking for software engineering opportunities in Nepal.");
    expect(html).toContain("https://www.linkedin.com/posts/example-lead-1");
    expect(html).toContain("Excited to share our new boot camp cohort details!");
    expect(html).toContain("https://www.linkedin.com/posts/example-lead-2");
  });

  it("renders pipeline warning and error box when errors exist", () => {
    const errors = [
      "SerpApi failed for query 1: HTTP 429 Too Many Requests",
      "Gemini batch error: Resource exhausted",
    ];

    const html = generateDigestHtml([], "http://localhost:3000", [], [], errors);

    expect(html).toContain("Pipeline Run Failed / Encountered 2 API Error(s)");
    expect(html).toContain("HTTP 429 Too Many Requests");
    expect(html).toContain("Gemini batch error: Resource exhausted");
  });

  it("sanitizes mail addresses with escaped quotes and ensures RFC compliance", () => {
    const res1 = sanitizeMailAddresses(
      '\\"Hiring Radar\\" <user@gmail.com>',
      '"dest@gmail.com"',
      "user@gmail.com",
    );
    expect(res1.from.name).toBe("Hiring Radar");
    expect(res1.from.address).toBe("user@gmail.com");
    expect(res1.to).toBe("dest@gmail.com");

    const res2 = sanitizeMailAddresses(
      "Hiring Radar",
      "dest@gmail.com",
      "user@gmail.com",
    );
    expect(res2.from.name).toBe("Hiring Radar");
    expect(res2.from.address).toBe("user@gmail.com");

    const res3 = sanitizeMailAddresses(
      '"Hiring Radar" <noreply@hiringradar.local>',
      "dest@gmail.com",
      "user@gmail.com",
    );
    expect(res3.from.name).toBe("Hiring Radar");
    expect(res3.from.address).toBe("user@gmail.com");
  });
});
