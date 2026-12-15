const test = require("node:test");
const assert = require("node:assert/strict");
const { toLeaderboard, LEADERBOARD_SIZE } = require("../services/leaderboard");

test("leaderboard sends only public fields and marks the caller", () => {
  const docs = [
    { id: "a", data: { displayName: "Ayesha", email: "a@x.pk", role: "admin", level: 5, totalScore: 2000, worldState: { completed: ["x", "y"] }, missionsCompleted: 1 } },
    { id: "b", data: { email: "b@x.pk", totalScore: 10 } },
  ];
  const rows = toLeaderboard(docs, "b");
  assert.deepEqual(rows[0], { rank: 1, uid: "a", me: false, displayName: "Ayesha", level: 5, totalScore: 2000, cleared: 3 });
  assert.deepEqual(rows[1], { rank: 2, uid: "b", me: true, displayName: "Player", level: 1, totalScore: 0 + 10, cleared: 0 });
  assert.equal(JSON.stringify(rows).includes("@"), false);
  assert.equal(JSON.stringify(rows).includes("admin"), false);
});

test("leaderboard is capped", () => {
  const docs = Array.from({ length: 30 }, (_, i) => ({ id: `u${i}`, data: { totalScore: 30 - i } }));
  assert.equal(toLeaderboard(docs, "u0").length, LEADERBOARD_SIZE);
});
