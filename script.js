const pad = (value) => String(value).padStart(2, "0");
const statusEl = document.getElementById("status");
const timerDisplay = document.getElementById("timerDisplay");
const timerSub = document.getElementById("timerSub");
const timerDisplayBox = document.getElementById("timerDisplayBox");
const inputs = {
  hours: document.getElementById("hours"),
  minutes: document.getElementById("minutes"),
  seconds: document.getElementById("seconds")
};

let audioCtx;
let alarmNodes = [];
let timerId;
let remaining = 300;
let timerRunning = false;
let clock24 = true;
let swId;
let swStartedAt = 0;
let swElapsed = 0;
let swRunning = false;

function setStatus(text) {
  statusEl.textContent = text;
}

function getAudio() {
  audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

function stopAlarm() {
  alarmNodes.forEach((node) => {
    try {
      if (node.stop) node.stop();
      if (node.disconnect) node.disconnect();
    } catch (error) {
      // Finished audio nodes can already be stopped by the browser.
    }
  });
  alarmNodes = [];
  timerDisplayBox.classList.remove("pulse");
  setStatus("Hazır");
}

function tone(freq, start, duration, type = "sine", volume = 0.16) {
  const ctx = getAudio();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0.001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.04);
  alarmNodes.push(osc, gain);
}

function noiseBurst(start, duration, volume = 0.08) {
  const ctx = getAudio();
  const bufferSize = ctx.sampleRate * duration;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i += 1) data[i] = Math.random() * 2 - 1;

  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  source.buffer = buffer;
  source.connect(gain).connect(ctx.destination);
  source.start(start);
  source.stop(start + duration);
  alarmNodes.push(source, gain);
}

function playSound(kind) {
  stopAlarm();
  const ctx = getAudio();
  const now = ctx.currentTime + 0.05;

  if (kind === "birds") {
    for (let i = 0; i < 11; i += 1) {
      const t = now + i * 0.16;
      tone(900 + Math.random() * 900, t, 0.09, "sine", 0.1);
      tone(1500 + Math.random() * 1100, t + 0.045, 0.08, "triangle", 0.075);
    }
  }

  if (kind === "bell") {
    [0, 0.55, 1.1].forEach((offset) => {
      tone(660, now + offset, 0.42, "sine", 0.16);
      tone(990, now + offset, 0.36, "triangle", 0.08);
    });
  }

  if (kind === "digital") {
    for (let i = 0; i < 8; i += 1) {
      tone(i % 2 ? 740 : 520, now + i * 0.18, 0.11, "square", 0.11);
    }
  }

  if (kind === "rain") {
    for (let i = 0; i < 7; i += 1) {
      noiseBurst(now + i * 0.22, 0.18, 0.045);
      tone(240 + i * 24, now + i * 0.22, 0.16, "sine", 0.035);
    }
  }
}

function timerInputSeconds() {
  const h = Math.max(0, Number(inputs.hours.value) || 0);
  const m = Math.max(0, Number(inputs.minutes.value) || 0);
  const s = Math.max(0, Number(inputs.seconds.value) || 0);
  return h * 3600 + m * 60 + s;
}

function renderTimer() {
  const h = Math.floor(remaining / 3600);
  const m = Math.floor((remaining % 3600) / 60);
  const s = remaining % 60;
  timerDisplay.textContent = `${pad(h)}:${pad(m)}:${pad(s)}`;
}

function startTimer() {
  stopAlarm();
  if (!timerRunning) {
    const chosen = timerInputSeconds();
    if (remaining <= 0 || remaining === chosen) remaining = chosen;
  }
  if (remaining <= 0) {
    timerSub.textContent = "Önce süre gir";
    return;
  }

  timerRunning = true;
  setStatus("Çalışıyor");
  timerSub.textContent = "Zamanlayıcı aktif";
  clearInterval(timerId);
  timerId = setInterval(() => {
    remaining -= 1;
    renderTimer();
    if (remaining <= 0) {
      clearInterval(timerId);
      timerRunning = false;
      timerSub.textContent = "Süre doldu";
      timerDisplayBox.classList.add("pulse");
      setStatus("Alarm");
      playSound(document.getElementById("alarmSound").value);
    }
  }, 1000);
}

