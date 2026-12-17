import { mountRoadmap } from "./roadmap.mjs?v=10";
import { validateDates, day, plus, visible, today, count } from "./core.mjs";
import {
  state as s,
  data,
  commit,
  flush,
  demo,
  remote, login,
  token,
  busy,
  refresh,
} from "./store.mjs";
const $ = (q) => document.querySelector(q),
  all = (q) => [...document.querySelectorAll(q)],
  by = (id) => document.getElementById(id);
const dialog = $("dialog"),
  rows = by("rows"),
  inputs = all("#paper textarea"),
  title = by("title");
const esc = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const btn = (action, text, key = "", cls = "") =>
  `<button type="button" class="${cls}" data-a="${action}" data-k="${esc(key)}">${text}</button>`;
const field = (key, value = "", placeholder = "", type = "text") =>
  `<input name="${key}" type="${type}" value="${esc(value)}" placeholder="${placeholder}">`;
const select = (key, opts, v) =>
  `<select name="${key}">${opts.map((x) => "<option " + (x === v ? "selected" : "") + ">" + x + "</option>").join("")}</select>`;
let tab = "growth",
  draft = false,
  rule = null,
  scroll = {},
  date = day(),
  journal = date,
  timer,
  dirty = 0,
  sending = false,
  problem = "",
  retry,
  opened = new Set();
