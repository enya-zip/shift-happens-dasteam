import { COPY, ROLES, SITES, LEVELS, ASSETS } from "./copy.js";
const qa = new URLSearchParams(location.search).get("qa")==="1";
let interacted=false;
const $ = id => document.getElementById(id);
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem((qa?"qa:":"")+key)) ?? fallback; } catch { return fallback; } };
const write = (key, value) => { try { localStorage.setItem((qa?"qa:":"")+key, JSON.stringify(value)); } catch {} };
const uuid = () => crypto.randomUUID ? crypto.randomUUID().replaceAll("-", "") : Math.random().toString(36).slice(2) + Date.now().toString(36);
let identity = read("shift:identity:v1", null);
if (!identity || !/^[a-zA-Z0-9_-]{8,40}$/.test(identity)) { identity = uuid(); write("shift:identity:v1", identity); }
const roomParam = new URLSearchParams(location.search).get("room");
const room = roomParam && /^[A-Za-z0-9_-]{1,64}$/.test(roomParam) ? roomParam : "shift-" + identity;
let progress = read("shift:progress:v1", { unlocked: 1, records: {}, stars: {} });
if (!progress || typeof progress !== "object" || !progress.records || !progress.stars) progress = { unlocked: 1, records: {}, stars: {} };
progress.unlocked = Math.max(1, Math.min(6, Number(progress.unlocked) || 1));
let chosenLevel = progress.unlocked;
let view = null, message = null, socket = null, retry = 0, online = false, selected = null;
let lastEvent = -1, lastScreen = "", resultKey = "", autoStart = false;
let toastTimer = null;
const pendingJobs = new Set();
let drag = { id: null, moving: false, suppress: false, pointer: null, x: 0, y: 0 };
let soundEnabled=read("shift:music:v2",true)!==false,fxEnabled=read("shift:sfx:v2",true)!==false;
const music = new Audio(ASSETS.music);
music.loop = true; music.volume = 0.32; music.preload = "none";
const sfx = { dispatch: new Audio(ASSETS.dispatch), complete: new Audio(ASSETS.complete), backup: new Audio(ASSETS.backup) };
Object.values(sfx).forEach(a => { a.volume = 0.62; a.preload = "none"; });
const fmt = n => Math.max(0, Number(n) || 0).toLocaleString("de-CH");
function toast(text) {
  $("toast").textContent = text; $("toast").hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $("toast").hidden = true; }, 3200);
}
function feedback(text) { $("feedback").textContent = text; }
function audio(type) {
  if (!fxEnabled || !interacted) return;
  const clip = sfx[type];
  if (clip) { clip.currentTime = 0; clip.play().catch(() => {}); }
}
function playMusic() { if (soundEnabled && interacted) music.play().catch(() => {}); }
function updateSound() {
  $("sound").textContent = soundEnabled ? "♪" : "♪̸";
  $("sound").setAttribute("aria-pressed", String(soundEnabled));
  $("sound").setAttribute("aria-label", soundEnabled ? COPY.soundOff : COPY.soundOn);
  if (!soundEnabled) music.pause(); else if (view?.phase === "running") playMusic();
}
function send(msg) {
  if (socket?.readyState === WebSocket.OPEN) { socket.send(JSON.stringify(msg)); return true; }
  toast(COPY.offline); return false;
}
function act(action) { return send({ type: "action", action }); }
function connection(isOnline) {
  online = isOnline;
  $("connection").textContent = isOnline ? COPY.connected : retry ? COPY.reconnecting : COPY.connecting;
  $("start").disabled = !isOnline || !view?.canAct;
  if ($("tutorial-dialog").open) updateTutorialNext();
}
function connect() {
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  const ws = new WebSocket(proto + "//" + location.host + "/ws/" + encodeURIComponent(room));
  socket = ws;
  ws.addEventListener("open", () => { retry = 0; online = true; ws.send(JSON.stringify({ type: "join", playerId: identity })); });
  ws.addEventListener("message", e => {
    if (e.data === "__pong") return;
    let msg; try { msg = JSON.parse(e.data); } catch { return; }
    if (msg.type === "state") { pendingJobs.clear(); connection(true); render(msg); }
    else if (msg.type === "error") { pendingJobs.clear(); toast(COPY.errors[msg.error] || COPY.unknownError); renderSites(); }
  });
  ws.addEventListener("close", () => {
    if (socket !== ws) return;
    retry = Math.min(6, retry + 1); connection(false); music.pause();
    setTimeout(connect, Math.min(12000, 500 * 2 ** retry));
  });
  ws.addEventListener("error", () => connection(false));
}
setInterval(() => { if (socket?.readyState === WebSocket.OPEN) socket.send("__ping"); }, 25000);
function screen(name) {
  document.body.classList.toggle("is-playing", name === "game");
  $("intro").hidden = name !== "intro"; $("game").hidden = name !== "game"; $("result").hidden = name !== "result";
  $("home").hidden = name === "intro";
  if (lastScreen !== name) { window.scrollTo({ top: 0, behavior: "instant" }); lastScreen = name; }
}
function renderLevels() {
  $("levels").replaceChildren();
  LEVELS.forEach((level, i) => {
    const n = i + 1, b = document.createElement("button");
    b.type = "button"; b.className = "level-button"; b.disabled = n > progress.unlocked;
    b.setAttribute("aria-pressed", String(n === chosenLevel)); b.setAttribute("aria-label", String(n) + ". " + level.name);
    const top = document.createElement("small"); top.textContent = "0" + n;
    const stars = document.createElement("span"); stars.className = "level-stars";
    stars.textContent = "★".repeat(Math.min(3, progress.stars[n] || 0)); top.append(stars);
    const label = document.createElement("b"); label.textContent = level.name;
    b.append(top, label); b.addEventListener("click", () => { chosenLevel = n; renderLevels(); }); $("levels").append(b);
  });
  $("level-note").textContent = LEVELS[chosenLevel - 1].note;$("selected-name").textContent=LEVELS[chosenLevel-1].name;$("menu-record").textContent=fmt(progress.records[chosenLevel]||0);$("menu-progress").textContent=progress.unlocked+" / 6";
}
const crewEls = ROLES.map((role, i) => {
  const button = document.createElement("div"); button.className = "crew-card"; button.dataset.worker = String(i);
  button.setAttribute("aria-label", role.person + ", " + role.title);
  const image = document.createElement("img"); image.src = ASSETS[role.asset]; image.alt = ""; image.draggable = false;
  const label = document.createElement("b"); label.textContent = role.name;
  const status = document.createElement("span"); status.className = "crew-status"; status.textContent = COPY.available;
  button.append(image, label, status); $("crew").append(button); return { button, status };
});
function renderCrew() {
  if (!view) return; let free = 0;
  view.crew.forEach((worker, i) => {
    const busy = worker.job !== null; if (!busy) free++;
    const el = crewEls[i]; el.button.classList.toggle("is-busy", busy);
    const job = view.jobs.find(j => j.id === worker.job);
    el.status.textContent = busy ? "Frei in " + (job ? Math.max(1, Math.ceil((job.finish - view.tick) / 2)) : "…") + "s" : "Bereit";
  });
  $("free-count").textContent = free + " von 4 bereit";
}
function assign(jobId) {
  if (!view || view.phase !== "running" || !view.canAct || !online || pendingJobs.has(jobId)) return;
  const job = view.jobs.find(j => j.id === jobId); if (!job || job.worker !== null) return;
  const worker = view.crew.find(w => w.role === job.role && w.job === null);
  if (!worker) { toast(COPY.noWorker); return; }
  if (act({ type: "assign", worker: worker.id, job: job.id })) {
    pendingJobs.add(jobId); feedback(ROLES[job.role].person + " übernimmt " + ROLES[job.role].name + "."); renderSites();
  }
}
function jobButton(job, compact) {
  const b = document.createElement("button"); b.type = "button"; b.className = "job"; b.dataset.job = String(job.id);
  const running = job.worker !== null, remaining = Math.max(0, Math.ceil((job.deadline - view.tick) / 2));
  const worker = view.crew.find(w => w.role === job.role), free = worker && worker.job === null;
  const busyJob = worker && view.jobs.find(j => j.id === worker.job);
  const wait = busyJob ? Math.max(1, Math.ceil((busyJob.finish - view.tick) / 2)) : 1;
  const pending = pendingJobs.has(job.id);
  b.disabled = running || !view.canAct || !free || pending;
  b.classList.toggle("in-progress", running); b.classList.toggle("urgent", !running && remaining <= 5);
  b.classList.toggle("can-dispatch", !running && free && !pending); b.classList.toggle("waiting-crew", !running && !free);
  const action = document.createElement("span"); action.className = "job-action";
  action.textContent = pending ? "Wird besetzt …" : running ? "✓ " + ROLES[job.role].person + " arbeitet" : free ? "Besetzen" : ROLES[job.role].person + " in " + wait + "s frei";
  b.setAttribute("aria-label", SITES[job.site] + ", " + ROLES[job.role].name + ", " + (running ? "im Einsatz" : remaining + " Sekunden, " + action.textContent));
  const label = document.createElement("small"); label.textContent = running ? "IM EINSATZ" : "NOCH " + remaining + " SEK.";
  const role = document.createElement("b"); role.textContent = ROLES[job.role].name;
  const track = document.createElement("span"); track.className = "job-track"; const fill = document.createElement("i");
  const percent = running ? (view.tick - job.started) / job.duration * 100 : (job.deadline - view.tick) / (job.deadline - job.created) * 100;
  fill.style.width = Math.max(0, Math.min(100, percent)) + "%"; track.append(fill); b.append(label, role, action, track);
  b.addEventListener("click", () => assign(job.id)); return b;
}
function renderSites() {
  if (!view) return; const fragment = document.createDocumentFragment();
  SITES.forEach((name, i) => {
    const site = document.createElement("div"); site.className = "site";
    const jobs = view.jobs.filter(j => j.site === i).sort((a, b) => a.deadline - b.deadline);
    const title = document.createElement("div"); title.className = "site-title";
    const label = document.createElement("span"); label.textContent = i === 2 ? "Logistik" : name;
    const queueLabel = document.createElement("span"), wait = jobs.filter(j => j.worker === null).length;
    queueLabel.textContent = wait ? wait + " " + COPY.queued : ""; title.append(label, queueLabel); site.append(title);
    if (jobs.length) {
      const first = jobs.find(j => j.worker === null && view.crew.some(w => w.role === j.role && w.job === null)) || jobs.find(j => j.worker === null) || jobs[0];
      site.append(jobButton(first, false)); const rest = jobs.filter(j => j.id !== first.id), queue = document.createElement("div"); queue.className = "queue";
      rest.forEach(j => queue.append(jobButton(j, true))); site.append(queue);
    } else { const empty = document.createElement("div"); empty.className = "job-empty"; empty.textContent = "✓ " + COPY.ready; site.append(empty); }
    $("pin-" + i).classList.toggle("active", jobs.some(j => j.worker !== null)); $("pin-" + i).classList.toggle("done", view.siteDone[i] > 0); fragment.append(site);
  });
  $("sites").replaceChildren(fragment);
}
function burst(text) {
  $("burst").textContent = text; $("burst").classList.remove("pop"); requestAnimationFrame(() => $("burst").classList.add("pop"));
}
function finish(msg) {
  const r = msg.result; if (!r) return; music.pause();
  const key = r.level + ":" + r.score + ":" + r.success;
  if (key !== resultKey) {
    resultKey = key; progress.records[r.level] = Math.max(Number(progress.records[r.level]) || 0, r.score);
    if (r.success) { progress.stars[r.level] = Math.max(Number(progress.stars[r.level]) || 0, r.stars); progress.unlocked = Math.min(6, Math.max(progress.unlocked, r.level + 1)); }
    write("shift:progress:v1", progress); renderLevels();
  }
  $("score-name").value=read("shift:name:v2","");$("score-form").querySelector("button").disabled=false;$("score-form").querySelector("button").textContent="Eintragen";$("score-status").textContent="Gespeichert werden Name, Punkte, Aufträge und Datum.";
  screen("result"); $("result-level").textContent = "0" + r.level + " / 06 · " + LEVELS[r.level - 1].name;
  $("result-title").textContent = r.success ? COPY.won : COPY.lost; $("result-note").textContent = r.success ? (r.level === 6 ? COPY.final : COPY.wonNote) : COPY.lostNote;
  $("result-symbol").textContent = r.success ? "✓" : "↻"; $("stars").textContent = r.success ? "★".repeat(r.stars) + "☆".repeat(3 - r.stars) : "☆☆☆";
  $("stars").setAttribute("aria-label", r.stars + COPY.starsUnit); $("result-score").textContent = fmt(r.score);
  $("result-jobs").textContent = r.completed + " / " + r.goal; $("result-best").textContent = fmt(progress.records[r.level]); $("next").hidden = !r.success || r.level === 6;
}
function render(msg) {
  message = msg; if (!msg.view) return; view = msg.view; $("start").disabled = !online || !view.canAct;
  if (!view.canAct) $("connection").textContent = COPY.spectator;
  if (view.phase !== "paused" && $("pause-dialog").open) $("pause-dialog").close();
  if (msg.status === "over") { if ($("pause-dialog").open) $("pause-dialog").close(); finish(msg); return; }
  if (view.phase === "ready") {
    screen("intro"); lastEvent = -1; resultKey = ""; selected = null;
    if (autoStart) { autoStart = false; act({ type: "start", level: chosenLevel }); } return;
  }
  screen("game"); $("level-title").textContent = LEVELS[view.level - 1].name; $("level-counter").textContent = "0" + view.level + " / 06";
  $("completed").textContent = view.completed; $("goal").textContent = "/ " + view.goal; $("goal-bar").style.width = Math.min(100, view.completed / view.goal * 100) + "%"; $("score").textContent = fmt(view.score);
  const seconds = Math.max(0, Math.ceil((view.limit - view.tick) / 2));
  $("timer").textContent = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0"); document.querySelector(".time-block").classList.toggle("urgent", seconds <= 15);
  renderCrew(); renderSites();
  $("hearts").replaceChildren(...Array.from({ length: view.maxMisses }, (_, i) => { const el = document.createElement("span"); el.className = "buffer-dot" + (i >= view.maxMisses - view.misses ? " used" : ""); return el; }));
  $("hearts").setAttribute("aria-label", Math.max(0, view.maxMisses - view.misses) + COPY.bufferUnit);
  $("miss-count").textContent = view.misses + " / " + view.maxMisses + " verpasst";
  $("backup").disabled = view.backupUsed || view.phase !== "running" || !view.canAct; $("backup-note").textContent = view.backupUsed ? COPY.backupUsed : COPY.backupReady;
  const multiplier = Math.min(3, 1 + Math.floor(view.streak / 3)); $("combo").hidden = multiplier < 2; $("combo-value").textContent = "×" + multiplier;
  if (view.event.seq !== lastEvent) {
    const evt = view.event; lastEvent = evt.seq;
    if (evt.type === "dispatch") { audio("dispatch"); feedback(COPY.dispatch); }
    if (evt.type === "complete") { audio("complete"); feedback(COPY.complete + " +" + evt.points); if (evt.multiplier > 1) burst(COPY.teamworkLabel + " ×" + evt.multiplier); }
    if (evt.type === "backup") { audio("backup"); feedback(COPY.backup); burst(COPY.teamArrived); }
    if (evt.type === "miss") feedback(COPY.miss);
    if (evt.type === "rush") { feedback(COPY.rush); burst(COPY.rushLabel); }
    if (evt.type === "start") feedback(COPY.introHint);
  }
  if (view.phase === "paused") { music.pause(); if (!$("pause-dialog").open && !$("help-dialog").open) $("pause-dialog").showModal(); }
}
function newRound(level, startNow = true) {
  chosenLevel = Math.max(1, Math.min(6, level)); selected = null; autoStart = startNow; lastEvent = -1; resultKey = "";
  if ($("pause-dialog").open) $("pause-dialog").close(); if ($("help-dialog").open) $("help-dialog").close();
  renderLevels(); send({ type: "reset" });
}
let tutorialStep = 0, practiceDone = false;
let tutorialSeen = read("shift:tutorial:v2", false) === true;
function startShift() {
  if (!online || !view?.canAct || view.phase !== "ready") { toast(COPY.offline); return false; }
  playMusic(); return act({ type: "start", level: chosenLevel });
}
function updateTutorialNext() {
  $("tutorial-next").disabled = !practiceDone || (tutorialStep === 2 && (!online || !view?.canAct));
}
function renderTutorial() {
  practiceDone = false;
  $("tutorial-counter").textContent = (tutorialStep + 1) + " / 3";
  $("tutorial-back").hidden = tutorialStep === 0;
  $("tutorial-next").textContent = tutorialStep === 2 ? "Schicht starten ↗" : "Geschafft? Weiter ↗";
  const worker = (asset, name, status) => '<div class="practice-person"><img src="' + ASSETS[asset] + '" alt=""><div><b>' + name + '</b><span>' + status + '</span></div></div>';
  const panels = [
    '<h2 id="tutorial-title">EIN AUFTRAG.<br>EIN TIPP.</h2><p class="tutorial-lead">Hier braucht es eine Elektrikerin. Mia ist frei. <strong>Tippe auf den orange markierten Auftrag.</strong></p>' + worker("elektro", "Mia · Elektro", "● Bereit") + '<button id="practice-action" class="practice-job" type="button"><small>BAUSTELLE · NOCH 20 SEK.</small><b>Elektro</b><span>Hier antippen → besetzen</span></button><p id="practice-feedback" class="practice-feedback" role="status">Die passende Fachkraft wird automatisch eingesetzt.</p>',
    '<h2 id="tutorial-title">ALLE HÄNDE<br>VOLL ZU TUN.</h2><p class="tutorial-lead">Mia ist noch im Einsatz. <strong>Nutze inzwischen Luca für den Holz-Auftrag.</strong></p><div class="practice-people">' + worker("elektro", "Mia · Elektro", "◷ Im Einsatz") + worker("holz", "Luca · Holz", "● Bereit") + '</div><div class="practice-jobs"><button class="practice-job practice-blocked" type="button" disabled><small>BAUSTELLE</small><b>Elektro</b><span>Mia in 4s frei</span></button><button id="practice-action" class="practice-job" type="button"><small>WERKSTATT</small><b>Holz</b><span>Hier antippen → besetzen</span></button></div><p id="practice-feedback" class="practice-feedback" role="status">Nach einem erledigten Auftrag wird die Fachkraft wieder frei.</p>',
    '<h2 id="tutorial-title">ZU VIEL LOS?<br>DAS TEAM HILFT.</h2><p class="tutorial-lead">Der nächste Auftrag wartet, aber deine Crew ist besetzt. <strong>Tippe auf «dasteam holen».</strong></p><div class="practice-urgent"><span>BAUSTELLE · ELEKTRO</span><b>Nur noch 3 Sekunden!</b></div><button id="practice-action" class="backup practice-backup" type="button"><span class="backup-symbol">+</span><span><b>dasteam holen</b><small>Eine zusätzliche Fachkraft · 1× pro Schicht</small></span><span class="backup-arrow">↗</span></button><p id="practice-feedback" class="practice-feedback" role="status">Verstärkung besetzt den dringendsten offenen Auftrag.</p><div class="practice-summary"><b>Dein Ziel: ' + LEVELS[chosenLevel - 1].goal + ' Aufträge in 90 Sekunden.</b><span>Beim 5. verpassten Auftrag endet die Schicht. «Pause» hält die Zeit an.</span></div>'
  ];
  $("tutorial-content").innerHTML = panels[tutorialStep]; updateTutorialNext();
  $("practice-action").addEventListener("click", () => {
    if (practiceDone) return; practiceDone = true;
    $("practice-action").disabled = true; $("practice-action").classList.add("practice-success");
    if (tutorialStep < 2) {
      $("practice-action").querySelector("span").textContent = "✓ " + (tutorialStep === 0 ? "Mia" : "Luca") + " übernimmt";
      $("practice-feedback").textContent = tutorialStep === 0 ? "Richtig! Mia erledigt den Elektro-Auftrag. Du musst die Person vorher nicht auswählen." : "Gut gemacht! Luca arbeitet, während Mia ihren Auftrag beendet.";
    } else {
      $("practice-action").querySelector("b").textContent = "✓ Verstärkung ist da";
      $("tutorial-content").querySelector(".practice-urgent b").textContent = "✓ Auftrag rechtzeitig besetzt";
      $("practice-feedback").textContent = "Du bist bereit. Im Spiel zählt deine Entscheidung: welcher Auftrag zuerst?";
    }
    updateTutorialNext();
  });
}
function openTutorial() {
  tutorialStep = 0; renderTutorial();
  if (!$("tutorial-dialog").open) $("tutorial-dialog").showModal();
}
$("start").textContent="Spielen";
$("start").addEventListener("click", () => { if (tutorialSeen) startShift(); else openTutorial(); });
$("explain").addEventListener("click", openTutorial);
$("tutorial-back").addEventListener("click", () => { tutorialStep = Math.max(0, tutorialStep - 1); renderTutorial(); $("practice-action").focus(); });
$("tutorial-next").addEventListener("click", () => {
  if (!practiceDone) return;
  if (tutorialStep < 2) { tutorialStep++; renderTutorial(); $("practice-action").focus(); return; }
  if (startShift()) {
    tutorialSeen = true; write("shift:tutorial:v2", true); $("start").textContent="Spielen"; $("tutorial-dialog").close();
  }
});
$("backup").addEventListener("click", () => { if (!view?.jobs.some(j => j.worker === null)) { toast(COPY.backupNone); return; } act({ type: "backup" }); });
$("pause").addEventListener("click", () => { if (view?.phase === "running") act({ type: "pause" }); });
$("resume").addEventListener("click", () => { playMusic(); act({ type: "resume" }); });
$("pause-dialog").addEventListener("cancel", e => { e.preventDefault(); playMusic(); act({ type: "resume" }); });
$("pause-home").addEventListener("click", () => newRound(view?.level || 1, false));
$("home").addEventListener("click", () => newRound(view?.level || 1, false));
$("next").addEventListener("click", () => { playMusic(); newRound((view?.level || 1) + 1); });
$("retry").addEventListener("click", () => { playMusic(); newRound(view?.level || 1); });
$("share").addEventListener("click", async () => {
  const url = location.origin + "/", text = COPY.shareText(message?.result?.score || 0);
  try { if (navigator.share) await navigator.share({ title: "SHIFT HAPPENS", text, url }); else { await navigator.clipboard.writeText(text + " " + url); toast(COPY.shared); } }
  catch (err) { if (err.name !== "AbortError") toast(COPY.shareFail); }
});
$("sound").addEventListener("click", () => { soundEnabled = !soundEnabled; write("shift:music:v2", soundEnabled);$("music-option").checked=soundEnabled; updateSound(); });
$("help").addEventListener("click", () => { if (view?.phase === "running") act({ type: "pause" }); if ($("pause-dialog").open) $("pause-dialog").close(); $("help-dialog").showModal(); });
document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => $(b.dataset.close).close()));
$("help-dialog").addEventListener("close", () => { if (view?.phase === "paused" && !autoStart && !$("pause-dialog").open) $("pause-dialog").showModal(); });
for (const [id, className] of [["reduce-motion", "reduced-motion"], ["large-text", "large-text"]]) {
  const input = $(id); input.checked = Boolean(read("shift:" + id, false)); document.body.classList.toggle(className, input.checked);
  input.addEventListener("change", () => { document.body.classList.toggle(className, input.checked); write("shift:" + id, input.checked); });
}
document.addEventListener("visibilitychange", () => { if (document.hidden && view?.phase === "running" && view.canAct) { act({ type: "pause" }); music.pause(); } });
document.addEventListener("keydown", e => {
  if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || $("help-dialog").open || $("tutorial-dialog").open) return;
  if (e.code === "KeyP") { e.preventDefault(); if (view?.phase === "running") act({ type: "pause" }); else if (view?.phase === "paused") { playMusic(); act({ type: "resume" }); } return; }
  if (view?.phase !== "running") return;
  const site = ["KeyQ", "KeyW", "KeyE"].indexOf(e.code);
  if (site >= 0) { e.preventDefault(); const job = view.jobs.find(j => j.site === site && j.worker === null && view.crew.some(w => w.role === j.role && w.job === null)); if (job) assign(job.id); }
});
if (new URLSearchParams(location.search).has("debug")) {
  const dev = $("dev"); dev.hidden = false; let count = 0, at = performance.now();
  function frame(now) { count++; if (now - at >= 1000) { dev.textContent = count + " FPS · " + (view?.jobs.length || 0) + " jobs · tick " + (view?.tick || 0); count = 0; at = now; } requestAnimationFrame(frame); }
  requestAnimationFrame(frame);
}
renderLevels(); updateSound(); screen("intro"); connect();

