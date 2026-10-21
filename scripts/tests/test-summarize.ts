import { cleanDescription, summarizeJob } from "../../src/lib/summarize";

let failed = 0;
function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) console.log("ok:", name);
  else {
    failed++;
    console.error("FAIL:", name, extra !== undefined ? JSON.stringify(extra, null, 1) : "");
  }
}

// 1) Greenhouse-style: escaped HTML with headings and lists.
const gh = `&lt;p&gt;About Acme: We are a leading fintech company founded in 2012 with offices worldwide.&lt;/p&gt;
&lt;h3&gt;What you'll do&lt;/h3&gt;&lt;ul&gt;&lt;li&gt;Build dashboards in Power BI for the finance team&lt;/li&gt;&lt;li&gt;Write SQL queries to analyse customer data&lt;/li&gt;&lt;li&gt;Present insights to stakeholders every week&lt;/li&gt;&lt;/ul&gt;
&lt;h3&gt;Requirements&lt;/h3&gt;&lt;ul&gt;&lt;li&gt;Good knowledge of SQL and Excel&lt;/li&gt;&lt;li&gt;Pursuing a B.Tech or equivalent degree&lt;/li&gt;&lt;/ul&gt;
&lt;h3&gt;Benefits&lt;/h3&gt;&lt;ul&gt;&lt;li&gt;Free lunch and gym&lt;/li&gt;&lt;/ul&gt;`;
const a = summarizeJob("Data Analyst Intern", gh);
check("no raw tags leak", !/[<>]|&lt;|&gt;/.test(a.fullText), a.fullText);
check("tasks come from the 'What you'll do' section", a.tasks.length === 3 && /Power BI/.test(a.tasks[0]), a.tasks);
check("requirements come from Requirements section", a.requirements.length === 2 && /SQL/.test(a.requirements[0]), a.requirements);
check("benefits and company blurb are dropped", ![...a.tasks, ...a.requirements].some((x) => /lunch|fintech|founded/i.test(x)));
check("internship detected", a.facts.jobType === "Internship" && a.facts.experience === "Freshers welcome", a.facts);

// 2) Google Jobs style: plain paragraph, no headings.
const plain = `Acme is a global leader in cloud software and our mission is to help every business grow. We are an equal opportunity employer. You will build ETL pipelines in Python and maintain data warehouse tables. You will collaborate with product managers to define metrics. Candidates should have 2-4 years of experience with SQL and Python. Strong understanding of statistics is required. Remote friendly role.`;
const b = summarizeJob("Senior Data Engineer", plain);
check("fallback: tasks found", b.tasks.some((t) => /ETL/.test(t)) && b.tasks.length >= 2, b.tasks);
check("fallback: requirements found", b.requirements.some((t) => /SQL and Python/.test(t)), b.requirements);
check("fallback: company marketing dropped", ![...b.tasks, ...b.requirements].some((x) => /global leader|equal opportunity/i.test(x)), b);
check("facts: 2–4 yrs, remote", b.facts.experience === "2–4 yrs" && b.facts.workMode === "Remote", b.facts);

// 3) Long items are cut on a word boundary and never exceed the limit.
const long = summarizeJob("Analyst", "Responsibilities:\n- " + "Analyse very important business data and report to leadership ".repeat(6));
check("long item truncated with ellipsis", long.tasks[0].length <= 125 && long.tasks[0].endsWith("…"), long.tasks);

// 4) Bullet glyphs and empty input are safe.
check("• bullets become lines", cleanDescription("Skills • SQL • Python").includes("\n- SQL"));
const empty = summarizeJob("X", "");
check("empty description is safe", empty.tasks.length === 0 && empty.requirements.length === 0 && empty.fullText === "");

if (failed) {
  console.error(`${failed} summarize test(s) failed`);
  process.exit(1);
}
console.log("ALL SUMMARIZE TESTS PASSED");
