// Tiny in-memory Firestore: doc get/set/update, where/limit queries and
// transactions (reads then writes, applied as they are queued). Enough for
// the services under test; not a general emulator.
const store = new Map(); // "collection/id" -> data
let autoId = 0;

// Deep-copy plain objects/arrays; keep class instances (Timestamp) as they are.
const clone = (value) => {
  if (Array.isArray(value)) return value.map(clone);
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clone(v)]));
  }
  return value;
};

const setPath = (obj, dotted, value) => {
  const keys = dotted.split(".");
  let cur = obj;
  keys.slice(0, -1).forEach((key) => { cur[key] = cur[key] || {}; cur = cur[key]; });
  cur[keys[keys.length - 1]] = clone(value);
};

const snap = (col, id) => {
  const data = store.get(`${col}/${id}`);
  return { id, exists: data !== undefined, data: () => clone(data) };
};

const docRef = (col, id) => ({
  id,
  get: async () => snap(col, id),
  set: async (data) => { store.set(`${col}/${id}`, clone(data)); },
  update: async (fields) => {
    const data = store.get(`${col}/${id}`);
    if (!data) throw new Error(`No document ${col}/${id}`);
    for (const [key, value] of Object.entries(fields)) setPath(data, key, value);
  },
});

// where("field", "==", value) / orderBy / limit, enough for the pool and caches.
const query = (col, filters = [], order = null, max = Infinity) => ({
  where: (field, op, value) => {
    if (op !== "==") throw new Error(`fakeFirestore: unsupported operator ${op}`);
    return query(col, [...filters, [field, value]], order, max);
  },
  orderBy: (field, dir = "asc") => query(col, filters, [field, dir], max),
  limit: (n) => query(col, filters, order, n),
  get: async () => {
    const prefix = `${col}/`;
    let docs = [...store.entries()]
      .filter(([key]) => key.startsWith(prefix) && !key.slice(prefix.length).includes("/"))
      .map(([key, data]) => ({ id: key.slice(prefix.length), data }))
      .filter(({ data }) => filters.every(([field, value]) => data[field] === value));
    if (order) {
      const [field, dir] = order;
      const val = (d) => (d.data[field]?.toMillis ? d.data[field].toMillis() : d.data[field]);
      docs.sort((x, y) => (val(x) > val(y) ? 1 : val(x) < val(y) ? -1 : 0) * (dir === "desc" ? -1 : 1));
    }
    docs = docs.slice(0, max).map(({ id }) => snap(col, id));
    return { docs, empty: docs.length === 0, size: docs.length };
  },
});

const db = {
  collection: (col) => ({ doc: (id = `auto${(autoId += 1)}`) => docRef(col, id), ...query(col) }),
  async runTransaction(fn) {
    const writes = [];
    const out = await fn({
      get: (ref) => ref.get(),
      set: (ref, data) => writes.push(() => ref.set(data)),
      update: (ref, fields) => writes.push(() => ref.update(fields)),
    });
    for (const w of writes) await w();
    return out;
  },
};

module.exports = { db, store, clone };
