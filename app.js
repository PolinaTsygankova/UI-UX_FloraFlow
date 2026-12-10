const STAGES = ["Насіння", "Паросток", "Росток", "Бутон", "Квітка"];
const DAYS_UA = ["Нд", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
const STORAGE_KEY = "floraflow_state_v3";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let state = {
   gardenName: "Мій спокійний сад",
   defaultMin: 25,
   breakMin: 5,
   sound: true,
   notifications: false,
   currentStage: 0,
   currentStartDate: new Date().toLocaleDateString("uk-UA"),
   garden: [],
   dailyMinutes: {},
   activeSession: null,
};

let timerId = null;
let leftSec = 25 * 60;
let currentRoute = "home";
let previousRoute = "home";

function loadState() {
   try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
         state = { ...state, ...JSON.parse(raw) };
      }
   } catch (e) {
      console.warn("Помилка читання стану:", e);
   }
}

function saveState() {
   try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
   } catch (e) {
      console.warn("Помилка збереження стану:", e);
   }
}

function showToast(message, icon = "🌱") {
   const container = document.getElementById("toast-container");
   if (!container) return;

   const toast = document.createElement("div");
   toast.className = "toast-item accent";
   toast.innerHTML = `<span>${icon}</span><span>${message}</span>`;
   container.appendChild(toast);

   requestAnimationFrame(() => {
      toast.classList.add("show");
   });

   setTimeout(() => {
      toast.classList.remove("show");
      setTimeout(() => toast.remove(), 300);
   }, 2600);
}

// Модальний діалог Material Design 3
function openDialog({ art = "", title = "", text = "", actions = [] }) {
   document.getElementById("dArt").innerHTML = art;
   document.getElementById("dTitle").textContent = title;
   document.getElementById("dText").textContent = text;

   const actionsEl = document.getElementById("dActions");
   actionsEl.innerHTML = "";

   actions.forEach(([label, handler, variant = "outlined"]) => {
      const btn = document.createElement("button");
      btn.className = `btn sm ${variant}`;
      btn.textContent = label;
      btn.addEventListener("click", () => {
         closeDialog();
         if (handler) handler();
      });
      actionsEl.appendChild(btn);
   });

   document.getElementById("scrim").classList.add("open");
   if (actionsEl.lastElementChild) {
      actionsEl.lastElementChild.focus();
   }
}

function closeDialog() {
   document.getElementById("scrim").classList.remove("open");
}

function plantSVG(stage) {
   const G = "#4A6B5A",
      LEAF = "#7FA48D",
      PETAL = "#ECCBB8",
      SOIL = "#C9B8A6";
   let s = `<svg viewBox="0 0 150 190" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">`;
   s += `<path d="M30 160 H120 L112 182 H38 Z" fill="${SOIL}"/><rect x="26" y="154" width="98" height="10" rx="5" fill="#B7A592"/>`;
   if (stage === 0)
      s += `<ellipse cx="75" cy="152" rx="7" ry="5" fill="#8A7A66"/>`;
   if (stage >= 1)
      s += `<path d="M75 154 V${stage === 1 ? 128 : stage === 2 ? 98 : 74}" stroke="${G}" stroke-width="6" stroke-linecap="round"/>`;
   if (stage === 1)
      s += `<path d="M75 130 C60 128 56 116 58 110 C70 110 76 118 75 130Z M75 130 C90 128 94 116 92 110 C80 110 74 118 75 130Z" fill="${LEAF}" stroke="${G}" stroke-width="3"/>`;
   if (stage >= 2)
      s += `<path d="M75 128 C52 128 44 112 48 102 C66 102 76 114 75 128Z M75 118 C98 118 106 102 102 92 C84 92 74 104 75 118Z" fill="${LEAF}" stroke="${G}" stroke-width="3" stroke-linejoin="round"/>`;
   if (stage === 3)
      s += `<path d="M75 76 C62 70 60 52 75 38 C90 52 88 70 75 76Z" fill="${PETAL}" stroke="${G}" stroke-width="4" stroke-linejoin="round"/>`;
   if (stage === 4)
      s += `<path d="M75 76 C58 74 50 60 52 44 C66 46 76 58 75 76Z M75 76 C92 74 100 60 98 44 C84 46 74 58 75 76Z" fill="${PETAL}" stroke="${G}" stroke-width="4" stroke-linejoin="round"/><path d="M75 78 C64 70 62 50 75 34 C88 50 86 70 75 78Z" fill="#F1D6C6" stroke="${G}" stroke-width="4" stroke-linejoin="round"/>`;
   return s + `</svg>`;
}

