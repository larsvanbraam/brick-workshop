/*
 * Runs in the page before the game does. Times every frame three ways: from one to the next, the script
 * in it (every animation frame callback together) and what it had the GPU do. `bench.begin()` starts
 * collecting, `bench.end()` hands it over.
 */
{
  localStorage.setItem('bench', window.GOVERNED ? 'governed' : '1');
  navigator.getGamepads = () => [];
  // A low battery or a busy machine would have the games draw fewer pixels, now and not the next time.
  navigator.getBattery = undefined;
  window.PressureObserver = undefined;
  const now = performance.now.bind(performance);
  const raf = window.requestAnimationFrame.bind(window);
  let gl = null;
  let timer = null;
  let on = false;
  let log = null;
  let queue = [];
  let started = -1;
  let busy = 0;
  let last = 0;
  let query = null;
  const pending = [];
  const spare = [];

  // Every WebGL call that draws, counted: what the frame costs is mostly what it draws.
  let draws = 0;
  let triangles = 0;
  const TRIANGLES = 4;
  const watch = (context) => {
    const count = (mode, n) => {
      draws++;
      if (mode === TRIANGLES) triangles += n / 3;
    };
    const wrap = (object, name, read) => {
      const own = object[name].bind(object);
      object[name] = (...args) => {
        if (on) read(...args);
        return own(...args);
      };
    };
    wrap(context, 'drawArrays', (mode, first, n) => count(mode, n));
    wrap(context, 'drawElements', (mode, n) => count(mode, n));
    wrap(context, 'drawArraysInstanced', (mode, first, n, times) => count(mode, n * times));
    wrap(context, 'drawElementsInstanced', (mode, n, type, at, times) => count(mode, n * times));
    const get = context.getExtension.bind(context);
    context.getExtension = (name) => {
      const found = get(name);
      if (name === 'WEBGL_multi_draw' && found && !found.watched) {
        found.watched = true;
        const many = (mode, counts, from, length) => {
          let n = 0;
          for (let i = 0; i < length; i++) n += counts[from + i];
          count(mode, n);
        };
        wrap(found, 'multiDrawElementsWEBGL', (mode, counts, from, type, at, atFrom, length) => many(mode, counts, from, length)); // prettier-ignore
        wrap(found, 'multiDrawArraysWEBGL', (mode, at, atFrom, counts, from, length) => many(mode, counts, from, length)); // prettier-ignore
      }
      return found;
    };
  };
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
    const context = getContext.call(this, kind, ...rest);
    if (kind === 'webgl2' && context && !context.watched) {
      context.watched = true;
      watch(context);
      // The newest one is the game's: a title screen's goes away with it.
      gl = context;
      timer = window.GPU_TIMES ? context.getExtension('EXT_disjoint_timer_query_webgl2') : null;
      pending.length = spare.length = 0;
      query = null;
    }
    return context;
  };

  const collect = () => {
    while (pending.length) {
      const [first, mine] = pending[0];
      if (!gl.getQueryParameter(first, gl.QUERY_RESULT_AVAILABLE)) return;
      const cost = gl.getQueryParameter(first, gl.QUERY_RESULT) / 1e6;
      if (mine && log === mine) log.gpu.push(cost);
      spare.push(first);
      pending.shift();
    }
  };

  const run = (time) => {
    const calls = queue;
    queue = [];
    started = -1;
    const from = now();
    if (on && last) log.frames.push(from - last);
    last = on ? from : 0;
    if (gl?.isContextLost()) gl = null;
    if (on && gl && timer && pending.length < 12) {
      query = spare.pop() ?? gl.createQuery();
      gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
    }
    for (const call of calls) {
      if (call.off) continue;
      try {
        call.run(time);
      } catch (error) {
        setTimeout(() => {
          throw error;
        });
      }
    }
    if (query) {
      gl.endQuery(timer.TIME_ELAPSED_EXT);
      pending.push([query, log]);
      query = null;
    }
    busy = now() - from;
    if (on) log.cpu.push(busy);
    if (gl && timer) collect();
  };
  let ids = 0;
  window.requestAnimationFrame = (callback) => {
    const id = ++ids;
    queue.push({ id, run: callback, off: false });
    if (started < 0) started = raf(run);
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    const call = queue.find((entry) => entry.id === id);
    if (call) call.off = true;
  };

  // What held the page up between frames: whatever script it was, React and workers' answers included.
  const long = [];
  try {
    new PerformanceObserver((list) => {
      if (!on) return;
      for (const entry of list.getEntries())
        long.push({
          ms: Math.round(entry.duration),
          by: (entry.scripts ?? [])
            .map(
              (s) =>
                `${s.invoker} ${s.sourceFunctionName}@${s.sourceURL.split('/').at(-1).split('?')[0]} ${Math.round(s.duration)}`,
            ) // prettier-ignore
            .slice(0, 4),
        });
    }).observe({ type: 'long-animation-frame', buffered: false });
  } catch {
    // Not in this browser.
  }

  window.bench = {
    begin() {
      log = { frames: [], cpu: [], gpu: [] };
      draws = triangles = 0;
      long.length = 0;
      last = 0;
      on = true;
    },
    end() {
      on = false;
      const scale = Number(gl?.canvas.dataset.scale ?? 1);
      const size = gl
        ? `${gl.drawingBufferWidth}x${gl.drawingBufferHeight}${scale < 1 ? ` at ${scale}` : ''}`
        : '';
      const count = Math.max(1, log.cpu.length);
      return {
        ...log,
        draws: Math.round(draws / count),
        triangles: Math.round(triangles / count),
        pixels: size,
        worst: long.sort((a, b) => b.ms - a.ms).slice(0, 8),
      };
    },
  };
}
