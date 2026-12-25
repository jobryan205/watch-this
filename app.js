const $ = (id) => document.getElementById(id);
const camera = $("camera");

let decoy = SETTINGS.defaultDecoy;
let wait = SETTINGS.defaultWait;
let link;               // the YouTube video: { id, vertical }
let preview, player;    // YouTube players: on the setup screen, and the one they watch
let stopWatching;       // stops waiting for the video to reach the scare
let audio, scream;      // the sound, ready to play
let stream;             // the live camera
let timers = [];
let photos = [];        // { blob, url } for each reaction photo, only ever kept in memory
let chosen = 0;
let wakeLock;
let face;               // the scary picture, ready to paint
let filmReady = false;

function show(screen) {
  document.body.dataset.screen = screen;
  window.scrollTo(0, 0);
}

function later(ms, fn) {
  timers.push(setTimeout(fn, ms));
}

// ---------- 1. Set up ----------

for (const b of $("decoys").children) b.onclick = () => { decoy = b.dataset.decoy; markDecoy(); };
function markDecoy() {
  for (const b of $("decoys").children) b.setAttribute("aria-pressed", b.dataset.decoy === decoy);
  $("classicOptions").hidden = decoy !== "classic";
  $("videoOptions").hidden = decoy !== "video";
  $("gameOptions").hidden = decoy !== "game";
  $("handover").textContent = decoy !== "game"
    ? "Hand over the phone when the video appears, and let them press play."
    : "Hand over the phone when you see Odd One Out.";
  $("error").hidden = true;
  if (decoy !== "video") preview?.pauseVideo();
}
markDecoy();

$("link").oninput = async () => {
  const next = readYouTubeLink($("link").value);
  if (next && next.id === link?.id) return;
  link = next;
  preview?.destroy();
  preview = null;
  $("preview").hidden = !link;
  $("useMoment").hidden = true;
  $("error").hidden = true;
  if (!link) return;
  if (link.seconds) setTime(link.seconds);
  $("preview").classList.toggle("vertical", link.vertical);
  const mine = link;
  const problem = (message) => { if (link === mine && document.body.dataset.screen === "setup") showError(message); };
  try {
    const made = await makePlayer($("preview"), mine.id, problem);
    if (link !== mine) return; // they pasted another link while this one loaded
    preview = made;
    $("useMoment").hidden = false;
  } catch (err) { problem(err.message); }
};

$("useMoment").onclick = () => { setTime(preview.getCurrentTime()); preview.pauseVideo(); };

function setTime(seconds) {
  seconds = Math.floor(seconds);
  $("minutes").value = Math.floor(seconds / 60);
  $("seconds").value = String(seconds % 60).padStart(2, "0");
}
function getTime() {
  return Number($("minutes").value) * 60 + Number($("seconds").value);
}

function checkVideo() {
  if (!link) throw new Error($("link").value.trim() ? "That doesn't look like a YouTube video link." : "Paste a YouTube link first.");
  if (!(getTime() > 0)) throw new Error("Choose when the scare should happen.");
  const length = preview?.getDuration?.();
  if (length && getTime() >= length) {
    throw new Error(`The scare is set for after the video ends. It's ${Math.floor(length / 60)}:${String(Math.floor(length % 60)).padStart(2, "0")} long.`);
  }
}

function showError(message) {
  $("error").textContent = message;
  $("error").hidden = false;
  $("error").scrollIntoView({ block: "center" });
}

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
  $("arm").textContent = "Getting ready…";
  $("error").hidden = true;
  try {
    if (decoy === "video") checkVideo();
    preview?.pauseVideo();
    goFullScreen(); // also hides the web address
    await Promise.all(decoy === "classic" ? [startCamera()] : [startCamera(), loadSound(), loadScare()]);
    if (decoy === "classic") await startVideo(readYouTubeLink(SETTINGS.classic.link), SETTINGS.classic.scareAt, watchReaction);
    else if (decoy === "video") await startVideo(link, getTime(), scare);
    else show("ready");
  } catch (err) {
    reset(explain(err));
  }
  $("arm").disabled = false;
  $("arm").textContent = "Turn on camera";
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
  keepSoundAwake();
  if (scream) return;
  if (SETTINGS.soundFile) {
    const file = await fetch(SETTINGS.soundFile);
    if (!file.ok) throw new Error(`Can't find the sound file "${SETTINGS.soundFile}".`);
    scream = await audio.decodeAudioData(await file.arrayBuffer());
  } else {
    const [left, right] = makeScream(audio.sampleRate);
    scream = audio.createBuffer(2, left.length, audio.sampleRate);
    scream.copyToChannel(left, 0);
    scream.copyToChannel(right, 1);
  }
}

// Phones switch the speaker off when it's quiet, then take a moment to wake it.
// A hum far too faint to hear keeps it on, so the scream starts on time.
let hum;
function keepSoundAwake() {
  if (hum) return;
  hum = audio.createOscillator();
  const faint = audio.createGain();
  faint.gain.value = 0.0002;
  hum.frequency.value = 30;
  hum.connect(faint).connect(audio.destination);
  hum.start();
}
function letSoundSleep() {
  hum?.stop();
  hum = null;
}

// Get everything ready ahead of time so the scare appears instantly.
async function loadScare() {
  // The still is the film's first frame. It shows instantly, and stays if the film won't play.
  const name = SETTINGS.picture || SETTINGS.film.replace(/\.\w+$/, ".jpg");
  const slow = new Error("The scare is taking too long to load. Check your internet connection and try again.");
  if (!face) await Promise.race([loadFace(name), wait4(15000).then(() => { throw slow; })]);
  if (SETTINGS.picture) return;
  // Never keep them waiting for the film. If it's slow, the still does the scaring.
  await Promise.race([prepareFilm(), wait4(6000)]);
}

