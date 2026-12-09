# The Arkkeepers — Race to Camp

Two teams. Seven lanes. One short, chaotic trail.

Race through an oasis, limestone pass, stone terraces, a dry riverbed, and camp. Dodge charging rams, crossing herds, rolling boulders, swinging timber, and dust gusts. Every room gets a different route.

The trail climbs hills, bends around gorges, and narrows before opening out again. Timber swings sweep across a proper two-lane opening, big obstacles cover multiple lanes, and nearby runners can block your sideways move. A small live scoreboard shows who is ahead.

**[Play The Arkkeepers](https://zeidal-ruzouq.github.io/ARKKeepers/)**

## Get racing

Host and share the room code. Two to eight friends join on their own devices. Teams are drawn randomly and kept as even as possible. A race takes around a minute and a half, with a two-minute limit. Fastest average team arrival wins.

Swipe sideways and tap to jump. Keyboard: **← / →**, **Space / ↑**, **Q** for a gadget, **Shift** for sprint.

- **Six coins buy a six-second sprint.** Every ten collected coins also add 2% to your running speed, up to 10%. Spending them keeps that speed benefit.
- **Four coins buy a dust jar.** Picked-up tools stack up to three uses and automatically target a rival.
- **Dates, shields, and wind charms** activate when collected. Pickups are larger, more frequent, and easier to grab from a nearby lane.
- **Dust jars and slings** briefly slow opponents. Shields and a recovery window prevent repeated attacks.

The waffle track loops while you race. Rams scream, timber hits thump, and impacts kick up splinters, sparks, and ripples. The winners get their own ending: a blue-and-gold dawn camp for the Israelites, a torchlit sunset for the Amalekites, or a shared twilight for a draw. Everyone can explore the 3D Ark at the end. Keep the host page open. Rooms use PeerJS and WebRTC; some school networks may block connections.

## Inside the repo

- **[docs/multiplayer/](docs/multiplayer/)** — race rules, random teams, coins, items, connections, controls, 3D models, and landscape placement. A canvas fallback supports browsers without WebGL.
- **[docs/game/](docs/game/)** — music, sound effects, and fallback drawing tools.
- **[docs/ark/](docs/ark/)** — the Ark viewer. [Download the model](docs/assets/ark.glb).
- **[docs/assets/audio/](docs/assets/audio/)** — the supplied waffle soundtrack, goat scream, and wooden-hit effect.
- **[docs/styles/](docs/styles/)** — menus and touch controls.
- **[docs/vendor/](docs/vendor/)** — locally hosted Three.js and PeerJS, with their licenses.
- **[scripts/](scripts/)** and **[tests/](tests/)** — local preview, model builder, and game checks.

Run `node scripts/serve.mjs`, then open [localhost:4173](http://127.0.0.1:4173). Run `node --test` for the checks.

## A look at the game

![The 3D team race](screenshots/gameplay.jpg)
![The Ark at camp](screenshots/ark.jpg)

Inspired by [Numbers 14:40–45](https://mechon-mamre.org/p/pt/pt0414.htm). The race, coins, gadgets, charms, music, and opening Hebrew narration are creative adaptations.

By Zeid Al Ruzouq, Jackson Hanselman, and Thomas Lapp. Built with [Three.js](https://threejs.org/) and [PeerJS](https://peerjs.com/).
