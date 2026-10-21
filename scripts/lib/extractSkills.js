// Skill extractor for the job-collection script. Uses the SAME keyword list
// as the app (src/lib/skills-list.json) so skills found at fetch time match
// the skills the app compares against a resume.

const skillData = require("../../src/lib/skills-list.json");

const SKILL_KEYWORDS = skillData.skills;
const CASE_SENSITIVE = new Set(skillData.caseSensitive);

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Lookarounds instead of \b so "C++" / "C#" work, and so "Rust" doesn't
// match inside "trust" or "Java" inside "JavaScript".
const PATTERNS = SKILL_KEYWORDS.map((skill) => ({
  skill,
  re: new RegExp(
    `(?<![A-Za-z0-9])${escapeRegExp(skill)}s?(?![A-Za-z0-9])`,
    CASE_SENSITIVE.has(skill) ? "" : "i"
  ),
}));

/**
 * @param {string} text
 * @returns {string[]} de-duplicated list of matched skills
 */
function extractSkills(text) {
  if (!text) return [];
  return PATTERNS.filter(({ re }) => re.test(text)).map(({ skill }) => skill);
}

module.exports = { extractSkills, SKILL_KEYWORDS };
