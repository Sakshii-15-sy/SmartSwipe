// Turns raw LLM text into structured data. Small models don't always follow
// the requested format exactly, so these parsers are deliberately forgiving.

const BULLET_PREFIX = /^(?:[-*•–]|\d+[.)])\s+/;

function cleanLine(line: string): string {
  return line.replace(BULLET_PREFIX, "").replace(/\*\*/g, "").trim();
}

/**
 * Pulls bullet points out of a response ("- tip", "• tip", "1. tip"). If the
 * model ignored the bullet format, falls back to its plain lines, dropping
 * any "Here are your tips:" style intro.
 */
export function parseBullets(text: string, max = 3): string[] {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const bulleted = lines.filter((l) => BULLET_PREFIX.test(l));
  const source = bulleted.length > 0 ? bulleted : lines.filter((l) => !l.endsWith(":"));

  return source.map(cleanLine).filter((l) => l.length > 0).slice(0, max);
}

export interface InterviewQuestion {
  question: string;
  tip: string;
}

/**
 * Parses
 *   Q1: question text
 *   Tip: how to approach it
 * blocks. Falls back to any line ending in "?" if the format wasn't followed.
 */
export function parseQuestions(text: string, max = 6): InterviewQuestion[] {
  const questions: InterviewQuestion[] = [];
  let current: InterviewQuestion | null = null;

  for (const raw of text.split("\n")) {
    const line = raw.replace(/\*\*/g, "").trim();
    if (!line) continue;

    const q = line.match(/^(?:Q\s*\d+|Question\s*\d+|\d+)\s*[:.)-]\s*(.+)$/i);
    if (q) {
      current = { question: q[1].trim(), tip: "" };
      questions.push(current);
      continue;
    }

    const tip = line.match(/^(?:Tip|Hint|How to answer)\s*[:-]\s*(.+)$/i);
    if (tip && current) {
      current.tip = tip[1].trim();
    }
  }

  if (questions.length > 0) return questions.slice(0, max);

  return text
    .split("\n")
    .map((l) => cleanLine(l))
    .filter((l) => l.endsWith("?"))
    .slice(0, max)
    .map((question) => ({ question, tip: "" }));
}
