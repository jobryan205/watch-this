# Jumpscare

A prank web app. The victim plays a color game (Odd One Out), a face screams at them, and the front camera takes five photos of their reaction.

The owner has no computer. They make every change from the Code tab in the Claude app on an Android phone and test on the live site. So:

- Explain things in plain words, without asking them to run commands.
- Keep it plain HTML, CSS and JavaScript. No build step, packages or frameworks.
- Test before finishing. A headless Chrome run with `--use-fake-device-for-media-stream --use-fake-ui-for-media-stream` covers the camera.
- The live site updates only when a change reaches `main`. Say so, and tell them how to merge it. It can take a minute or two, and they may need to reload.

## Where things are

- `settings.js`: wait times, volume, which picture and sound, when photos are taken. Try here first.
- `scare.svg`: the face. Or add a picture and set `picture`.
- `sound.js`: makes the scream from code. Or add an mp3 and set `soundFile`.
- `app.js`: runs in order: setup, ready, game, scare, photos.
- `style.css`, `index.html`: how it looks and what it says.

## Keep these true

- Photos stay on the phone. Never upload them or send them anywhere without the person tapping Share or Save.
- The person who was scared sees the photos right away and can delete them.
- The camera turns off as soon as the photos are taken, or if the app is closed.
- No fast full-screen flashing (more than 3 times a second), because it can trigger seizures.
- Until the scare, nothing on the game screens should give it away.