let loaded = demo;
const roadmap = mountRoadmap({by,esc,read:()=>({
  goals:s.goals,
  message:demo ? (s.goals.length ? "로컬 데모" : "로컬 데모 · 등록된 목표가 없습니다.")
    : !navigator.onLine ? "오프라인 · 저장된 자료로 최신 상태와 다를 수 있습니다."
    : problem ? "조회 실패 · 저장된 자료가 최신 상태와 다를 수 있습니다."
    : !loaded ? "목표를 불러오는 중…" : ""
})});
function error(e, again) {
  by("error").hidden = false;
  by("error").textContent = e.message + (again ? " · 재시도" : " · 닫기");
  retry = again;
}
by("error").onclick = () => {
  by("error").hidden = true;
  retry?.();
};
function popup(h, body, submit) {
  dialog.innerHTML =
    "<header><h3>" +
    esc(h) +
    "</h3>" +
    btn("close", "×", "", "right") +
    "</header>" +
    body;
  if (!dialog.open) dialog.show();
  $("section").inert = true;
  by("roadmap").inert = $("article").inert = true;
  dialog.scrollTop = 0;
  if (submit)
    $("dialog form").onsubmit = (e) => {
      e.preventDefault();
      submit(Object.fromEntries(new FormData(e.target)), e.target);
    };
}
function close() {
  dialog.close();
  $("section").inert = false;
  by("roadmap").inert = $("article").inert = false;
  if (draft && tab === "list") title.focus({ preventScroll: true });
}
let yes;
function ask(msg, fn) {
  yes = fn;
  popup(
    "확인",
    "<p>" +
      esc(msg) +
      '</p><div class="flex">' +
      btn("close", "취소", "", "right") +
      btn("yes", "확인") +
      "</div>",
  );
}
function status() {
  const n = data.queue.length,
    f = Object.keys(data.errors).length;
  by("sync").hidden = navigator.onLine && !n && !problem && !busy;
  by("sync").textContent =
    problem || f ? "⚠ " + (f || 1) : "☁" + (busy ? "↻ " : " ") + n;
  by("mode").textContent = demo ? "로컬 데모" : !token() ? "로그인 필요" : "";
  by("calendar").classList.toggle("dot", journal !== date);
}
const proposalToggle = document.createElement("button");
proposalToggle.id = "proposalToggle";
proposalToggle.setAttribute("aria-controls", "rows");
by("add").after(proposalToggle);
const hideKey = "notionary.hideProposals";
let hideProposals = false;
try { hideProposals = localStorage.getItem(hideKey) === "1"; } catch {}
function setHiddenProposals(hidden) {
  hideProposals = hidden;
  try { localStorage.setItem(hideKey, hidden ? "1" : "0"); } catch {}
}
proposalToggle.onclick = () => {
  setHiddenProposals(!hideProposals);
  draw();
};
function draw(animate = false) {
  roadmap.render();
  let old = new Map(
    all(".row").map((x) => [x.id, x.getBoundingClientRect().top]),
  );
  const list = visible(s, date),
    growth = today(s, date),
    check = tab === "list";
  by("growth").textContent = "Daily Quest " + count(growth);
  by("list").textContent = "Checklist " + count(list);
  for (const id of ["growth", "list"])
    by(id).classList.toggle("active", tab === id);
  by("manage").hidden = !check;
  by("draft").hidden = !draft || !check;
  by("repeat").className = rule ? "active" : "";
  by("add").textContent = check
    ? draft
      ? "× 취소"
      : "＋ 추가"
    : growth.length
      ? "＋ 추가 제안 요청"
      : "✧ 퀘스트 제안 받기";
  by("add").disabled =
    !check && (growth.length >= 7 || (!navigator.onLine && !demo));
  by("hint").textContent = check
    ? ""
    : demo
      ? "AI 미연결"
      : s.aiError
        ? "AI 실패 · 다시 요청하세요"
        : "재생성 " + (3 - (s.uses[date] || 0)) + "회 남음";
  by("wallet").textContent = ["✦", "✧"]
    .map(
      (c) =>
        c +
        " " +
        data.base.ledger
          .filter((l) => l.currency === c)
          .reduce((a, l) => a + l.delta, 0),
    )
    .join("   ");
  const pending = growth.filter(x => x.state === "proposal").length;
  proposalToggle.hidden = check || !pending;
  proposalToggle.textContent = hideProposals ? `제안 보기 (${pending})` : "제안 숨기기";
  proposalToggle.setAttribute("aria-expanded", String(!hideProposals));
  const items = check ? list : hideProposals
    ? growth.filter(x => x.state !== "proposal") : growth;
  rows.innerHTML =
    items
      .map((x) => {
        const done = x.done,
          quit = x.state === "abandon",
          prop = x.state === "proposal",
          id = x.id;
        const box = prop
          ? "<span></span>"
          : `<button class="box" aria-label="${done ? "완료 취소" : "완료"}" data-a="${check ? "toggle" : "complete"}" data-k="${id}" ${!check && (done || quit) ? "disabled" : ""}>${done ? "✓" : quit ? "−" : ""}</button>`;
        const name =
          "<span><i>" +
          esc(x.title) +
          "</i></span>" +
          (x.rule ? "<small>↻</small>" : "");
        return (
          `<div class="row ${check ? "" : "quest"} ${done ? "done" : x.state || ""}" id="r${id}">` +
          (check
            ? !done
              ? '<span class="handle hover" draggable="true">⠿</span>'
              : "<span></span>"
            : "") +
          box +
          (check
            ? '<div class="name">' + name + "</div>"
            : btn("view", name, id, "name")) +
          '<span class="reward">' +
          (quit ? "—" : check ? "+1 ✧" : "+1 ✦") +
          "</span>" +
          (check
            ? done
              ? ""
              : btn("remove", "×", id, "hover")
            : prop
              ? btn("approve", "✓", id) + btn("reroll", "↻", id)
              : "<span></span>" +
                (done || quit ? "" : btn("abandon", "×", id))) +
          "</div>"
        );
      })
      .join("") ||
    '<div class="empty">' +
      (check
        ? "등록된 체크리스트가 없습니다."
        : hideProposals && pending
          ? "수락한 퀘스트가 없습니다."
        : !s.goals.some((g) => g.state === "active")
          ? "왼쪽 위 ✧ 버튼에서 첫 목표를 등록하세요."
          : demo
            ? "로컬 데모에서는 AI 제안을 받을 수 없습니다."
            : "오늘의 퀘스트 제안을 받아 보세요.") +
      "</div>";
  for (const el of all(".name span")) {
    let i = el.firstElementChild;
    if (i.scrollWidth > el.clientWidth) {
      i.style.width = "100%";
      i.style.overflow = "hidden";
      i.style.textOverflow = "ellipsis";
      el.parentElement.onmouseenter = () => {
        i.style.width = "max-content";
        let dx = i.offsetWidth - el.clientWidth;
        i.animate(
          [
            { transform: "none" },
            { transform: "translateX(-" + dx + "px)", offset: dx / (dx + 38) },
            { transform: "translateX(-" + dx + "px)" },
          ],
          { delay: 500, duration: (dx / 38) * 1000 + 1000 },
        ).onfinish = () => (i.style.width = "100%");
      };
      el.parentElement.onmouseleave = () => {
        i.getAnimations().forEach((a) => a.cancel());
        i.style.width = "100%";
      };
    }
  }
  if (animate)
    for (const x of all(".row"))
      if (old.has(x.id))
        x.animate(
          [
            {
              transform:
                "translateY(" +
                (old.get(x.id) - x.getBoundingClientRect().top) +
                "px)",
            },
            { transform: "none" },
          ],
          300,
        );
  status();
}
async function act(type, key, p, after = close, original) {
  if (sending) return;
  sending = true;
  by("error").hidden = true;
  by("hint").textContent = "처리 중…";
  $("main").setAttribute("aria-busy", "true");
  try {
    const wait = commit(type, key, p, original);
    queueMicrotask(status);
    await wait;
    if (type === "generate" && !s.aiError) setHiddenProposals(false);
    draw(type === "toggle");
    after();
  } catch (e) {
    error(e, () => act(type, key, p, after, e.original));
  } finally {
    sending = false;
    $("main").removeAttribute("aria-busy");
    if (by("hint").textContent === "처리 중…") by("hint").textContent = "";
    status();
  }
}
for (const id of ["growth", "list"])
  by(id).onclick = () => {
    scroll[tab] = rows.scrollTop;
    tab = id;
    draw();
    rows.scrollTop = scroll[id] || 0;
  };