$("enter-game").onclick=()=>{interacted=true;$("splash").hidden=true;document.body.classList.remove('cover-open');playMusic()};
$("pick-level").onclick=()=>$("level-dialog").showModal();
$("settings-open").onclick=()=>$("settings-dialog").showModal();
$("settings-tutorial").onclick=()=>{$("settings-dialog").close();openTutorial()};
$("music-option").checked=soundEnabled;$("sfx-option").checked=fxEnabled;
$("music-option").onchange=()=>{soundEnabled=$("music-option").checked;write("shift:music:v2",soundEnabled);updateSound();if(soundEnabled)playMusic()};
$("sfx-option").onchange=()=>{fxEnabled=$("sfx-option").checked;write("shift:sfx:v2",fxEnabled)};
$("pause-restart").onclick=()=>{$("pause-dialog").close();newRound(view?.level||1,true)};
$("tutorial-skip").onclick=()=>{tutorialSeen=true;write("shift:tutorial:v2",true);$("tutorial-dialog").close();startShift()};
window.addEventListener('blur',()=>{if(view?.phase==='running')act({type:'pause'})});
async function showBoard(){
 $("board-title").textContent=LEVELS[chosenLevel-1].name+(qa?' · Testmodus':'');$("board-content").textContent='Bestenliste wird geladen …';if(!$("board-dialog").open)$("board-dialog").showModal();
 try{const r=await fetch('/api/leaderboard?level='+chosenLevel+(qa?'&qa=1':''),{cache:'no-store'});if(!r.ok)throw Error();const data=await r.json(),root=$("board-content");root.replaceChildren();if(!data.records.length){root.textContent='Hier ist noch Platz ganz oben. Spiele die Schicht und trage dein Ergebnis ein.';return}data.records.forEach((e,i)=>{const row=document.createElement('div'),name=document.createElement('span'),points=document.createElement('b'),info=document.createElement('small');row.className='board-row';name.textContent=(i+1)+'. '+e.name;points.textContent=fmt(e.score);info.textContent=e.floors+' Aufträge · '+new Date(e.date).toLocaleDateString('de-CH');name.append(info);row.append(name,points);root.append(row)})}catch{$("board-content").textContent='Bestenliste nicht erreichbar. Bitte erneut laden.'}
}
$("board-open").onclick=showBoard;$("board-retry").onclick=showBoard;
$("score-form").onsubmit=async e=>{e.preventDefault();const name=$("score-name").value.trim(),button=$("score-form").querySelector('button'),label=$("score-status");if(name.length<2){label.textContent='Bitte mindestens zwei Zeichen eingeben.';return}button.disabled=true;label.textContent='Dein Ergebnis wird gespeichert …';try{const r=await fetch('/api/submit/'+room+(qa?'?qa=1':''),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({playerId:identity,name})});const data=await r.json();if(!r.ok||!data.ok)throw Error(data.error||'Speichern fehlgeschlagen.');write('shift:name:v2',name);label.textContent=data.rank?'Gespeichert. Dein bester Eintrag: Rang '+data.rank+'.':'Dein bester Eintrag ist gespeichert.';button.textContent='Gespeichert'}catch(err){label.textContent=err.message+' Bitte erneut versuchen.';button.disabled=false}};

$('result-menu').onclick=()=>newRound(view?.level||1,false);