const fmt = (t) =>
   `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;

const todayKey = () => new Date().toISOString().slice(0, 10);

function playGentleChime() {
   if (!state.sound) return;
   try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(528, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.4);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 1.2);
   } catch (e) {}
}

function sendSystemNotification(msg) {
   if (!state.notifications || !("Notification" in window)) return;
   if (Notification.permission === "granted") {
      new Notification("FloraFlow – Deep Focus", {
         body: msg,
         icon: "icon.png",
      });
   }
}

function navigate(route, detailData = null) {
   if (route !== "settings" && route !== "plant-detail") {
      previousRoute = route;
   }
   currentRoute = route;

   document
      .querySelectorAll(".view")
      .forEach((el) => el.classList.add("hidden"));
   document.getElementById(`view-${route}`).classList.remove("hidden");

   const navTarget = route === "plant-detail" ? "garden" : route;
   document.querySelectorAll(".tab-btn, .nav-link").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === navTarget);
   });
   document
      .getElementById("nav-settings")
      .classList.toggle("active", route === "settings");

   const backBtn = document.getElementById("btn-header-back");
   const headerTitle = document.getElementById("header-title");
   if (route === "settings") {
      backBtn.classList.remove("hidden");
      headerTitle.textContent = "Налаштування";
   } else if (route === "plant-detail" && detailData) {
      backBtn.classList.remove("hidden");
      headerTitle.textContent = detailData.name;
   } else {
      backBtn.classList.add("hidden");
      headerTitle.textContent = "FloraFlow";
   }

   if (route === "home") renderFocus();
   if (route === "garden") renderGarden();
   if (route === "plant-detail" && detailData) renderPlantDetail(detailData);
   if (route === "stats") renderStats();
   if (route === "settings") renderSettings();
}

function renderFocus() {
   document.getElementById("plant").innerHTML = plantSVG(state.currentStage);
   document.getElementById("time").textContent = fmt(leftSec);
   document.getElementById("garden-subtitle").textContent = state.gardenName;

   const totalSec = state.defaultMin * 60;
   const pct =
      totalSec > 0
         ? Math.max(0, Math.min(100, ((totalSec - leftSec) / totalSec) * 100))
         : 0;
   document.getElementById("bar").style.width = `${pct}%`;

   const status = document.getElementById("status");
   status.textContent = `${STAGES[state.currentStage]} · ${state.currentStage} / 4 сесії`;
   status.classList.toggle("ok", state.currentStage === 4);

   const isRunning = Boolean(timerId);
   const startBtn = document.getElementById("start");
   const safeHint = document.getElementById("interrupt-safe-hint");
   if (isRunning) {
      startBtn.textContent = "⏹ Завершити достроково";
      startBtn.classList.remove("filled");
      startBtn.classList.add("tonal");
      if (safeHint) safeHint.classList.remove("hidden");
   } else {
      startBtn.textContent = "Почати";
      startBtn.classList.remove("tonal");
      startBtn.classList.add("filled");
      if (safeHint) safeHint.classList.add("hidden");
   }

   document.querySelectorAll("#focus-hub .pill").forEach((pill) => {
      pill.classList.toggle(
         "active",
         Number(pill.dataset.min) === state.defaultMin,
      );
      pill.disabled = isRunning || Boolean(state.activeSession);
   });
}

function startTimerInterval() {
   if (timerId) clearInterval(timerId);
   timerId = setInterval(() => {
      leftSec -= 1;
      state.activeSession = {
         remainingSec: leftSec,
         totalMin: state.defaultMin,
         isRunning: true,
         updatedAt: Date.now(),
      };
      saveState();

      if (leftSec <= 0) {
         finishSession();
      } else {
         renderFocus();
      }
   }, 1000);
   renderFocus();
}

function handleStartClick() {
   if (!timerId) {
      startTimerInterval();
      showToast(`Сесія фокусу розпочата (${state.defaultMin} хв)`, "⏱️");
      return;
   }

   // Під час активної сесії відкриваємо діалог дострокового завершення без штрафу
   clearInterval(timerId);
   timerId = null;
   renderFocus();

   openDialog({
      title: "Перервати сесію?",
      text: "Рослина не втратиться, штрафу немає. Прогрес поточної сесії буде скинуто.",
      actions: [
         [
            "Продовжити",
            () => {
               startTimerInterval();
               showToast("Сесію продовжено", "▶️");
            },
            "outlined",
         ],
         [
            "Перервати",
            () => {
               resetTimer(true);
               showToast("Сесію перервано без штрафу", "🌿");
            },
            "tonal",
         ],
      ],
   });
}

function resetTimer(silent = false) {
   clearInterval(timerId);
   timerId = null;
   state.activeSession = null;
   leftSec = state.defaultMin * 60;
   saveState();
   renderFocus();
   if (!silent) showToast("Таймер скинуто", "🔄");
}

function finishSession() {
   clearInterval(timerId);
   timerId = null;
   const completedMin = state.activeSession
      ? state.activeSession.totalMin
      : state.defaultMin;
   state.activeSession = null;

   const key = todayKey();
   state.dailyMinutes[key] = (state.dailyMinutes[key] || 0) + completedMin;

   if (state.currentStage === 0) {
      state.currentStartDate = new Date().toLocaleDateString("uk-UA");
   }

   state.currentStage += 1;
   let bloomed = false;
   const shownStage = state.currentStage;

   if (state.currentStage >= 4) {
      bloomed = true;
      const flowerNum = state.garden.length + 1;
      state.garden.unshift({
         id: Date.now(),
         name: `Тюльпан #${flowerNum}`,
         date: state.currentStartDate,
         sessions: 4,
         minutes: 4 * completedMin,
      });
      state.currentStage = 0;
   }

   leftSec = state.defaultMin * 60;
   saveState();
   renderFocus();

   playGentleChime();
   const msg = bloomed
      ? "Квітка розквітла і додана до вашого саду!"
      : `Рослина виросла: ${STAGES[shownStage]} (${shownStage} / 4).`;
   sendSystemNotification(msg);
   showToast(
      bloomed
         ? "Квітка розквітла! +1 у сад"
         : `Рослину полито (${shownStage}/4)`,
      bloomed ? "🌷" : "💧",
   );

   openDialog({
      art: plantSVG(shownStage),
      title: bloomed ? "Квітка розквітла!" : "Рослина виросла!",
      text: msg,
      actions: [
         ["Ще сесію", null, "outlined"],
         ["У сад", () => navigate("garden"), "filled"],
      ],
   });
}

