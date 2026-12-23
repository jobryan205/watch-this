// The easy things to change. Everything else is in app.js, sound.js and style.css.
const SETTINGS = {
  // What the setup screen starts on: "video" (YouTube) or "game" (Odd One Out).
  defaultDecoy: "video",

  // Seconds of the color game before the scare. The real moment is random,
  // up to a quarter earlier or later, so nobody can count it down.
  waits: { short: 8, medium: 16, long: 30 },
  defaultWait: "medium",

  // The scare is a short film of a creature. To use your own picture instead,
  // add it to this folder and put its name in "picture", like "clown.jpg".
  film: "scare.mp4",
  picture: "",

  // Black silence just before the scream, in milliseconds. It makes the scream hit harder.
  hush: 260,

  // Leave empty for the built-in scream, or name an .mp3 or .wav in this folder.
  soundFile: "",
  volume: 1, // 0 is silent, 1 is as loud as the phone's volume allows

  // When each photo is taken, in milliseconds after the scream starts.
  photoTimes: [250, 500, 800, 1200, 1700],
  mainPhoto: 2, // which of those is shown large first, counting from 0

  scareLength: 2200, // milliseconds from the scream to the photos
};
