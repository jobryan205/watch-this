// Everything to do with YouTube: reading links, loading the player, and
// noticing when a video reaches a chosen moment.

// Accepts any YouTube link, even with other text around it.
// Returns { id, vertical, seconds } or null. seconds comes from a "&t=" in the link.
function readYouTubeLink(text) {
  const found = text.match(/(?:https?:\/\/)?(?:[\w-]+\.)*(?:youtube(?:-nocookie)?\.com|youtu\.be)\/\S+/i);
  if (!found) return null;
  let url;
  try { url = new URL(found[0].startsWith("http") ? found[0] : "https://" + found[0]); } catch { return null; }
  const parts = url.pathname.split("/").filter(Boolean);
  const id = url.hostname.endsWith("youtu.be") ? parts[0]
    : ["shorts", "live", "embed", "v"].includes(parts[0]) ? parts[1]
    : url.searchParams.get("v");
  if (!/^[\w-]{11}$/.test(id || "")) return null;
  const t = (url.searchParams.get("t") || "").match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
  const seconds = t ? (t[1] || 0) * 3600 + (t[2] || 0) * 60 + Number(t[3] || 0) : 0;
  return { id, vertical: parts[0] === "shorts", seconds };
}

let youtubeApi;
function loadYouTube() {
  youtubeApi ??= new Promise((done, fail) => {
    const giveUp = () => { youtubeApi = null; fail(new Error("Can't reach YouTube. Check your internet connection and try again.")); };
    const timeout = setTimeout(giveUp, 15000);
    window.onYouTubeIframeAPIReady = () => { clearTimeout(timeout); done(); };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => { clearTimeout(timeout); script.remove(); giveUp(); };
    document.head.append(script);
  });
  return youtubeApi;
}

// Puts a player inside `box`. Resolves when it is ready to play.
async function makePlayer(box, id, onError) {
  await loadYouTube();
  const spot = document.createElement("div");
  box.replaceChildren(spot);
  return new Promise((done, fail) => {
    const timeout = setTimeout(() => fail(new Error("The video took too long to load. Try again.")), 20000);
    const player = new YT.Player(spot, {
      width: "100%",
      height: "100%",
      videoId: id,
      // fs: 0 hides YouTube's full screen button, which would cover the scare.
      playerVars: { playsinline: 1, fs: 0, rel: 0, iv_load_policy: 3 },
      events: {
        onReady: () => { clearTimeout(timeout); done(player); },
        onError: (e) => {
          clearTimeout(timeout);
          const message = youTubeProblem(e.data);
          fail(new Error(message));
          onError(message);
        },
      },
    });
  });
}

function youTubeProblem(code) {
  // YouTube often gives the same code (150) for "not allowed here" and "doesn't exist".
  if ([2, 100, 101, 150].includes(code)) return "This video can't play here. It may be private or deleted, or its owner may only allow it on YouTube. Try another one.";
  return "YouTube couldn't play this video. Try another one.";
}

// Calls `reached` once, when the video plays up to `target` seconds, skips past it, or ends.
// It follows the video's own clock, so ads, pauses and buffering don't throw it off.
// Returns a function that stops watching.
function watchFor(player, target, reached) {
  let reported = 0, reportedAt = performance.now();
  const timer = setInterval(() => {
    const now = performance.now();
    const time = player.getCurrentTime() || 0;
    if (time !== reported) { reported = time; reportedAt = now; }
    const state = player.getPlayerState();
    // YouTube only reports the time a few times a second, so fill in between.
    const estimate = reported + Math.min(0.5, (now - reportedAt) / 1000) * (player.getPlaybackRate() || 1);
    if (state === YT.PlayerState.ENDED || (state === YT.PlayerState.PLAYING && estimate >= target)) {
      clearInterval(timer);
      reached();
    }
  }, 40);
  return () => clearInterval(timer);
}
