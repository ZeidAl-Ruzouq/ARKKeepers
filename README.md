# The Arkkeepers — Race to Camp

Two teams. One trail. A pocket full of coins.

Race as the **Israelites** or **Amalekites** through a 3D desert camp. Jump logs, dodge carts, grab coins, and send a dust jar toward the other team. Everyone keeps running. Nobody gets knocked out.

**[Play The Arkkeepers](https://zeidal-ruzouq.github.io/ARKKeepers/)**

## Get racing

Host a race and share the room code. Two to eight friends play on their own devices. Pick a team and start. The team with the fastest average arrival wins, so every runner matters.

Swipe sideways and tap to jump. On a keyboard, use **← / →** and **Space / ↑**. Press **Q** or the item button to use a gadget.

- **Coins** pop into your pouch. Five pickups without a collision earn a bonus. Eight coins buy a dust jar.
- **Dates** give a speed burst. **Shields** block one hit. **Wind charms** pull in nearby coins.
- **Dust jars and slings** briefly slow a rival. A short recovery window prevents repeated attacks.

An original instrumental loop plays during the race, with plucked strings, flute, bass, and hand percussion. Everyone can rotate the 3D Ark at the end.

Keep the host page open. Rooms use PeerJS and WebRTC; some restricted school networks may block connections.

## Inside the repo

- **[docs/multiplayer/](docs/multiplayer/)** — team rules, collectible items, connections, controls, and the 3D world. A canvas fallback supports browsers without WebGL.
- **[docs/game/](docs/game/)** — the original music, sound effects, and fallback drawing tools.
- **[docs/ark/](docs/ark/)** — the Ark viewer. [Download the model](docs/assets/ark.glb).
- **[docs/styles/](docs/styles/)** — menus and touch controls.
- **[docs/vendor/](docs/vendor/)** — locally hosted Three.js and PeerJS, with their licenses.
- **[scripts/](scripts/)** and **[tests/](tests/)** — local preview, model builder, and game checks.

Run `node scripts/serve.mjs`, then open [localhost:4173](http://127.0.0.1:4173). Run `node --test` for the checks.

## A look at the game

![The 3D team race](screenshots/gameplay.jpg)
![The Ark at camp](screenshots/ark.jpg)

Inspired by [Numbers 14:40–45](https://mechon-mamre.org/p/pt/pt0414.htm). The race, coins, gadgets, charms, music, and opening Hebrew narration are creative adaptations.

By Zeid Al Ruzouq, Jackson Hanselman, and Thomas Lapp. Built with [Three.js](https://threejs.org/) and [PeerJS](https://peerjs.com/).
