# Everything that exists already

Use what is here before building anything. `node scripts/town/town.mjs names` prints the same lists straight from the engine, so it is always right; this page adds what the names do.

## Moves

Every move works for every person, at any speed, in any place. Options go into `o`.

| Group | Moves |
| --- | --- |
| Walking and running | `walk run tiptoe creep strut march sad-walk panic` (options `speed`, `stride`) |
| Dancing and partying | `dance` (`style`: `bop pump jump robot sweep twirl conga`, `beat`: beats a second), `cheer` |
| Falling and tripping | `sky-fall` (`hit`: when it lands, `height`, `land: "sit"`), `falling`, `trip`, `slip`, `faint`, `lie-flat`, `lie-back`, `get-up` (`from: "back"`), `dive` (`hit`, `far`), `launch` (`hit`), `sky-snack` (breakfast on the way down) |
| Laughing and crying | `laugh rofl cry wail` |
| Screaming and panicking | `scream panic gasp cower hands-on-head flinch` |
| Driving | `drive` (`steer`), together with `rides`; `row` with a paddle in a canoe |
| Sitting and standing | `stand sit stand-up` (`seat`: height; `from: "seat"` starts sitting), `stiff slump folded hands-on-hips hands-behind stick think look-up` |
| Pointing and arguing | `point` (`side`, `high`), `argue shrug wave` (`side`, `lazy`), `stop salute facepalm clap` (`slow`), `whisper` (`side`, `open`: the hand beside the mouth instead of in front of it), `nod shake-head offer` |
| Secrets | `lean-in` (over a counter, a hand in front of the mouth, `side`) and `listen` (`side`) belong together; `lean-out` (of a window, and points), `announce` (into a microphone), `beg` (on both knees, hands folded), `hug`, `hungry` |
| Eating and drinking | `eat drink` (`seated`, `seat`), `sky-snack` |
| Getting arrested | `hands-up cuffing cuffed led-away leading write` |
| Throwing money | `rain-money` (`rate`), `toss-money`; the notes are the effect `bills` |
| Hanging in the air | `dangle`: arms and legs hang down and swing a little, for somebody who is the moon. `hit` and `height` pull them up there from the ground |
| Slow motion | `slow-no` |
| Changing into something else | `transform` (`pop`: when): shake, crouch, pop. Swap the person at that moment with `gone` and `appear`. |
| Crowds | any move in a `crowds` list, a little different for everybody |
| Showing something | `present`: one hand holds a thing up next to the face, so both can be seen |
| Small disasters | `sneeze` (`hit`: when the "choo" comes), `yawn`, `shiver` (`much`) |
| Also | `jump` (`height`), `flex phone hold-up hold-low` (photos or cards in front of the belly, so the face stays free) `carry climb press` (`at`: when the finger gets there), `six-seven pant` (`beats`), `hold-breath` |

The nine regulars have their own way of standing (`MANNER`): `stand` is enough. `plain: true` switches it off.

## Faces

`calm deadpan happy smile laugh grin sweet proud smug sleepy asleep bored shocked scared scream panic worried sad cry angry furious yell stern suspicious confused dizzy puffed huss hopeful wise yawn sneeze`

`asleep` has closed eyes, and letters Z rise from the head as long as it lasts, whatever the move is. `sleepy` is only tired.

A moustache covers the mouth, so its ends say the same thing: they go up with a smile and hang down when somebody is sad. With `cry`, tears run down both cheeks to the chin, so the face has to be seen from the front.

## People

`kevin mike dad mom grandma mayor greg chad dave`; people with a job that the director knows by name: the cashier, the banker, the bus driver, the chef, the doctor and more (see `KNOWN` in `src/town-director.js`); neighbours `n1`, `n2`, ...; brothers `son-1` to `son-41`; guests described in the plan. What a look can have:

- hair `none bob long plaits ponytail bun curly curls short messy mohawk slick balding`; beard `moustache brush long`
- hat `propeller tiny police driver beanie party cap band crown hard nightcap`
- top `tee shirt shirt-short stripes hoodie sweater cardigan blazer polo coat vest uniform dungarees`, with `print: { text }` on it; legs `trousers shorts skirt`
- extras `plaster glasses round-glasses pearls earrings whistle pencil scarf bow backpack headphones belt shades chain watch sash cash patches tag receipts pouches`

## Animals

`goose rabbit dog cat pigeon cow snail stairs toilet`. All of them: `stand walk run sit sleep drive startled look-up sky-fall dance jump faint`, and most of the faces above through `feel` (eyelids, brows, mouth and ears). Goose also `honk steal fly peck hold`, pigeon `fly peck honk`, rabbit `huss chew-slowly`, dog, cat, cow and snail `bark` (their own sound). `hat` makes a mayor of a goose.

