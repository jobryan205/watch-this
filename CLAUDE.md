# Troy's Game (a jumpscare prank)

Troy texts the link to friends. They open it on their own phones, see "Press the button to play Troy's game", allow the camera and press play. They're told "First, watch this video", get scared, and the front camera takes five photos. The last screen shows the photos and asks them to text them back to Troy.

- `index.html` + `app.js`: everything the friend sees. A plain link plays the classic car ad.
- `setup.html` + `setup.js`: Troy's private page for making links with a different YouTube video or the color game. The link carries the choice (`?v=ID&at=SECONDS`, `?game=medium`).

The classic car ad keeps its own original zombie: the owner asked for that, so never put our creature or scream over it. There the app only takes the photos. The other choices use our creature.

The owner has no computer. They make every change from the Code tab in the Claude app on an Android phone and test on the live site. So:

- Explain things in plain words, without asking them to run commands.
- Keep it plain HTML, CSS and JavaScript. No build step, packages or frameworks.
- Test before finishing. A headless Chrome run with `--use-fake-device-for-media-stream --use-fake-ui-for-media-stream` covers the camera. Leave phone emulation off when testing YouTube: headless Chrome draws the player at half size with it on.
- The live site updates only when a change reaches `main`. Say so, and tell them how to merge it. It can take a minute or two, and they may need to reload.

## Where things are

- `settings.js`: the classic video and its scare time, wait times, volume, which picture and sound, when photos are taken. Try here first.
- `scare.mp4`: the creature, a 1.8 second film. `scare.jpg` is its first frame.
- `sound.js`: makes the scream from code, timed to the film. Or add an mp3 and set `soundFile`.
- `tools/creature/`: what the film is made from. `creature.glsl` is its shape, skin and lighting, `motion.js` is how it moves, `film.glsl` is the camera look. The app itself doesn't use this folder.
- `youtube.js`: reads links, loads the player, and fires when the video reaches the chosen time.
- `app.js`: runs in order: start, then the video or game, then scare, photos.
- `style.css`, `index.html`: how it looks and what it says.

## Changing the creature

It is a 3D model written as math, rendered frame by frame with `tools/creature/render.mjs` (instructions at the top of the file). Look at stills with `--at 0.6 --samples 4 --scale 0.5` while you work, and render the whole film last.

A full render takes about 10 minutes on a Mac with a good graphics card. A cloud session has no graphics card, so it will be far slower: check how long one small still takes, work out the total, and tell the owner before starting. Lower `--samples` and `--scale` if needed. If Chrome there can't write H.264 video, save the frames and use ffmpeg.

For a different scare without rendering, use the owner's own picture with `picture` in `settings.js`, or their own film with `film` (plus a `.jpg` with the same name).

The first half second matters most. Real phones can take most of a second to start a video, so nothing may wait on the film: the still face (`scare.jpg`, the film's exact first frame) and the scream go first, and the film takes over once it has a picture up. The owner tried a version with a moment of black first and hated the delay. Never put black, dark or distant frames before the face.

## Keep these true

- Photos stay on the friend's phone. Never upload them or send them anywhere by themselves. Friends see the photos and choose whether to send them, and the last screen says so. Keep asking for the camera openly, on the first screen.
- The person who was scared sees the photos right away and can delete them.
- The camera turns off as soon as the photos are taken, or if the app is closed.
- No fast full-screen flashing (more than 3 times a second), because it can trigger seizures.
- YouTube's own full screen button stays off. It would cover the scare.
- Before the scare, nothing the friend can see may hint at it: not the text, the loading and error messages, the page title, or the preview that shows when the link is texted.
