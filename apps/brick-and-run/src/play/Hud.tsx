import { Key, useUsingPad } from '@brick-workshop/game/input-hint.tsx';
import { BLUEPRINTS } from './build.ts';
import type { City } from './city.tsx';
import { MAX_HEAT } from './heat.ts';
import { JOBS, LOST_BRICKS, howTo } from './jobs.ts';
import type { Step } from './jobs.ts';
import type { HudState } from './run/useHud.ts';
import type { Run } from './run/useRun.ts';
import { STORY } from './story.ts';
import { offersAt, venueById } from './trade.ts';
import type { Offer, Venue } from './trade.ts';
import type { RadioState } from './useRadio.tsx';
import { FISTS, WEAPONS } from './weapons.ts';

/** Everything on the screen while playing: what to do, who is after you, what is in hand and what it costs. */
export function Hud({
  run,
  hud,
  goal,
  city,
  radio,
}: {
  run: Run;
  hud: HudState['hud'];
  goal: Step | null;
  city: City;
  radio: RadioState;
}) {
  const {
    active,
    bricks,
    card,
    carried,
    counter,
    dark,
    drawing,
    driving,
    hops,
    owned,
    studs,
    weapon,
  } = run;
  const venue = counter && venueById(counter.id);
  const offers = venue
    ? offersAt(venue, { studs, carried, owned, tills: new Map([[venue.id, hud.till]]) })
    : [];
  return (
    <>
      {(dark || hops > 0) && (
        <div key={dark ? 'dark' : hops} className={dark ? 'hop dark' : 'hop'} aria-hidden />
      )}
      {/* What to do, who is after you and what just happened, one under the other. */}
      <div className="run-top">
        {active && goal && (
          <JobCard
            // Anew for every step, so that each comes in where it is seen.
            key={`${active.job.id}${active.progress.step}`}
            driving={driving !== null}
            away={hud.away}
            icon={active.job.icon}
            name={active.job.name}
            step={goal}
            left={hud.left}
            heat={hud.level}
            meter={hud.meter}
          />
        )}
        {!active && city.overlay}
        {!active && !city.overlay && hud.line && (
          <div className="job-card plain" role="status">
            <span aria-hidden>🚇</span>
            <div>
              <small>Brickami Metro</small>
              <strong>{hud.line}</strong>
            </div>
          </div>
        )}
        {hud.level > 0 && (
          <div className={hud.cooling ? 'heat cooling' : 'heat'} role="status">
            <span aria-label={`Heat ${hud.level} of ${MAX_HEAT}`}>
              {Array.from({ length: MAX_HEAT }, (_, i) => (
                <i key={i} className={i < hud.level ? 'on' : undefined} />
              ))}
            </span>
            <strong>
              {hud.held > 0
                ? 'Move! They are pulling!'
                : hud.cooling
                  ? 'Lying low…'
                  : ['', 'Separators!', 'On foot, too!', 'Roads are blocked!', 'Get under cover!'][
                      hud.level
                    ]}
            </strong>
            {hud.held > 0 && <em style={{ width: `${hud.held * 100}%` }} />}
          </div>
        )}
        {radio.card}
        {card && (
          <div key={card.title + card.text} className={`run-card ${card.tone}`} role="status">
            <strong>{card.title}</strong>
            <span>{card.text}</span>
          </div>
        )}
      </div>
      {hud.health < 1 && (
        <div className={hud.health < 0.35 ? 'grip health low' : 'grip health'} role="status">
          <strong>Holding together</strong>
          <span>
            <i style={{ width: `${hud.health * 100}%` }} />
          </span>
        </div>
      )}
      {hud.wear > 0 && (
        <div className={hud.burning ? 'grip burning' : 'grip'} role="status">
          <strong>{hud.burning ? 'Get out!' : 'Clutch power'}</strong>
          <span>
            <i style={{ width: `${(1 - hud.wear) * 100}%` }} />
          </span>
        </div>
      )}
      {driving === null && venue && (
        <Counter venue={venue} offers={offers} index={counter.index} studs={studs} />
      )}
      {driving === null && !venue && drawing !== null && (
        <Drawing index={drawing} bricks={bricks} no={hud.no} />
      )}
      {driving === null && !venue && drawing === null && (
        <>
          {weapon.kind !== 'swing' && <div className="sight" aria-hidden />}
          <div className={`in-hand ${weapon.rarity}`} role="status">
            <strong>{weapon.name}</strong>
            <span>
              {weapon.ammo ? `${carried.get(weapon.id) ?? 0} left · ` : ''}
              <UseHint />{' '}
              {weapon === FISTS
                ? 'punch'
                : { swing: 'swing', shoot: 'fire', throw: 'throw' }[weapon.kind]}{' '}
              · <Key k="B" pad="LT" /> build
              {carried.size > 0 && (
                <>
                  {' '}
                  · <Key k="Q" pad="RB" /> next
                </>
              )}
            </span>
          </div>
        </>
      )}
    </>
  );
}