function cancel() {
  draft = false;
  rule = null;
  title.value = "";
  draw();
}
by("add").onclick = () => {
  if (tab === "growth")
    return demo
      ? popup("AI 미연결", "Supabase와 서버 AI 키 설정 후 사용할 수 있습니다.")
      : act("generate");
  if (draft) return cancel();
  draft = true;
  draw();
  title.focus();
};
by("draft").onsubmit = (e) => {
  e.preventDefault();
  if (title.value.trim() && !sending) {
    title.readOnly = true;
    act("add", null, { title: title.value, rule }, () => {
      title.value = "";
      rule = null;
      draw();
      title.focus();
    }).finally(() => (title.readOnly = false));
  }
};
document.onkeydown = (e) => {
  if (e.key === "Escape") {
    if (dialog.open) {
      if (demo || token()) close();
    } else if (roadmap.visible()) roadmap.back();
    else if (tab === "list") cancel();
  }
};
let source, target, raf, speed;
rows.ondragstart = (e) => {
  if (!e.target.matches(".handle")) return e.preventDefault();
  source = e.target.parentElement;
  source.classList.add("drag");
  e.dataTransfer.setData("text/plain", source.id);
  function auto() {
    rows.scrollTop += speed || 0;
    raf = requestAnimationFrame(auto);
  }
  auto();
};
function cleanup() {
  cancelAnimationFrame(raf);
  speed = 0;
  source = null;
  target = null;
  all(".row").forEach((x) => x.classList.remove("before", "after", "drag"));
}
rows.ondragend = cleanup;
rows.ondragover = (e) => {
  if (!source) return;
  e.preventDefault();
  let b = rows.getBoundingClientRect(),
    y = e.clientY;
  speed = (Math.max(0, y - b.bottom + 32) - Math.max(0, b.top + 32 - y)) / 3;
  let a = all(".row:not(.done)").filter((x) => x !== source);
  a.forEach((x) => x.classList.remove("before", "after"));
  target = a.find((x) => x.getBoundingClientRect().top + 19 > y);
  if (target) target.classList.add("before");
  else a.at(-1)?.classList.add("after");
};
rows.ondrop = (e) => {
  if (source) {
    e.preventDefault();
    act("move", source.id.slice(1), { before: target?.id.slice(1) });
    cleanup();
  }
};
const weekdays = [..."일월화수목금토"];
function schedule(t, from = "") {
  let r = t
    ? t.versions.filter((x) => x.from <= (from || plus(date))).at(-1) ||
      t.versions[0]
    : rule;
  r = r || { start: date, week: [], num: 1 };
  popup(
    "반복 설정",
    "<form>" +
      (t ? field("title", r.title) : "") +
      select(
        "kind",
        [
          "매일",
          "매주",
          "매월 지정일",
          "매월 초",
          "매월 말일",
          "매월 N번째 요일",
        ],
        r.kind,
      ) +
      '<div id="week" class="full">' +
      weekdays
        .map(
          (w, j) =>
            '<input type="checkbox" name="w" value="' +
            j +
            '" ' +
            (r.week.includes(j) ? "checked" : "") +
            ">" +
            w,
        )
        .join(" ") +
      "</div>" +
      '<div id="num">' +
      select(
        "num",
        Array.from({ length: 31 }, (_, j) => j + 1),
        r.num,
      ) +
      '일</div><div id="nth">' +
      select(
        "n",
        ["첫째", "둘째", "셋째", "넷째", "마지막"],
        ["첫째", "둘째", "셋째", "넷째", "마지막"][r.n - 1],
      ) +
      select("weekday", weekdays, weekdays[r.weekday]) +
      "</div>" +
      '<div class="full flex">시작 ' +
      field("start", r.start, "", "date") +
      " 종료 " +
      field("end", r.end, "", "date") +
      "</div>" +
      (t
        ? "<small>" +
          (from ? from + " 이후 모두 변경" : "내일부터 적용") +
          "</small>"
        : btn("clear", "반복 해제")) +
      '<button class="right">✓ 적용</button></form>',
    (v, f) => {
      let next = {
        ...v,
        num: +v.num,
        n: f.elements.n.selectedIndex + 1,
        weekday: f.elements.weekday.selectedIndex,
        week: [...f.querySelectorAll(":checked[type=checkbox]")].map(
          (x) => +x.value,
        ),
      };
      if (
        !next.start ||
        (next.end && next.end < next.start) ||
        (next.kind === "매주" && !next.week.length)
      )
        return error(Error("날짜와 요일을 확인하세요"));
      if (t) act("rule", t.id, { rule: next, title: v.title, from }, manage);
      else {
        rule = next;
        draw();
        close();
      }
    },
  );
  let f = $("dialog form"),
    warned = false;
  f.onchange = () => {
    let k = f.elements.kind.value;
    by("week").hidden = k !== "매주";
    by("num").hidden = k !== "매월 지정일";
    by("nth").hidden = k !== "매월 N번째 요일";
    if (!warned && !by("num").hidden && +f.elements.num.value >= 29) {
      warned = true;
      alert(
        "지정일이 없는 달은 건너뜁니다. 매달 마지막 날을 원하면 매월 말일을 선택하세요.",
      );
    }
  };
  f.onchange();
}
by("repeat").onclick = () => schedule();
function manage() {
  popup(
    "반복 관리",
    s.rules
      .map((t) => {
        let r = t.versions.at(-1);
        return (
          '<div class="line">' +
          esc(r.title) +
          " · " +
          esc(r.kind) +
          (r.end ? " ~ " + esc(r.end) : "") +
          '<div class="flex">' +
          btn("editRule", "수정", t.id) +
          btn("exception", "회차 변경", t.id) +
          btn("pause", t.pause ? "재개" : "중단", t.id) +
          btn("erase", "영구 삭제", t.id) +
          "</div></div>"
        );
      })
      .join("") || "등록된 반복이 없습니다.",
  );
}
by("manage").onclick = manage;
function editSchedule(g) {
  const entries = g.steps.filter(x=>!x.done).map(x=>({
    id:x.id, title:x.title, before:x.planned||"", date:x.planned||""
  }));
  const back = roadmap.visible()?close:goals;
  popup("마일스톤 일정", '<form class="dates">'+
    entries.map((row,i)=>'<div><label for="date'+i+'">'+esc(row.title)+'</label>'+
      '<input type="date" id="date'+i+'" value="'+esc(row.date)+'">'+
      '<button type="button" title="예정일 지우기" aria-label="'+esc(row.title)+' 예정일 지우기">×</button></div>').join("")+
    '<footer><button type="button" id="plan">AI로 빈 날짜 제안</button><button>일정 저장</button></footer>'+
    '<output role="status"></output></form>',()=>{
      try {
        const rows=read();
        validateDates(g,rows);
        act("schedule",g.id,{entries:rows},back);
      } catch(e){msg.textContent=e.message}
    });
  const form=$(".dates"), msg=form.querySelector("output");
  const read=()=>entries.map((row,i)=>({...row,date:by("date"+i).value}));
  const info=()=>msg.textContent=g.deadline && read().some(x=>x.date>g.deadline)
    ?"목표 마감일("+g.deadline+") 이후 일정이 있습니다."
    :"예정일은 선택 사항입니다. 저장 전까지 변경되지 않습니다.";
  form.oninput=info;
  info();
  all(".dates div button").forEach((b,i)=>b.onclick=()=>{by("date"+i).value="";info()});
  by("plan").onclick=async()=>{
    try {
      const rows=read();
      validateDates(g,rows);
      if(!rows.some(x=>!x.date)) throw Error("제안받을 날짜를 먼저 비워 주세요.");
      if(demo||!navigator.onLine) throw Error("AI 제안은 온라인 연결이 필요합니다.");
      form.inert=true;
      msg.textContent="AI가 목표 설명과 마감일을 검토하고 있습니다…";
      const result=await remote({type:"planDates",id:crypto.randomUUID(),at:Date.now(),key:g.id,p:{entries:rows}});
      if(!dialog.open||!form.isConnected)return;
      validateDates(g,result.entries);
      rows.forEach((r,i)=>{if(!r.date)by("date"+i).value=result.entries[i].date});
      info();
      msg.textContent="AI 제안 · "+msg.textContent;
    } catch(e){msg.textContent=e.message}
    finally {form.inert=false}
  };
}
function goals() {
  function card(g) {
    let n = g.steps.filter((x) => x.done).length,
      j = g.steps.length,
      k = g.id,
      active = g.state === "active";
    return (
      '<div class="line"><div class="flex"><strong class="grow">' +
      esc(g.title) +
      "</strong><small>" +
      esc(g.priority) +
      "</small>" +
      btn("editGoal", active ? "✎" : "상세", k) +
      (active
        ? btn("finish", "✓", k) + btn("quit", "×", k)
        : g.state === "quit"
          ? btn("resume", "재활성화", k)
          : "완료") +
      '</div><progress value="' +
      n +
      '" max="' +
      (j || 1) +
      '"></progress>' +
      btn(
        "expand",
        (g.steps.some((x) => !x.done && x.suggest) ? "AI 완료 제안 · " : "") +
          n +
          " / " +
          j +
          " 단계 " +
          (opened.has(k) ? "▴" : "▾"),
        k,
      ) +
      (active && n<j ? btn("schedule","일정 설정",k) : "") +
      (opened.has(k)
        ? "<div>" +
          g.steps
            .map((x, i) => {
              let b = (a, l) => btn("step-" + a, l, k + "|" + x.id);
              return (
                '<div class="flex"><span class="grow">' +
                (x.done ? "✓ " : i === n ? "◆ " : "◇ ") +
                esc(x.title) + (x.planned ? " · "+esc(x.planned) : "") +
                "</span>" +
                (!active || x.done
                  ? ""
                  : (i === n
                      ? (x.suggest ? b("hold", "AI 완료 제안 · 보류") : "") +
                        b("done", "✓")
                      : b("up", "↑")) +
                    b("edit", "✎") +
                    b("single", "↻") +
                    b("delete", "×")) +
                "</div>"
              );
            })
            .join("") +
          (active && !g.closed
            ? btn("step-add", "＋ 단계", k) +
              btn("step-full", j ? "AI 전체 재생성" : "AI 체인 생성", k) +
              "<small>전체 " +
              (3 - g.full) +
              " · 개별 " +
              (5 - g.single) +
              "회 남음</small>"
            : "") +
          "</div>"
        : "") +
      "</div>"
    );
  }
  popup(
    "목표 관리자",
    btn("newGoal", "＋ 목표 추가") +
      s.goals
        .filter((g) => g.state === "active")
        .map(card)
        .join("") +
      "<details><summary>지난 목표</summary>" +
      s.goals
        .filter((g) => g.state !== "active")
        .map(card)
        .join("") +
      "</details>",
  );
}
by("goals").onclick = goals;
function editGoal(g = {}) {
  popup(
    "목표 설정",
    "<form>" +
      field("title", g.title, "목표 제목") +
      select("priority", ["높음", "보통", "낮음"], g.priority || "보통") +
      select("category", ["일반", "프로젝트", "포트폴리오"], g.category) +
      '<textarea name="description" placeholder="설명">' +
      esc(g.description) +
      "</textarea>마감 " +
      field("deadline", g.deadline, "", "date") +
      (g.id ? btn("destroy", "영구 삭제", g.id, "red") : "") +
      (!g.state || g.state === "active" ? "<button>✓ 저장</button>" : "") +
      "</form>",
    (v) => act("goal", g.id, v, goals),
  );
}
by("wallet").onclick = () =>
  popup(
    demo ? "거래 내역 · 데모 모의 잔액" : "거래 내역 · 서버 확정",
    data.base.ledger
      .slice()
      .reverse()
      .map(
        (l) =>
          '<div class="line">' +
          day(l.at) +
          "　" +
          esc(l.label) +
          "　" +
          (l.delta > 0 ? "+" : "") +
          l.delta +
          " " +
          l.currency +
          "</div>",
      )
      .join("") || "거래가 없습니다.",
  );
