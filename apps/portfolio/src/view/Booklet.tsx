import { useEffect, useRef } from 'react';
import type { CSSProperties } from 'react';
import { chaptersOf } from '../content.ts';
import type { Project, Shot } from '../content.ts';
import { hexOf } from '../desk/box-art.ts';

/** Brick colours for the parts in the inventory, as on a real parts list: one per part. */
const PART_COLORS = ['#c91a09', '#0055bf', '#f2cd37', '#237841', '#fe8a18', '#a0a5a9', '#5a93db'];

/** Dark or light ink, whichever reads on the box's colour. */
function inkOn(hex: string) {
  const [r, g, b] = [1, 3, 5]
    .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Whichever ink stands out more: white against the box, or the box against near-black (#11151c).
  return 1.05 / (light + 0.05) >= (light + 0.05) / (0.0075 + 0.05) ? '#ffffff' : '#11151c';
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
  if (host === 'github.com')
    return { url, label: 'Read the source', caption: `github.com${pathname}` };
  // A project that is gone, kept as its case video.
  if (host.endsWith('youtube.com') || host.endsWith('vimeo.com'))
    return { url, label: 'Watch the case', caption: host.replace(/^www\./, '') };
  return { url, label: 'Open the set', caption: host };
}

/**
 * A project opened from its box: the case study as the set's instruction booklet. A cover in the
 * box's colour, the parts inventory, a page for each step with its parts callout, and the built
 * set at the end.
 */
export function Booklet({
  project,
  chapter,
  onClose,
}: {
  project: Project;
  /** A project built on this one, to open the booklet at its chapter. */
  chapter?: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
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
    if (chapter) element.querySelector(`#chapter-${chapter}`)?.scrollIntoView({ block: 'start' });
    // Opened once, at its cover or its chapter; a later link moves it with the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const chapters = chaptersOf(project.id);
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

      <ol className="steps" aria-label="Steps">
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

      {chapters.length > 0 && (
        <section className="chapters" aria-labelledby="chapters-title">
          <h3 id="chapters-title">Built with it</h3>
          {chapters.map((part) => (
            <Chapter key={part.id} project={part} />
          ))}
        </section>
      )}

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

/**
 * A project built on the booklet's own, as a chapter: its own set number and colour, what it is,
 * its picture, its steps in short, and a way to open it.
 */
function Chapter({ project }: { project: Project }) {
  const color = hexOf(project.color);
  const link = project.url ? linkOf(project.url) : null;
  const colorOf = (part: string) => PART_COLORS[project.stack.indexOf(part) % PART_COLORS.length];
  return (
    <article
      className="chapter"
      id={`chapter-${project.id}`}
      aria-labelledby={`chapter-${project.id}-title`}
      style={{ '--box': color, '--box-ink': inkOn(color) } as CSSProperties}
    >
      <header>
        <span className="set-number">{project.setNumber}</span>
        <h4 id={`chapter-${project.id}-title`}>{project.title}</h4>
      </header>
      <p className="tagline">{project.tagline}</p>
      {project.shot && <Screenshot shot={project.shot} />}
      <ol>
        {project.steps.map((step) => (
          <li key={step.title}>
            <strong>{step.title}.</strong> {step.body}
          </li>
        ))}
      </ol>
      <div className="chapter-foot">
        <ul className="callout" aria-label="Built with">
          {project.stack.map((part) => (
            <li key={part}>
              <PartBrick color={colorOf(part)} />
              <code>{part}</code>
            </li>
          ))}
        </ul>
        {link ? (
          <a className="brick-button small" href={link.url} target="_blank" rel="noreferrer">
            <span>
              {link.label} <span aria-hidden>↗</span>
            </span>
            <small>{link.caption}</small>
          </a>
        ) : (
          <p className="here">You're looking at it.</p>
        )}
      </div>
    </article>
  );
}
