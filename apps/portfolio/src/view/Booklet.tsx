import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Group } from 'three';
import type { Project, Shot } from '../content.ts';
import { hexOf } from '../desk/box-art.ts';
import { bookletModel } from '../desk/booklet-models.ts';
import { BookletBuild } from './BookletBuild.tsx';
import { sound } from '../audio/sfx.ts';

/**
 * The page being read: the last step whose top has scrolled past a line a third of the way down
 * what is left under the model, or the last one once the booklet is scrolled to its end.
 */
function readingPage(dialog: HTMLElement, steps: HTMLElement, viewer: HTMLElement | null) {
  const items = [...steps.children] as HTMLElement[];
  if (!items.length) return 0;
  if (dialog.scrollTop + dialog.clientHeight >= dialog.scrollHeight - 4) return items.length - 1;
  const frame = dialog.getBoundingClientRect();
  const top = viewer ? viewer.getBoundingClientRect().bottom : frame.top;
  const line = top + (frame.bottom - top) / 3;
  let page = 0;
  items.forEach((item, at) => {
    if (item.getBoundingClientRect().top < line) page = at;
  });
  return page;
}

/** Brick colours for the parts in the inventory, as on a real parts list: one per part. */
const PART_COLORS = ['#c91a09', '#0055bf', '#f2cd37', '#237841', '#fe8a18', '#a0a5a9', '#5a93db'];

/** Dark or light ink, whichever reads on the box's colour. */
function inkOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55 ? '#11151c' : '#ffffff';
}

/** A part as a small brick: two studs on top, in its colour. */
function PartBrick({ color }: { color: string }) {
  return <span className="part-brick" style={{ '--part': color } as CSSProperties} aria-hidden />;
}

/** A screenshot, opening full size in a new tab. The cover's loads at once, the steps' as they near. */
function Screenshot({ shot, eager = false }: { shot: Shot; eager?: boolean }) {
  return (
    <a className="shot" href={shot.src} target="_blank" rel="noreferrer">
      <img
        src={shot.src}
        alt={shot.alt}
        width={shot.width}
        height={shot.height}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
      />
    </a>
  );
}

/** The finish's link: the live project, or its source when that is all there is. */
function linkOf(url: string) {
  const { host, pathname } = new URL(url);
  return host === 'github.com'
    ? { url, label: 'Read the source', caption: `github.com${pathname}` }
    : { url, label: 'Open the set', caption: host };
}

/**
 * A project opened from its box: the case study as the set's instruction booklet. A cover in the
 * box's colour, the parts inventory, a page for each step with its parts callout, and the built
 * set at the end.
 */