document.onclick = (e) => {
  const el = e.target.closest("[data-a]");
  if (!el || sending) return;
  const { a, k } = el.dataset,
    t = s.rules.find((x) => x.id === k),
    g = s.goals.find((x) => x.id === k),
    q = s.quests.find((x) => x.id === k);
  if (a.startsWith("step-")) {
    let [key, step] = k.split("|"),
      action = a.slice(5),
      x = s.goals.find((x) => x.id === key).steps.find((x) => x.id === step);
    let send = (title) => act("step", key, { step, action, title }, goals);
    if (["edit", "hold", "add"].includes(action))
      return popup(
        action === "hold" ? "다음 날 반영할 학습·검증 조건" : "체인 단계",
        "<form>" +
          field("title", action === "edit" ? x.title : "", "내용") +
          "<button>저장</button></form>",
        (v) => send(v.title),
      );
    if (action === "done")
      return ask(
        "현재 단계를 완료할까요? 완료 후에는 되돌릴 수 없습니다.",
        () => send(),
      );
    return send();
  }
  switch (a) {
    case "schedule": return editSchedule(g);
    case "close":
      if (demo || token()) return close();
      return;
    case "yes":
      return yes();
    case "clear":
      rule = null;
      draw();
      return close();
    case "editRule":
      return schedule(t);
    case "exception": {
      popup(
        "회차 변경",
        "<form>선택 회차 " +
          field("from", date, "", "date") +
          " 이동할 날 " +
          field("to", plus(date), "", "date") +
          "<button>오늘만 변경</button>" +
          btn("future", "이후 모두 변경", k) +
          "</form>",
        (v) => act("rule", k, { ...v, once: true }, manage),
      );
      return;
    }
    case "future":
      return schedule(t, $("[name=from]").value);
    case "pause":
      return act(a, k, {}, manage);
    case "erase":
    case "destroy":
    case "delete":
      return ask(
        "영구 삭제할까요? 이전 완료 기록과 지급 내역은 유지됩니다.",
        () =>
          act(
            a === "delete" ? "remove" : a,
            k,
            { mode: a },
            a === "erase" ? manage : a === "destroy" ? goals : close,
          ),
      );
    case "remove":
      if (
        s.items.find((x) => x.id === k).rule &&
        s.rules.some((t) => t.id === s.items.find((x) => x.id === k).rule)
      )
        return popup(
          "반복 회차 삭제",
          btn("once", "이번만 삭제", k) +
            btn("stop", "이후로 중단", k) +
            btn("delete", "이후로 전체 삭제", k),
        );
      return act(a, k);
    case "once":
    case "stop":
      return act("remove", k, { mode: a === "stop" ? a : null });
    case "newGoal":
    case "editGoal":
      return editGoal(g);
    case "expand":
      opened.has(k) ? opened.delete(k) : opened.add(k);
      return goals();
    case "finish":
    case "quit":
      return ask(
        g.title +
          (a === "finish" ? " 목표를 완료할까요?" : " 목표를 포기할까요?"),
        () => act(a, k, {}, goals),
      );
    case "resume":
      return act(a, k, {}, goals);
    case "view":
      return q.state !== "proposal"
        ? popup(q.title, "<p>" + esc(q.detail) + "</p>")
        : popup(
            "제안 수정",
            "<form>" +
              field("title", q.title) +
              '<textarea name="detail">' +
              esc(q.detail) +
              "</textarea><button>저장</button></form>",
            (v) => act("proposal", k, v),
          );
    case "approve":
    case "reroll":
      return act("proposal", k, {
        action: a,
        title: q.title,
        detail: q.detail,
      });
    case "abandon":
      return ask("오늘의 퀘스트를 포기할까요?", () => act(a, k));
    case "retry":
      close();
      return sync();
    default:
      return act(a, k);
  }
};
function loadBook() {
  $("time").textContent = journal.replaceAll("-", ".");
  by("question").textContent = s.books[journal].text;
  inputs.forEach((x, i) => (x.value = s.books[journal].values[i]));
  by("saved").textContent = "";
  status();
}
async function saveBook() {
  clearTimeout(timer);
  let version = dirty;
  try {
    await commit("book", journal, { values: inputs.map((x) => x.value) });
    if (version !== dirty) return false;
    dirty = 0;
    by("saved").textContent = demo
      ? "로컬 저장"
      : data.queue.length
        ? "전송 대기"
        : "저장됨";
    status();
    return true;
  } catch (e) {
    by("saved").textContent = "저장 실패";
    error(e, saveBook);
    return false;
  }
}
inputs.forEach(
  (x) =>
    (x.oninput = () => {
      dirty++;
      by("saved").textContent = "작성 중";
      clearTimeout(timer);
      timer = setTimeout(saveBook, 1000);
    }),
);
by("calendar").onclick = () => {
  if (date !== journal)
    ask(
      "새로운 날짜가 시작되었습니다. 현재 날짜의 저널 작성을 완료하고 새로운 날짜의 저널 기록을 시작하시겠습니까?",
      async () => {
        if (
          !demo &&
          navigator.onLine &&
          data.queue.some((x) => x.key === journal)
        )
          await sync();
        if (await saveBook()) {
          journal = date;
          loadBook();
          close();
        }
      },
    );
};
async function sync() {
  try {
    let w = flush();
    queueMicrotask(status);
    await w;
    loaded = true;
    problem = "";
    draw();
    if (!dirty) loadBook();
    if (!demo && !token() && !dialog.open) signIn();
  } catch (e) {
    problem = e.message;
    roadmap.render();
    status();
  }
}
by("sync").onclick = () =>
  popup(
    "동기화",
    esc(problem) +
      "<p>" +
      data.queue
        .map((x) =>
          esc(x.type + " · " + day(x.at) + " " + (data.errors[x.id] || "대기")),
        )
        .join("<br>") +
      "</p>" +
      btn("retry", "재시도"),
  );
window.ononline = sync;
window.onoffline = draw.bind(null, false);
setInterval(() => {
  if (date !== day()) {
    date = day();
    refresh();
    draw();
    sync();
  }
}, 1000);
let lastCheck = Date.now();
function checkVisible(force = false) {
  if (demo || !navigator.onLine || busy || document.hidden || !token()) return;
  if (Date.now()-lastCheck < (force ? 1000 : roadmap.visible() ? 29000 : 59000)) return;
  lastCheck = Date.now();
  sync();
}
setInterval(checkVisible, 30000);
window.addEventListener("focus", () => checkVisible(true));
document.addEventListener("visibilitychange", () => checkVisible(true));
draw();
loadBook();
sync();
function signIn() {
  popup(
    "개인 보드 로그인",
    "<form>" +
      field("password", "", "개인 보드 접근 키", "password") +
      "<button>로그인</button></form>",
    async (v) => {
      try {
        await login(v.password);
        close();
        await sync();
      } catch (e) {
        error(e);
      }
    },
  );
}
if (!demo && !token()) signIn();
by("mode").onclick = () => {
  if (!demo && !token()) signIn();
};
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js");