function checkInterruptedSession() {
   if (state.activeSession && state.activeSession.remainingSec > 0) {
      leftSec = state.activeSession.remainingSec;
      document.getElementById("interrupted-text").textContent =
         `Вкладку закрили, але прогрес збережено: лишилось ${fmt(leftSec)}`;
      document.getElementById("interrupted-state").classList.remove("hidden");
      document.getElementById("focus-hub").classList.add("hidden");
      showToast("Знайдено збережену сесію", "💾");
   }
}

function renderGarden() {
   document.getElementById("garden-heading").textContent = state.gardenName;
   const emptyEl = document.getElementById("garden-empty");
   const gridEl = document.getElementById("garden-grid");
   const summaryEl = document.getElementById("garden-summary");

   const totalSessions = state.garden.length * 4 + state.currentStage;
   const activeSprouts = state.currentStage > 0 ? 1 : 0;
   summaryEl.textContent = `${totalSessions} сесій · ${state.garden.length} квіток · ${activeSprouts} паростків`;

   const hasProgress = state.garden.length > 0 || state.currentStage > 0;
   if (!hasProgress) {
      emptyEl.classList.remove("hidden");
      gridEl.classList.add("hidden");
      return;
   }

   emptyEl.classList.add("hidden");
   gridEl.classList.remove("hidden");
   gridEl.innerHTML = "";

   if (state.currentStage > 0) {
      const activeData = {
         name: "Активний паросток",
         stage: state.currentStage,
         date: state.currentStartDate,
         sessions: state.currentStage,
         minutes: state.currentStage * state.defaultMin,
      };
      const card = document.createElement("button");
      card.type = "button";
      card.className = "garden-item active-plant";
      card.innerHTML = `
      <div class="garden-item-img">${plantSVG(state.currentStage)}</div>
      <div class="garden-item-title">${activeData.name}</div>
      <div class="garden-item-sub">${STAGES[state.currentStage]} · ${state.currentStage} / 4</div>
    `;
      card.addEventListener("click", () =>
         navigate("plant-detail", activeData),
      );
      gridEl.appendChild(card);
   }

   state.garden.forEach((item) => {
      const detailObj = {
         name: item.name,
         stage: 4,
         date: item.date,
         sessions: item.sessions,
         minutes: item.minutes || 100,
      };
      const card = document.createElement("button");
      card.type = "button";
      card.className = "garden-item";
      card.innerHTML = `
      <div class="garden-item-img">${plantSVG(4)}</div>
      <div class="garden-item-title">${item.name}</div>
      <div class="garden-item-sub">Квітка · 4 / 4</div>
    `;
      card.addEventListener("click", () => navigate("plant-detail", detailObj));
      gridEl.appendChild(card);
   });
}