export function Booklet({
  project,
  onClose,
  models,
}: {
  project: Project;
  onClose: () => void;
  /** The baked parts, for the model the booklet builds as it is read. */
  models?: Record<string, Group>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stepList = useRef<HTMLOListElement>(null);
  const viewer = useRef<HTMLDivElement>(null);
  const model = useMemo(
    () => (models ? bookletModel(project.id, project.steps.length) : null),
    [models, project],
  );
  const [page, setPage] = useState(0);
  // The model follows the reading: each step scrolled to adds its pieces, with a page turn.
  useEffect(() => {
    const element = dialog.current;
    const steps = stepList.current;
    if (!model || !element || !steps) return;
    const update = () =>
      setPage((current) => {
        const next = readingPage(element, steps, viewer.current);
        if (next !== current) sound.play('page');
        return next;
      });
    element.addEventListener('scroll', update, { passive: true });
    return () => element.removeEventListener('scroll', update);
  }, [model]);
  // Opened as a modal so focus and Escape work; it is closed by unmounting, not by `close()`,
  // which would fire `onClose` again under StrictMode's double effects.
  // It then takes focus itself, so it opens at its cover: `showModal` would focus the first link,
  // scrolled into view and ringed.
  useEffect(() => {
    const element = dialog.current;
    if (!element || element.open) return;
    element.showModal();
    element.focus({ preventScroll: true });
    element.scrollTop = 0;
  }, []);
  const box = hexOf(project.color);
  const link = project.url && !project.confidential ? linkOf(project.url) : null;
  const shown = (shot?: Shot) => (project.confidential ? undefined : shot);
  const colorOf = (part: string) => PART_COLORS[project.stack.indexOf(part) % PART_COLORS.length];
  const pages = project.steps.length;
  return (
    <dialog
      ref={dialog}
      className="booklet"
      aria-labelledby="booklet-title"
      tabIndex={-1}
      style={{ '--box': box, '--box-ink': inkOn(box) } as CSSProperties}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialog.current) onClose();
      }}
    >
      <header className="cover">
        <div className="cover-band">
          <span className="set-number">{project.setNumber}</span>
          <span className="cover-meta">
            {project.kind === 'work' && (
              <span className="kind">
                {project.client ? `work · ${project.client}` : 'work project'}
              </span>
            )}
            {project.confidential && <span className="kind">private</span>}
            <span>{project.year}</span>
          </span>
        </div>
        <h2 id="booklet-title">
          <span>{project.title}</span>
        </h2>
        <p className="tagline">{project.tagline}</p>
        {/* The picture on the box, with the piece count stuck on its corner. */}
        <div className="box-shot">
          {shown(project.shot) && <Screenshot shot={project.shot!} eager />}
          {project.confidential && (
            <p className="no-shot">Made at work: the screenshots stay at the office.</p>
          )}
          <p className="pieces">
            <strong>{project.pieces}</strong>
          </p>
        </div>
      </header>

      <section className="inventory" aria-labelledby="inventory-title">
        <h3 id="inventory-title">In this box</h3>
        <ul>
          {project.stack.map((part) => (
            <li key={part}>
              <PartBrick color={colorOf(part)} />
              <span className="count">1×</span>
              <code>{part}</code>
            </li>
          ))}
        </ul>
      </section>

      <div className={model ? 'build-along' : undefined}>
        {model && models && (
          <div className="booklet-build" ref={viewer}>
            <BookletBuild model={model} models={models} page={page} />
            <p className="booklet-build-caption">
              <span>
                Step {page + 1}/{pages}
              </span>
              <code>
                planInstructionSteps() → {model.steps.length} steps · {model.assembly.bricks.length}{' '}
                pieces
              </code>
            </p>
          </div>
        )}
        <ol className="steps" aria-label="Steps" ref={stepList}>
          {project.steps.map((step, at) => (
            <li key={step.title} style={{ '--i': at } as CSSProperties}>
              <span className="step-number" aria-hidden>
                {at + 1}
              </span>
              <div>
                {step.uses && step.uses.length > 0 && (
                  <ul className="callout" aria-label="Parts for this step">
                    {step.uses.map((part) => (
                      <li key={part}>
                        <PartBrick color={colorOf(part)} />
                        <code>{part}</code>
                      </li>
                    ))}
                  </ul>
                )}
                <h4>{step.title}</h4>
                <p>{step.body}</p>
                {shown(step.shot) && <Screenshot shot={step.shot!} />}
              </div>
              <span className="page" aria-hidden>
                {at + 1}/{pages}
              </span>
            </li>
          ))}
        </ol>
      </div>

      <footer>
        <p className="complete">
          <span aria-hidden>✓</span> Set complete
        </p>
        <div className="actions">
          {link && (
            <a className="brick-button" href={link.url} target="_blank" rel="noreferrer">
              <span>
                {link.label} <span aria-hidden>↗</span>
              </span>
              <small>{link.caption}</small>
            </a>
          )}
          <button type="button" className="close" onClick={onClose}>
            Close <kbd>esc</kbd>
          </button>
        </div>
      </footer>
    </dialog>
  );
}
