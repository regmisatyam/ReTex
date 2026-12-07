import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { detectFormat } from "../src/index.js";

const example = (name: string) =>
  readFileSync(new URL(`../examples/${name}`, import.meta.url), "utf8");

describe("detectFormat", () => {
  it.each(["paper.retex", "research-paper.retex", "software-engineer.retex", "two-column.retex"])(
    "reads %s as ReTeX",
    (name) => {
      const result = detectFormat(example(name));
      expect(result.format).toBe("retex");
      expect(result.confidence).toBeGreaterThan(0.9);
    },
  );

  it("reads an AI answer as Markdown, despite its TeX math", () => {
    const result = detectFormat(example("ai-response.md"));
    expect(result.format).toBe("markdown");
    expect(result.scores.retex).toBe(0);
  });

  it("ignores TeX inside math and code", () => {
    const md = [
      "## Results",
      "",
      "The loss is $\\mathcal{L} = \\sum_i \\ell_i$ and \\(O(n^2)\\).",
      "",
      "$$",
      "\\begin{aligned} a &= b \\\\ c &= d \\end{aligned}",
      "$$",
      "",
      "```latex",
      "\\section{Not a command here}",
      "\\begin{itemize}",
      "```",
    ].join("\n");
    expect(detectFormat(md).format).toBe("markdown");
  });

  it("reads plain prose as Markdown with low confidence", () => {
    const result = detectFormat("Just a sentence or two of prose.");
    expect(result).toMatchObject({ format: "markdown", confidence: 0.5 });
  });

  it("spots small ReTeX snippets", () => {
    expect(detectFormat("\\section{Intro}\nHello").format).toBe("retex");
    expect(detectFormat("\\name{Ada}\n\\email{ada@example.org}").format).toBe("retex");
    expect(detectFormat("Text with \\textbf{bold} and \\emph{style}.").format).toBe("retex");
  });

  it("spots small Markdown snippets", () => {
    expect(detectFormat("- one\n- two").format).toBe("markdown");
    expect(detectFormat("Some **bold** text").format).toBe("markdown");
    expect(detectFormat("---\ntitle: X\n---\nBody").format).toBe("markdown");
    expect(detectFormat("| a | b |\n|---|---|\n| 1 | 2 |").format).toBe("markdown");
  });

  it("explains its answer", () => {
    const { reasons } = detectFormat("# Title\n\n- a\n- b");
    expect(reasons[0]).toMatch(/heading/);
  });
});
