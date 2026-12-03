import { LINKS } from './content.ts';
import { DESK_BRICKS } from './desk/scene-units.ts';

/** For whoever opens DevTools: a brick, a hello, and where the source lives. */
export function greet() {
  const source = LINKS.find((link) => link.label === 'source')?.url;
  const brick = ['  ▄▄ ▄▄ ▄▄ ▄▄', ' ████████████', ' ████████████'].join('\n');
  console.log(`%c${brick}`, 'color:#e4741c;font-family:monospace;line-height:1.1');
  console.log(
    `%cOh hi, fellow DevTools opener.%c\nThis desk is ${DESK_BRICKS.length} bricks, and the brick engine checks every stud of it before it renders.` +
      (source ? `\nCurious how? It is all open source: ${source}` : '') +
      '\nTry ?plain for the reader view.',
    'font-weight:700;font-size:13px',
    'color:inherit',
  );
}
