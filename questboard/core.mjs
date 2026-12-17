import { questions } from "./questions.mjs";
export const day = (ms = Date.now()) =>
  new Date(ms + 32400000).toISOString().slice(0, 10);
export const plus = (d, n = 1) =>
  new Date(Date.parse(d) + 86400000 * n).toISOString().slice(0, 10);
export const fresh = () => ({
  items: [],
  rules: [],
  goals: [],
  quests: [],
  books: {},
  ledger: [],
  uses: {},
  days: [],
});
export function check(x, msg = "현재 상태에서 처리할 수 없습니다") {
  if (!x) throw Error(msg);
  return x;
}
const name = (x) =>
  check(
    typeof x === "string" && x.trim() && x.length <= 500,
    "이름을 확인하세요",
  ) && x.trim();
export function due(r, d) {
  if (!r || d < r.start || (r.end && d > r.end)) return false;
  const w = new Date(d).getUTCDay(),
    n = +d.slice(-2);
  switch (r.kind) {
    case "매일":
      return true;
    case "매주":
      return r.week.includes(w);
    case "매월 초":
      return n === 1;
    case "매월 말일":
      return plus(d).endsWith("-01");
    case "매월 지정일":
      return n === r.num;
    case "매월 N번째 요일":
      return (
        w === r.weekday &&
        (r.n === 5
          ? plus(d, 7).slice(0, 7) !== d.slice(0, 7)
          : Math.ceil(n / 7) === r.n)
      );
  }
}
export function scheduled(t, d) {
  return (
    !t.pause &&
    (t.exceptions[d] ?? due(t.versions.filter((v) => v.from <= d).at(-1), d))
  );
}
export const visible = (s, d) =>
  s.items
    .filter(
      (i) =>
        !i.deleted && (!i.rule || i.date === d) && (!i.done || i.done === d),
    )
    .sort((a, b) => (a.time || 0) - (b.time || 0));
