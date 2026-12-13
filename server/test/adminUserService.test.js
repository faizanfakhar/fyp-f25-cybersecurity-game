const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

// ─── Fakes ───────────────────────────────────────────────────
const docs = new Map();
const authUsers = new Map();
const calls = [];
let seq = 0;

const fakeDb = {
  collection: (col) => ({
    doc: (id = `auto${(seq += 1)}`) => ({
      async get() {
        const data = docs.get(`${col}/${id}`);
        return { exists: data !== undefined, data: () => ({ ...data }) };
      },
      async set(data) { docs.set(`${col}/${id}`, { ...data }); },
      async update(fields) { docs.set(`${col}/${id}`, { ...docs.get(`${col}/${id}`), ...fields }); },
      async delete() { docs.delete(`${col}/${id}`); },
    }),
  }),
};
const fakeAuth = {
  async getUser(uid) {
    if (!authUsers.has(uid)) throw Object.assign(new Error("none"), { code: "auth/user-not-found" });
    return authUsers.get(uid);
  },
  async updateUser(uid, fields) { calls.push(["updateUser", uid, fields]); Object.assign(authUsers.get(uid), fields); },
  async revokeRefreshTokens(uid) { calls.push(["revoke", uid]); },
  async deleteUser(uid) { calls.push(["deleteUser", uid]); authUsers.delete(uid); },
};
require.cache[path.resolve(__dirname, "../services/firebaseAdmin.js")] = {
  id: "fake", filename: "fake", loaded: true, exports: { db: fakeDb, auth: fakeAuth },
};
const svc = require("../services/adminUserService");

const logs = () => [...docs.entries()].filter(([k]) => k.startsWith("adminAuditLogs/")).map(([, v]) => v);

test.beforeEach(() => {
  docs.clear(); authUsers.clear(); calls.length = 0;
  docs.set("users/admin1", { role: "admin", email: "a@x.com" });
  authUsers.set("admin1", { customClaims: { admin: true } });
  docs.set("users/p1", { role: "player", email: "p@x.com", isActive: true });
  authUsers.set("p1", { customClaims: {} });
});

test("suspend disables auth, revokes tokens, flags the profile and logs it", async () => {
  const res = await svc.setUserActive("admin1", "p1", false, "cheating");
  assert.deepEqual(res, { uid: "p1", isActive: false });
  assert.deepEqual(calls, [["updateUser", "p1", { disabled: true }], ["revoke", "p1"]]);
  const user = docs.get("users/p1");
  assert.equal(user.isActive, false);
  assert.equal(user.suspendedBy, "admin1");
  assert.equal(user.suspendReason, "cheating");
  const [entry] = logs();
  assert.equal(entry.action, "user.suspend");
  assert.equal(entry.adminUid, "admin1");
  assert.equal(entry.targetUid, "p1");
  assert.ok(entry.createdAt);
});

test("reactivate re-enables the account and clears suspension fields", async () => {
  await svc.setUserActive("admin1", "p1", false);
  calls.length = 0;
  await svc.setUserActive("admin1", "p1", true);
  assert.deepEqual(calls, [["updateUser", "p1", { disabled: false }]]);
  const user = docs.get("users/p1");
  assert.equal(user.isActive, true);
  assert.equal(user.suspendedBy, null);
  assert.deepEqual(logs().map((l) => l.action), ["user.suspend", "user.reactivate"]);
});

test("admins cannot act on themselves or other admins", async () => {
  await assert.rejects(svc.setUserActive("admin1", "admin1", false), { status: 400 });
  docs.set("users/admin2", { role: "admin" });
  await assert.rejects(svc.setUserActive("admin1", "admin2", false), { status: 403 });
  // Admin by custom claim only (Firestore role still says player).
  docs.set("users/claim", { role: "player" });
  authUsers.set("claim", { customClaims: { admin: true } });
  await assert.rejects(svc.deleteUser("admin1", "claim"), { status: 403 });
  assert.equal(logs().length, 0);
  assert.equal(calls.length, 0);
});

test("unknown users return 404", async () => {
  await assert.rejects(svc.setUserActive("admin1", "ghost", false), { status: 404 });
});

test("delete removes the auth account and profile, and logs it", async () => {
  await svc.deleteUser("admin1", "p1");
  assert.equal(docs.has("users/p1"), false);
  assert.equal(authUsers.has("p1"), false);
  assert.equal(logs()[0].action, "user.delete");
  assert.equal(logs()[0].targetEmail, "p@x.com");
});

test("delete still cleans up when the auth record is already gone", async () => {
  authUsers.delete("p1");
  await svc.deleteUser("admin1", "p1");
  assert.equal(docs.has("users/p1"), false);
});
