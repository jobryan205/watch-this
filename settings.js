// The easy things to change. Everything else is in app.js, sound.js and style.css.
const SETTINGS = {
  // What the setup screen starts on: "video" (YouTube) or "game" (Odd One Out).
  defaultDecoy: "video",

  // Seconds of the color game before the scare. The real moment is random,
  // up to a quarter earlier or later, so nobody can count it down.
  waits: { short: 8, medium: 16, long: 30 },
  defaultWait: "medium",

  // The scary picture. Add a photo to this folder and put its name here to swap it.
  picture: "scare.svg",

  // Leave empty for the built-in scream, or name an .mp3 or .wav in this folder.
  soundFile: "",
  volume: 1, // 0 is silent, 1 is as loud as the phone's volume allows

  // When each photo is taken, in milliseconds after the scare starts.
  photoTimes: [150, 400, 700, 1100, 1700],
  mainPhoto: 2, // which of those is shown large first, counting from 0

  scareLength: 2300, // milliseconds the scary picture stays up
};
