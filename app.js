const STORAGE_KEY = "pwa-alarm-state-v2";
const alarmList = document.getElementById("alarmList");
const alarmDialog = document.getElementById("alarmDialog");
const alarmForm = document.getElementById("alarmForm");
const alarmHour = document.getElementById("alarmHour");
const alarmMinute = document.getElementById("alarmMinute");
const alarmRepeat = document.getElementById("alarmRepeat");
const alarmSoundMode = document.getElementById("alarmSoundMode");
const alarmSoundFiles = document.getElementById("alarmSoundFiles");
const alarmSoundFolder = document.getElementById("alarmSoundFolder");
const soundList = document.getElementById("soundList");
const addAlarmBtn = document.getElementById("addAlarmBtn");
const cancelDialogBtn = document.getElementById("cancelDialogBtn");
const nextAlarmText = document.getElementById("nextAlarmText");
const nextAlarmMeta = document.getElementById("nextAlarmMeta");
const ringingOverlay = document.getElementById("ringingOverlay");
const ringingTime = document.getElementById("ringingTime");
const updateBanner = document.getElementById("updateBanner");
const reloadAppBtn = document.getElementById("reloadAppBtn");
const template = document.getElementById("alarmItemTemplate");

let state = loadState();
let tickTimer = null;
let audioCtx = null;
let activeAudioNodes = [];
let currentRingingAlarmId = null;
let dialogDraft = { soundMode: "system", sounds: [] };

function defaultAlarms() {
  return [
    {
      id: crypto.randomUUID(),
      hour: 5,
      minute: 48,
      repeat: "週一到週五",
      enabled: true,
      snoozeUntil: null,
      soundMode: "system",
      sounds: [],
    },
    {
      id: crypto.randomUUID(),
      hour: 6,
      minute: 0,
      repeat: "每天",
      enabled: true,
      snoozeUntil: null,
      soundMode: "system",
      sounds: [],
    },
    {
      id: crypto.randomUUID(),
      hour: 6,
      minute: 30,
      repeat: "每天",
      enabled: true,
      snoozeUntil: null,
      soundMode: "system",
      sounds: [],
    },
    {
      id: crypto.randomUUID(),
      hour: 6,
      minute: 45,
      repeat: "週一到週五",
      enabled: true,
      snoozeUntil: null,
      soundMode: "system",
      sounds: [],
    },
  ];
}

