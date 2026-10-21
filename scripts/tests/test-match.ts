// Run with: npx tsx scripts/tests/test-match.ts
import assert from "assert";
import { extractSkills, skillGap, matchPercent, courseSearchUrl } from "../../src/lib/skills";

// The TS extractor must agree with the JS one used by the fetch script.
const text = "Java, JavaScript, C++, C#, REST APIs, trust, SQL, Power BI";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const jsExtract: (t: string) => string[] = require("../lib/extractSkills").extractSkills;
assert.deepStrictEqual(extractSkills(text), jsExtract(text), "TS and JS extractors must agree");
assert.deepStrictEqual(extractSkills(text).sort(), ["C#", "C++", "Java", "JavaScript", "Power BI", "REST API", "SQL"]);
assert(!extractSkills(text).includes("Rust"));
assert(extractSkills(text).includes("C++") && extractSkills(text).includes("C#"));

// skill gap
const gap = skillGap(["Python", "SQL"], ["SQL", "Tableau", "Python", "Excel"]);
assert.deepStrictEqual(gap.have, ["SQL", "Python"]);
assert.deepStrictEqual(gap.missing, ["Tableau", "Excel"]);

// match percentage
assert.strictEqual(matchPercent({ cosine: null, haveCount: 0, missingCount: 0 }), null);
assert.strictEqual(matchPercent({ cosine: null, haveCount: 2, missingCount: 2 }), 50);
// semantic only (job lists no recognised skills): cos 0.35 -> midpoint of 0.1..0.6 = 50%
assert.strictEqual(matchPercent({ cosine: 0.35, haveCount: 0, missingCount: 0 }), 50);
// hybrid: 60% * (3/4) + 40% * 1.0 = 0.85
assert.strictEqual(matchPercent({ cosine: 0.9, haveCount: 3, missingCount: 1 }), 85);
// never claims a perfect match
assert.strictEqual(matchPercent({ cosine: 0.9, haveCount: 5, missingCount: 0 }), 98);
// a weak/negative cosine clamps at 0 rather than going negative
assert.strictEqual(matchPercent({ cosine: -0.2, haveCount: 0, missingCount: 0 }), 0);
// a single skill is too thin to trust 60/40 -> falls back to semantic
assert.strictEqual(matchPercent({ cosine: 0.35, haveCount: 1, missingCount: 0 }), 50);

// course link
const url = courseSearchUrl("Power BI");
assert(url.startsWith("https://www.youtube.com/results?search_query="));
assert(url.includes("Power%20BI"));
console.log("ALL MATCH-LOGIC TESTS PASSED");
