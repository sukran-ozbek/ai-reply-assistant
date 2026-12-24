import { describe, expect, it } from "vitest";
import { AnalysisFormatError, ReplyStreamParser, parseAnalysis } from "./stream-parser";

const analysis = {
  category: "complaint",
  urgency: "high",
  urgencyReason: "The customer is in pain.",
  summary: "Tooth hurts after a filling.",
  language: "en",
  suggestedActions: ["Call the patient today"],
};
const full = `<analysis>\n${JSON.stringify(analysis)}\n</analysis>\n\nDear customer, we're sorry to hear that.`;

/** Feeds the text to a parser in chunks of the given size and collects the output. */
function run(text: string, size: number) {
  const parser = new ReplyStreamParser();
  const out = [];
  for (let i = 0; i < text.length; i += size) out.push(...parser.push(text.slice(i, i + size)));
  parser.finish();
  return out;
}

describe("ReplyStreamParser", () => {
  it.each([1, 3, 7, 50, 10_000])("handles chunks of %i characters", (size) => {
    const out = run(full, size);
    expect(out[0]).toEqual({ kind: "analysis", analysis });
    const text = out
      .slice(1)
      .map((o) => (o.kind === "text" ? o.text : ""))
      .join("");
    expect(text).toBe("Dear customer, we're sorry to hear that.");
  });

  it("emits the analysis only once", () => {
    const out = run(full, 5);
    expect(out.filter((o) => o.kind === "analysis")).toHaveLength(1);
  });

  it("throws when the stream ends before the analysis", () => {
    const parser = new ReplyStreamParser();
    parser.push("<analysis>{\"category\":");
    expect(() => parser.finish()).toThrow(AnalysisFormatError);
  });

  it("throws when the analysis never closes", () => {
    const parser = new ReplyStreamParser();
    expect(() => parser.push("x".repeat(5000))).toThrow(AnalysisFormatError);
  });
});

describe("parseAnalysis", () => {
  it("accepts a JSON object wrapped in a code fence", () => {
    const header = "<analysis>\n```json\n" + JSON.stringify(analysis) + "\n```\n";
    expect(parseAnalysis(header)).toEqual(analysis);
  });

  it("rejects an unknown category", () => {
    const header = "<analysis>" + JSON.stringify({ ...analysis, category: "spam" });
    expect(() => parseAnalysis(header)).toThrow(AnalysisFormatError);
  });

  it("rejects invalid JSON", () => {
    expect(() => parseAnalysis("<analysis>{category: complaint}")).toThrow(AnalysisFormatError);
  });
});
