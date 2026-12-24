/** What bench.mjs measures in each game: how to get in, and what goes on while the clock runs. */

const click = async (page) => {
  await page.waitForSelector('.title-play', { timeout: 120_000 });
  await page.waitForTimeout(1500);
  for (let tries = 0; tries < 40 && (await page.locator('.title-screen').count()); tries++) {
    await page.evaluate(() =>
      document.querySelector('.title-screen:not(.leaving) .title-play')?.click(),
    );
    await page.waitForTimeout(600);
  }
  await page.waitForFunction(() => window.brickGame?.probe.current, null, { timeout: 120_000 });
};

/** Helpers the scenes share, in the page. */
const HELPERS = () => {
  const { brickGame } = window;
  let step = null;
  // Moves things on before each of the game's frames.
  const tick = () => {
    const time = performance.now() / 1000;
    step?.(time);
    requestAnimationFrame(tick);
  };
  tick();
  window.stage = {
    /** Runs `what` with the seconds since, every frame. */
    every(what) {
      let from = 0;
      step = what && ((time) => what(time - (from ||= time)));
    },
    walker: () => brickGame.probe.current.walker,
    look: () => brickGame.probe.current.look,
    time(at) {
      brickGame.clock.paused = true;
      brickGame.clock.set(at);
      brickGame.clock.changed?.();
    },
  };
  // Brick & Run's helpers: spots on the ring streets round its marina.
  const run = window.brickAndRun;
  if (!run) return;
  const HUB = { x: 1305, z: 1165 };
  Object.assign(window.stage, {
    ring(radius, degrees) {
      const angle = (degrees * Math.PI) / 180;
      const [dx, dz] = [-Math.cos(angle), -Math.sin(angle)];
      return {
        x: HUB.x + dx * radius - 64,
        z: 64 - (HUB.z + dz * radius),
        // Along the street, the way the bearing goes up.
        yaw: Math.atan2(-Math.sin(angle), -Math.cos(angle)),
      };
    },
    safe() {
      run.live.current.heat.points = window.HEAT ?? 0;
      run.live.current.health.left = 1;
    },
    /** Sees that nothing stands in the car's way: a crash is another measurement. */
    clear(car) {
      run.damage.mend(car.id);
      for (const other of run.vehicles)
        if (other !== car && !other.rail && Math.hypot(other.x - car.x, other.z - car.z) < 16) {
          other.x += 9000;
          other.settled = false;
        }
    },
    car: () => run.vehicles.find((vehicle) => vehicle.id === 'fancy0'),
  });
};

const calm = (page, time = 0.45, weather = 'clear') =>
  page.evaluate(
    ([time, weather]) => {
      window.HEAT = 0;
      stage.every(null);
      stage.time(time);
      brickAndRun.weather(weather, true);
    },
    [time, weather],
  );

/** On foot on a ring street, looking all round, a turn every eight seconds. */
const stand = (radius, degrees, time, weather) => ({
  settle: 9000,
  start: async (page) => {
    await calm(page, time, weather);
    await page.evaluate(
      ([radius, degrees]) => {
        const spot = stage.ring(radius, degrees);
        stage.every((t) => {
          stage.safe();
          const walker = stage.walker();
          Object.assign(walker, { x: spot.x, z: spot.z, velocityY: 0 });
          if (walker.y < 4.8 || t < 1) walker.y = 5;
          stage.look().yaw = spot.yaw + (t * Math.PI) / 4;
          stage.look().pitch = -0.05;
        });
      },
      [radius, degrees],
    );
  },
});

