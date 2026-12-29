# The plan of an episode

A plan is one JSON file in `town/episodes/`. It says everything about an episode and nothing about seconds: those come from the narrator. `town/episodes/goose-opening.json` is a finished example of ten seconds; `town.mjs draft` writes a whole one.

```json
{
  "title": "The moon has a switch",
  "keys": ["moon", "switch"],
  "people": { "jogger": { "name": "The jogger", "top": { "kind": "tee", "colour": "#e5413a" } } },
  "jokes": [4, 9, 15, 22], "twist": 33,
  "settings": { "narrator": { "wordsAMinute": 210 } },
  "shots": [
    { "says": "In this town, the moon has a switch.", "mood": "night", "near": [52, 26, -80],
      "camera": { "on": "kevin", "size": "medium", "side": 24, "move": "push" },
      "people": [ { "who": "kevin", "at": [50.2, -81.4], "face": 20, "do": "stand", "feel": "deadpan" } ] }
  ]
}
```

- `keys`: words that are yellow everywhere. A shot can add its own `keys`, and `alone` starts a new caption at a word.
- `people`: guests of this episode, written like the looks in `public/film/cast.js`. The nine regulars never need to be described.
- `jokes`, `twist`: shot numbers, starting at 1, so the check can tell when a stretch has nothing funny.
- `habit`: how everybody walks when nothing else is said (`"creep"` in a town where nobody may run).
- `settings`: only what is different from `town/settings.json`. `test: true` switches the length rules off.
- `scout: true`: the camera looks for a free view by itself in every shot. Extras who still stand in front of the face are left out of that shot.

## Moments

Wherever a time is asked for, write a number (seconds since the shot began) or a word that is said in that shot: `"sky"`, `"sky.end"`, `"huss#2"` (the second time), `"sky+0.1"`, `"start"`, `"end-0.3"`. Always prefer words: they stay right when the narrator changes. A word that isn't said in the shot stops the tool with a clear message.

## Places and directions

One unit is about half a metre; a grown-up is 3.2 high. Positions are `[x, z]`, or `[x, height, z]` for something in the air or on something. Outside there is one map for the whole town: north is `-z`, Main Street runs along `x = 0`, Maple Street along `z = 0`. In a room, `[0, 0]` is the middle and the back wall is in the north. `face` is in degrees: 0 looks south (to the usual camera), 90 east, 180 north, 270 west, or somebody's name, or `"camera"`.

Good spots, chairs and paths for every place are in `public/film/places.js`: use `star`, `second`, `third`, `boss`, `door`, `seats`, `standing`.

## A shot

| Field | What it does |
| --- | --- |
| `says` | The words. A sentence may run over several shots. Without words, `lasts` gives the seconds. |
| `hold` | Silence after the last word: 0.3 to 0.8 after a punchline. |
| `least` | The shot lasts at least this long, for a crash with a short line. |
| `continues` | Goes on from the shot before without a cut: one long take over two lines. |
| `place` | A room. Leave it out for outside. |
| `mood` | `day morning golden dusk night rain snow`. Rooms turn into evening rooms by themselves, the club has its own light. |
| `near` | The middle of what is seen, `[x, height, z]`: decides which part of town is built in detail. Always set it outside. |
| `people`, `animals`, `crowds`, `flocks`, `cars`, `things`, `effects` | Who and what is there. See below. |
| `camera` | See below. |
| `sounds`, `ambience`, `quiet` | See `library.md`. `quiet: true` leaves out the whoosh of fast camera moves. |
| `lamps`, `lights`, `fill` | Street lamps on or off; extra lamps `{ at, tint, power, reach, from }`; a soft lamp that travels with the camera for faces at night `{ power, tint, side, up }`. |
| `dark`, `flashes` | `{ "until": "switch" }` or `{ "from": "off" }` for lights out; moments of lightning. |
| `sky`, `grade` | Small changes of the light and the colours in this shot only. |
| `captionAt` | Height of the words, 0 top to 1 bottom. Leave it out: the free height is found by itself. |
| `stamps` | A rubber stamp that slams down on the picture: `[{ "text": "SOLD", "at": "mop#1.end+0.1", "y": 0.52, "tint": "#2f9e58" }]`. |
| `still` | From this moment the picture is a printed photo with a line under it: `{ "at": "end-1.4", "note": "KEVIN, JUST NOW" }`. |
| `name` | A name for this shot, so that a `photo` can show it later. |

## People

`{ "who": "kevin", "at": [0.4, 52], "face": 20, "do": "walk", "to": [0.4, 60], "arrive": "store", "feel": "worried", "look": "mom", "beats": [ { "at": "police", "do": "gasp", "feel": "shocked", "look": "greg" } ] }`