`stairs` (four red sneakers, a carpet for a tongue) and `toilet` (yellow boots, a pink plush lid for a mouth) are things that came to life. They are as big as people, move their mouth with `talk`, and carry somebody with `rides: "stairs"` on that person. The automatic director only uses them when the story lets them do or say something: "I went up the stairs" stays an ordinary line.

## Cars

`hatch sport open tractor police bus`. An `open` car and the `tractor` show who drives. `rides` puts people and animals in them. An animal stands as high that its eyes are above the wheel, a small one on a pile of books (`lying-book`, which comes by itself).

## Things

Held or on the ground: `ticket cereal spoon clipboard tickets pen cardboard placard stopsign phone cash bill moneybag cane cup soup sandwich pizza umbrella balloon bag newspaper megaphone pineapple cabbage ball briefcase cuffs`. Bigger: `cloud snail speedsign chair table sofa washing`. With a moment: `cake` (`squashAt`), `switch` (`post`, `onAt`, `goneAt`, `text`, `note`: a red board below it, `left`: the time on the display behind it, which shows once the switch is gone), `moon` (`onAt`, `talkAt`, `hushAt`, `feel`, `wakeAt`, `gaze`; `worn: true` for a moon around somebody's belly, `popAt`: when it is suddenly there), `doorway` (`openAt`, `shutAt`, `number`, `tint`), `brickwall` (`hitAt`, `holes`, `sudden`). Signs take `text`.

### The storeroom

About 70 things for jokes, in `public/film/stock.js`. The words that bring each of them into the picture are in `src/town-stock.js`, together with how much room it needs.

- Next to somebody: `tank rocket ufo horse shark dinosaur cannon tent snowman bike bed vacuum fridge television piano throne bathtub robot chest cactus ladder trashcan parcel safe vending cart baby ghost mirror present bomb nosign` (`text`: what is not allowed, on a post)
- In a hand: `teddy shaker burger donut cookie icecream banana apple egg cheese loaf fish milk drumstick pills candle key letter book trophy medal gold diamond jewel alarmclock hammer sword guitar pillow sock shoe remote flower rock toothbrush soap paperroll magnet bell`
- On a head: `hat` (`hat`: `crown hard party nightcap`, or any other hat from the list of looks), `bucket`, `wig`. Hang it on with `stick: { to, bone: 'head', at: [0, 1.02, 0], fit: true }`, and take their own hat away with `look2: { hat: null }`.

Any thing can turn up on its word: `enter: { at: "tank" }` drops it out of the sky, and it hits the ground exactly then (`high`: from where). `enter: { at, how: "pop" }` makes it jump out of nowhere.

A new thing takes three steps: build it in `stock.js` with its feet at zero, add its words in `town-stock.js`, and look at it next to Kevin in a sheet. Own designs only, never a brand.

### Other things

For buying and selling: `soda crisps hotdog pricetag` (`text`), `forsale` (`text`, `price`), `crate`, `banner` (`text`, `wide`, `high`, `back`, `ink`, `posts`, `dropAt`: when it falls down over the old sign), `microphone loudspeaker`. For secrets: `nightlight` (a duck, `power`), `blanket`, `mop` (`dressed: true` gives it a face), `foam` (`stick` it to a head), `washbrush` (`flat`), `canoe` (`tag`, `stand: true` puts it on its end) and `paddle`, `photocamera`.

For stories about leaving and about weddings: `suitcase` (`text`: where it wants to go) and `veil`.

`photo` and `photos` (a fan) show a real picture from this same film: `of` is the `name` of a shot, `taken` the moment (0 to 1), `crop` a part of it `[left, top, width]`. The engine draws that shot first and prints it. `moon` also takes `hat`, `flag` (who owns it), `pole` and `bob: 0` when somebody sits on it.

## Effects

`dust chips bills confetti breath floaters splash looming` (the shadow of somebody who is coming down), `shade` (a shadow that grows on the ground), `rain`, `snow`. All have `from`: when.

## The town

North is up. Main Street goes from the houses in the south to the town square in the north.

| Place | Where | What is there |
| --- | --- | --- |
| `street`, `home` | `x 0, z 25 to 80`, Kevin's house at `-17, 40` | houses, front gardens, parked cars |
| `forty-one house` | `18, 66` | the jogger's house with the washing line |
| `bus stop` | `9, 24` | east side of the street |
| `crossing` | `0, 0` | traffic lights, Main Street and Maple Street |
| `shops` | `0, -20 to -60` | diner, shop, club, barber |
| `square` | `0, -80 to -120` | town hall with steps and columns |
| `school` | `64, -18` | Maple Street, east |
| `hospital` | `108, -18` | further east |
| `police` | `-34, -18` | Maple Street, west |
| `park` | `-60, 34` | pond, trees, benches |
| `mansion` | `-78, -18` | the biggest house in town, at the quiet end of Maple Street |
| `water tower` | `58, -88`, deck 25.6 high | the whole town below |

Rooms (`place`): `classroom hallway canteen gym home kitchen bedroom shop diner police hospital office bank club` and `car wash`. All furnished, with chairs to sit on and an evening version. Shop, diner and bank have a counter: the spot `till` is for whoever pays, `boss` for whoever sells.

Places never move: an episode may not put the school somewhere else.

## Light

Outside `day morning golden dusk night rain snow`. In `snow` the roofs, gardens and hedges are white and the roads half cleared; add the effect `snow` for the flakes. Rooms follow the time of day by themselves: `room` by day, `evening` with the lamps on. `club` has moving coloured beams. Night needs `fill` on faces.

## Sounds

163 recordings in `town/sounds/library.json`, each with what it is, how long and where its loudest moment sits.

- Moves of the camera: `whoosh-1..3 whoosh-low whip`
- Hits: `impact-low thud-1..2 metal-smash car-hit glass-1..3 bonk-1..3 slap rattle-1..2 pop`
- Water and weather: `splash-1..3 rain-heavy rain-soft thunder wind wind-soft leaves waves water-lap stream drip tap pour toilet fire`
- Cars, trains and planes: `car-alarm car-horn car-pass car-handle car-door-open car-door-stop bus-pass bus-stop air-brake engine-start engine motorbike tractor train plane siren`
- Places: `town-morning street birds crickets kids-play playground murmur church-bell fireworks`
- People: `kids-laugh laugh-kid laugh-man laugh-woman kids-woah crowd-gasp gasp-man gasp-girl crowd-cheer applause claps scream-1..2 sigh sigh-man sigh-woman cough cough-woman breath snore gulp baby huss-1..3`
- Animals: `dog goose duck rooster cow whinny cat purr cat-hiss pigeon gulls frog`
- Small things: `crunch-1..3 pencil-1..2 rip-1..2 slime squeak-1..2 ding coins cash-register switch lights-on door-slam door-open creak-door creak-wood knock drawer clock hand-bell phone typing typewriter camera paper keys zipper clink dishes slide-glass scrub scrape frying balloon-pop`
- Machines and tools: `vacuum sewing hammer saw`
- Walking and carrying: `step-dirt-1..5 steps-dirt steps-wood steps-street steps-snow steps-leaves steps-stairs slosh-1..3 can-touch can-handle`
- Comedy: `whistle-fall record-scratch drum-roll`

A cue: `{ "play": "thud-1", "at": "lands", "gain": -6 }`. The loudest moment lands on `at`; `"hit": false` starts there instead. More: `pan` (-1 left to 1 right), `pitch`, `far` (0 to 1), `lasts`, `loop`, `in`, `out`, `over` (rings on into the next shot), `fall` and `swell` (gain from, to), `skip`. A cue that comes after the end of its shot is left out.

`ambience`: `[["crickets", -8]]` replaces the background that comes with the light. Fewer sounds are better: two or three that matter in a shot, and silence around the punchline.

A new sound has to be a real recording under CC0. Made-up sounds were turned down.

## Big moments the automatic director can stage

It recognises them in the words of a story: somebody lands on a car, a chase, through a wall, rain, a theft by an animal, a dive, an explosion, a door that shuts, somebody out of nowhere, a car or cow into a room, driving past, climbing a tower, lights on, pressing a switch, everybody bumping into everybody, the moon, six seven, the bus. They are in `src/town-moments.js`; the words that trigger them in `src/town-reader.js`.

Lines without a big moment still get a picture of what they say, from `src/town-show.js`: a thing lands next to whoever bought it (`show`), sits on somebody's head and stays there for the rest of the scene, or rains down in a heap when there are forty of them; something forbidden gets a NO sign on its word (`ban`: "The cat banned Mondays, vacuum cleaners, and Dad"); "two hundred mayors" are the same face as far as anybody can see (`twins`). A whole town that is asleep lies in the street, seen from above (`asleep`), and everybody in the background sleeps on until somebody wakes them or it gets light. Each thing is only shown once in a story. Somebody who gets "three years" is behind bars (`jail`).

Scenes about shops, secrets and being laughed at are in `src/town-scenes.js`: paying, wanting something, what it costs, having nothing to pay with, a whisper over the counter, telling the entire store, buying one thing after the other, coming in, running out, the whole town laughing, a question to the whole town, everybody pointing at one person, a bus that stops for somebody, pulling up in a car, a car that drives itself, swapping everything for a canoe, a scream that breaks windows, a thing in jail, somebody who faints behind the counter, owning a building or the moon, begging, the answer, cars that swerve around somebody in the middle of the road ("Cars drive around him"), somebody asleep in a bed with a night light or a teddy bear, who stays in it for the next lines, and the last picture of the evening. When people pay with something that isn't money ("you pay for everything with secrets"), the reader notices it in the first line, and every secret that is told gets its own short look at what it is about, with a stamp on it: PAID for their own, SOLD for somebody else's.
