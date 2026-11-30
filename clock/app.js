const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const pad = (value) => String(value).padStart(2, "0");
const weekdays = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

function makeHalf(side) {
  const half = document.createElement("div");
  const glyph = document.createElement("span");
  half.className = `half ${side}`;
  glyph.className = "glyph";
  half.append(glyph);
  return half;
}

function makeCard(element) {
  const upper = makeHalf("upper");
  const lower = makeHalf("lower");
  const seam = document.createElement("span");
  seam.className = "seam";
  element.prepend(upper, lower, seam);
  return { element, upper, lower, value: "", finish: null };
}

function updateCard(card, next, animate) {
  if (card.value === next) {
    if (!animate) card.finish?.();
    return;
  }

  card.finish?.();
  const previous = card.value;
  card.value = next;
  card.upper.firstChild.textContent = next;

  if (!previous || !animate) {
    card.lower.firstChild.textContent = next;
    return;
  }

  const outgoing = makeHalf("upper");
  const incoming = makeHalf("lower");
  outgoing.classList.add("leaf");
  incoming.classList.add("leaf");
  outgoing.firstChild.textContent = previous;
  incoming.firstChild.textContent = next;
  card.element.append(outgoing, incoming);

  const fold = outgoing.animate(
    [{ transform: "rotateX(0deg)" }, { transform: "rotateX(-90deg)" }],
    { duration: 170, easing: "ease-in", fill: "both" }
  );
  const unfold = incoming.animate(
    [{ transform: "rotateX(90deg)" }, { transform: "rotateX(0deg)" }],
    { delay: 170, duration: 230, easing: "ease-out", fill: "both" }
  );

  card.finish = () => {
    card.lower.firstChild.textContent = next;
    unfold.onfinish = null;
    fold.cancel();
    unfold.cancel();
    outgoing.remove();
    incoming.remove();
    card.finish = null;
  };
  unfold.onfinish = card.finish;
}

const digits = Array.from(document.querySelectorAll("[data-digit]"), makeCard);
const seconds = makeCard(document.querySelector(".seconds"));
const period = document.querySelector(".period");
const date = document.querySelector(".date");
const spokenTime = document.querySelector(".spoken-time");

let timer;
let lastTick;

function tick(resync = false) {
  clearTimeout(timer);

  const now = new Date();
  const epochSecond = Math.floor(now.getTime() / 1000);
  const animate = !resync && !document.hidden && !reducedMotion.matches
    && epochSecond === lastTick + 1;
  lastTick = epochSecond;

  const hour = now.getHours();
  const hours = pad(hour % 12 || 12);
  const minutes = pad(now.getMinutes());
  const secs = pad(now.getSeconds());
  const meridiem = hour < 12 ? "AM" : "PM";
  const timeDigits = hours + minutes;

  digits.forEach((card, index) => updateCard(card, timeDigits[index], animate));
  updateCard(seconds, secs, animate);
  if (period.textContent !== meridiem) period.textContent = meridiem;

  const timeLabel = `${hours}:${minutes} ${meridiem}`;
  if (spokenTime.textContent !== timeLabel) {
    spokenTime.textContent = timeLabel;
    spokenTime.dateTime = `${pad(hour)}:${minutes}`;
  }

  const year = now.getFullYear();
  const month = pad(now.getMonth() + 1);
  const day = pad(now.getDate());
  const dateISO = `${year}-${month}-${day}`;
  if (date.dateTime !== dateISO) {
    date.dateTime = dateISO;
    date.textContent = `${year}. ${month}. ${day}. ${weekdays[now.getDay()]}`;
  }

  if (!document.hidden) timer = setTimeout(tick, 1000 - Date.now() % 1000);
}

document.addEventListener("visibilitychange", () => tick(true));
window.addEventListener("pageshow", () => tick(true));
window.addEventListener("focus", () => tick(true));
reducedMotion.addEventListener("change", () => tick(true));
tick(true);
