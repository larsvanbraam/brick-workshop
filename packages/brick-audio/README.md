# Brick audio

Music and voices, made in the browser: no sound files ship, and the package has no dependencies.

Import by module, e.g. `import { AmbientMusic } from '@brick-workshop/audio/music'`.

| Module                     | What it does                                                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `music`                    | `AmbientMusic`: a soft, felt-like piano synthesised note by note, in a large reverb.                                     |
| `composer`                 | `Composer`: writes an endless slow piece a few seconds ahead of where it is played. It knows nothing about audio.        |
| `voice`                    | `Voices`: the people's voices, either Simlish-like babble synthesised syllable by syllable or the device's own speech.   |
| `strike`                   | `burst` and `tone`: short sounds out of filtered noise or a sliding pitch, for steps, knocks, shots and splashes.        |
| `band`, `program`, `radio` | A radio: songs in any style, stations that go on by the clock, and what plays them.                                      |
| `mixer`                    | `mixer()`: the page's one audio context, with music, voices, effects and world channels, and sounds placed in the scene. |
| `calls`                    | Animal calls (moo, oink, quack…) as small recipes, played by `playCall`, or from a point in the scene by `callFrom`.     |

## Music

`Composer` hands out notes with the time they start, and `AmbientMusic` plays them. The piece is
a string of sections, each a minute or two long: a four-chord progression in one key with one
texture (sparse chords, a wandering melody, rippling broken chords or high bells). Between
sections the progression, texture and tempo change, now and then the key (always a fifth away, so most notes are
shared). The melody keeps to the key's pentatonic scale, which fits every chord, so nothing clashes.

Browsers only start audio after the page is clicked or a key pressed, so call `start` from a click
or key handler. The music pauses on its own while the tab is hidden and while the volume is 0.

## Radio

`writeSong(seed, genre)` and `writeBar` (`band`) write whole songs for drums, bass, chords and a tune, in a style that a
`Genre` describes in patterns of sixteenths. `writeProgram` (`program`) puts songs and breaks for talk one after the
other, and `onAir` says what is on at any time of the clock, whether anybody listens or not. `Radio` (`radio`) plays a
programme: `tune` changes station, `set` its loudness and how muffled it is, and `onItem` tells what comes on.

## Voices

`voiceFor(seed, register?)` gives someone a voice (low or high, quick or slow) from their seed, so the same person always sounds the same. `Voices` speaks it either as babble or through the device's own speech, matched to the same traits. Like the music, speaking must start from a click or key handler.

## The mixer

Every sound goes through `mixer()`: one audio context for the page, so the music, the voices,
the footsteps and engines (`effects`) and the world's sounds each have a channel whose level
`setLevel` sets. It starts audio at the first click or key and pauses while the tab is hidden, so
no sound needs to handle either. World sounds are placed with `place(point)` and heard from the
listener (`setListener`, the camera each frame): full within `HEARING.near` studs, fading out to
silence at `HEARING.far`, panned to the side they are on.

## Animal calls

`CALLS` holds each call as a few notes: a buzz or whistle gliding through pitches, shaped by
formant filters, with vibrato, a tremble of loudness and some breath noise; clicks and hisses are
noise alone. `callFrom(point, name, { pitch })` plays one from the scene through the mixer, and
does nothing out of earshot.

## Tests

```sh
pnpm test    # from the repository root
```
