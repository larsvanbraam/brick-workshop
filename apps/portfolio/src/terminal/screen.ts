import { PROMPT, SCREEN_BAR } from './terminal.ts';
import { PROJECTS } from '../content.ts';
import type { ScreenAction, Span, Terminal, Tone } from './terminal.ts';

/** Amber phosphor: one colour in a few brightnesses, as on an 80s monochrome monitor. */
const COLORS: Record<Tone, string> = {
  plain: '#ffb000',
  muted: '#a06a00',
  accent: '#ffd98a',
  ok: '#ffc64a',
  error: '#ff7a3a',
  link: '#ffe6b0',
  prompt: '#ffd98a',
};

/** The fewest characters a line holds; output is laid out for this width. */
export const MIN_COLUMNS = 60;

export const SCREEN_BACKGROUND = '#130b02';

const FONT = '"JetBrains Mono", "SFMono-Regular", Menlo, Consolas, monospace';

/**
 * Something clickable as drawn, in canvas pixels, so a click or a hover can find it: a picker
 * row (`index`), or a word or bar button with an action.
 */
export interface ScreenHit {
  top: number;
  bottom: number;
  left: number;
  right: number;
  index?: number;
  action?: ScreenAction;
}

/** The hit under a point on the canvas, if any. */
export function hitAt(hits: readonly ScreenHit[], x: number, y: number) {
  return hits.find((hit) => y >= hit.top && y < hit.bottom && x >= hit.left && x < hit.right);
}

/**
 * Draws the terminal onto a canvas the monitor shows: a title bar, the bottom of the scrollback,
 * the prompt and a blinking cursor. Long lines wrap at the screen's width. While the project
 * picker is up it takes the prompt's place; the rows it drew come back, for pointing at.
 */
