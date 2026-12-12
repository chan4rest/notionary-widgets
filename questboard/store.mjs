import { fresh, run, tick, day } from "./core.mjs";
import { endpoint } from "./config.mjs";
export const demo = !endpoint;
export const db = await new Promise((resolve, reject) => {
  let r = indexedDB.open("notionary-quest-v1", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("board");
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});
let slot = endpoint || "demo";
function disk(value) {
  return new Promise((resolve, reject) => {
    let tx = db.transaction("board", value ? "readwrite" : "readonly"),
      store = tx.objectStore("board");
    let r = value ? store.put(value, slot) : store.get(slot);
    tx.oncomplete = () => resolve(r.result);
    tx.onabort = () => reject(tx.error || Error("로컬 저장 실패"));
  });
}
export let data = (await disk()) || { base: fresh(), queue: [], errors: {} },
  state,
  busy = false;
export const token = () => localStorage.getItem(slot + "-access");
export async function remote(op, access = token()) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + access,
    },
    body: JSON.stringify({ op }),
    signal: AbortSignal.timeout(45000),
  });
  const result = await response.json();
  if (response.status === 401) localStorage.removeItem(slot + "-access");
  if (!response.ok) throw Error(result.error || "서버 연결 실패");
  return result;
}
export async function login(password) {
  await remote(null, password);
  localStorage.setItem(slot + "-access", password);
}
export function refresh() {
  state = structuredClone(data.base);
  for (const op of data.queue)
    try {
      run(state, op);
    } catch {}
  tick(state, day());
}
function groupOf(op) {
  return (op.key || op.id).split("_")[0];
}
let tail = Promise.resolve();
function lock(fn) {
  const result = tail.then(async () => {
    busy = true;
    try {
      return await fn();
    } finally {
      busy = false;
    }
  });
  tail = result.catch(() => {});
  return result;
}
async function save(next) {
  await disk(next);
  data = next;
  refresh();
}
export function flush() {
  return lock(async () => {
    let next = structuredClone(data);
    if (demo) {
      tick(next.base, day());
      await save(next);
      return;
    }
    if (!navigator.onLine || !token()) {
      refresh();
      return;
    }
    const blocked = new Set();
    for (const op of data.queue) {
      const group = groupOf(op);
      if (blocked.has(group)) continue;
      try {
        next.base = await remote(op);
        next.queue = next.queue.filter((x) => x.id !== op.id);
        delete next.errors[op.id];
      } catch (e) {
        next.errors[op.id] = e.message;
        blocked.add(group);
      }
      await save(structuredClone(next));
    }
    next.base = await remote(null);
    await save(next);
  });
}
export function commit(type, key, p, original) {
  return lock(async () => {
    let op = original || {
        type,
        key,
        p,
        at: Date.now(),
        id: crypto.randomUUID(),
      },
      next = structuredClone(data);
    const ai = ["generate", "reroll", "full", "single"].includes(
      p?.action || type,
    );
    if (type === "toggle" && !original)
      op.expectedDone = state.items.find((x) => x.id === key)?.done || null;
    if (demo) {
      if (ai) throw Error("AI 서버 연결이 필요합니다");
      run(next.base, op);
    } else if (!navigator.onLine) {
      if (
        ai ||
        ![
          "book",
          "toggle",
          "move",
          "add",
          "remove",
          "complete",
          "abandon",
          "proposal",
        ].includes(type)
      )
        throw Error("서버 동기화 후 이용할 수 있습니다");
      run(structuredClone(state), op);
      next.queue.push(op);
    } else {
      try {
        if (data.queue.some((x) => groupOf(x) === groupOf(op)))
          throw Error("이 항목의 이전 작업을 먼저 동기화하세요");
        next.base = await remote(op);
      } catch (e) {
        e.original = op;
        if (type === "book" && !next.queue.some((x) => x.id === op.id)) {
          next.queue.push(op);
          next.errors[op.id] = e.message;
          await save(next);
        }
        throw e;
      }
    }
    await save(next);
  });
}
refresh();