- `who`: `kevin mike dad mom grandma mayor greg chad dave`, a neighbour `n1`, `n2`... (the same number is always the same person), `son-1` to `son-41`, or somebody from `people`. Twice the same person in one shot: give each an `as`.
- `do` and `o`: a move and its options, `feel`: a face, `f`: small changes to it (`open`, `round`, `browY`, `smile`, `lid`, `eye`, 0 to 1). `top` or `arms`: another move for the upper body or only the arms.
- `to` is a spot or a list of spots. With `arrive` the speed follows from the time, otherwise `speed` counts.
- `beats`: what changes during the shot, each with an `at`. This is what makes a shot alive: something should happen on a word.
- `look`: a name, a spot, `"camera"` or `"nothing"`. Eyes go first, the head follows.
- `hold`: one thing or a list, `{ "kind": "cabbage", "hand": "R", "until": "stole" }`.
- `talk`: `[["dad", "end"]]` moves the mouth with the sound of the voice. `chew`, `blink` work the same way.
- `seat` in `o` is the height of a chair (`1.05`). `rides: "car name"` with `seat: 1` sits next to the driver, `seat: "roof"` on the back edge of the roof, `rides: "stairs"` stands on top of them.
- `appear`, `gone`: out of thin air. `steady: false`: the camera may follow a jump or a fall. `extra: true`: background, checked less strictly.
- `began`: 1 means that they began this one shot earlier, 2 two shots earlier. For whoever goes on with the same thing while a take runs over several lines (`continues`): without it they start again with every line.

`crowds`: `{ "of": "sons", "count": 14, "area": [x0, z0, x1, z1], "do": ["cheer", "dance"], "feel": ["happy"], "face": "kevin", "spread": 0.4, "beats": [...], "late": 0.2 }`, or exact `spots`. `flocks` are the same with animals.

`animals`: like people, with `kind` and tricks instead of moves, `size`, `tint` and `hat`. `feel` and `talk` work for them too. `stick: { "to": "kevin", "up": 0.98, "until": "grabbed" }` puts them on somebody's head, and they go wherever it goes.

`cars`: `{ "kind": "sport", "tint": "#d8342c", "as": "chads car", "at": [2.75, 46], "face": 0, "to": [2.75, 20], "arrive": "end", "accel": true, "squash": "lands", "alarm": "lands", "beams": true }`.

`things`: `{ "kind": "cabbage", "at": [1, 0, 50], "size": 1, "turn": 20 }`. `fly: { at, in, to, height, flip }` throws it, `stick: { to: "kevin", bone: "head", at: [0, 0.9, 0] }` makes it stay on somebody, `spin` and `slide` keep it moving. Options that end in `At` take moments: `squashAt`, `onAt`, `openAt`, `hitAt`, `goneAt`, `popAt`.

`effects`: `{ "kind": "dust", "at": [0, 0, 50], "from": "lands" }`.

## The camera

- `on`: whom it films, one name or several. `size`: `vast wide full medium close tight eyes`.
- `side`: degrees around the person's face: 0 from the front, 90 their left, 150 to 165 over the shoulder of the one who listens. `from`: a compass direction instead, so the camera stays put while they turn. `up`: above or below the face in degrees.
- `move`: `still push pull orbit slide rise fall track`, `by`: how much. `follow: true` keeps them in the picture while they move.
- `then`: what changes on a word: `{ "at": "sky", "in": 0.12, "size": "close", "on": "mom" }`. Under 0.3 seconds it slams and is heard, `ease: "glide"` floats, `ease: "cut"` jumps.
- `eye`, `aim` (with `eyeTo`, `aimTo`): a view given by hand, for a drone over the roofs. `aimAt`: a person, with `aim` as how far next to them; `"aimAt": null` in a later step lets go of them.
- `tall`: units from the top to the bottom of the picture, `lens`: degrees, `face`: how high the face sits (0.3 is the upper third), `shift`, `soft` (blur behind), `focus`.
- `hand`: how much the hand trembles (0 to 2). `shake`: `[["lands", 0.25]]` for a crash, nowhere else.
- `or`: other views for the scout to try. `see`: what must stay visible. `fixed: true`: hands off.

## Traps

- A car, a doorway or a classmate in front of the lens: set `scout: true` or give an `or`.
- A step in `then` keeps everything it does not mention from the view before it.
- A lamp with `from` in a later line of a take is only there from that line on.
- Somebody who lands, dives or flies leaves the picture unless the camera has `follow: true` and the person `steady: false`.
- Two people closer than 1.1 units stand in each other.
- A `continues` shot carries on somebody's move only when the first `do` is the same as the last one before.
- The deck of the water tower is a ring: use its spots, or people end up inside the tank.
