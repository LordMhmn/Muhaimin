# Palmera: multiplayer first-person driving range

A browser golf game. Walk around a tropical range with real players, put a ball down where you like, and swipe to swing. ("Palmera" is a working title.)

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

You are either **walking** or **standing over a ball**. Each has its own controls, and the others switch off.

| Walking | Computer | Phone |
|---|---|---|
| Move | `W` `A` `S` `D`; hold Shift to run | Left thumb stick; push it to the edge to run |
| Look | Click the view, then move the mouse (Esc gives the pointer back), or drag | Drag the view |
| Jump | Space | The arrow button |
| Put a ball down and step up to it | `E`; it goes on the ring in front of you | "Put a ball down" |
| First or third person | `V` | The person button |

| Over the ball | Computer | Phone |
|---|---|---|
| Swing | Hold the left button anywhere, pull back, sweep through the ball | The same with a finger |
| Look at the target and move it | Hold Space; the mouse turns the shot and sizes the swing | Hold "Hold to aim" and drag |
| Fine aim | `←` `→` (with Shift for finer), or the arrows at the top | The arrows at the top |
| Practice swing | `P` | "Practice" |
| Next ball | `N` or click | Tap |
| Step away | `E` | "Step away" |

| Any time | Computer | Phone |
|---|---|---|
| Change club | `↑` `↓`, or click the club card for the whole bag | Tap the club card (over the ball) |
| Yardage book | `Y`; turn pages with `Q` `E` or a click | The notebook button; tap to turn |
| Rangefinder | `R`; move or drag to look, click for the next flag | The crosshair button; drag to look, tap for the next flag |
| Watch another player | The eye beside their name | Same |

Over the ball the view is always straight down, in either view setting, except while you hold the aim control. The guide line and target only appear then. They show a clean swing of the size you chose; a mark on the swing track reminds you of that size.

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

**Yardage book:** distances to every flag from your ball (or from where you stand), front and back of each green, which way it slopes, and what the shot plays like after the drop. The last page pencils in your average for each club from your good full swings, saved on your device.

**Rangefinder:** 6x zoom that locks onto flags and also reads bunkers, water, palms and bare ground.

## For developers

```
npm run dev        # client on :5173 with hot reload + server on :8787
npm test           # physics, swing, walking, gesture and live server tests
npm run build:solo # static single-player preview in dist-solo/, no server
npm run test:e2e   # plays the production build in real browsers (needs Playwright and a build)
```

```
shared/   rules used by both sides: physics, swing, walking, clubs, terrain, protocol
server/   rooms, shot validation, static hosting
src/game/ rendering, camera, avatars, input, audio      src/ui/ React interface
```

Decisions worth knowing:

- **The server decides every shot.** The browser sends swing measurements, never a result. The server validates them and works out the launch and landing. Both sides run the same `shared/physics.ts`, so your own ball leaves with no lag and other players simulate it from one small message.
- **No hidden randomness.** A miss always comes from the swing.
- **The server checks walking too.** `shared/walk.ts` holds the obstacles, water, slopes and speeds. The browser moves you with it at once; the server refuses positions that are too far or inside something, and only accepts a shot from a ball it has seen put down. Players do not block each other.
- **The ball is hit from the ground it lies on.** An uphill lie launches higher and a downhill lie lower.
- **Golfers are built in code** (`src/game/Avatar.ts`) from one table of proportions each. The swing runs through key positions read off reference footage, with the hips leading and the club lagging on the way down.
- **After impact the view turns and zooms** to follow the ball rather than flying after it. In third person it does so from behind the golfer.
- **Terrain is a function** (`shared/range.ts`), read by both renderer and physics. A golf hole needs a new `Ground` (height, surface, obstacles); `BallSim` already accepts one, along with wind and air density.
- **Book and rangefinder share `shared/yardage.ts`**, so they always agree. "Plays" adds or removes a metre per metre of height change, the usual golfer's rule, not a simulated shot.
- **Divots are for looks only.** Irons and wedges take turf, a teed driver and the putter do not. The ground heals in the physics, so every ball gets a clean lie.
- **Tree shadows are baked once** into a mask; only things near the tee use live shadows. Resolution adapts to hold frame rate.
