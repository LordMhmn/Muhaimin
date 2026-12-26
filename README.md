# Palmera: multiplayer first-person driving range

A browser golf game. You stand over the ball, swipe to swing, and practise beside real players on a tropical range. ("Palmera" is a working title.)

## Play it on your computer

You need [Node.js](https://nodejs.org) 20 or newer (choose "LTS"). In a terminal, inside this folder:

```
npm install
npm run build
npm start
```

Open **http://localhost:8787**. That one command runs both the game and the multiplayer server.

- **Try multiplayer alone:** open the address in two browser windows and choose "Play on the public range" in both.
- **Play from a phone on the same Wi-Fi:** open `http://YOUR-COMPUTER-IP:8787`.

## How to play

| | Computer | Phone |
|---|---|---|
| Swing | Hold the left button on the lower part of the view, pull back, sweep through the ball | The same with a finger |
| Aim | Drag the upper part of the view, `←` `→` (hold Shift for fine), or the arrows at the top | Drag the upper part of the view, or the arrows |
| Change club | `↑` `↓`, or click the club card for the whole bag | Tap the club card |
| Next ball | Space or click | Tap |
| Practice swing | `P` steps back from the ball; `P` again steps in | The curved-arrow button |
| Yardage book | `Y`; turn pages with `Q` `E` or a click | The notebook button; tap to turn |
| Rangefinder | `R`; drag to look, click for the next flag | The crosshair button; drag to look, tap for the next flag |
| Watch another player | The eye beside their name | Same |

Right-handers pull back to the right and swing left; left-handers are mirrored. What counts:

- **The ball goes the instant you pass back through it.** You need not let go. Letting go before that, or easing back slowly, resets the swing.
- **Pull-back length** sets power, shown live as a percentage. The "Full" mark is 100%; going well past it costs accuracy. Pulled too far? Ease forward, pause, then swing.
- **A practice swing** shows your percentage, the distance it would go, and the path you took.
- **Speed** sets tempo. Too slow loses distance. Too fast adds no distance and sprays the ball.
- **Line** sets direction. Level goes straight; rising or falling pushes or pulls it. A bent swipe curves the ball.
- **Rhythm:** an unhurried pull-back, about three times as long as the swing through, gives the purest strike.

## Put it online

Everything is one Node process on one port, so any host that supports WebSockets works. HTTPS pages use secure sockets automatically.

- **Render (simplest):** push this repository to GitHub, then on render.com choose *New → Blueprint* and pick it. `render.yaml` does the rest. Free instances sleep when idle, so the first visit can take a minute.
- **Docker:** `docker build -t palmera . && docker run -p 8787:8787 palmera` (Fly.io, Railway, a VPS…).
- **Any server:** `npm ci && npm run build`, then `PORT=80 npm start`. Only `dist/` and `dist-server/` are needed at run time.

Settings: `PORT` (default 8787), `MAX_ROOMS` (default 500). If the page is hosted separately from the server, build with `VITE_SERVER_URL=wss://your-server/ws`.

Rooms live in memory: restarting the server ends them, and players on public ranges rejoin a new one by themselves. Run a single instance until rooms are moved to shared storage.

**Phones are played horizontally.** Hold the phone upright and the range is drawn sideways, so it works even with rotation lock on. Android also goes full screen where the browser allows it.

**Yardage book:** distances to every flag from your own bay, front and back of each green, which way it slopes, and what the shot plays like after the drop. The last page pencils in your average for each club from your good full swings, saved on your device.

**Rangefinder:** 6x zoom that locks onto flags and also reads bunkers, water, palms and bare ground.

## For developers

```
npm run dev        # client on :5173 with hot reload + server on :8787
npm test           # physics, swing, gesture and live server tests
npm run build:solo # static single-player preview in dist-solo/, no server
npm run test:e2e   # plays the production build in real browsers (needs Playwright and a build)
```

```
shared/   rules used by both sides: physics, swing, clubs, terrain, protocol
server/   rooms, shot validation, static hosting
src/game/ rendering, camera, avatars, input, audio      src/ui/ React interface
```

Decisions worth knowing:

- **The server decides every shot.** The browser sends swing measurements, never a result. The server validates them and works out the launch and landing. Both sides run the same `shared/physics.ts`, so your own ball leaves with no lag and other players simulate it from one small message.
- **No hidden randomness.** A miss always comes from the swing.
- **The camera never leaves the golfer's head.** The eye stands about a step behind a textbook address so ball, club and horizon fit one comfortable view. Pressing to swing looks down over the ball; after impact the head comes up and follows the flight, turning and zooming rather than flying after it.
- **Terrain is a function** (`shared/range.ts`), read by both renderer and physics. A golf hole needs a new `Ground` (height, surface, obstacles); `BallSim` already accepts one, along with wind and air density.
- **Book and rangefinder share `shared/yardage.ts`**, so they always agree. "Plays" adds or removes a metre per metre of height change, the usual golfer's rule, not a simulated shot.
- **Divots are for looks only.** Irons and wedges take turf, a teed driver and the putter do not. The ground heals in the physics, so every ball gets a clean lie.
- **Tree shadows are baked once** into a mask; only things near the tee use live shadows. Resolution adapts to hold frame rate.
