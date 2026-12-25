// The easy things to change. Everything else is in app.js, sound.js and style.css.
const SETTINGS = {
  // What a plain link plays: "classic" (the car drive) or "game" (the color game).
  // setup.html makes links for the other choices, and for any YouTube video.
  defaultDecoy: "classic",

  // The classic car ad. It plays untouched, with its own zombie and scream, which
  // arrive scareAt seconds in. The camera only takes photos. They show up
  // photosAfter milliseconds later, once the ad's punchline has been on screen.
  classic: { link: "https://www.youtube.com/watch?v=GMgsFZ4rkEI", scareAt: 14.15, photosAfter: 2600 },

  // Seconds of the color game before the scare. The real moment is random,
  // up to a quarter earlier or later, so nobody can count it down.
  waits: { short: 8, medium: 16, long: 30 },
  defaultWait: "medium",

  // The scare is a short film of a creature. Its first frame, a .jpg with the same
  // name, shows instantly while the film gets going. To use your own picture instead,
  // add it to this folder and put its name in "picture", like "clown.jpg".
  film: "scare.mp4",
  picture: "",

  // Leave empty for the built-in scream, or name an .mp3 or .wav in this folder.
  soundFile: "",
  volume: 1, // 0 is silent, 1 is as loud as the phone's volume allows

  // When each photo is taken, in milliseconds after the scream starts.
  photoTimes: [250, 500, 800, 1200, 1600],
  mainPhoto: 2, // which of those is shown large first, counting from 0

  scareLength: 1900, // milliseconds from the scream to the photos
};