function pauseTimer() {
  clearInterval(timerId);
  timerRunning = false;
  timerSub.textContent = "Duraklatıldı";
  setStatus("Bekliyor");
}

function resetTimer() {
  clearInterval(timerId);
  timerRunning = false;
  stopAlarm();
  remaining = timerInputSeconds();
  renderTimer();
  timerSub.textContent = "Zamanını seç ve başlat";
}

function updateClock() {
  const now = new Date();
  const time = now.toLocaleTimeString("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: !clock24
  });
  document.getElementById("clockDisplay").textContent = time;
  document.getElementById("dateDisplay").textContent = now.toLocaleDateString("tr-TR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}

function formatStopwatch(ms) {
  const totalCentiseconds = Math.floor(ms / 10);
  const cs = totalCentiseconds % 100;
  const totalSeconds = Math.floor(totalCentiseconds / 100);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60);
  return `${pad(minutes)}:${pad(seconds)}.${pad(cs)}`;
}

function renderStopwatch() {
  const elapsed = swRunning ? Date.now() - swStartedAt + swElapsed : swElapsed;
  document.getElementById("stopwatchDisplay").textContent = formatStopwatch(elapsed);
}

function toggleStopwatch() {
  const btn = document.getElementById("swStart");
  if (swRunning) {
    swElapsed += Date.now() - swStartedAt;
    clearInterval(swId);
    swRunning = false;
    btn.textContent = "Devam";
    setStatus("Bekliyor");
  } else {
    swStartedAt = Date.now();
    swId = setInterval(renderStopwatch, 35);
    swRunning = true;
    btn.textContent = "Duraklat";
    setStatus("Çalışıyor");
  }
  renderStopwatch();
}

function resetStopwatch() {
  clearInterval(swId);
  swRunning = false;
  swElapsed = 0;
  document.getElementById("swStart").textContent = "Başlat";
  document.getElementById("laps").innerHTML = "";
  renderStopwatch();
  setStatus("Hazır");
}

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab, .view").forEach((el) => el.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById(tab.dataset.view).classList.add("active");
    setStatus(tab.textContent);
  });
});

Object.values(inputs).forEach((input) => {
  input.addEventListener("input", () => {
    if (!timerRunning) {
      remaining = timerInputSeconds();
      renderTimer();
    }
  });
});

document.getElementById("timerStart").addEventListener("click", startTimer);
document.getElementById("timerPause").addEventListener("click", pauseTimer);
document.getElementById("timerReset").addEventListener("click", resetTimer);
document.getElementById("previewSound").addEventListener("click", () => playSound(document.getElementById("alarmSound").value));
document.getElementById("stopSound").addEventListener("click", stopAlarm);
document.getElementById("formatToggle").addEventListener("click", (event) => {
  clock24 = !clock24;
  event.target.textContent = clock24 ? "24 Saat" : "12 Saat";
  updateClock();
});
document.getElementById("swStart").addEventListener("click", toggleStopwatch);
document.getElementById("swReset").addEventListener("click", resetStopwatch);
document.getElementById("swLap").addEventListener("click", () => {
  const elapsed = swRunning ? Date.now() - swStartedAt + swElapsed : swElapsed;
  if (elapsed <= 0) return;
  const laps = document.getElementById("laps");
  const item = document.createElement("div");
  item.className = "lap";
  item.innerHTML = `<span>Tur ${laps.children.length + 1}</span><strong>${formatStopwatch(elapsed)}</strong>`;
  laps.prepend(item);
});

remaining = timerInputSeconds();
renderTimer();
updateClock();
renderStopwatch();
setInterval(updateClock, 1000);
