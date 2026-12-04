import { LINKS, PERSON, PROJECTS, chaptersOf } from '../content.ts';

const GROUPS = [
  { kind: 'side', title: 'Side projects' },
  { kind: 'work', title: 'Work' },
] as const;

/**
 * The whole site as plain HTML. It is always in the page, for screen readers and search engines;
 * `visible` shows it as the reader view, for anyone who would rather skip the bricks.
 */
export function Plain({ visible, onDesk }: { visible: boolean; onDesk?: () => void }) {
  return (
    <main className={visible ? 'plain' : 'sr-only'} id="content">
      <h1>{PERSON.name}</h1>
      <p className="lead">
        {PERSON.role} · {PERSON.location}
      </p>
      <section aria-labelledby="about">
        <h2 id="about">About</h2>
        {PERSON.about.map((text) => (
          <p key={text}>{text}</p>
        ))}
      </section>
      {GROUPS.map((group) => {
        // A series' projects are listed in it, after the one they are built on.
        const projects = PROJECTS.filter(
          (project) => project.kind === group.kind && !project.series,
        );
        if (!projects.length) return null;
        return (
          <section key={group.kind} aria-labelledby={`projects-${group.kind}`}>
            <h2 id={`projects-${group.kind}`}>{group.title}</h2>
            {projects.map((project) => {
              const open = !project.confidential;
              return (
                <article key={project.id}>
                  <h3>
                    {project.url && open ? (
                      <a href={project.url}>{project.title}</a>
                    ) : (
                      project.title
                    )}{' '}
                    <small>
                      {[
                        project.year,
                        project.kind === 'work' && project.client,
                        project.confidential && 'private',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </h3>
                  <p>{project.tagline}</p>
                  {project.shot &&
                    open &&
                    // Hidden, the screenshot is only its description: a 1px box counts as on
                    // screen, so even a lazy image would download with the desk.
                    (!visible ? (
                      <span role="img" aria-label={project.shot.alt} />
                    ) : (
                      <img
                        className="plain-shot"
                        src={project.shot.src}
                        alt={project.shot.alt}
                        width={project.shot.width}
                        height={project.shot.height}
                        loading="lazy"
                      />
                    ))}
                  <ol>
                    {project.steps.map((step) => (
                      <li key={step.title}>
                        <strong>{step.title}.</strong> {step.body}
                      </li>
                    ))}
                  </ol>
                  <p className="stack">{project.stack.join(', ')}</p>
                  {chaptersOf(project.id).length > 0 && (
                    <section aria-label={`Built with ${project.title}`}>
                      <h4>Built with it</h4>
                      {chaptersOf(project.id).map((part) => (
                        <article key={part.id}>
                          <h5>{part.url ? <a href={part.url}>{part.title}</a> : part.title}</h5>
                          <p>{part.tagline}</p>
                          <ul>
                            {part.steps.map((step) => (
                              <li key={step.title}>
                                <strong>{step.title}.</strong> {step.body}
                              </li>
                            ))}
                          </ul>
                        </article>
                      ))}
                    </section>
                  )}
                </article>
              );
            })}
          </section>
        );
      })}
      <section aria-labelledby="links">
        <h2 id="links">Say hi</h2>
        <ul>
          {LINKS.map((link) => (
            <li key={link.url}>
              <a href={link.url}>
                {link.url.startsWith('mailto:') ? link.url.slice('mailto:'.length) : link.label}
              </a>
            </li>
          ))}
        </ul>
      </section>
      <p className="credits">
        Built with bricks from the <a href="https://www.ldraw.org">LDraw</a> parts library (
        <a href="/ldraw/CAreadme.txt">licence</a>).
      </p>
      {visible && onDesk && (
        <p>
          <button type="button" onClick={onDesk}>
            ← Back to the desk
          </button>
        </p>
      )}
    </main>
  );
}
