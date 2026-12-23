# The trailer

Twenty-one seconds of Brick & Run in the style of its poster, filmed in the game itself.

```sh
pnpm --filter @brick-workshop/brick-and-run trailer            # everything, in some four minutes
pnpm --filter @brick-workshop/brick-and-run trailer film s7    # one shot again
pnpm --filter @brick-workshop/brick-and-run trailer sound      # the soundtrack
pnpm --filter @brick-workshop/brick-and-run trailer cut        # put together what there is
pnpm --filter @brick-workshop/brick-and-run trailer look 407   # frames of the edit, into .cache/look
```

It ends up in `art/trailer.mp4`, or where `OUT` says. It needs a Mac, `ffmpeg`, the parts library in `data/ldraw`,
port 5240 and Playwright's headless Chromium (`npx playwright install chromium-headless-shell`).

- **`film.mjs`** opens the game, takes over its clock (`clock.js`) and films each shot a frame at a time at twice the
  size, so that it is smooth however long a frame takes. What it needs changed in the game it changes on the way to the
  browser; if that code has moved on, it says which line it could not find.
- **`stage.js`** is what shots are made with: a camera, lights, cars that go where they are told.
- **`shots/`** has the shots. Coordinates are world studs, as on the map.
- **`sound.js`** is the music and every sound, played on the radio's instruments.
- **`cut.js`** is the edit: captions, comic panels, the freeze and the poster. `art/` has the poster's panels.

Music and picture both count in bars of 20/9 seconds (108 beats a minute), so a cut that moves in one has to move in
the other.

| Bars | Shot           |                                            |
| ---- | -------------- | ------------------------------------------ |
| 1    | `s1`           | the beach at sunset                        |
| 2    | `s2`           | the hero walks up                          |
| 3    | `s3a`, `s3b`   | the showroom, and the hand                 |
| 4    | `s4a`, `s4b`   | out through the glass, round the corner    |
| 5    | `s5a`, `s5b`   | the chase, and the helicopter              |
| 6    | `s6a` to `s6d` | four panels: shark, wreck, duck, vault     |
| 7    | `s7`           | the jump                                   |
| 8    | `s8`           | the landing, which freezes into the poster |
| 9    |                | the name                                   |

Bits of debris fly at random, so no two films are quite the same.
