// Run with: node scripts/tests/test-skills-and-dates.js
const assert = require("assert");
const { extractSkills } = require("../lib/extractSkills");
const { parseRelativeDate, toDate } = require("../lib/dates");

// --- skills -----------------------------------------------------------
const sample =
  "We build with Java and JavaScript, C++ and C#, and REST APIs. " +
  "You will excel in a team that values trust. Strong SQL and Power BI needed. " +
  "Excel is a plus. Experience with Node.js, CI/CD and scikit-learn.";
const found = extractSkills(sample);
console.log("found:", found.join(", "));

for (const s of ["Java", "JavaScript", "C++", "C#", "REST API", "SQL", "Power BI",
                 "Excel", "Node.js", "CI/CD", "Scikit-learn"]) {
  assert(found.includes(s), `should find ${s}`);
}
assert(!found.includes("Rust"), '"trust" must not match Rust');
assert(extractSkills("you will excel at this").length === 0, 'verb "excel" must not match Excel');
assert(!extractSkills("We use JavaScript").includes("Java"), "Java must not match inside JavaScript");
assert(extractSkills("")?.length === 0 && extractSkills(null)?.length === 0, "empty input is safe");
console.log("ok: skill extraction (C++/C#, no trust->Rust, no excel-verb, no Java-in-JavaScript)");

// --- dates ------------------------------------------------------------
const now = new Date("2026-10-16T10:00:00Z");
const daysAgo = (d) => Math.round((now - d) / 86400000);
assert.strictEqual(daysAgo(parseRelativeDate("3 days ago", now)), 3);
assert.strictEqual(daysAgo(parseRelativeDate("1 week ago", now)), 7);
assert.strictEqual(daysAgo(parseRelativeDate("30+ days ago", now)), 30);
assert.strictEqual(daysAgo(parseRelativeDate("2 months ago", now)), 60);
assert.strictEqual(daysAgo(parseRelativeDate("yesterday", now)), 1);
assert.strictEqual(daysAgo(parseRelativeDate("Just posted", now)), 0);
assert.strictEqual(Math.round((now - parseRelativeDate("5 hours ago", now)) / 3600000), 5);
assert.strictEqual(parseRelativeDate("whenever", now), null);
assert.strictEqual(parseRelativeDate(undefined, now), null);
assert.strictEqual(toDate("not a date"), null);
assert.strictEqual(toDate(null), null);
assert(toDate("2026-10-01T00:00:00Z") instanceof Date);
assert(toDate(1760000000000) instanceof Date);
console.log("ok: relative-date parsing and safe date conversion");
console.log("ALL SKILL + DATE TESTS PASSED");
