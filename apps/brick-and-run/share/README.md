# The share images

What a link to a game shows in a chat, for all of them in the style of Brick & Run's poster: leaning panels with ink
between them, a hero cut out over them, and the name in brick letters.

```sh
pnpm --filter @brick-workshop/brick-and-run share              # all of them, in half a minute
pnpm --filter @brick-workshop/brick-and-run share brick-world  # one
OUT=/tmp/look pnpm --filter @brick-workshop/brick-and-run share  # somewhere else, to have a look first
```

They go into each app's `public/og-image.jpg`, 1200 x 630. Chats keep an image for as long as its address stays the
same, so raise the `?v=` behind it in that app's `index.html` after a change. It needs what the
[trailer](../trailer/README.md) needs, but for `ffmpeg`.

- **`cards.js`** says what is on each: the figures, animals, vehicles and builds to photograph, the panels and the name.
- **`scene.js`** takes those pictures, of the real parts on a see-through background.
- **`card.js`** draws the card, letters included. A new letter goes into `LETTERS` there.
- **`art/`** has two pictures taken in Brick Shift; Brick & Run's own come from its title screen and the trailer.

The portfolio has a picture of its desk, which is not made here.
