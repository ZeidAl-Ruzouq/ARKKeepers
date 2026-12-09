# The Arkkeepers — Race to Camp

One trail. Eight friends. Get back to camp first.

An arcade runner through the hills of Hormah: dodge carts, jump logs and broken pottery, and race your friends to Moses and the Ark. You keep running automatically. A stumble slows you down, then you're back in it.

**[Play The Arkkeepers](https://zeidal-ruzouq.github.io/ARKKeepers/)**

## Get racing

Host a race and send your friends the room code. Two to eight players join on their own devices. A race takes about three minutes.

Swipe sideways to change lanes and tap to jump. On a keyboard, use **← / →** and **Space / ↑**. Everyone gets the same five-lane trail, with camp followers, palms, and a stone camp entrance. First back to camp wins. Everyone can explore the 3D Ark at the end.

Keep the host page open. PeerJS connects the browsers over WebRTC. Room codes need internet, and some school networks may block connections.

## Inside the repo

- **[docs/multiplayer/](docs/multiplayer/)** — race rules, shared course, room connections, controls, and the scrolling trail.
- **[docs/game/](docs/game/)** — pixel drawing tools and generated music and sound.
- **[docs/ark/](docs/ark/)** — the interactive Ark viewer. [Download the model](docs/assets/ark.glb).
- **[docs/styles/](docs/styles/)** — the menus and touch controls.
- **[scripts/](scripts/)** and **[tests/](tests/)** — local preview, model builder, and game checks.

Run `node scripts/serve.mjs`, then open [localhost:4173](http://127.0.0.1:4173). Run `node --test` for the checks.

## A look at the game

![Racing friends along the trail](screenshots/gameplay.jpg)
![The 3D Ark at camp](screenshots/ark.jpg)

Inspired by [Numbers 14:40–45](https://mechon-mamre.org/p/pt/pt0414.htm): the advance failed, and Moses and the Ark stayed in camp. The race, obstacles, and opening Hebrew narration are adaptations.

By Zeid Al Ruzouq, Jackson Hanselman, and Thomas Lapp. Connections use [PeerJS](https://peerjs.com/), with its [MIT license](docs/vendor/peerjs-LICENSE.txt).
