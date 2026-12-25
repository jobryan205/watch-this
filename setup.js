// The private page for choosing what a friend gets, and making the link to text them.
const $ = (id) => document.getElementById(id);

let decoy = SETTINGS.defaultDecoy;
let wait = SETTINGS.defaultWait;
let link;               // the YouTube video: { id, vertical }
let preview;            // its player

for (const b of $("decoys").children) b.onclick = () => { decoy = b.dataset.decoy; markDecoy(); };
function markDecoy() {
  for (const b of $("decoys").children) b.setAttribute("aria-pressed", b.dataset.decoy === decoy);
  $("classicOptions").hidden = decoy !== "classic";
  $("videoOptions").hidden = decoy !== "video";
  $("gameOptions").hidden = decoy !== "game";
  $("error").hidden = true;
  $("made").hidden = true;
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
  const problem = (message) => { if (link === mine) showError(message); };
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

// The link carries the choices. A plain link plays SETTINGS.defaultDecoy.
function makeLink() {
  const url = new URL("./", location.href);
  if (decoy === "video") {
    checkVideo();
    url.searchParams.set("v", link.id);
    url.searchParams.set("at", getTime());
    if (link.vertical) url.searchParams.set("tall", 1);
  } else if (decoy === "game") url.searchParams.set("game", wait);
  else if (decoy !== SETTINGS.defaultDecoy) url.searchParams.set("classic", 1);
  return url.href;
}

function withLink(use) {
  $("error").hidden = true;
  let url;
  try { url = makeLink(); } catch (err) { return showError(err.message); }
  preview?.pauseVideo();
  use(url);
}

$("send").onclick = () => withLink(async (url) => {
  $("made").textContent = url;
  $("made").hidden = false;
  if (navigator.share) return navigator.share({ url }).catch(() => {});
  await navigator.clipboard.writeText(url);
  $("send").textContent = "Copied";
  setTimeout(() => { $("send").textContent = "Share the link"; }, 1500);
});
$("try").onclick = () => withLink((url) => { location.href = url; });
