// Turns a raw job description (often long, HTML-ish, and half company
// marketing) into what a candidate actually wants on a card: what you'll do,
// what they're asking for, and a few quick facts. Pure functions, no AI call,
// so it's instant and free for every card.

export interface JobSummary {
  tasks: string[]; // "What you'll do"
  requirements: string[]; // "What they want"
  facts: {
    jobType: "Internship" | "Full-time" | null;
    workMode: "Remote" | "Hybrid" | "On-site" | null;
    experience: string | null; // e.g. "0–2 yrs", "Freshers welcome"
  };
  fullText: string; // cleaned plain text, for the "full description" view
}

const MAX_ITEMS = 4;
const MAX_ITEM_LEN = 120;

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
  "&rsquo;": "'",
  "&lsquo;": "'",
  "&ldquo;": '"',
  "&rdquo;": '"',
  "&ndash;": "–",
  "&mdash;": "—",
  "&bull;": "•",
};

function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&[a-z]+;|&#39;/gi, (m) => ENTITIES[m.toLowerCase()] ?? m);
}

/** HTML / escaped-HTML / messy text -> clean plain text with "- " bullets. */
export function cleanDescription(raw: string): string {
  if (!raw) return "";
  let t = raw;
  // Some feeds escape their HTML (&lt;p&gt;...), so decode, strip, and repeat.
  for (let i = 0; i < 2; i++) {
    t = decodeEntities(t)
      .replace(/<\s*li[^>]*>/gi, "\n- ")
      .replace(/<\s*(br|\/p|\/div|\/h[1-6]|\/ul|\/ol|\/tr)\s*\/?>/gi, "\n")
      .replace(/<\s*(p|div|h[1-6]|ul|ol|tr)[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " ");
  }
  return t
    .replace(/[•▪◦●‣·]\s*/g, "\n- ") // inline bullet glyphs -> bullet lines
    .replace(/\r/g, "")
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ---------------------------------------------------------------- sections --

type Section = "tasks" | "reqs" | "ignore";

const HEADINGS: { type: Section; re: RegExp }[] = [
  {
    type: "ignore",
    re: /\b(about (us|the company|the team|[a-z0-9]+ ?$)|who we are|our (mission|story|culture|values|team)|why (join|work)|benefits|perks|what we offer|we offer|equal opportunit|compensation|salary|how to apply|diversity|life at|company overview|overview of the company)\b/i,
  },
  {
    type: "tasks",
    re: /\b(responsibilit|what you('|’)?ll (do|be doing|work on)|what you will (do|be doing|work on)|your role|the role|role (overview|description|summary)|day[- ]to[- ]day|key duties|duties|in this role|your impact|job (description|summary)|you will|the opportunity|what the job involves|roles? (and|&) responsibilit)/i,
  },
  {
    type: "reqs",
    re: /\b(requirement|qualification|what we('|’)?re looking for|what you('|’)?ll bring|what you bring|skills|must[- ]have|who you are|you should have|about you|preferred|nice to have|eligibility|you have|your profile|experience|education|desired)/i,
  },
];

function headingType(line: string): Section | null {
  const l = line.replace(/^[-*#\s]+/, "").replace(/[:：]\s*$/, "").trim();
  if (!l || l.length > 70) return null;
  if (/^- /.test(line)) return null; // bullet lines are content, never headings
  const endsWithColon = /[:：]\s*$/.test(line.trim());
  const looksLikeHeading =
    endsWithColon ||
    l === l.toUpperCase() ||
    (l.split(/\s+/).length <= 6 && !/[.!?]$/.test(l));
  if (!looksLikeHeading) return null;
  for (const h of HEADINGS) if (h.re.test(l)) return h.type;
  return null;
}

// ------------------------------------------------------ sentence heuristics --

const TASK_HINTS =
  /\b(responsible for|you will|you'll|will be|work(ing)? (with|on|closely)|develop|build|design|analy[sz]e|manage|collaborat|create|maintain|support|ensure|deliver|implement|prepare|monitor|identify|conduct|partner|lead|own|drive|write|test|deploy|automate|assist|help)/i;
const REQ_HINTS =
  /\b(experience|proficien|knowledge|degree|b\.?tech|b\.?e\b|bachelor|master|familiar|ability to|strong|required|must|should have|understanding of|expertise|skilled|hands-on|years?|certification|background in|comfortable with)/i;
const ABOUT_HINTS =
  /\b(we are|we're a|our (company|mission|vision|platform|customers|clients)|founded|headquarter|leading (provider|company)|world'?s|equal opportunity|committed to|join us|our values|fortune \d+|backed by|series [a-f]\b|employees (worldwide|globally)|offices? (in|across)|a global)/i;

function splitSentences(text: string): string[] {
  return text
    .replace(/\n+/g, ". ")
    .split(/(?<=[.!?])\s+(?=[A-Z0-9])/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 20);
}

function tidy(item: string): string {
  let s = item
    .replace(/^[-*•\d.)\s]+/, "")
    .replace(/\*\*/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (s.length > MAX_ITEM_LEN) {
    // cut at the last word boundary before the limit
    const cut = s.slice(0, MAX_ITEM_LEN);
    s = cut.slice(0, cut.lastIndexOf(" ") > 60 ? cut.lastIndexOf(" ") : MAX_ITEM_LEN).replace(/[,;:\-–(]$/, "") + "…";
  } else {
    s = s.replace(/[.;,]$/, "");
  }
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function dedupe(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const i of items) {
    const key = i.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 40);
    if (key.length < 8 || seen.has(key)) continue;
    seen.add(key);
    out.push(i);
  }
  return out;
}

// -------------------------------------------------------------------- facts --

function extractFacts(title: string, text: string): JobSummary["facts"] {
  const blob = `${title}\n${text}`;
  const jobType: JobSummary["facts"]["jobType"] = /\bintern(ship)?s?\b|\btrainee\b/i.test(title)
    ? "Internship"
    : /\bintern(ship)?\b/i.test(text.slice(0, 600))
      ? "Internship"
      : /\bfull[- ]time\b/i.test(blob)
        ? "Full-time"
        : null;

  const workMode: JobSummary["facts"]["workMode"] = /\bhybrid\b/i.test(blob)
    ? "Hybrid"
    : /\bremote\b|\bwork from home\b|\bwfh\b/i.test(blob)
      ? "Remote"
      : /\bon[- ]?site\b|\bwork from office\b|\bin[- ]office\b/i.test(blob)
        ? "On-site"
        : null;

  let experience: string | null = null;
  const range = blob.match(/\b(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})\s*\+?\s*(?:years?|yrs?)\b/i);
  const plus = blob.match(/\b(\d{1,2})\s*\+\s*(?:years?|yrs?)\b|\b(?:at least|minimum(?: of)?)\s*(\d{1,2})\s*(?:years?|yrs?)\b/i);
  if (range && Number(range[1]) <= Number(range[2]) && Number(range[2]) <= 20) {
    experience = `${range[1]}–${range[2]} yrs`;
  } else if (plus) {
    experience = `${plus[1] || plus[2]}+ yrs`;
  } else if (/\bfreshers?\b|\bentry[- ]level\b|\bgraduates?\b|\b0 years\b|\bno experience\b/i.test(blob) || jobType === "Internship") {
    experience = "Freshers welcome";
  }

  return { jobType, workMode, experience };
}

// --------------------------------------------------------------------- main --

export function summarizeJob(title: string, rawDescription: string): JobSummary {
  const text = cleanDescription(rawDescription);
  const facts = extractFacts(title, text);
  const fullText = text.slice(0, 3500);

  const tasks: string[] = [];
  const reqs: string[] = [];

  // 1) Structured pass: walk the lines, tracking which section we're in.
  let current: Section | null = null;
  let sawHeading = false;
  for (const line of text.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const h = headingType(line);
    if (h) {
      current = h;
      sawHeading = true;
      continue;
    }
    if (!current || current === "ignore") continue;
    const isBullet = /^- /.test(line);
    // Inside a section, keep bullets, and short single-line sentences.
    if (isBullet || line.length >= 25) {
      (current === "tasks" ? tasks : reqs).push(
        ...(isBullet ? [line] : splitSentences(line))
      );
    }
  }

  // 2) Fallback pass: no usable headings -> classify sentences by wording.
  if (!sawHeading || (tasks.length === 0 && reqs.length === 0)) {
    for (const s of splitSentences(text)) {
      if (ABOUT_HINTS.test(s)) continue;
      const clean = s.replace(/^- /, "");
      if (REQ_HINTS.test(clean) && !/^(you will|you'll|responsible)/i.test(clean)) {
        reqs.push(clean);
      } else if (TASK_HINTS.test(clean)) {
        tasks.push(clean);
      }
    }
  }

  const finalTasks = dedupe(tasks.map(tidy)).slice(0, MAX_ITEMS);
  const finalReqs = dedupe(reqs.map(tidy)).slice(0, MAX_ITEMS);

  return { tasks: finalTasks, requirements: finalReqs, facts, fullText };
}