export const today = (s, d) => s.quests.filter((q) => q.date === d);
export function count(arr) {
  let a = arr.filter((i) => i.state !== "proposal");
  return "(" + a.filter((i) => i.done).length + "/" + a.length + ")";
}
export function select(pool, books, d, seed) {
  const used = new Set(
    Object.entries(books)
      .filter(([date]) => date >= plus(d, -365) && date < d)
      .map(([, b]) => b.group),
  );
  const choices = pool.filter((q) => !used.has(q.group));
  return choices[Math.floor(seed * choices.length)];
}
function spawn(s, t, d) {
  if (!scheduled(t, d) || s.items.some((i) => i.rule === t.id && i.date === d))
    return;
  s.items.push({
    id: t.id + "_" + d,
    rule: t.id,
    date: d,
    title: (t.versions.filter((v) => v.from <= d).at(-1) || t.versions[0])
      .title,
  });
}
function pay(s, id, delta, label, at, currency = "✦") {
  if (!s.ledger.some((l) => l.id === id))
    s.ledger.push({ id, delta, label, at, currency });
}
export function settle(s, d, at) {
  const qs = today(s, d).filter((q) => q.state !== "proposal");
  if (qs.length && qs.every((q) => q.done))
    pay(s, "all:" + d, 3, d + " 전부 완료", at);
  else s.ledger = s.ledger.filter((l) => l.id !== "all:" + d);
}
export function tick(s, d, seed = Math.random()) {
  if (!s.books[d]) {
    if (s.seed)
      seed =
        ([...(d + s.seed)].reduce(
          (n, c) => Math.imul(n ^ c.charCodeAt(0), 16777619),
          2166136261,
        ) >>>
          0) /
        4294967296;
    const q = select(questions, s.books, d, seed);
    s.books[d] = {
      ...(q || { text: "새 질문이 필요합니다" }),
      values: ["", "", ""],
    };
  }
  if (!s.days.includes(d)) {
    const old = s.days.at(-1);
    if (old && old < d) settle(s, old, Date.parse(d) - 32400000);
    s.days.push(d);
    s.days.sort();
    for (const t of s.rules) spawn(s, t, d);
  }
}
export function validateDates(goal, entries, today = "") {
  const steps = goal.steps.filter(x => !x.done);
  check(goal.state === "active" && Array.isArray(entries) && steps.length &&
    steps.length === entries.length, "단계가 변경됐습니다. 다시 열어 주세요.");
  let prev = "";
  steps.forEach((step,i)=>{
    const row = entries[i];
    check(row.id === step.id && row.before === (step.planned || "") && row.title === step.title,
      "단계 또는 일정이 변경됐습니다. 다시 열어 주세요.");
    const date = row.date;
    if(date === "") return;
    check(typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      Number.isFinite(Date.parse(date)) && plus(date,0) === date,"날짜를 확인하세요.");
    check(date >= prev, "예정일을 단계 순서대로 지정해 주세요.");
    if(today && !row.fixed) check(date >= today, "AI가 지난 날짜를 제안했습니다. 다시 시도하세요.");
    prev = date;
  });
  return steps;
}
export function run(s, op, ai) {
  const { type, id, key, at, p = {} } = op,
    d = day(at);
  tick(s, d);
  const i = s.items.find((i) => i.id === key),
    t = s.rules.find((t) => t.id === key),
    g = s.goals.find((g) => g.id === key),
    q = s.quests.find((q) => q.id === key && q.date === d);
  const open = () => check(i && visible(s, d).includes(i) && !i.done);
  function version(from) {
    const r = p.rule;
    check(
      /^\d{4}-\d{2}-\d{2}$/.test(r.start) &&
        (!r.end || /^\d{4}-\d{2}-\d{2}$/.test(r.end)),
    );
    check(
      r.start &&
        (!r.end || r.end >= r.start) &&
        (r.kind !== "매주" || r.week.length),
      "반복 일정을 확인하세요",
    );
    return { ...r, title: name(p.title), from };
  }
  switch (type) {
    case "book":
      check(
        Object.hasOwn(s.books, key) &&
          Array.isArray(p.values) &&
          p.values.length === 3 &&
          p.values.every((v) => typeof v === "string"),
      );
      s.books[key].values = p.values;
      break;
    case "add":
      if (p.rule) {
        let template = { id, versions: [version(d)], exceptions: {} };
        s.rules.push(template);
        spawn(s, template, d);
        const latest = s.days.at(-1);
        if (latest > d) spawn(s, template, latest);
      } else s.items.push({ id, date: d, title: name(p.title) });
      break;
    case "toggle":
      check(i && visible(s, d).includes(i));
      if (Object.hasOwn(op, "expectedDone"))
        check((i.done || null) === op.expectedDone, "이미 변경된 항목입니다");
      pay(s, id, i.done ? -1 : 1, i.title, at, "✧");
      if (i.done) {
        delete i.done;
        delete i.time;
      } else {
        i.done = d;
        i.time = at;
      }
      break;
    case "move": {
      open();
      let target = s.items.find((x) => x.id === p.before);
      s.items.splice(s.items.indexOf(i), 1);
      s.items.splice(target ? s.items.indexOf(target) : s.items.length, 0, i);
      break;
    }
    case "remove":
      open();
      i.deleted = true;
      if (i.rule && p.mode) {
        let r = check(s.rules.find((r) => r.id === i.rule));
        r.pause = true;
        if (p.mode === "delete") s.rules.splice(s.rules.indexOf(r), 1);
      }
      break;
    case "pause":
      t.pause = !t.pause;
      if (!t.pause) spawn(s, t, d);
      break;
    case "erase":
      check(t);
      s.rules.splice(s.rules.indexOf(t), 1);
      break;
    case "rule": {
      const from = p.from || plus(d);
      check(from >= d);
      const current = s.items.find((x) => x.rule === key && x.date === from);
      if (
        !p.from &&
        t.versions.at(-1).end &&
        t.versions.at(-1).end < d &&
        p.rule.start <= d
      ) {
        t.versions = t.versions.filter((v) => v.from < d);
        t.versions.push(version(d));
        spawn(s, t, d);
        break;
      }
      if (p.from) {
        check(
          scheduled(t, from) && !current?.done && !current?.deleted,
          "미완료 예정 회차를 선택하세요",
        );
        if (current) s.items.splice(s.items.indexOf(current), 1);
      }
      if (p.once) {
        check(p.to >= t.versions[0].from);
        check(
          p.to >= d &&
            p.to !== from &&
            !scheduled(t, p.to) &&
            !s.items.some((x) => x.rule === key && x.date === p.to),
          "다른 빈 날짜를 선택하세요",
        );
        t.exceptions[from] = false;
        t.exceptions[p.to] = true;
      } else {
        t.versions = t.versions.filter((v) => v.from < from);
        t.versions.push(version(from));
        for (const date in t.exceptions)
          if (date >= from) delete t.exceptions[date];
      }
      spawn(s, t, d);
      break;
    }
    case "goal": {
      const data = {
        title: name(p.title),
        description: p.description,
        priority: p.priority,
        deadline: p.deadline,
        category: p.category,
      };
      if (g) {
        check(g.state === "active");
        Object.assign(g, data);
      } else
        s.goals.push({
          ...data,
          id,
          state: "active",
          date: d,
          steps: [],
          full: 0,
          single: 0,
        });
      break;
    }
    case "destroy":
      check(g);
      s.goals.splice(s.goals.indexOf(g), 1);
      s.quests = s.quests.filter(
        (x) => x.goal !== key || x.state !== "proposal",
      );
      break;
    case "resume":
      check(g.state === "quit");
      g.state = "active";
      break;
    case "finish":
    case "quit":
      check(g.state === "active");
      g.state = type;
      s.quests = s.quests.filter(
        (x) => x.goal !== key || x.state !== "proposal",
      );
      if (type === "finish" && ["프로젝트", "포트폴리오"].includes(g.category))
        pay(s, key + ":goal", g.category === "프로젝트" ? 8 : 10, g.title, at);
      break;
    case "schedule": {
      validateDates(check(g),p.entries).forEach((step,i)=>{
        if(p.entries[i].date) step.planned=p.entries[i].date;
        else delete step.planned;
      });
      break;
    }
    case "step": {
      check(g.state === "active");
      let a = g.steps,
        j = a.findIndex((x) => x.id === p.step),
        x = a[j],
        first = a.findIndex((x) => !x.done);
      if (p.step) check(x && !x.done);
      if (!["add", "full"].includes(p.action)) check(x && !x.done);
      switch (p.action) {
        case "add":
          check(!g.closed);
          a.push({ id, title: name(p.title) });
          break;
        case "edit":
          x.title = name(p.title);
          break;
        case "up":
          check(j > first && first >= 0);
          a.splice(j - 1, 0, ...a.splice(j, 1));
          break;
        case "delete":
          check(j >= 0);
          a.splice(j, 1);
          break;
        case "hold":
          check(j === first);
          x.hold = name(p.title);
          x.held = d;
          x.suggest = false;
          break;
        case "done":
          check(j === first);
          x.done = d;
          if (j === a.length - 1) {
            g.closed = true;
            pay(s, key + ":chain", 5, g.title + " 체인", at);
          }
          break;
        case "single":
          check(g.single < 5 && x);
          x.title = name(ai[0].title);
          g.single++;
          break;
        case "full":
          check(
            !g.closed &&
              ai.length &&
              ((!g.generated && !a.length) || g.full < 3),
          );
          if (g.generated || a.length) g.full++;
          g.generated = true;
          g.steps = a
            .filter((x) => x.done)
            .concat(
              ai.map((v, k) => ({ id: id + "_" + k, title: name(v.title) })),
            );
          break;
        default:
          throw Error("단계 오류");
      }
      break;
    }
    case "proposal": {
      check(q?.state === "proposal");
      if (p.action === "reroll") {
        check((s.uses[d] || 0) < 3);
        q.title = name(ai[0].title);
        q.detail = ai[0].detail;
        s.uses[d] = (s.uses[d] || 0) + 1;
      } else {
        q.title = name(p.title);
        q.detail = p.detail;
        if (p.action === "approve") {
          check(today(s, d).filter((x) => x.state !== "proposal").length < 7);
          q.state = "open";
        }
      }
      break;
    }
    case "complete":
    case "abandon":
      check(q?.state === "open");
      q.state = type;
      if (type === "complete") {
        q.done = d;
        pay(s, key + ":quest", 1, q.title, at);
      }
      break;
    case "generate": {
      const room = 7 - today(s, d).length;
      check(room > 0 && ai.length);
      ai.slice(0, room).forEach((v, k) => {
        let goal = check(
            s.goals.find((x) => x.state === "active" && x.id === v.goal),
          ),
          step = goal.steps.find((x) => !x.done);
        if (
          step &&
          v.suggest === true &&
          step.held !== d &&
          s.quests.some((x) => x.step === step.id && x.done)
        )
          step.suggest = true;
        s.quests.push({
          id: id + "_" + k,
          title: name(v.title),
          detail: v.detail,
          goal: v.goal,
          step: step?.id,
          date: d,
          state: "proposal",
        });
      });
      break;
    }
    default:
      throw Error("알 수 없는 작업");
  }
  return s;
}
