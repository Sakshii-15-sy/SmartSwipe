import fs from "node:fs";
import path from "node:path";
import { FULL_STRENGTH_AT, buildProfile, scoreJobs } from "../../src/lib/ranking";

let failed = 0;
const check = (name: string, cond: boolean, extra?: unknown) => {
  if (cond) console.log("ok:", name);
  else {
    failed++;
    console.error("FAIL:", name, extra ?? "");
  }
};

// 1) Same numbers as the Python implementation on random vectors.
const cases = JSON.parse(
  fs.readFileSync(path.join(__dirname, "fixtures", "ranking-parity.json"), "utf8")
);
let maxDiff = 0;
for (const c of cases) {
  const { learned, plain } = scoreJobs(c.resume, c.jobs, c.liked, c.skipped);
  for (let i = 0; i < learned.length; i++) {
    maxDiff = Math.max(maxDiff, Math.abs(learned[i] - c.learned[i]), Math.abs(plain[i] - c.plain[i]));
  }
}
check(`matches Python on ${cases.length} random cases (max diff ${maxDiff.toExponential(1)})`, maxDiff < 1e-9);

// 2) Behaviour: same toy scenario as matching-service/tests/test_ranking.py.
const resume = [1, 0, 0];
const jobs = [
  [0.9, 0.3, 0],
  [0.5, 0.8, 0],
  [0.1, 0, 1],
];
const order = (s: number[]) => s.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);

const none = scoreJobs(resume, jobs, [], []);
check("no swipes -> learned equals resume similarity", none.learned.every((v, i) => Math.abs(v - none.plain[i]) < 1e-12));
check("no swipes -> resume order", order(none.learned).join() === "0,1,2", order(none.learned));

const liked = Array.from({ length: FULL_STRENGTH_AT }, () => [0.4, 0.9, 0]);
const likedRun = scoreJobs(resume, jobs, liked, []);
check("liking frontend jobs promotes job 1", order(likedRun.learned)[0] === 1, order(likedRun.learned));
check("displayed resume score does not move", likedRun.plain.every((v, i) => v === none.plain[i]));

const skipped = Array.from({ length: FULL_STRENGTH_AT }, () => [0.9, 0.3, 0]);
const skipRun = scoreJobs(resume, jobs, [], skipped);
check("skipping job-0-like roles lowers job 0", skipRun.learned[0] < none.learned[0]);

// 3) Edge cases don't blow up.
const p = buildProfile([0, 0, 0], [], []);
check("zero resume vector is safe", p.every((x) => x === 0));
check("zero-vector job scores 0", scoreJobs([1, 0, 0], [[0, 0, 0]], [], []).learned[0] === 0);

if (failed) process.exit(1);
console.log("ALL RANKING (TS) TESTS PASSED");
