import { COLORS } from '@brick-workshop/engine';
import type { Project } from '../content.ts';

/** A colour code from the parts library as a CSS hex colour. */
export const hexOf = (code: number) => COLORS.find((color) => color.id === code)?.hex ?? '#888888';

/** The front of a project's box, as on a real set: a coloured band, the set number and name. */
export function drawBoxArt(canvas: HTMLCanvasElement, project: Project, color: number) {
  const context = canvas.getContext('2d')!;
  const { width, height } = canvas;
  const base = hexOf(color);
  context.fillStyle = base;
  context.fillRect(0, 0, width, height);
  // Diagonal stripes for the box-art feel.
  context.save();
  context.globalAlpha = 0.12;
  context.fillStyle = '#ffffff';
  for (let x = -height; x < width; x += height * 0.5) {
    context.beginPath();
    context.moveTo(x, height);
    context.lineTo(x + height * 0.25, height);
    context.lineTo(x + height * 0.25 + height, 0);
    context.lineTo(x + height, 0);
    context.fill();
  }
  context.restore();
  const unit = height / 10;
  // The black band along the top with the set number and age.
  context.fillStyle = '#11151c';
  context.fillRect(0, 0, width, unit * 2.6);
  context.font = `700 ${unit * 1.4}px "IBM Plex Sans", system-ui, sans-serif`;
  context.textBaseline = 'middle';
  context.fillStyle = '#ffffff';
  context.textAlign = 'left';
  context.fillText(project.setNumber, unit * 0.6, unit * 1.3);
  context.textAlign = 'right';
  context.font = `600 ${unit * 0.95}px "IBM Plex Sans", system-ui, sans-serif`;
  context.fillText(`${project.year} · ${project.pieces}`, width - unit * 0.6, unit * 1.3);
  // The name, on a white plate.
  context.textAlign = 'left';
  context.font = `800 ${unit * 2.3}px "IBM Plex Sans", system-ui, sans-serif`;
  const name = project.title.toUpperCase();
  const nameWidth = context.measureText(name).width;
  context.fillStyle = 'rgba(255, 255, 255, 0.94)';
  context.fillRect(unit * 0.5, unit * 3.6, nameWidth + unit * 1.2, unit * 3.1);
  context.fillStyle = '#11151c';
  context.fillText(name, unit * 1.1, unit * 5.2);
  context.font = `500 ${unit * 0.95}px "JetBrains Mono", Menlo, monospace`;
  context.fillStyle = 'rgba(255, 255, 255, 0.92)';
  context.fillText(project.stack.join(' · '), unit * 0.6, unit * 8.4);
}
