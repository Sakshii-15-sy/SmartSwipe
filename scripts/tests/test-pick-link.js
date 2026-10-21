// Run with: node scripts/tests/test-pick-link.js
// Checks the "is this link on the company's own website?" logic that decides
// whether a Google Jobs result gets the "company" or "aggregator" label.
const assert = require("assert");
const fs = require("fs");
const src = fs.readFileSync(__dirname + "/../fetch-jobs.js", "utf8");
// pull pickApplyLink out of the script without running main()
const start = src.indexOf("function pickApplyLink");
const end = src.indexOf("async function fetchGreenhouseJobs");
const pickApplyLink = new Function(src.slice(start, end) + "; return pickApplyLink;")();

const job = {
  apply_options: [
    { link: "https://www.linkedin.com/jobs/view/123" },
    { link: "https://careers.google.com/jobs/results/456" },
  ],
};
let r = pickApplyLink(job, "google");
assert.strictEqual(r.onCompanySite, true);
assert.strictEqual(r.url, "https://careers.google.com/jobs/results/456");

r = pickApplyLink({ apply_options: [{ link: "https://www.naukri.com/job-listings-x" }] }, "google");
assert.strictEqual(r.onCompanySite, false, "naukri is an aggregator");
assert.strictEqual(r.url, "https://www.naukri.com/job-listings-x");

// a third-party site that merely mentions the company in the PATH must not count
r = pickApplyLink({ apply_options: [{ link: "https://www.indeed.com/viewjob/google-engineer" }] }, "google");
assert.strictEqual(r.onCompanySite, false);

assert.strictEqual(pickApplyLink({ apply_options: [{ link: "https://amazon.jobs/en/jobs/1" }] }, "amazon").onCompanySite, true);
assert.strictEqual(pickApplyLink({ apply_options: [{ link: "https://ibegin.tcsapps.com/candidate/jobs/1" }] }, "tcs").onCompanySite, true);
assert.strictEqual(pickApplyLink({}, "google").url, null);
assert.strictEqual(pickApplyLink({ apply_options: [{ link: "not a url" }] }, "google").onCompanySite, false);
console.log("ALL APPLY-LINK TESTS PASSED");