/** At the wheel along a ring street at a car's pace: the city streams in as it goes by. */
const drive = (radius, from, time, weather, heat = 0, crash = false) => ({
  settle: 1500,
  start: async (page) => {
    await calm(page, time, weather);
    await page.evaluate(
      ([radius, from]) => {
        const spot = stage.ring(radius, from);
        const car = stage.car();
        stage.every(() => {
          stage.safe();
          const walker = stage.walker();
          Object.assign(walker, { x: spot.x + 3, y: 5, z: spot.z, velocityY: 0 });
          Object.assign(car, { x: spot.x, y: 4.85, z: spot.z, yaw: spot.yaw, settled: true });
        });
      },
      [radius, from],
    );
    await page.waitForTimeout(9000);
    if (!(await page.evaluate(() => stage.car().driven))) await page.keyboard.press('e');
    await page.waitForTimeout(500);
    await page.evaluate(
      ([radius, from, heat, crash]) => {
        window.HEAT = heat;
        const car = stage.car();
        stage.every((t) => {
          stage.safe();
          const spot = stage.ring(radius, from + ((t * 27) / radius) * (180 / Math.PI));
          Object.assign(car, { ...spot, y: 4.85, speed: 27, settled: true });
          if (!crash) stage.clear(car);
        });
      },
      [radius, from, heat, crash],
    );
  },
  stop: async (page) => {
    await page.evaluate(() => stage.every(null));
    await page.keyboard.press('e');
    await page.waitForTimeout(300);
  },
});

/** On foot through any of the brick worlds: standing and turning, walking, and gliding fast. */
const turn = (time) => ({
  settle: 9000,
  start: (page) =>
    page.evaluate((time) => {
      stage.time(time);
      const { yaw } = stage.look();
      stage.every((t) => {
        stage.look().yaw = yaw + (t * Math.PI) / 4;
        stage.look().pitch = -0.05;
      });
    }, time),
});
const glide = (time, speed = 25) => ({
  settle: 1500,
  start: (page) =>
    page.evaluate(
      ([time, speed]) => {
        stage.time(time);
        const { x, z } = stage.walker();
        stage.every((t) => {
          Object.assign(stage.walker(), { x: x + t * speed, y: 16, z, velocityY: 0 });
          stage.look().yaw = -Math.PI / 2;
          stage.look().pitch = -0.15;
        });
      },
      [time, speed],
    ),
});

/** `seed` is which world to open, for a game that otherwise makes a new one every time: its save's key and number. */
const world = (app, port, seed) => ({
  app,
  port,
  open: async (page, url, extra) => {
    if (seed) await page.addInitScript(([key, value]) => localStorage.setItem(key, value), seed);
    await page.goto(`${url}/?bench${extra}`);
    await click(page);
    await page.evaluate(HELPERS);
  },
  scenes: { turn: turn(0.4), night: turn(0.95), glide: glide(0.4) },
});

const chamber = (id) => ({
  settle: 5000,
  start: async (page, url, extra) => {
    await page.goto(`${url}/?debug&chamber=${id}${extra}`);
    await page.waitForFunction(() => window.shift, null, { timeout: 120_000 });
  },
  during: async (page, seconds) => {
    for (let i = 0; i < seconds; i++) {
      const key = 'wdsa'[i % 4];
      await page.keyboard.down(key);
      await page.waitForTimeout(1000);
      await page.keyboard.up(key);
    }
  },
});

export const GAMES = {
  run: {
    app: 'brick-and-run',
    port: 5301,
    open: async (page, url, extra) => {
      await page.goto(`${url}/?nointro${extra}`);
      await click(page);
      await page.evaluate(HELPERS);
    },
    scenes: {
      street: stand(190, 150, 0.45, 'clear'),
      dusk: stand(95, 180, 0.72, 'clear'),
      drive: drive(190, 120, 0.45, 'clear'),
      storm: drive(290, 130, 0.9, 'storm'),
      chase: drive(190, 200, 0.7, 'clear', 9),
      // Right through the traffic: bricks everywhere.
      crash: drive(190, 120, 0.45, 'clear', 0, true),
    },
  },
  // Gliding here goes over meadow, forest, rock, snow, marsh and beach, with 51 trees, 15 animals and 8 people.
  world: world('brick-world', 5302, ['brick-island:seed', '148']),
  island: world('brick-island', 5303),
  shift: {
    app: 'brick-shift',
    port: 5304,
    open: async () => {},
    scenes: {
      first: chamber('01'),
      last: chamber('15'),
      endless: {
        ...chamber(''),
        start: async (page, url, extra) => {
          await page.goto(`${url}/?debug&endless=7&room=12${extra}`);
          await page.waitForFunction(() => window.shift, null, { timeout: 120_000 });
        },
      },
    },
  },
};
