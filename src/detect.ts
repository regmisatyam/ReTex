/**
 * Tell Markdown from ReTeX source, so tools (the playground, the CLI reading
 * standard input) can accept either without asking the user which one it is.
 *
 * AI answers are Markdown that often carries TeX math (`$\alpha$`,
 * `\(O(n^2)\)`, `$$\frac{a}{b}$$`), so math and code are removed before
 * looking for ReTeX commands. Plain prose with no markup counts as Markdown,
 * which turns it into a paper.
 */

export type SourceFormat = "markdown" | "retex";

export interface FormatDetection {
  format: SourceFormat;
  /** How sure the guess is, from 0.5 (a coin flip) to 1. */
  confidence: number;
  /** Weighted evidence for each format, for debugging and UI hints. */
  scores: { markdown: number; retex: number };
  /** Short human-readable reasons, strongest first. */
  reasons: string[];
}

/** Commands that only make sense at the top of a ReTeX document. */
const RETEX_PREAMBLE =
  /^\s*\\(documentclass|name|title|author|date|email|phone|location|website|linkedin|github|maketitle)\s*[[{]/m;

/** Remove math and code, which look alike in both languages. */
function stripNeutral(source: string): string {
  return (
    source
      // Fenced code blocks.
      .replace(/^(\s*)(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1\2[ \t]*$/gm, "")
      // Inline code.
      .replace(/`[^`\n]+`/g, "")
      // Display and inline math, in every common spelling.
      .replace(/\$\$[\s\S]*?\$\$/g, "")
      .replace(/\\\[[\s\S]*?\\\]/g, "")
      .replace(/\\\([\s\S]*?\\\)/g, "")
      .replace(/\$[^$\n]+\$/g, "")
  );
}

function count(re: RegExp, text: string): number {
  return text.match(re)?.length ?? 0;
}

export function detectFormat(source: string): FormatDetection {
  const reasons: Array<[number, string]> = [];
  let md = 0;
  let rx = 0;
  const addMd = (weight: number, why: string): void => {
    if (weight <= 0) return;
    md += weight;
    reasons.push([weight, why]);
  };
  const addRx = (weight: number, why: string): void => {
    if (weight <= 0) return;
    rx += weight;
    reasons.push([weight, why]);
  };

  // Front matter is a strong Markdown signal; a leading `%` comment a ReTeX one.
  if (/^﻿?---\s*\n[\s\S]*?\n(---|\.\.\.)\s*(\n|$)/.test(source)) {
    addMd(6, "YAML front matter");
  }
  if (/^﻿?\s*%/.test(source)) addRx(3, "starts with a % comment");

  const text = stripNeutral(source);
  if (/```|~~~/.test(source)) addMd(4, "fenced code block");

  // --- ReTeX evidence -----------------------------------------------------
  if (RETEX_PREAMBLE.test(text)) addRx(10, "ReTeX preamble command");
  const envs = count(/\\begin\{[A-Za-z*]+\}/g, text);
  addRx(Math.min(envs * 4, 16), `${envs} \\begin{…} environment(s)`);
  const lineCommands = count(/^[ \t]*\\[A-Za-z]+\*?\s*[[{]/gm, text);
  addRx(Math.min(lineCommands * 2, 20), `${lineCommands} line(s) starting with a \\command`);
  const inlineCommands = count(/\\(textbf|emph|textit|texttt|href|cite|footnote|item|math)\b/g, text);
  addRx(Math.min(inlineCommands, 8), `${inlineCommands} inline \\command(s)`);

  // --- Markdown evidence --------------------------------------------------
  const headings = count(/^#{1,6}[ \t]+\S/gm, text);
  addMd(Math.min(headings * 3, 15), `${headings} # heading(s)`);
  const setext = count(/^\S.*\n(=+|-+)[ \t]*$/gm, text);
  addMd(Math.min(setext * 2, 6), `${setext} underlined heading(s)`);
  const bullets = count(/^[ \t]*([-*+]|\d{1,3}[.)])[ \t]+\S/gm, text);
  addMd(Math.min(bullets, 10), `${bullets} list item(s)`);
  const emphasis = count(/(\*\*|__)\S[^\n]*?\S?\1/g, text);
  addMd(Math.min(emphasis, 6), `${emphasis} **bold** span(s)`);
  const links = count(/!?\[[^\]\n]+\]\([^)\s]+[^)]*\)/g, text);
  addMd(Math.min(links * 2, 8), `${links} [link](url)(s)`);
  const quotes = count(/^>[ \t]?/gm, text);
  addMd(Math.min(quotes, 4), `${quotes} > quote line(s)`);
  const tables = count(/^\|?[ \t]*:?-{3,}:?[ \t]*(\|[ \t]*:?-{3,}:?[ \t]*)+\|?[ \t]*$/gm, text);
  addMd(Math.min(tables * 5, 10), `${tables} pipe table(s)`);
  const rules = count(/^[ \t]*(\*[ \t]*){3,}$|^[ \t]*(-[ \t]*){3,}$/gm, text);
  addMd(Math.min(rules, 3), `${rules} horizontal rule(s)`);
  const footnotes = count(/\[\^[^\]\s]+\]/g, text);
  addMd(Math.min(footnotes, 4), `${footnotes} [^footnote](s)`);

  // Nothing either way: prose. Markdown is the friendlier reading.
  if (md === 0 && rx === 0) {
    return {
      format: "markdown",
      confidence: 0.5,
      scores: { markdown: 0, retex: 0 },
      reasons: ["no markup found; reading as plain Markdown"],
    };
  }

  const format: SourceFormat = rx > md ? "retex" : "markdown";
  const winner = Math.max(md, rx);
  const confidence = Math.round((0.5 + (0.5 * (winner - Math.min(md, rx))) / winner) * 100) / 100;
  return {
    format,
    confidence,
    scores: { markdown: md, retex: rx },
    reasons: reasons.sort((a, b) => b[0] - a[0]).map(([, why]) => why),
  };
}
