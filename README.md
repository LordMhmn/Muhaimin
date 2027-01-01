# Concede: multiplayer first-person golf

A browser golf game. Play the Mountain Nine, the Ocean Nine or all eighteen at Palmera, or hit balls on a tropical range with real players: walk or take a cart, step up to the ball, and swipe to swing.

## Play it on your computer

You need [Node.js](https://nodejs.org) 20 or newer (choose "LTS"). In a terminal, inside this folder:

```
npm install
npm run build
npm run play
```

Open **http://localhost:8787**. That one command runs both the game and the multiplayer server.

- **Try multiplayer alone:** open the address in two browser windows and choose "Play on the public range" in both.
- **Play from a phone on the same Wi-Fi:** open `http://YOUR-COMPUTER-IP:8787`.

## How to play

You are either **walking** or **standing over a ball**. Each has its own controls, and the others switch off.

| Walking | Computer | Phone |
|---|---|---|
| Move | `W` `A` `S` `D`; hold Shift to run | Left thumb stick; push it to the edge to run |
| Look | Move the mouse | Drag the view |
| Jump | Space | The arrow button |
| Put a ball down, or play your ball on the course | `F` | The button in the middle |
| Get in or out of a cart, yours or a friend's | `C` beside it; `W` `S` drive, `A` `D` steer, Shift boosts, Space brakes | "Drive", then the thumb stick; hold the arrows to boost |
| Go straight to your ball or the next tee | `G` | "Go to your ball" |
| First or third person | `V` | Menu, then "Third person view" |
| Launch angle, a degree at a time | `U` higher, `J` lower (tap or hold) | The angle button, then drag the bar |
| Map of the whole course, with everybody on it; pin a place to see it out on the course | `O` | Menu, then "Course map" |
| Metres or yards | `L`, or Settings | Settings |

| Over the ball | Computer | Phone |
|---|---|---|
| Swing | Hold the left button anywhere, pull back, sweep through the ball | The same with a finger |
| Look at the target and move it | Hold Space; the mouse turns the shot and sizes the swing | Hold "Hold to aim" and drag |
| Fine aim | `←` `→` (with Shift for finer), or the arrows at the top | The arrows at the top |
| Shot shape: hook, draw, straight, fade, slice | `X`, then swing along the tilted line | The shape button |
| Practice swing | `P` | "Practice" |
| Next ball; when playing alone, also skips to where the ball stops | `N` or click | Tap |
| Step away | `F` | "Step away" |

| Any time | Computer | Phone |
|---|---|---|
| Change club | Mouse wheel, `Q` longer, `E` shorter, or click the club card for the whole bag | Tap the club card (over the ball) |
| Yardage book | `Y`; click a map to measure a shot, "Aim here" to play it; turn pages with the wheel, `Q` `E` or a click off the maps ; look closer with `+` `-` | The notebook button; tap a map to measure, off it to turn, pinch or `+` `-` to look closer |
| Rangefinder | `R`; click to measure what is in the ring, scroll to zoom | The crosshair button; tap anything to measure it, pinch to zoom |
| Scorecard (on the course) | `T`, or click your score at the top left | Tap your score at the top left, or Menu |
| Take a short putt as given | `K` | "Putt given" |
| Keep or close the ball cam clip | `B` saves, `Z` closes | "Save" or "Close" |
| Music in a cart (in it, or beside your own) | `M` | "Music" |
| With only computer golfers: skip to your turn | `N` on foot | "Skip ahead" |
| Emotes: clap, cheer, sad, crash out (on foot or at the ball) | `H` opens them; `1` `2` `3` `4` any time | The smile button |
| Watch another player | The eye beside their name | Same |

On phones and small windows the scorecard, course map, view, goals, settings and leaving wait behind one *Menu* button. Leaving always asks a second time. The bars beside it show the connection and how long a message takes to the server and back, in milliseconds. A changed shot shape or launch angle is for one shot only.

**The pointer** belongs to the game while you play: a dot in the middle while you look around, an arrow over the ball. Tab frees the arrow while walking. Esc hands the mouse back to the computer; click the view to carry on. Its speed is in the settings.

Over the ball the view is always straight down, in either view setting, except while you hold the aim control. The guide line and target only appear then. They show a clean swing of the size you chose; a mark on the swing track reminds you of that size.

Right-handers pull back to the right and swing left; left-handers are mirrored. What counts:

- **The ball goes the instant you pass back through it.** You need not let go. Letting go before that, or easing back slowly, resets the swing.
- **Pull-back length** sets power, shown live as a percentage. The "Full" mark is 100%; going well past it costs accuracy. Pulled too far? Ease forward, pause, then swing.
- **A practice swing** shows your percentage, the distance it would go, and the path you took.
- **Speed** sets tempo. Too slow loses distance. Too fast adds no distance and sprays the ball.
- **Line** sets direction. Level goes straight; rising or falling pushes or pulls it. A bent swipe curves the ball.
- **Rhythm:** an unhurried pull-back, about three times as long as the swing through, gives the purest strike.

**Distances are carry**, how far the ball flies before it lands, on the club card, in the book and after a shot. When a shot finishes, its total pops up for a moment with the carry underneath. Putts show their roll.

**Graphics** start at a level picked from the name of the device's graphics chip: high on real graphics cards and Apple computers, medium on ordinary laptops and good phones, low on weak ones. If play stays slow, the next visit starts one level lower. You can set the level yourself in the settings. Savings are made per level, so high never loses detail for the sake of the others:

| | Low | Medium | High |
|---|---|---|---|
| Corner shade and sun shafts | No | Lighter | Full |
| Lakes that mirror the scene | No | Every third frame | Every frame |
| Trees keep their leaves out to | about 55 m | 130 m | 340 m |

## Palmera: the Mountain Nine and the Ocean Nine

Palmera is the first club in Concede. The Mountain Nine is its front nine, the Ocean Nine its back nine; play either or both. **The Ocean Nine** (3,119 m, par 36) takes par, length and hazards from the club's own hole pages. It is made a little harder than the front: narrower fairways and more trees. The 15th plays down to the sea, and 16, 17 and 18 run along it with water on the left and forest on the right, which is this game's choice where the real holes differ. The club's page gives hole 10 as a par 5; the scorecard makes it a par 4. An eighteen goes into the records as two nines.

**The hole** is 14 cm across, a little bigger than a real one, to keep it friendly.

**The Mountain Nine** is modelled on the one at Damai Golf & Country Club, Sarawak. Par, length from the blue tees (3,194 m, par 36) and stroke index are the club's. Bends, water and bunkers follow its hole diagrams. No survey of the land is published, so **the heights, the greens' slopes and how the holes sit beside each other are this game's own design**, as are the hole names.

Every player plays their own ball at their own pace, from where it lies. Water and out of bounds cost a stroke. "Pick up" on the scorecard takes double par and moves on. A ball on the green within 0.9 m of the hole can be picked up for one more stroke. On a tee you can put the ball between the markers and up to two club-lengths behind them, as in the rules of golf.

## Cobble Cove: the Clifftop Nine and the Headland Nine

The second club, chosen in the menu, in rooms of its own (`shared/headland.ts`). It is inspired by a famous Californian links by the sea; the club, the nines and the holes have names of their own, and no logo or name of the original is used. Pars, lengths (par 72) and stroke indexes follow the published card. The land is surveyed: heights come from the public elevation survey (USGS 3DEP by way of AWS Terrain Tiles, packed into `headland-land.ts`), and the greens, bunkers, fairways, rocks and coast from OpenStreetMap (© OpenStreetMap contributors, by way of the Overture Maps Foundation, Open Database Licence). **The pins, forward tees, cart path, trees and the finer swells of the greens are this game's own.** Rating 75.1 and slope 145 are listed by GolfAdvisor.

A ball at the foot of a cliff, which nobody could play out of, costs one stroke and is dropped up on top (`upTop`). Its cypresses, pines, oaks, coastal shrubs, sea lions, seals, otters, cormorants, pelicans, gulls, deer and monarchs (`HeadPlants.ts`, `Rocks.ts`, `HeadLife.ts`) are its own. Its clubhouse is a low lodge of cedar shingle and beach cobbles, with a deck, a terrace and a fire to sit round. In the code its holes are numbered 18 to 35 and lie far to the east of Palmera in the same world.

## Magnolia National: the Pinewood Nine and the Creekside Nine

The third club (`shared/magnolia.ts`), inspired by the most famous inland course in Georgia, again with names of its own for the club and every hole and no logo or name of the original. Par 72 and 7,565 yards follow the 2026 card. Heights, greens, bunkers, fairways, ponds, the creek and the edges of the woods come from the same surveys as Cobble Cove's (`magnolia-land.ts`, `magnolia-shapes.ts`, `magnolia-wild.ts`). **Designed here: the pins, forward tees, stroke indexes, cart path, where each tree and azalea stands, and the scoreboards.** The rating of 78.1 and slope of 137 are an unofficial published estimate; the club has none.

Its pines, dogwoods, magnolias, oaks, azaleas, camellias and grasses (`PinePlants.ts`), stone bridges (`StoneBridge.ts`), scoreboards showing the scores of whoever is playing (`ScoreBoard.ts`), and its bluebirds, cardinals, squirrels, turkeys, geese, herons, wood ducks, turtles, swallowtails and fireflies (`PineLife.ts`) are its own. Holes are 36 to 53 in the code, far to the west of Palmera. Its clubhouse is red brick under slate, with a white-columned porch of rocking chairs and a brick terrace.

**Cart paths** on both surveyed courses were routed over the gentlest ground (`*-lanes.ts`). On every course the path is level from side to side and hills are eased until none climbs more than about one in seven (`CLIMB` in `shared/layout.ts`, checked in `tests/magnolia.test.ts`).

**Games**, chosen before teeing off with friends or alone:

| | How it works |
|---|---|
| Stroke play | Everyone for themselves, fewest strokes wins |
| Match play | Two sides. The lower score wins the hole; most holes wins |
| Scramble | One team. Everyone hits, then everyone plays from the best ball |

*Ready golf* lets anyone hit when ready. *In turn* starts with whoever won the last hole, then whoever is farthest from the flag. Someone who has not hit after 75 seconds loses the turn, so nobody can hold up the group. Matches and scrambles count scratch, without handicap strokes. Computer golfers follow it too: the next one tees off as soon as the last is out of the way, without waiting for the ball to land.

**Computer golfers** fill places in the group. Each has a random name, look and handicap from 0 to 36, and plays through the same swing and physics as people: over nine holes about 2 over par at handicap 5, 10 over at 18 and 17 over at 27.

**Lies:** rough, rainforest and sand take a share of the carry that depends on the club: a driver-length swing from the rough loses about a third, a sand wedge about a twentieth (`LIE_LOSS` in `shared/swing.ts`). The club card already shows the reduced number.

**Scorecard:** gross and nett, from the handicap the game works out once an account has finished six nines (or three eighteens). The rating (36.1) and slope (126) are halved or carried over from the published 18-hole blue-tee figures, because there is no official nine-hole rating.

**Each course has its own sky, light and sounds.** `AIR` in `src/game/world/Light.ts` holds sun, sky, haze and clouds for each course and tee time, `GRADES` its colour grade (the floodlights are the same everywhere); `src/game/sound/Ambience.ts` its birds, water and wind; `Motor.ts` the cart. **Hole signs** (`HoleSigns.ts`) come in one design per course. **The edges** (`Borders.ts`) are closed with woods, banks, dunes and rocks of that course; people and carts cannot go past them (`inBounds`).

**After a round** the scorecard shows fairways hit, greens in regulation, putts, one-putts and the longest drive. They are counted from shots already sent, so they cost nothing while playing.

**Fishing boats** like those of the Malaysian coast lie at anchor off holes 15 to 18 (`src/game/world/Boats.ts`). They are scenery.

**Bushes** slow and turn a ball by how thick they are, the same for every player. **Wind** is one wind for the whole course, changing slowly; it is stronger along the sea, most of all on 16 to 18 (`exposed`), and the range is calm. **Weather** (`shared/sky.ts`) is chosen with the tee time: sunny, cloudy, misty, windy, rain, or rain and wind. Rain costs a driver about 3% of its carry and more of its run, and slows putts by about a sixth. The server, every screen and every replay use the same numbers.

**Around the course** thirteen staff in uniform (khaki and neck cloths for the greenkeepers, aprons for the gardeners, white and green for the clubhouse) rake, mow, trim and water, stop work and face you while anyone is within 10 m, walk off when a ball comes to rest close by and return once it has been played, wave the first time, and clap whoever hit a good shot. Hornbills, egrets, swiftlets and butterflies move about, over birdsong, cicadas and frogs. They are scenery on each player's own screen, not shared.

**Carts** go through sand, streams, lakes, greens and bushes. Only trees, walls, signs, other carts and the edge of the course stop them. They fade from sight near a ball being addressed or on the line ahead of it, and when the eye is right against one.

**The cart itself** (`CartModel.ts`) is made in code from pressed panels with real folds (`panels.ts`): bonnet with shut lines and swept headlamps, bumper, flares and sills in one black line, a roof with a turned-down edge, piped seats, pedals, cup wells and a charge display. Its size, seats, wheel, bag well and glass must stay where they are: hands, feet, bags, cart parts, collisions and the TV all rely on them. It is no heavier than the one before (77,000 triangles with a full bag, 25,000 far away).

**The cart radio** (`radio.ts`) is built into the dash, and the dearer one adds a bar of speakers under the roof. A standard cart has none, and the server plays nothing on a cart without one. It plays three stations made by the game, or a YouTube video or playlist you paste in. It sounds from the cart's direction and fades out by 45 m; everyone near hears it. YouTube only allows playback in its own visible player, so a small video window shows while you are in earshot (drag it by its top bar, double click to put it back), and some videos cannot be played outside YouTube. It can be shrunk to the smallest size YouTube allows (200 by 200) and the music plays on. Its volume follows the distance, but not left and right. Spotify is not offered: its embedded player has no volume control, and full playback needs a paid account for every listener.

### Playing, watching, coins

- **A game on the course holds four golfers and eight people watching.** With a room code choose *Just watch*, or *Watch* in the clubhouse's Live list. Anyone who joins a full game watches, and can take a place when one is free.
- **Watch a game of computer golfers only.** *Who with: Watch* lines up four (one to four; every game type). They keep together hole by hole. `T` shows everyone's card, `G` goes to them, and after the round they can be sent out again. With fewer than four, *Play too* starts you on the hole they are playing.
- **Stop playing part way** (*Leave the game*, then *Stop and watch*) and take a place again later. Whoever starts in the middle begins on the hole the others are playing.
- **Saved computer golfers.** The star beside a computer golfer, in the game or in the menu, keeps them: same name, clothes and handicap. *Saved golfers* in the menu, or *Computer golfers* in the clubhouse, brings back those saved (24 at most) and the last twelve met. Saved ones stay with the account, or on the device for guests. They are kept as the number they grow from, so `botPerson` must not change who a number stands for (a test pins this).
- **Computer golfers get everywhere under their own steam.** They drive round carts and people (backing off if boxed in), leave the cart beside the path at tees and greens, and get out and walk if there is no way through. They are only moved instantly when somebody presses "Skip ahead", starts the round again, or once every player has finished and nobody is within 170 m. After a shot they step back and watch the ball down before setting off.
- **Reading things shows.** The rangefinder, yardage book and scorecard are sent as `look`, and everyone sees the golfer take them out.
- **An adjusted launch angle is for one shot**; the next starts from the club's own.
- **Coins are for members only**, because the server pays them out. Nine / eighteen holes: finishing 100 / 250, beating every computer golfer 100 / 150, finishing under par 100 / 200, your own best round under par 200 / 350. They add up, and the first round finished each day pays 150 on top. With no computer golfers in the group, beating the other members who finish pays the same as beating those. Picking up more than three holes on a nine means it was not finished. A scramble pays for finishing only.
- **Three goals a day** (easy 50, medium 100, hard 200), the same for everyone, new at midnight UTC. All of it is in `shared/rewards.ts`.

### Tournaments

- **Against the computer: one on every course, two plays each a day** (new at midnight UTC), nine holes against 48 computer golfers, other ones the second time. The harder the course, the better the field, the higher the fee and the bigger the prizes (`OPENS`): *Old Harbour Cup*, Auldhaven (60 coins, 3,000 in prizes), *Palm Coast Open*, Palmera (90, 3,900), *Tall Pines Classic*, Longleaf Sands (120, 4,900), *Clifftop Trophy*, Cobble Cove (150, 6,000), *Blossom Invitational*, Magnolia National (200, 7,200), *Great Heron Championship*, Heron Lagoon (250, 8,500) and *Iron Crown*, Steelmoor (300, 10,000, of which 2,100 to the winner). The order comes from each course's rating together with what computer golfers score on it, and the field's scores follow that too. The better half makes the cut, everyone level with the last of them included, and all of them are paid on holing the last putt.
- **Among members: the Daily Cup, nine holes, one try, and the Weekly Cup, eighteen, up to three tries with the best counting** (Monday to Sunday, UTC). Each is on one course for everybody and goes round all seven. Daily: 100 coins, 500 guaranteed, three winners. Weekly: 300 a try, 2,000 guaranteed, five winners. Every fee is added to the pool. It takes two players; with fewer, or if nobody finishes, the fee goes back. Prizes are paid one or two hours after closing.
- **Hosted by the owner** (*Owner*, *Host a tournament*): any course and nine or eighteen, open from half an hour to a month, with chosen prize money, fee, tries, winners and weather. It is kept on the owner's account. Everybody is told when it is set up, when it opens and who won: at once on a course, within ten seconds in the menu for members. It cannot be changed, only called off, which gives every fee back. Prizes are paid two hours after closing, and it takes two players.
- **Leaving in the middle loses the try and the fee**, after a warning. A lost line, a closed page or a server update leaves 15 minutes to come back (`BACK_IN`) to the same lie. Picking up more than three holes on a nine means not being placed. Everyone plays alone; a party friend may watch by room code. Ordinary round pay and goals come on top.
- **Weather** in tournaments is fixed by the date and mostly testing (`skyOf`). **Spectators** (`src/game/world/Gallery.ts`), 5 to 12 by graphics level, walk along, stand still over a shot and clap good ones. They are scenery on the player's own screen and can be switched off on the tournament page.
- Rules, calendar and prizes are in `shared/tour.ts`; entering, scoring and paying in `server/tour.ts`; the page and the leaderboard in `src/ui/Tours.tsx`.

### Shop, bag, cart and profiles

- **The look** (`src/look.css`) has two materials: windows and menus are warm paper with green ink, everything over the course is a green enamel plate with a brass edge. Each hands its colours down as variables (`--cream`, `--lit`, `--go` and so on), so a new window needs no colours of its own. Nothing over the course blurs what is behind it, which is lighter on phones.
- **Faces** (`Head.tsx`) are pictures of the golfer as dressed, taken once by `Studio.ts` and kept. **Choosing a course** (`Choose.tsx`) comes first: pictures of its holes over the whole window, its length, par and record; the rest is settled in its clubhouse. The pictures (`src/assets/sights`, listed in `sights.ts`) were taken in the game; when a course changes much, take them again. The emblems (`Crest.tsx`) were drawn for this game.
- **Party**: the card on *Play* opens the party window. *Set up our game* makes a private game the others can join from there.
- **Saved bags** (`SavedBags.tsx`): up to ten whole bags under a name (clubs, which fourteen, bag, covers, balls, tees), changed with one press. They stay with the account, or on the device for guests of the preview.
- **Course records** (`shared/records.ts`, `Records.tsx`): each member's best full round on every nine and eighteen, with the day it was played. Scrambles and nines with the owner's special clubs do not count.
- **Copy a bag** (`shared/copybag.ts`, `TheirBag.tsx`) from anybody's profile: each thing is marked as owned, with its price, or unavailable in the shop. What cannot be had stays as it was. During a round it takes effect from the next one.

- **The menu** is a bar (Play, Tournaments, Golfer, Bag, Cart, Shop) and rooms that share one layout (`src/ui/Room.tsx`). *Golfer*, *Bag* and *Cart* show only what is owned; the Shop lets anyone try everything on. Buying is for members, checked and paid for by the server. On phones, tablets and small windows (`src/ui/snug.ts`) the bar becomes a strip of icons, the lobby asks one thing at a time (course, conditions, players), and the goals of the day fold into one button.
- **Everything is listed in `shared/shop.ts`** (prices are `PRICE` and `CLUB_PRICE`, set so a casual day of one or two nines buys an outfit or a club, a full set costs 2,260 to 3,900 by brand, which is one long day for a good player and about two for a casual one, and the cart comes last) and `shared/gear.ts` (144 clubs: twelve made-up brands, six kinds, two models each). Each colour is an item of its own. New accounts start in a white T-shirt, black trousers and white derbies; accounts from before the shop keep what they wore.
- **Club stats** run from 3 to 10; the club's own free set is worse than anything on sale. Every model gives something up for what it gains, and no carry changes by more than 8%. Computer golfers carry brands for show only.
- **Finding things**: a shelf is split by design (Polos, Sweaters, Rope hats…) by `sectionsOf` in `src/ui/Goods.tsx`, and its brand list holds only the makers on that shelf. Clothes have a free second colour (`shirtTrim`, `capTrim`, `trouserTrim`, `gloveTrim`, `shoeTrim`; missing means as made). Grip and shaft colours (`grip`, `shaft` in `shared/stuff.ts`) go on every club.
- **Lists only grow at the end**: computer golfers are drawn from the first entries of the colour lists, so adding colours must not change who an old number stands for (`FIRST_*` in `shared/wardrobe.ts`, `botGear`).
- **Headcovers** are in `src/game/covers.ts` (shapes from `soft.ts`, artwork from `coverArt.ts`); a putter cover is a sleeve or a mallet cap cut to the putter in the bag, and iron covers are a set of sleeves, one for each iron and wedge with its number sewn on. **Hands and gloves** are in `hands.ts`. **Golf bags** are in `bags.ts`: one skin with its pockets, dressed in a drawing of the whole bag in colour and relief; `BagModel.ts` puts the clubs in.
- **Models are made in code**: heads in `src/game/ClubModel.ts` (one design table per brand), artwork in `src/game/brand.ts`, bags in `BagModel.ts`, cart parts in `CartModel.ts`. Shop pictures are taken of the same models by `Studio.ts`.
- **Riding along** brings your bag: it stands beside the driver's on the back of their cart, and is off your own cart until you get out (`carry` in `CartModel.ts`).
- **Profiles** (`shared/golfer.ts`) open from any golfer's name: handicap, best nine and eighteen, longest shot, averages, how the holes went, last rounds and bag. Members' come from the server and never include email, coins or, except between friends, the username. A computer golfer's record is made from their number, so it never changes.
- **The trick clubs** (`shared/trick.ts`) are the owner's: The Magnet and a driver, wood, hybrid, iron and wedge like it. Never sold, shown or copied, and only accepted from the owner's account. With *Into the hole* on (`0` or the switch on the club card) they hole out from anywhere; with it off the driver and woods find the fairway, or run up beside the flag when the green is in reach, and the rest stop within conceding distance. On a green The Magnet reads the slopes and rolls a real putt. The owner's own set can be tuned up to 100 in every stat. A nine played with any of these counts for nothing: no records, handicap, coins, goals or tournaments.
- **The owner's drone and teleport**: the drone films from anywhere, with the quality of the golf cam, and stays in the air recording while the owner walks and plays. The course map moves the owner to any place clicked (always onto safe ground), to a player, or brings a player to them.
- **Sign-up keys** (`fits` and `makeKeys` in `server/accounts.ts`): once `OWNER_ID` is set, a new account takes a key the owner made on the Sign-up keys page; each key makes one account. Guests can only join the driving range, which the server checks. Accounts that existed before need nothing. Without an owner (local play, tests) the club is open.
- **The owner's office** appears for one account, whose id is in `OWNER_ID` on the server: give or take coins and items, tell everybody something, and read what was given. The server checks every request; the name on the account plays no part.

- **The Balance page** in the same office changes club stats, prices, what golf pays and the tournaments, for everybody and for good (`shared/balance.ts` lists every number with its limits). It is kept with the owner's account, together with a history. Rounds being played and tournaments already open finish on the old numbers.

## Put it online

Everything is one Node process on one port, so any host that supports WebSockets works. HTTPS pages use secure sockets automatically.

- **Render (simplest):** push this repository to GitHub, then on render.com choose *New → Blueprint* and pick it. `render.yaml` does the rest. Free instances sleep when idle, so the first visit can take a minute.
- **Docker:** `docker build -t concede . && docker run -p 8787:8787 concede` (Fly.io, Railway, a VPS…).
- **Any server:** `npm ci && npm run build`, then `PORT=80 npm start`. Only `dist/` and `dist-server/` are needed at run time.

Settings: `PORT` (default 8787), `MAX_ROOMS` (default 500). If the page is hosted separately from the server, build with `VITE_SERVER_URL=wss://your-server/ws`.

Rooms live in memory, on a single instance. **An update does not end the games being played** (so long as the server hears the signal: `npm start` uses `exec` for that; on Windows use `npm run play`): on `SIGTERM` the server puts every room away (the `games` table, or `data/games` without a database), then closes the lines; the pages ring again within a second or so and the new server takes each game off the shelf the first time somebody asks for it (`Room.pack`, `Room.unpack`, `recover` in `server/index.ts`). Pages that were open keep running the old version of the game until they are back in the menu, so:
- keep `PROTOCOL` as it is for changes that only add things, and make the server put up with what older pages send;
- give `SAVED` in `server/room.ts` a new number when what is put away changes shape: games in the old shape are then let go.

**Phones are played horizontally.** Hold the phone upright and the range is drawn sideways, so it works even with rotation lock on. Android also goes full screen where the browser allows it.

**Yardage book:** distances to every flag from your ball (or from where you stand), front and back of each green, which way it slopes, and what the shot plays like after the drop. The last page pencils in your average for each club from your good full swings, saved on your device. Its maps are worked out a little at a time (`charts.ts`): the nine about to be played while the course loads, the other nine of an eighteen in spare moments between shots, so opening or turning it never stops the game.

**Rangefinder:** starts at 6x and zooms in and out. It measures what you click, a flag or anything else, and leaves a marker there until the next one.

### Accounts

The first window asks whether to sign in or play as a guest. **Guests** choose a name and male or female. **Members** can dress their golfer: face, 11 hairstyles, 7 hats, glasses, 6 tops, 5 bottoms, 10 pairs of golf shoes, their colours, and the cart's.

**Shoes** (`src/game/shoes.ts`) come as Traditional (derby, saddle, wingtip), Sporty (tour, runner, dial lace) and Casual (kiltie, brogue sneaker, court, loafer), each in two colours. All are cut on one last, and every cap, stripe and lace is laid on that same surface; `tests/wardrobe.test.ts` checks that each stays slim, holds the sock and fits inside every trouser hem.

**Walking, running and jumping** (`poseWalk` in `src/game/Avatar.ts`) are worked out from the feet up: a planted foot stays where it landed while the body goes over it, the hips dip just after each landing and rise as the legs pass, and running has a moment with both feet off the ground. He rolls his shoulders; she leads with the hips. A jump draws the knees up, reaches for the ground and gives on landing. `tests/gait.test.ts` checks that feet do not slide or sink.

**The swing** (`poseSwing`) sets each golfer the right distance from the ball for the club so both arms hang straight, keeps the lead arm straight to the top and both long just after impact. `tests/arms.test.ts` checks every club for both golfers.

**Putting**: holding Space (or Hold to aim) shows the line and a mark where that stroke would stop on a level green, with the distance; the stroke itself shows the distance live. Neither allows for the slope: that is left to the player.

**Tee time** is dawn, day, dusk or night, chosen in the menu. It belongs to the room: friends who join get the room's light, public games match people with the same tee time, and it does not change during a round. Floodlights stand at the tees, greens and along the fairways (`FLOODS` in `shared/course.ts`, `RANGE_FLOODS` in `shared/venue.ts`), are solid to walkers and carts, and light the ground through one baked map per venue (`src/game/world/Floods.ts`), so the number of lamps does not slow the picture.

**The clubhouse** (`shared/clubhouse.ts` for the shape you walk on, `src/game/world/Clubhouse.ts` for the look) is a single storey under one broad clay-tile roof, with a veranda and a patio that face the first tee. Its chairs, sofas and benches can be sat on (C, or the button), one golfer to a seat; the server keeps who sits where. The doors are closed for now. Balls fly through buildings and masts.

**Loading a course** (`Game.construct`, `stockUp`): behind the loading screen the land of all nine holes, the yardage book and the first view are made and sent to the graphics card, so that almost nothing is left to make during play. On eighteen holes the second nine follows a hole ahead, in quiet moments.

**Rules for every course** (`shared/layout.ts`, checked in `tests/flow.test.ts`): no tree, tall bush or scoreboard stands between a tee and its drive or on the line of a hole; carts wait beside or behind the tee; every tee and green is lit after dark to the standard of the first course, and no lamp is inside a tree. The woods of the two newer courses grow in stands of an age, from seedlings to giants of thirty metres, each main kind of tree in more than one shape. They cost a phone no more triangles than the plainer trees they replaced: `broadleaf` spends them on leaves instead of on the hidden middle of a crown. Every green has a ring of fringe 1.3 m wide (`FRINGE`), cut between green and fairway in length and colour; it plays like fairway and is named on the shot card.

The clubhouses of the other two courses follow the same rules. `shared/houses.ts` holds one table for each (rooms, floors, steps, rails, furniture) and makes the walls, the levels, the seats and the levelled lawn from it; `CoveHouse.ts` and `PineHouse.ts` draw them with `HouseKit.ts`, sharing no furniture or materials with each other or with Palmera's. Trees and bushes in the way of a house are taken out after the course is planted, so the rest of the course does not move. Seats are numbered across all three (`SEATS`), Palmera's first: add new ones at the end.

**Behind the menus** (`src/game/world/Showroom.ts`, `ClubRooms.ts`) are four small rooms of the club, not the course: the reception with the first hole outside, the pro shop (Shop), the fitting room (Golfer and Bag) and the porch (carts). A course is only built when somebody goes out to play. **Each club has its own**: the course chosen decides which. `RoomKit.ts` holds the building blocks, `CoveRooms.ts` and `PineRooms.ts` the look of the second and third club, `Outlook.ts` what is seen outside. The names and pars on the boards are read from `SITES` and `ROUTES`. A phone keeps one club in memory, a computer keeps those already seen.

**The cart TV** (`CartTv` in `radio.ts`) plays whatever the radio would: the same *Infotainment* window chooses for both. From the seat, in first person, the video window is laid exactly over the glass (`onto.ts`); otherwise it is small while you are seated, and it returns to its own size and place when you get out. YouTube forbids drawing its video inside the 3D picture, which is why it is laid on top.

**Tournament spectators** (`src/game/world/Gallery.ts`) come in groups of friends and line the ropes: behind and beside a tee, along the edge of the fairway, round the sides and back of a green, some waiting there for the players to arrive. They never set foot on a tee, a green, a bunker or in water, walk round them, and stand still and quiet while the player is over the ball.

**Balls** have two colours, the ball's and the print's. The ball's (`shell`) is free.

Players can sign up with a username and password; the display name is separate. Accounts keep rounds, handicap, friends and parties. They are stored in the Postgres database named by `DATABASE_URL`, or without one in a file (`DATA_FILE`). **On a host with no lasting disk, such as Render's free plan, that file is wiped at every update or restart**, so connect a database before players rely on their accounts.

Two settings on the server make accounts last and passwords recoverable. Treat both as secrets.

| Setting | What it is |
|---|---|
| `DATABASE_URL` | The address of a Postgres database. Neon's free plan does not expire. Render's free database does, after 30 days |
| `MAIL_URL` | The link of the small script in `docs/gmail-script.js`, which sends the game's emails from a Gmail account. Steps are at the top of that file. Use a Gmail made for the game, because players see the address |

A player links an email with a code sent to it, and only a confirmed email can reset a password. Codes last 30 minutes, work once, and stop after six wrong tries. Without `MAIL_URL` the email options stay hidden.

## For developers

```
npm run dev        # client on :5173 with hot reload + server on :8787
npm test           # physics, swing, walking, gesture and live server tests
npm run build:solo # static single-player preview in dist-solo/, no server
npm run test:e2e   # plays the production build in real browsers (needs Playwright and a build)
SLOW=1 npm run test:e2e   # the same checks with a coarser picture and more patience, for a slow computer without a graphics card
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
- **Golfers are built in code** (`src/game/Avatar.ts`) from one table of proportions each. Clothes (`tailor.ts`) are single skinned pieces that all bend by the same rule, so a layer outside another at rest stays outside it; seams, stitching, pockets, folds, knits and weaves are drawn as a relief on the paper pattern of each cut (`fabric.ts`), once for everybody who wears it; hair and hats are in `head.ts`. The swing runs through key positions read off reference footage, with the hips leading and the club lagging on the way down.
- **After impact the view turns and zooms** to follow the ball rather than flying after it. In third person it does so from behind the golfer.
- **The driving range** (`shared/range.ts`) has ten numbered bays on a level lawn. Behind them stands an open pavilion (`src/game/world/Pavilion.ts`); a path leads right to a putting green with six holes and left to a chipping green with two flags and sand (`PUTTING`, `CHIPPING`, `PRACTICE`). Putting a ball down by either green takes out the right club and aims at the flag being looked at. All its holes are real, and holing out there earns nothing.
- **A place to play is a `Venue`** (`shared/venue.ts`): height, surface, obstacles, flags, start spots. `shared/range.ts` and `shared/course.ts` are the two; physics, walking, carts, the book and the rangefinder work on either. The browser keeps one loaded at a time, and a room is at one venue.
- **The server keeps the score** (`shared/round.ts`) and only accepts a shot from where the ball lies. Carts are driven in the browser and checked for speed and ground by the server.
- **Shot shapes come from the swing.** Choosing one tilts the guide line and shows the curve; the ball only curves if the swing follows it.
- **Book and rangefinder share `shared/yardage.ts`**, so they always agree. "Plays" comes from real flights of every club: it is the carry, as printed on the club card, that finishes by the flag after the climb or drop and the run (or lands on the spot, for anything that is not a flag). Wind and lie are left to the player. For a flag the clubs that could be right are played over the real ground with the player's own bag (`playsTo`), since a ball that lands short in the grass does not run. Wind is left out, and the reading says so.
- **Divots are for looks only.** Irons and wedges take turf, a teed driver and the putter do not. The ground heals in the physics, so every ball gets a clean lie.
- **A game alone runs in the browser.** `server/room.ts` has no Node in it, so "Just me" as a guest uses the same room code as the server.
- **Every sound is made in code** (`src/game/sound/synth.ts`); there are no recordings. Every club, the bunker shot and the hole drop are shaped to measurements of the reference clips; birds, wind, water and the staff at work have their own volume in Settings, quiet by default. The sky is painted in code too.
- **Computer golfers move like people** (`server/flight.ts`): they step away after hitting, wait behind, walk or drive (`shared/route.ts` finds the way) and go home by cart after the round. Carts never overlap (`shared/cart.ts`).
- **The game always works in metres.** `src/units.ts` is the only place that turns them into yards and feet.
- **Clips are filmed again, not recorded.** The game replays the shot at 1920 x 1080 when you save it, so quality does not depend on how smoothly it ran. Replays slow down through the swing and as the ball passes the camera (`pace` in `BallCam.ts`).
- **Tree shadows are baked once** into a mask; only things near the tee use live shadows.
- **Phones have their own three graphics levels** (`POCKET` in `quality.ts`), set apart by sharpness, planting, shade and sunbeams. Changing the level rebuilds the scenery at once, in the middle of a round too (`regrade` in `Game.ts`).
- **What keeps a phone smooth:** everything is sent to the graphics card behind the loading screen (`warm`); people, carts and bags get lighter shapes with the same points when they are small on the screen (`lighter.ts`); the ball cam draws at most every third frame, and once a second while the golfer stands still; live shadows are redrawn every other frame; and sharpness drops in two steps at most, never during a swing, and comes back where it did not help (`AdaptiveResolution`).
- **The cheer emote is one voice** shouting "Yahoo!", "Hooray!" or "Woo!" (`src/assets/cheer.mp3`: four takes for men, four for women, 1.5 s each). The words were spoken by the open Kokoro voice model (Apache 2.0) and reshaped into shouts: higher, rising and falling, brighter. Spectators keep the sound made by the game.
