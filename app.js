const $ = (id) => document.getElementById(id);
const camera = $("camera");

let wait = SETTINGS.defaultWait;
let audio, scream;      // the sound, ready to play
let stream;             // the live camera
let timers = [];
let photos = [];        // { blob, url } for each reaction photo, only ever kept in memory
let chosen = 0;
let wakeLock;

function show(screen) {
  document.body.dataset.screen = screen;
  window.scrollTo(0, 0);
}

function later(ms, fn) {
  timers.push(setTimeout(fn, ms));
}

// ---------- 1. Set up ----------

for (const [name, seconds] of Object.entries(SETTINGS.waits)) {
  const b = document.createElement("button");
  b.type = "button";
  b.dataset.wait = name;
  b.innerHTML = `${name[0].toUpperCase()}${name.slice(1)}<br>about ${seconds}s`;
  b.onclick = () => { wait = name; markWait(); };
  $("waits").append(b);
}
function markWait() {
  for (const b of $("waits").children) b.setAttribute("aria-pressed", b.dataset.wait === wait);
}
markWait();

$("arm").onclick = async () => {
  $("arm").disabled = true;
  $("error").hidden = true;
  try {
    await Promise.all([startCamera(), loadSound(), drawFace()]);
    show("ready");
  } catch (err) {
    stopCamera();
    $("error").textContent = explain(err);
    $("error").hidden = false;
  }
  $("arm").disabled = false;
};

function explain(err) {
  if (err.name === "NotAllowedError") return "The camera is blocked. Tap the icon beside the web address, allow the camera, then try again.";
  if (err.name === "NotFoundError") return "This device doesn't have a camera the app can use.";
  if (err.name === "NotReadableError") return "Another app is using the camera. Close it, then try again.";
  return err.message || "Something went wrong. Reload the page and try again.";
}

async function startCamera() {
  stopCamera();
  if (!navigator.mediaDevices) throw new Error("The camera only works on a secure (https) page.");
  stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 960 } },
  });
  camera.srcObject = stream;
  await camera.play();
}

function stopCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  camera.srcObject = null;
}

async function loadSound() {
  if (navigator.audioSession) navigator.audioSession.type = "playback"; // iPhone: ignore the silent switch
  audio ??= new AudioContext();
  audio.resume();
  if (scream) return;
  if (SETTINGS.soundFile) {
    const file = await fetch(SETTINGS.soundFile);
    if (!file.ok) throw new Error(`Can't find the sound file "${SETTINGS.soundFile}".`);
    scream = await audio.decodeAudioData(await file.arrayBuffer());
  } else {
    const samples = makeScream(audio.sampleRate);
    scream = audio.createBuffer(1, samples.length, audio.sampleRate);
    scream.copyToChannel(samples, 0);
  }
}

// Paint the picture ahead of time so it appears instantly.
async function drawFace() {
  const img = new Image();
  img.src = SETTINGS.picture;
  try { await img.decode(); } catch { throw new Error(`Can't open the picture "${SETTINGS.picture}".`); }
  const canvas = $("face");
  const scale = Math.min(devicePixelRatio || 1, 2);
  canvas.width = innerWidth * scale;
  canvas.height = innerHeight * scale;
  const fit = Math.max(canvas.width / img.width, canvas.height / img.height);
  const w = img.width * fit, h = img.height * fit;
  canvas.getContext("2d").drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
}

// ---------- 2 and 3. The decoy game ----------

$("play").onclick = async () => {
  audio.resume();
  document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).catch(() => {});
  navigator.wakeLock?.request("screen").then((lock) => { wakeLock = lock; }, () => {});
  show("game");
  nextRound(1);
  const seconds = SETTINGS.waits[wait] * (0.75 + Math.random() * 0.5);
  later(seconds * 1000, scare);
};

