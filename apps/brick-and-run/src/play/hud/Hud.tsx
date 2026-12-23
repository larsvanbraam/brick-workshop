import { DialCard } from '../heists/DialCard.tsx';
import type { Heists } from '../heists/useHeists.ts';
import { HIDDEN_SAFES } from '../../world/places/safes.ts';
import { Sight } from './Sight.tsx';
import { Key, useUsingPad } from '@brick-workshop/game/input-hint.tsx';
import { BLUEPRINTS } from '../building/build.ts';
import type { City } from '../city/city.tsx';
import { MAX_HEAT } from '../police/heat.ts';
import { JOBS, LOST_BRICKS, howTo } from '../jobs/jobs.ts';
import type { Step } from '../jobs/jobs.ts';
import type { HudState } from './useHud.ts';
import type { Run } from '../core/useRun.ts';
import { STORY } from '../jobs/story.ts';
import { offersAt, venueById } from '../trade/trade.ts';
import type { Offer, Venue } from '../trade/trade.ts';
import type { RadioState } from '../radio/useRadio.tsx';
import { FISTS, WEAPONS } from '../fights/weapons.ts';

/** Everything on the screen while playing: what to do, who is after you, what is in hand and what it costs. */
export function Hud({
  run,
  hud,
  goal,
  city,
  radio,
  heists,
}: {
  run: Run;
  hud: HudState['hud'];
  goal: Step | null;
  city: City;
  radio: RadioState;
  heists: Heists;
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
    ? offersAt(venue, {
        studs,
        carried,
        owned,
        armor: hud.armor,
        closet: run.closet,
        tills: new Map([[venue.id, hud.till]]),
      })
    : [];
  return (
    <>
      {(dark || hops > 0) && (
        <div
          key={dark ? String(dark) : hops}
          className={dark ? `hop ${dark === 'dusk' ? 'dusk' : 'dark'}` : 'hop'}
          aria-hidden
        />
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
            {/* The studs say how bad it is; what it means is worth saying once. */}
            <strong
              key={`${hud.level}${hud.cooling}`}
              className={hud.held > 0 ? undefined : 'folds'}
            >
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
        {run.loot > 0 && (
          <div className="loot" role="status">
            💰 <strong>{run.loot.toLocaleString()}</strong> in the bag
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
      <Gauges health={hud.health} armor={hud.armor} grip={driving === null ? null : 1 - hud.wear} />
      {hud.burning && (
        <div className="grip burning" role="status">
          <strong>Get out!</strong>
        </div>
      )}
      {driving === null && venue && (
        <Counter venue={venue} offers={offers} index={counter.index} studs={studs} />
      )}
      {driving === null && !venue && heists.at && <DialCard heists={heists} />}
      {driving === null && !venue && !heists.at && drawing !== null && (
        <Drawing index={drawing} bricks={bricks} no={hud.no} />
      )}
      {driving === null && !venue && !heists.at && drawing === null && (
        <>
          {weapon.kind !== 'swing' && <Sight />}
          <div
            // Anew for each weapon, so that it is introduced again.
            key={weapon.id}
            className={`in-hand ${weapon.rarity}${weapon.ammo ? '' : ' brief'}`}
            role="status"
          >
            <strong>
              {weapon.name}
              {weapon.ammo ? <b>{carried.get(weapon.id) ?? 0}</b> : null}
            </strong>
            <span className="folds">
              <UseHint />{' '}
              {weapon === FISTS
                ? 'punch'
                : { swing: 'swing', shoot: 'fire', throw: 'throw' }[weapon.kind]}{' '}
              {weapon.kind !== 'swing' && (
                <>
                  · <Key k="right click" pad="LT" /> aim{' '}
                </>
              )}
              · <Key k="B" pad="D-pad ◂" /> build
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

/** The gauges' circle, in the drawing's own units, and how much of it each side takes up. */
const DIAL = { middle: 60, radius: 56.5, from: 28, to: 152 } as const;
/** A stretch of the circle, in degrees clockwise from its foot. */
function arc(from: number, to: number) {
  const at = (degrees: number) => {
    const angle = (degrees * Math.PI) / 180;
    const { middle, radius } = DIAL;
    return `${(middle - Math.sin(angle) * radius).toFixed(2)} ${(middle + Math.cos(angle) * radius).toFixed(2)}`;
  };
  const { radius } = DIAL;
  return `M ${at(from)} A ${radius} ${radius} 0 0 ${to > from ? 1 : 0} ${at(to)}`;
}
const [LEFT, RIGHT] = [arc(DIAL.from, DIAL.to), arc(-DIAL.from, -DIAL.to)];

/**
 * Round the map: up its left side how much of the player still holds together, up its right what is between
 * them and harm. That is the car while they drive one, and their armor on foot. Each is only there once
 * there is something to say.
 */
function Gauges({
  health,
  armor,
  grip,
}: {
  health: number;
  armor: number;
  /** How much of the car is left, or null on foot. */
  grip: number | null;
}) {
  return (
    <svg className="gauges" viewBox="0 0 120 120" role="status" aria-label="Health and armor">
      {health < 1 && <Gauge name="health" path={LEFT} much={health} low={health < 0.35} />}
      {grip === null
        ? armor > 0 && <Gauge name="armor" path={RIGHT} much={armor} />
        : grip < 1 && <Gauge name="car" path={RIGHT} much={grip} low={grip < 0.35} />}
    </svg>
  );
}

const Gauge = ({
  name,
  path,
  much,
  low = false,
}: {
  name: string;
  path: string;
  much: number;
  low?: boolean;
}) => (
  <g className={low ? `${name} low` : name}>
    <path className="track" d={path} />
    <path className="left" d={path} pathLength={100} strokeDasharray={`${much * 100} 200`} />
  </g>
);

/** The corner: studs, which is all anybody ever asks about. */
export const Purse = ({ studs }: { studs: number }) => (
  <span className="studs" key={studs}>
    {studs.toLocaleString()} studs
  </span>
);

/** All there is to do in Brickami and how much of it is done, for the menu. */
export function progressOf({ done, found, carried, cracked }: Run, city: City) {
  const count = (jobs: readonly { id: string }[]) => jobs.filter(({ id }) => done.has(id)).length;
  return [
    { name: 'Story', done: count(STORY), of: STORY.length },
    { name: 'Jobs', done: count(JOBS), of: JOBS.length },
    ...city.progress,
    { name: 'Hidden safes', done: cracked.size, of: HIDDEN_SAFES.length },
    { name: 'Lost bricks', done: found.size, of: LOST_BRICKS.length },
    { name: 'Weapons', done: carried.size, of: WEAPONS.length - 1 },
  ];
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
  const tip = howTo(step, { driving, heat });
  return (
    <div className="job-card" role="status">
      <span aria-hidden>{icon}</span>
      <div>
        <small className="folds">{name}</small>
        <strong>{step.clean && heat > 0 ? 'Shake off the Separators first' : step.text}</strong>
        {/* A tip is read once; a warning stays for as long as it is true. */}
        <em key={away || tip} className={away ? 'warn' : 'folds'}>
          {away || tip}
        </em>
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