/** The lines in the corner: studs, and how much of everything has been done. */
export function Tally({ run, city }: { run: Run; city: City }) {
  const { studs, bricks, done, found, carried } = run;
  return (
    <span className="studs">
      {studs.toLocaleString()} studs · {bricks} bricks
      <br />
      story {STORY.filter(({ id }) => done.has(id)).length}/{STORY.length} · jobs{' '}
      {JOBS.filter(({ id }) => done.has(id)).length}/{JOBS.length} · lost bricks {found.size}/
      {LOST_BRICKS.length} · weapons {carried.size}/{WEAPONS.length - 1}
      <br />
      {city.status}
    </span>
  );
}

/** What is on offer at the marker stood in, the one picked and those either side of it. */
function Counter({
  venue,
  offers,
  index,
  studs,
}: {
  venue: Venue;
  offers: readonly Offer[];
  index: number;
  studs: number;
}) {
  const from = Math.max(0, Math.min(index - 2, offers.length - 5));
  const pad = useUsingPad();
  return (
    <div className="counter" role="status">
      <header>
        <strong>
          {venue.icon} {venue.name}
        </strong>
        <span>{studs.toLocaleString()} studs</span>
      </header>
      <ul>
        {offers.slice(from, from + 5).map((offer, i) => (
          <li
            key={offer.id}
            className={[from + i === index ? 'picked' : '', offer.no ? 'no' : ''].join(' ')}
          >
            <span>
              {offer.name}
              <small>{offer.no ?? offer.detail}</small>
            </span>
            {offer.price > 0 && !offer.full && <b>{offer.price}</b>}
            {offer.free && <b>free</b>}
          </li>
        ))}
      </ul>
      <footer>
        <kbd>{pad ? 'RT' : 'G'}</kbd> {pad ? '' : 'or click '}to take it
        {offers.length > 1 && (
          <>
            {' '}
            · <kbd>{pad ? 'LB' : 'Q'}</kbd> {pad ? <kbd>RB</kbd> : 'or wheel'} to choose
          </>
        )}
      </footer>
    </div>
  );
}

/** What is being built, what it takes, and why it cannot go there. */
function Drawing({ index, bricks, no }: { index: number; bricks: number; no: string }) {
  const pad = useUsingPad();
  return (
    <div className="counter" role="status">
      <header>
        <strong>🧱 Building</strong>
        <span>{bricks} bricks</span>
      </header>
      <ul>
        {BLUEPRINTS.map(({ id, name, detail, pieces }, i) => (
          <li
            key={id}
            className={[i === index ? 'picked' : '', pieces.length > bricks ? 'no' : ''].join(' ')}
          >
            <span>
              {name}
              <small>{(i === index && no) || detail}</small>
            </span>
            <b>{pieces.length}</b>
          </li>
        ))}
      </ul>
      <footer>
        <kbd>{pad ? 'RT' : 'G'}</kbd> {pad ? '' : 'or click '}to build ·{' '}
        <kbd>{pad ? 'RB' : 'Q'}</kbd> next · <kbd>{pad ? 'LT' : 'B'}</kbd> done
      </footer>
    </div>
  );
}

/** What to press to use what is in hand. */
function UseHint() {
  return useUsingPad() ? (
    <>
      <kbd>RT</kbd> to
    </>
  ) : (
    <>
      <kbd>G</kbd> or click to
    </>
  );
}

function JobCard({
  icon,
  name,
  step,
  left,
  heat,
  meter,
  driving,
  away,
}: {
  icon: string;
  name: string;
  step: Step;
  left: number | null;
  heat: number;
  meter: number;
  driving: boolean;
  /** How a tail is going, by how far off it is. */
  away: string;
}) {
  const label = step.kind && METERS[step.kind];
  return (
    <div className="job-card" role="status">
      <span aria-hidden>{icon}</span>
      <div>
        <small>{name}</small>
        <strong>{step.clean && heat > 0 ? 'Shake off the Separators first' : step.text}</strong>
        <em className={away ? 'warn' : undefined}>{away || howTo(step, { driving, heat })}</em>
        {label && (
          <div className={step.kind === 'tail' && meter > 0.5 ? 'meter low' : 'meter'}>
            <small>{label}</small>
            <span>
              <i style={{ width: `${(step.kind === 'guard' ? 1 - meter : meter) * 100}%` }} />
            </span>
          </div>
        )}
      </div>
      {left !== null && <time className={left <= 10 ? 'late' : undefined}>{left}</time>}
    </div>
  );
}

/** What the bar on a job's card stands for, by the kind of step. */
const METERS: Record<NonNullable<Step['kind']>, string> = {
  tail: 'Suspicion',
  stop: 'Damage',
  guard: 'Holding together',
  hold: 'Nearly there',
  fight: 'In pieces',
};