const wait4 = (ms) => new Promise((done) => setTimeout(done, ms));

// The download starts as soon as the app opens, so it's usually done before it's needed.
let filmFile;
function downloadFilm() {
  return filmFile ??= (async () => {
    const file = await fetch(SETTINGS.film, { signal: AbortSignal.timeout?.(60000) });
    if (!file.ok) throw new Error(`Can't find the film "${SETTINGS.film}".`);
    return file.blob(); // all of it, so it can't stall halfway
  })().catch((err) => { filmFile = null; console.warn(err.message); });
}
if (!SETTINGS.picture) downloadFilm();

let filmPrep;
function prepareFilm() {
  const film = $("film");
  if (filmReady) return rewind(film);
  return filmPrep ??= (async () => {
    const blob = await downloadFilm();
    if (!blob) return;
    film.src = URL.createObjectURL(blob);
    await film.play(); // wakes up the video player now, so there's no delay later
    film.pause();
    await rewind(film);
    filmReady = true;
  })().catch(() => {}).finally(() => { filmPrep = null; });
}

function rewind(film) {
  if (film.currentTime === 0) return;
  return new Promise((done) => {
    film.addEventListener("seeked", done, { once: true });
    setTimeout(done, 1500);
    film.currentTime = 0;
  });
}

async function loadFace(name) {
  const img = new Image();
  img.src = name;
  try { await img.decode(); } catch { throw new Error(`Can't open the picture "${name}".`); }
  face = document.createElement("canvas");
  face.width = img.width;
  face.height = img.height;
  face.getContext("2d").drawImage(img, 0, 0);
  paintFace();
}

function paintFace() {
  if (!face) return;
  const canvas = $("face");
  const scale = Math.min(devicePixelRatio || 1, 2);
  canvas.width = innerWidth * scale;
  canvas.height = innerHeight * scale;
  // Upright: fill the screen. Sideways: show the whole face, not just its nose.
  const fit = canvas.width > canvas.height
    ? (canvas.height / face.height) * 1.2
    : Math.max(canvas.width / face.width, canvas.height / face.height);
  const w = face.width * fit, h = face.height * fit;
  canvas.getContext("2d").drawImage(face, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
}

addEventListener("resize", paintFace); // turning the phone or going full screen

function goFullScreen() {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).catch(() => {});
}

function keepAwake() {
  navigator.wakeLock?.request("screen").then((lock) => { wakeLock = lock; }, () => {});
}

// ---------- 2 and 3. The decoy video ----------

async function startVideo(video, scareAt, then) {
  $("player").classList.toggle("vertical", video.vertical);
  $("videoTitle").textContent = "";
  show("video");
  player = await makePlayer($("player"), video.id, (message) => {
    if (document.body.dataset.screen === "video") reset(message);
  });
  if (document.body.dataset.screen !== "video") return stopVideo(); // cancelled while loading
  const title = player.getVideoData?.().title || "";
  $("videoTitle").textContent = title;
  document.title = title || "Video";
  keepAwake();
  stopWatching = watchFor(player, scareAt, then);
}

function stopVideo() {
  stopWatching?.();
  stopWatching = null;
  player?.destroy();
  player = null;
  $("player").replaceChildren();
}

// ---------- 2 and 3. Or the decoy game ----------

$("play").onclick = async () => {
  audio.resume();
  goFullScreen();
  keepAwake();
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

// Speed is everything here: the face and the scream go first, the rest can wait.
function scare() {
  $("scare").className = "go";
  show("scare");
  const source = audio.createBufferSource();
  const gain = audio.createGain();
  gain.gain.value = SETTINGS.volume;
  source.buffer = scream;
  source.connect(gain).connect(audio.destination);
  source.start();
  playFilm();
  player?.pauseVideo();
  navigator.vibrate?.([140, 30, 1500]);
  takePhotos(SETTINGS.scareLength);
}

// The classic video does its own scaring. Leave it playing and just take the photos.
function watchReaction() {
  takePhotos(SETTINGS.classic.photosAfter);
}

function takePhotos(showAfter) {
  const shots = [];
  for (const ms of SETTINGS.photoTimes) later(ms, () => { const s = snap(); if (s) shots.push(s); });
  later(Math.max(showAfter, ...SETTINGS.photoTimes.map((ms) => ms + 100)), () => reveal(shots));
}

// Swap the still face for the film only once the film has a picture on screen.
// Phones can take a good part of a second to start one.
function playFilm() {
  if (!filmReady || SETTINGS.picture) return;
  const film = $("film"), swap = () => $("scare").classList.add("film");
  if (film.requestVideoFrameCallback) film.requestVideoFrameCallback(swap);
  else film.addEventListener("timeupdate", swap, { once: true });
  film.play().catch(() => {}); // the still face keeps shaking instead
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
  $("film").pause();
  letSoundSleep();
  stopCamera();
  stopVideo();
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
  $("film").pause();
  letSoundSleep();
  stopCamera();
  stopVideo();
  wakeLock?.release();
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  document.title = "Watch This";
  $("error").hidden = true;
  show("setup");
  if (message) showError(message);
}

// If they leave mid-prank, turn the camera off and start over.
document.addEventListener("visibilitychange", () => {
  if (document.hidden && ["ready", "game", "video", "scare"].includes(document.body.dataset.screen)) {
    reset("The scare was cancelled because the app was closed or the screen turned off.");
  }
});