function nextRound(round) {
  $("round").textContent = round;
  const size = Math.min(2 + Math.floor(round / 2), 7);
  const hue = Math.floor(Math.random() * 360);
  const difference = Math.max(4, 17 - round * 1.5);
  const odd = Math.floor(Math.random() * size * size);
  const tiles = $("tiles");
  tiles.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
  tiles.replaceChildren(...Array.from({ length: size * size }, (_, i) => {
    const b = document.createElement("button");
    b.setAttribute("aria-label", `Tile ${i + 1}`);
    b.style.background = `hsl(${hue} 62% ${i === odd ? 50 + difference : 50}%)`;
    b.onclick = () => {
      if (i === odd) return nextRound(round + 1);
      tiles.classList.remove("wrong");
      void tiles.offsetWidth; // restart the nudge
      tiles.classList.add("wrong");
    };
    return b;
  }));
}

// ---------- 4. The scare ----------

function scare() {
  show("scare");
  const source = audio.createBufferSource();
  const gain = audio.createGain();
  gain.gain.value = SETTINGS.volume;
  source.buffer = scream;
  source.connect(gain).connect(audio.destination);
  source.start();
  navigator.vibrate?.([400, 60, 700]);

  const shots = [];
  for (const ms of SETTINGS.photoTimes) later(ms, () => { const s = snap(); if (s) shots.push(s); });
  later(Math.max(SETTINGS.scareLength, ...SETTINGS.photoTimes.map((ms) => ms + 100)), () => reveal(shots));
}

function snap() {
  if (!camera.videoWidth) return null;
  const c = document.createElement("canvas");
  c.width = camera.videoWidth;
  c.height = camera.videoHeight;
  c.getContext("2d").drawImage(camera, 0, 0);
  return c;
}

// ---------- 5. The photos ----------

async function reveal(shots) {
  stopCamera();
  wakeLock?.release();
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  if (!shots.length) return reset("The camera didn't take any photos. Try again.");

  const blobs = await Promise.all(shots.map((c) => new Promise((done) => c.toBlob(done, "image/jpeg", 0.92))));
  photos = blobs.map((blob) => ({ blob, url: URL.createObjectURL(blob) }));
  $("strip").replaceChildren(...photos.map((p, i) => {
    const b = document.createElement("button");
    b.setAttribute("aria-label", `Photo ${i + 1}`);
    const img = new Image();
    img.src = p.url;
    img.alt = "";
    b.append(img);
    b.onclick = () => choose(i);
    return b;
  }));
  choose(Math.min(SETTINGS.mainPhoto, photos.length - 1));
  $("share").hidden = !navigator.canShare?.({ files: [asFile(0)] });
  show("photos");
}

function choose(i) {
  chosen = i;
  $("big").src = photos[i].url;
  [...$("strip").children].forEach((b, j) => b.setAttribute("aria-pressed", i === j));
}

function asFile(i) {
  return new File([photos[i].blob], `jumpscare-${i + 1}.jpg`, { type: "image/jpeg" });
}

$("share").onclick = () => navigator.share({ files: [asFile(chosen)] }).catch(() => {});

$("save").onclick = async () => {
  for (const [i, p] of photos.entries()) {
    const a = document.createElement("a");
    a.href = p.url;
    a.download = `jumpscare-${Date.now()}-${i + 1}.jpg`;
    a.click();
    await new Promise((r) => setTimeout(r, 300)); // browsers drop downloads fired all at once
  }
};

$("again").onclick = () => reset();

function reset(message) {
  timers.forEach(clearTimeout);
  timers = [];
  photos.forEach((p) => URL.revokeObjectURL(p.url));
  photos = [];
  $("big").removeAttribute("src");
  $("strip").replaceChildren();
  stopCamera();
  $("error").textContent = message || "";
  $("error").hidden = !message;
  show("setup");
}

// If they leave mid-prank, turn the camera off and start over.
document.addEventListener("visibilitychange", () => {
  if (document.hidden && ["ready", "game", "scare"].includes(document.body.dataset.screen)) {
    reset("The scare was cancelled because the app was closed or the screen turned off.");
  }
});