function renderPlantDetail(data) {
   document.getElementById("detail-illustration").innerHTML = plantSVG(
      data.stage,
   );
   document.getElementById("detail-date").textContent = data.date;
   document.getElementById("detail-sessions").textContent =
      `${data.sessions} з 4`;
   document.getElementById("detail-minutes").textContent = `${data.minutes} хв`;

   document.querySelectorAll("#detail-stages .stage-chip").forEach((chip) => {
      chip.classList.toggle("passed", Number(chip.dataset.stage) <= data.stage);
   });
}

function renderStats() {
   const emptyEl = document.getElementById("stats-empty");
   const chartWrap = document.getElementById("stats-chart-wrap");
   const barsEl = document.getElementById("stats-bars");
   const totalBadge = document.getElementById("stats-total");

   const days = [];
   let totalWeek = 0;
   for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const mins = state.dailyMinutes[key] || 0;
      totalWeek += mins;
      days.push({ label: DAYS_UA[d.getDay()], mins, isToday: i === 0 });
   }

   totalBadge.textContent = `${totalWeek} хв за тиждень`;

   if (totalWeek === 0) {
      emptyEl.classList.remove("hidden");
      chartWrap.classList.add("hidden");
      return;
   }

   emptyEl.classList.add("hidden");
   chartWrap.classList.remove("hidden");
   barsEl.innerHTML = "";

   const maxMins = Math.max(...days.map((d) => d.mins), 25);

   days.forEach((d) => {
      const pct = Math.round((d.mins / maxMins) * 100);
      const col = document.createElement("div");
      col.className = `bar-col ${d.isToday ? "today" : ""}`;
      col.innerHTML = `
      <span class="bar-val">${d.mins > 0 ? d.mins : ""}</span>
      <div class="bar-fill" style="height: ${Math.max(pct, 4)}%"></div>
      <span class="bar-day">${d.label}</span>
    `;
      barsEl.appendChild(col);
   });
}

function renderSettings() {
   document.getElementById("input-garden-name").value = state.gardenName;
   document.getElementById("select-break").value = String(state.breakMin);

   document.querySelectorAll("#settings-duration .pill").forEach((pill) => {
      pill.classList.toggle(
         "active",
         Number(pill.dataset.min) === state.defaultMin,
      );
   });
   document.getElementById("toggle-sound").checked = state.sound;
   document.getElementById("toggle-notif").checked = state.notifications;

   const notifError = document.getElementById("notif-error");
   if ("Notification" in window && Notification.permission === "denied") {
      notifError.classList.remove("hidden");
      document.getElementById("toggle-notif").checked = false;
   } else {
      notifError.classList.add("hidden");
   }
}

function setDuration(min) {
   state.defaultMin = min;
   if (!timerId && !state.activeSession) {
      leftSec = min * 60;
   }
   saveState();
   renderFocus();
   renderSettings();
}

function initTheme() {
   const themeBtn = document.getElementById("theme-toggle");
   const htmlEl = document.documentElement;
   const savedTheme = localStorage.getItem("theme");

   if (savedTheme === "dark") {
      htmlEl.classList.add("dark");
      themeBtn.textContent = "☀️";
   } else if (savedTheme === "light") {
      htmlEl.classList.add("light");
      themeBtn.textContent = "🌙";
   } else if (
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
   ) {
      themeBtn.textContent = "☀️";
   }

   themeBtn.addEventListener("click", () => {
      if (htmlEl.classList.contains("dark")) {
         htmlEl.classList.remove("dark");
         htmlEl.classList.add("light");
         localStorage.setItem("theme", "light");
         themeBtn.textContent = "🌙";
         showToast("Увімкнено світлу тему", "☀️");
      } else {
         htmlEl.classList.remove("light");
         htmlEl.classList.add("dark");
         localStorage.setItem("theme", "dark");
         themeBtn.textContent = "☀️";
         showToast("Увімкнено темну тему", "🌙");
      }
   });
}