export function drawTerminal(
  context: CanvasRenderingContext2D,
  terminal: Terminal,
  { focused, blink }: { focused: boolean; blink: boolean },
) {
  const { width, height } = context.canvas;
  // At least this many columns fit, however square the screen: the commands' output is written
  // for it.
  const size = Math.round(Math.min(height / 26, width / (MIN_COLUMNS * 0.6 + 2.6)));
  const lineHeight = Math.round(size * 1.32);
  const pad = Math.round(size * 1.1);
  const bar = Math.round(size * 1.7);
  context.fillStyle = SCREEN_BACKGROUND;
  context.fillRect(0, 0, width, height);

  // The title bar, with the three dots no one ever clicks.
  context.fillStyle = '#1f1303';
  context.fillRect(0, 0, width, bar);
  ['#a06a00', '#a06a00', '#a06a00'].forEach((color, index) => {
    context.fillStyle = color;
    context.beginPath();
    context.arc(pad + index * size * 1.2, bar / 2, size * 0.33, 0, Math.PI * 2);
    context.fill();
  });
  context.font = `${Math.round(size * 0.8)}px ${FONT}`;
  context.fillStyle = COLORS.muted;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(
    `${PROMPT.replace(/[:$ ]+$/, '')} — brsh — ${focused ? 'typing' : 'click to type'}`,
    width / 2,
    bar / 2,
  );

  context.font = `${size}px ${FONT}`;
  // Phosphor bleeds a little.
  context.shadowColor = 'rgba(255, 170, 0, 0.55)';
  context.shadowBlur = size * 0.35;
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
  const charWidth = context.measureText('M').width;
  const columns = Math.floor((width - pad * 2) / charWidth);

  // Wrap every line into rows of coloured spans that fit the width, between words where it can.
  type Row = { text: string; color: string; action?: ScreenAction }[];
  const rows: Row[] = [];
  const wrap = (spans: readonly Span[]) => {
    let row: Row = [];
    let used = 0;
    /** On a row this line wrapped onto, where leading spaces are dropped. */
    let wrapped = false;
    // Rows a line wraps onto keep its indent, so wrapped prose lines up under itself.
    const indent = Math.min(/^ */.exec(spans[0]?.text ?? '')![0].length, Math.floor(columns / 3));
    const next = () => {
      rows.push(row);
      row = indent ? [{ text: ' '.repeat(indent), color: COLORS.plain }] : [];
      used = indent;
      wrapped = true;
    };
    for (const { text, tone, action } of spans)
      for (const word of text.split(/(\s+)/)) {
        if (!word) continue;
        const blank = /^\s+$/.test(word);
        // A word that doesn't fit starts the next row, unless it is longer than a row anyway.
        if (!blank && used > 0 && used + word.length > columns && word.length <= columns) next();
        if (blank && wrapped && used === indent) continue;
        let rest = word;
        while (rest.length) {
          const piece = rest.slice(0, columns - used);
          // The words of one clickable span stay one piece on a row, so it lights up whole.
          const last = row.at(-1);
          if (action && last?.action === action && last.color === COLORS[tone]) last.text += piece;
          else row.push({ text: piece, color: COLORS[tone], action });
          used += piece.length;
          rest = rest.slice(piece.length);
          if (used >= columns) next();
        }
      }
    rows.push(row);
  };
  /** The prompt line wraps by character, so the cursor lands where it is typed. */
  const wrapInput = (text: string, cursorAt: number) => {
    const start = rows.length;
    for (let at = 0; at === 0 || at < text.length; at += columns) {
      const chunk = text.slice(at, at + columns);
      const row: Row = [];
      const promptEnd = Math.max(0, Math.min(chunk.length, PROMPT.length - at));
      if (promptEnd) row.push({ text: chunk.slice(0, promptEnd), color: COLORS.prompt });
      if (chunk.length > promptEnd) row.push({ text: chunk.slice(promptEnd), color: COLORS.plain });
      rows.push(row);
    }
    if (cursorAt >= rows.length * columns - start * columns) rows.push([]);
    return { cursorRow: start + Math.floor(cursorAt / columns), cursorColumn: cursorAt % columns };
  };
  // Where each line's rows start, to find the pinned command's.
  let pinnedRow = 0;
  terminal.lines.forEach((entry, index) => {
    if (index === terminal.pinned) pinnedRow = rows.length;
    wrap(entry);
  });
  // The picker: a heading, side projects then work, a numbered row each, and how to use it.
  const pickerRows = new Map<number, number>();
  const { menu } = terminal;
  if (menu) {
    const fit = (text: string, length: number) =>
      text.length > length ? `${text.slice(0, length - 1)}…` : text.padEnd(length);
    if (menu.kind === 'tracks') {
      // The mixtape: a row a track, the one playing marked, and the keys.
      rows.push([{ text: 'mixtape · side A', color: COLORS.accent }]);
      menu.ids.forEach((title, index) => {
        const chosen = index === menu.selected;
        const playing = index === terminal.playing;
        pickerRows.set(rows.length, index);
        rows.push([
          {
            text: `${chosen ? '▶' : ' '} ${index + 1}  ${fit(title, 24)} `,
            color: chosen ? SCREEN_BACKGROUND : COLORS.plain,
          },
          { text: playing ? '♪ playing' : '', color: chosen ? SCREEN_BACKGROUND : COLORS.ok },
        ]);
      });
      rows.push([{ text: '↑↓ choose · enter play · s stop · esc close', color: COLORS.muted }]);
    }
    if (menu.kind === 'projects') rows.push([{ text: 'projects', color: COLORS.accent }]);
    let group = '';
    if (menu.kind === 'projects')
      menu.ids.forEach((id, index) => {
        const project = PROJECTS.find((entry) => entry.id === id)!;
        if (project.kind !== group) {
          group = project.kind;
          rows.push([{ text: group === 'work' ? 'work/' : 'side projects/', color: COLORS.ok }]);
        }
        const chosen = index === menu.selected;
        const number = String(index + 1).padStart(Math.max(2, String(menu.ids.length).length));
        // A project built on another sits under it, as its branch.
        const title = project.series ? `└ ${fit(project.title, 18)}` : fit(project.title, 20);
        const head = `${chosen ? '▶' : ' '}${number}  ${title} `;
        pickerRows.set(rows.length, index);
        rows.push([
          { text: head, color: chosen ? SCREEN_BACKGROUND : COLORS.plain },
          {
            text: fit(
              project.confidential ? 'private' : project.tagline,
              Math.max(0, columns - head.length),
            ),
            color: chosen ? SCREEN_BACKGROUND : COLORS.muted,
          },
        ]);
      });
    if (menu.kind === 'projects')
      rows.push([
        { text: `↑↓ choose · enter open · 1-${menu.ids.length} · esc close`, color: COLORS.muted },
      ]);
  }
  const cursor = menu
    ? { cursorRow: -1, cursorColumn: 0 }
    : wrapInput(PROMPT + terminal.input, PROMPT.length + terminal.cursor);
  const hits: ScreenHit[] = [];

  // The bar along the bottom takes the scrollback's last rows. It sits clear of the screen's
  // bottom edge, which the bezel's lip hides.
  const footer = Math.round(bar * 1.15);
  const lip = Math.round(bar * 0.9);
  const visible = Math.floor((height - bar - footer - lip - pad * 1.2) / lineHeight);
  // The latest rows, unless the last command's output runs longer than the screen: then from the
  // command, scrolled on by the reader, within the scrollback.
  const last = Math.max(0, rows.length - visible);
  const start = Math.min(last, terminal.pinned === null ? last : pinnedRow);
  const first = Math.max(0, Math.min(last, start + terminal.scroll));
  terminal.scroll = first - start;
  for (let index = first; index < rows.length; index++) {
    const y = bar + pad * 0.6 + (index - first + 1) * lineHeight - (lineHeight - size) / 2;
    const item = pickerRows.get(index);
    if (item !== undefined) {
      const top = y - size * 1.02;
      hits.push({ index: item, top, bottom: top + lineHeight, left: 0, right: width });
      // The highlighted row is drawn inverted, as a selection bar.
      if (menu && item === menu.selected) {
        context.save();
        context.shadowBlur = 0;
        context.fillStyle = COLORS.plain;
        context.fillRect(pad * 0.6, top, width - pad * 1.2, lineHeight);
        context.restore();
      }
    }
    let x = pad;
    for (const piece of rows[index]) {
      const span = piece.text.length * charWidth;
      if (piece.action) {
        const top = y - size * 1.02;
        hits.push({
          top,
          bottom: top + lineHeight,
          left: x,
          right: x + span,
          action: piece.action,
        });
        context.save();
        context.shadowBlur = 0;
        context.fillStyle = piece.color;
        // Lit while pointed at, underlined otherwise: it is a link.
        if (terminal.isHovered(piece.action, x, top)) context.fillRect(x, top, span, lineHeight);
        else context.fillRect(x, y + size * 0.18, span, Math.max(1, size * 0.07));
        context.restore();
      }
      context.fillStyle = terminal.isHovered(piece.action, x, y - size * 1.02)
        ? SCREEN_BACKGROUND
        : piece.color;
      context.fillText(piece.text, x, y);
      x += span;
    }
    if (index === cursor.cursorRow && (blink || !focused)) {
      context.fillStyle = focused ? 'rgba(255, 190, 40, 0.9)' : 'rgba(255, 190, 40, 0.35)';
      context.fillRect(
        pad + cursor.cursorColumn * charWidth,
        y - size * 0.85,
        charWidth,
        size * 1.05,
      );
    }
  }
  // When the output runs on below the screen, a button in the title bar's corner scrolls on.
  if (first < last) {
    context.font = `${Math.round(size * 0.8)}px ${FONT}`;
    context.textAlign = 'right';
    context.textBaseline = 'middle';
    const label = '▼ more';
    const labelWidth = context.measureText(label).width;
    const lit = terminal.hovered?.action === 'more';
    const left = width - pad - labelWidth - size * 0.4;
    const top = bar * 0.15;
    context.fillStyle = lit ? COLORS.plain : 'rgba(255, 176, 0, 0.16)';
    context.fillRect(left, top, labelWidth + size * 0.8, bar * 0.7);
    context.fillStyle = lit ? SCREEN_BACKGROUND : COLORS.accent;
    context.fillText(label, width - pad, bar / 2);
    hits.push({
      top,
      bottom: top + bar * 0.7,
      left,
      right: width - pad + size * 0.4,
      action: 'more',
    });
    context.textAlign = 'left';
    context.textBaseline = 'alphabetic';
    context.font = `${size}px ${FONT}`;
  }

  // The bar: a button for each place to go, as on an old program's function-key row.
  context.shadowBlur = 0;
  context.fillStyle = '#1f1303';
  context.fillRect(0, height - footer - lip, width, footer + lip);
  context.font = `${Math.round(size * 0.85)}px ${FONT}`;
  context.textBaseline = 'middle';
  const gap = size * 0.5;
  const labels = SCREEN_BAR.map((item) => ({
    ...item,
    width: context.measureText(item.label).width + gap * 2,
  }));
  const total = labels.reduce((sum, item) => sum + item.width, 0) + gap * (labels.length - 1);
  let at = Math.max(pad * 0.6, (width - total) / 2);
  const middle = height - lip - footer / 2;
  for (const item of labels) {
    const top = middle - size * 0.75;
    const lit = terminal.isHovered(item.action, at, top);
    context.fillStyle = lit ? COLORS.plain : 'rgba(255, 176, 0, 0.12)';
    context.fillRect(at, top, item.width, size * 1.5);
    context.fillStyle = lit ? SCREEN_BACKGROUND : COLORS.plain;
    context.fillText(item.label, at + gap, middle);
    hits.push({
      top,
      bottom: top + size * 1.5,
      left: at,
      right: at + item.width,
      action: item.action,
    });
    at += item.width + gap;
  }
  context.textBaseline = 'alphabetic';

  // Scanlines and the darker corners of a curved tube.
  context.shadowBlur = 0;
  context.fillStyle = 'rgba(0, 0, 0, 0.22)';
  for (let y = 0; y < height; y += 4) context.fillRect(0, y, width, 2);
  const tube = context.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.35,
    width / 2,
    height / 2,
    Math.hypot(width, height) * 0.58,
  );
  tube.addColorStop(0, 'rgba(0, 0, 0, 0)');
  tube.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
  context.fillStyle = tube;
  context.fillRect(0, 0, width, height);
  return hits;
}