function normalizeAlarm(alarm) {
  return {
    id: alarm.id || crypto.randomUUID(),
    hour: Number(alarm.hour) || 0,
    minute: Number(alarm.minute) || 0,
    repeat: alarm.repeat || "每天",
    enabled: alarm.enabled !== false,
    snoozeUntil: alarm.snoozeUntil ?? null,
    soundMode: alarm.soundMode === "custom" ? "custom" : "system",
    sounds: Array.isArray(alarm.sounds)
      ? alarm.sounds
          .filter((item) => item && typeof item === "object")
          .map((item) => ({
            id: item.id || crypto.randomUUID(),
            name: String(item.name || "mp3"),
            dataUrl: String(item.dataUrl || ""),
          }))
          .filter((item) => item.dataUrl)
      : [],
  };
}

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return { alarms: defaultAlarms() };
  }
  try {
    const parsed = JSON.parse(raw);
    return {
      alarms: Array.isArray(parsed.alarms) ? parsed.alarms.map(normalizeAlarm) : defaultAlarms(),
    };
  } catch {
    return { alarms: defaultAlarms() };
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function formatTime(hour, minute) {
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function repeatsToday(repeat) {
  const day = new Date().getDay();
  return repeat === "每天" || (repeat === "週一到週五" && day >= 1 && day <= 5);
}

function repeatsTodayForDate(repeat, date) {
  const day = date.getDay();
  return repeat === "每天" || (repeat === "週一到週五" && day >= 1 && day <= 5);
}

function shouldRing(alarm, now = new Date()) {
  if (!alarm.enabled) return false;
  if (alarm.snoozeUntil && now.getTime() < alarm.snoozeUntil) return false;
  return repeatsToday(alarm.repeat) && now.getHours() === alarm.hour && now.getMinutes() === alarm.minute;
}

function ensureAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}

function stopAudio() {
  for (const node of activeAudioNodes) {
    try {
      node.stop?.();
    } catch {}
    try {
      node.disconnect?.();
    } catch {}
  }
  activeAudioNodes = [];
}

function playSystemSound() {
  const ctx = ensureAudio();
  if (ctx.state === "suspended") ctx.resume();

  const master = ctx.createGain();
  master.gain.value = 0.04;
  master.connect(ctx.destination);

  const frequencies = [880, 1320];
  for (const freq of frequencies) {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq;
    osc.connect(master);
    osc.start();
    activeAudioNodes.push(osc);
  }
  activeAudioNodes.push(master);
}

function playMp3Sound(dataUrl) {
  const audio = new Audio(dataUrl);
  audio.loop = true;
  audio.volume = 1;
  const started = audio.play();
  if (started && typeof started.catch === "function") {
    started.catch(() => {});
  }
  activeAudioNodes.push(audio);
}

function getAlarmSoundPool(alarm) {
  const sounds = [];
  if (alarm.soundMode === "system" || alarm.soundMode === "custom") {
    sounds.push({ type: "system" });
  }
  if (alarm.soundMode === "custom") {
    for (const sound of alarm.sounds) {
      sounds.push({ type: "mp3", sound });
    }
  }
  return sounds;
}

function startRinging(alarm) {
  if (currentRingingAlarmId === alarm.id) return;
  currentRingingAlarmId = alarm.id;
  ringingTime.textContent = formatTime(alarm.hour, alarm.minute);
  ringingOverlay.hidden = false;
  stopAudio();

  const pool = getAlarmSoundPool(alarm);
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  if (chosen?.type === "mp3") {
    playMp3Sound(chosen.sound.dataUrl);
  } else {
    playSystemSound();
  }

  if ("vibrate" in navigator) navigator.vibrate([400, 200, 400, 200, 800]);
}

function stopRinging() {
  currentRingingAlarmId = null;
  ringingOverlay.hidden = true;
  stopAudio();
}

function snoozeCurrentAlarm() {
  const alarm = state.alarms.find((item) => item.id === currentRingingAlarmId);
  if (!alarm) return;
  alarm.snoozeUntil = Date.now() + 5 * 60 * 1000;
  saveState();
  render();
  stopRinging();
}

function dismissCurrentAlarm() {
  const alarm = state.alarms.find((item) => item.id === currentRingingAlarmId);
  if (!alarm) return;
  alarm.snoozeUntil = null;
  alarm.enabled = false;
  saveState();
  render();
  stopRinging();
}

function checkAlarms() {
  const now = new Date();
  const activeAlarm = state.alarms.find((alarm) => shouldRing(alarm, now));
  if (activeAlarm) startRinging(activeAlarm);
}

function nextAlarm() {
  const now = new Date();
  const candidates = [];
  for (const alarm of state.alarms) {
    if (!alarm.enabled) continue;
    for (let offset = 0; offset < 8; offset += 1) {
      const d = new Date(now);
      d.setDate(now.getDate() + offset);
      if (!repeatsTodayForDate(alarm.repeat, d)) continue;
      d.setHours(alarm.hour, alarm.minute, 0, 0);
      if (d.getTime() <= now.getTime()) continue;
      if (alarm.snoozeUntil && d.getTime() < alarm.snoozeUntil) continue;
      candidates.push({ alarm, when: d });
      break;
    }
  }
  candidates.sort((a, b) => a.when - b.when);
  return candidates[0] || null;
}

function formatSoundSummary(alarm) {
  const pieces = [];
  if (alarm.soundMode === "system") pieces.push("系統預設音");
  if (alarm.soundMode === "custom" && alarm.sounds.length > 0) {
    pieces.push(`系統預設音 + ${alarm.sounds.length} 個 mp3`);
  }
  if (alarm.soundMode === "custom" && alarm.sounds.length === 0) {
    pieces.push("系統預設音");
  }
  return pieces.join(" · ");
}

function getDialogTarget() {
  const editId = alarmForm.dataset.editId;
  if (editId) return state.alarms.find((item) => item.id === editId) || null;
  return null;
}

function renderSoundList(alarm) {
  soundList.innerHTML = "";
  if (alarm.soundMode === "system") {
    const item = document.createElement("div");
    item.className = "sound-chip";
    item.textContent = "系統預設音";
    soundList.appendChild(item);
    return;
  }

  const systemChip = document.createElement("div");
  systemChip.className = "sound-chip";
  systemChip.textContent = "系統預設音";
  soundList.appendChild(systemChip);

  for (const sound of alarm.sounds) {
    const item = document.createElement("div");
    item.className = "sound-chip sound-chip-file";
    item.textContent = sound.name;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "chip-remove";
    remove.textContent = "×";
    remove.addEventListener("click", () => {
      const editId = alarmForm.dataset.editId;
      const target = state.alarms.find((item) => item.id === editId);
      if (!target) return;
      target.sounds = target.sounds.filter((item) => item.id !== sound.id);
      if (target.sounds.length === 0) {
        target.soundMode = "system";
      }
      saveState();
      fillDialogFromAlarm(target);
    });
    item.appendChild(remove);
    soundList.appendChild(item);
  }
}

function fillDialogFromAlarm(alarm) {
  dialogDraft = {
    soundMode: alarm.soundMode,
    sounds: alarm.sounds.map((item) => ({ ...item })),
  };
  alarmHour.value = alarm.hour;
  alarmMinute.value = alarm.minute;
  alarmRepeat.value = alarm.repeat;
  alarmSoundMode.value = alarm.soundMode;
  alarmSoundFiles.value = "";
  renderSoundList({ ...alarm, sounds: dialogDraft.sounds, soundMode: dialogDraft.soundMode });
}

function openAlarmDialog(alarm = null) {
  alarmForm.dataset.editId = alarm?.id || "";
  if (alarm) {
    fillDialogFromAlarm(alarm);
  } else {
    dialogDraft = { soundMode: "system", sounds: [] };
    const now = new Date();
    alarmHour.value = now.getHours();
    alarmMinute.value = now.getMinutes();
    alarmRepeat.value = "每天";
    alarmSoundMode.value = "system";
    alarmSoundFiles.value = "";
    renderSoundList({ soundMode: "system", sounds: [] });
  }
  alarmDialog.showModal();
}

async function fileToDataUrl(file) {
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

async function handleSoundFiles(files) {
  const uploaded = [];
  for (const file of files) {
    if (!file) continue;
    if (!/^audio\/(mpeg|mp3|x-mpeg|wav|ogg|webm)/i.test(file.type) && !file.name.toLowerCase().endsWith(".mp3")) {
      continue;
    }
    uploaded.push({
      id: crypto.randomUUID(),
      name: file.name,
      dataUrl: await fileToDataUrl(file),
    });
  }

  if (uploaded.length > 0) {
    dialogDraft.sounds.push(...uploaded);
    dialogDraft.soundMode = "custom";
    const target = getDialogTarget();
    if (target) {
      target.sounds = dialogDraft.sounds.map((item) => ({ ...item }));
      target.soundMode = "custom";
      saveState();
    }
    alarmSoundMode.value = "custom";
    renderSoundList({ soundMode: "custom", sounds: dialogDraft.sounds });
  }
}

function fileListToArray(fileList) {
  return Array.from(fileList || []);
}

function upsertAlarm() {
  const hour = Number(alarmHour.value);
  const minute = Number(alarmMinute.value);
  const repeat = alarmRepeat.value;
  const soundMode = alarmSoundMode.value === "custom" ? "custom" : "system";
  const sounds = soundMode === "custom" ? dialogDraft.sounds.map((item) => ({ ...item })) : [];
  const editId = alarmForm.dataset.editId;

  if (editId) {
    const alarm = state.alarms.find((item) => item.id === editId);
    if (alarm) {
      alarm.hour = hour;
      alarm.minute = minute;
      alarm.repeat = repeat;
      alarm.soundMode = soundMode;
      alarm.sounds = sounds;
    }
  } else {
    state.alarms.unshift({
      id: crypto.randomUUID(),
      hour,
      minute,
      repeat,
      enabled: true,
      snoozeUntil: null,
      soundMode,
      sounds,
    });
  }

  saveState();
  render();
}

function render() {
  alarmList.innerHTML = "";

  for (const alarm of state.alarms) {
    const node = template.content.cloneNode(true);
    const card = node.querySelector(".alarm-card");
    const repeat = node.querySelector(".alarm-repeat");
    const time = node.querySelector(".alarm-time");
    const sound = node.querySelector(".alarm-sound");
    const toggle = node.querySelector("input");

    repeat.textContent = alarm.repeat;
    time.textContent = formatTime(alarm.hour, alarm.minute);
    sound.textContent = formatSoundSummary(alarm);
    toggle.checked = alarm.enabled;

    toggle.addEventListener("change", () => {
      alarm.enabled = toggle.checked;
      saveState();
      render();
    });

    card.addEventListener("click", (event) => {
      if (event.target === toggle) return;
      openAlarmDialog(alarm);
    });

    alarmList.appendChild(node);
  }

  const next = nextAlarm();
  if (next) {
    nextAlarmText.textContent = formatTime(next.alarm.hour, next.alarm.minute);
    nextAlarmMeta.textContent = `${next.alarm.repeat} · ${next.when.toLocaleString("zh-Hant-TW", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })}`;
  } else {
    nextAlarmText.textContent = "--:--";
    nextAlarmMeta.textContent = "尚未設定";
  }
}

function setupSwipe(row) {
  const track = row.querySelector(".swipe-track");
  const handle = row.querySelector(".swipe-handle");
  const fill = row.querySelector(".swipe-fill");
  let active = false;
  let startX = 0;
  let current = 0;
  const max = () => Math.max(1, track.clientWidth - handle.clientWidth - 16);
  const reset = () => {
    current = 0;
    fill.style.width = "0%";
    handle.style.transform = "translateX(0px)";
  };
  const finish = () => {
    const action = row.dataset.action;
    row.classList.add("done");
    if (action === "snooze") snoozeCurrentAlarm();
    else dismissCurrentAlarm();
    row.classList.remove("done");
  };
  const move = (clientX) => {
    current = Math.min(max(), Math.max(0, clientX - startX));
    handle.style.transform = `translateX(${current}px)`;
    fill.style.width = `${(current / max()) * 100}%`;
    if (current >= max() * 0.92) finish();
  };

  handle.addEventListener("pointerdown", (event) => {
    active = true;
    startX = event.clientX - current;
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener("pointermove", (event) => {
    if (!active) return;
    move(event.clientX);
  });
  handle.addEventListener("pointerup", () => {
    active = false;
    if (current < max() * 0.92) reset();
  });
  handle.addEventListener("pointercancel", () => {
    active = false;
    reset();
  });
}

addAlarmBtn.addEventListener("click", () => openAlarmDialog());
cancelDialogBtn.addEventListener("click", () => alarmDialog.close());

alarmForm.addEventListener("submit", (event) => {
  event.preventDefault();
  upsertAlarm();
  alarmDialog.close();
});

alarmSoundMode.addEventListener("change", () => {
  dialogDraft.soundMode = alarmSoundMode.value === "custom" ? "custom" : "system";
  const target = getDialogTarget();
  if (target) {
    target.soundMode = dialogDraft.soundMode;
    target.sounds = dialogDraft.sounds.map((item) => ({ ...item }));
    saveState();
  }
  renderSoundList({
    soundMode: dialogDraft.soundMode,
    sounds: dialogDraft.sounds,
  });
});

alarmSoundFiles.addEventListener("change", async () => {
  await handleSoundFiles(fileListToArray(alarmSoundFiles.files));
  alarmSoundFiles.value = "";
});

alarmSoundFolder.addEventListener("change", async () => {
  await handleSoundFiles(fileListToArray(alarmSoundFolder.files));
  alarmSoundFolder.value = "";
});

document.querySelectorAll(".swipe-row").forEach(setupSwipe);

render();
checkAlarms();
tickTimer = setInterval(() => {
  render();
  checkAlarms();
}, 1000);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./sw.js", { updateViaCache: "none" })
      .then((registration) => {
        const notifyUpdate = () => {
          if (registration.waiting) {
            updateBanner.hidden = false;
          }
        };

        registration.addEventListener("updatefound", () => {
          const installingWorker = registration.installing;
          if (!installingWorker) return;
          installingWorker.addEventListener("statechange", () => {
            if (installingWorker.state === "installed" && navigator.serviceWorker.controller) {
              updateBanner.hidden = false;
            }
          });
        });

        notifyUpdate();
      })
      .catch(() => {});
  });
}

reloadAppBtn?.addEventListener("click", () => {
  window.location.reload();
});

navigator.serviceWorker?.addEventListener("controllerchange", () => {
  updateBanner.hidden = false;
});

window.addEventListener("beforeunload", () => {
  clearInterval(tickTimer);
  stopAudio();
});