async function init() {
   loadState();
   leftSec = state.defaultMin * 60;
   initTheme();

   document.querySelectorAll("img").forEach((img) => {
      img.addEventListener("error", () => {
         img.style.display = "none";
      });
   });

   document.querySelectorAll(".tab-btn, .nav-link").forEach((btn) => {
      btn.addEventListener("click", () => navigate(btn.dataset.tab));
   });

   document.getElementById("btn-header-back").addEventListener("click", () => {
      navigate(currentRoute === "plant-detail" ? "garden" : previousRoute);
   });

   document.getElementById("nav-settings").addEventListener("click", () => {
      navigate(currentRoute === "settings" ? previousRoute : "settings");
   });

   document.querySelectorAll(".go-focus-btn").forEach((btn) => {
      btn.addEventListener("click", () => navigate("home"));
   });

   document.getElementById("btn-detail-focus").addEventListener("click", () => {
      navigate("home");
      showToast("Готово до нової сесії", "🌱");
   });

   document.querySelectorAll("#focus-hub .pill").forEach((pill) => {
      pill.addEventListener("click", () => {
         if (pill.disabled) return;
         const min = Number(pill.dataset.min);
         setDuration(min);
         showToast(`Обрано тривалість: ${min} хв`, "⏳");
      });
   });

   document.getElementById("start").addEventListener("click", handleStartClick);
   document
      .getElementById("reset")
      .addEventListener("click", () => resetTimer(false));
   document.getElementById("demo").addEventListener("click", finishSession);

   document
      .getElementById("btn-resume-interrupted")
      .addEventListener("click", () => {
         document.getElementById("interrupted-state").classList.add("hidden");
         document.getElementById("focus-hub").classList.remove("hidden");
         startTimerInterval();
         showToast("Сесію відновлено", "▶️");
      });

   document
      .getElementById("btn-discard-interrupted")
      .addEventListener("click", () => {
         document.getElementById("interrupted-state").classList.add("hidden");
         document.getElementById("focus-hub").classList.remove("hidden");
         resetTimer(true);
         showToast("Розпочато новий відлік", "🔄");
      });

   document
      .getElementById("input-garden-name")
      .addEventListener("change", (e) => {
         const val = e.target.value.trim() || "Мій спокійний сад";
         state.gardenName = val;
         e.target.value = val;
         saveState();
         renderFocus();
         showToast("Збережено", "✅");
      });

   document.querySelectorAll("#settings-duration .pill").forEach((pill) => {
      pill.addEventListener("click", () => {
         const min = Number(pill.dataset.min);
         setDuration(min);
         showToast("Збережено", "✅");
      });
   });

   document.getElementById("select-break").addEventListener("change", (e) => {
      state.breakMin = Number(e.target.value);
      saveState();
      showToast("Збережено", "✅");
   });

   document.getElementById("toggle-sound").addEventListener("change", (e) => {
      state.sound = e.target.checked;
      saveState();
      if (state.sound) playGentleChime();
      showToast("Збережено", "✅");
   });

   document
      .getElementById("toggle-notif")
      .addEventListener("change", async (e) => {
         if (!e.target.checked) {
            state.notifications = false;
            saveState();
            showToast("Збережено", "✅");
            return;
         }

         if (!("Notification" in window)) {
            e.target.checked = false;
            showToast("Браузер не підтримує сповіщення", "⚠️");
            return;
         }

         const permission = await Notification.requestPermission();
         if (permission === "granted") {
            state.notifications = true;
            saveState();
            document.getElementById("notif-error").classList.add("hidden");
            showToast("Збережено", "✅");
         } else {
            state.notifications = false;
            e.target.checked = false;
            saveState();
            document.getElementById("notif-error").classList.remove("hidden");
            showToast("Доступ до сповіщень заблоковано", "⚠️");
         }
      });

   document.getElementById("btn-notif-help").addEventListener("click", () => {
      document.getElementById("notif-help-text").classList.toggle("hidden");
   });

   window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeDialog();
   });

   renderFocus();
   checkInterruptedSession();

   await wait(1200);
   const splash = document.getElementById("splash");
   splash.classList.add("fade");
   await wait(400);
   splash.classList.add("hidden");
   document.getElementById("app").classList.remove("hidden");
}

init();
