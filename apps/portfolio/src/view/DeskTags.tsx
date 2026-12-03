import { useEffect, useRef } from 'react';
import { piecesIn } from '../desk/scene-units.ts';
import { HOTSPOTS } from './DeskScene.tsx';
import type { Hotspot } from './DeskScene.tsx';
import type { DeskRemote } from './desk-remote.ts';

const TAGGED = HOTSPOTS.filter((hotspot) => !hotspot.tagless);

/**
 * A tag on each thing on the desk that does something, as real buttons over the canvas: Tab goes
 * through them (and shows them all while it does), Enter picks one, and a screen reader hears
 * what each is. They also show for a moment once the desk stands, and when a finger taps the
 * desk's empty space, so it is clear what can be clicked.
 */
export function DeskTags({
  remote,
  shown,
  onPick,
}: {
  remote: DeskRemote;
  /** Shown to everyone for now, not only while one has keyboard focus. */
  shown: boolean;
  onPick: (hotspot: Hotspot) => void;
}) {
  const tags = useRef(new Map<string, HTMLButtonElement>());
  // Each tag follows its thing as the camera moves: positioned directly, not through React.
  useEffect(() => {
    let frame = 0;
    const place = () => {
      for (const [id, tag] of tags.current) {
        const at = remote.anchors.get(id);
        tag.hidden = !at;
        if (at) tag.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -50%)`;
      }
      frame = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [remote]);
  return (
    <div
      className={`desk-tags ${shown ? 'shown' : ''}`}
      role="group"
      aria-label="Things on the desk"
    >
      {TAGGED.map((hotspot) => (
        <button
          key={hotspot.id}
          type="button"
          className="desk-tag"
          aria-label={hotspot.label}
          ref={(tag) => {
            if (tag) tags.current.set(hotspot.id, tag);
            else tags.current.delete(hotspot.id);
          }}
          onFocus={() => remote.hover(hotspot.id)}
          onBlur={() => remote.hover(null)}
          onPointerEnter={() => remote.hover(hotspot.id)}
          onPointerLeave={() => remote.hover(null)}
          onClick={() => {
            remote.pick(hotspot.id);
            onPick(hotspot);
          }}
        >
          {/* A dot marks it; its name shows only on the one pointed at or focused. */}
          <span className="desk-tag-dot" aria-hidden />
          <span className="desk-tag-label">
            <span>{hotspot.label}</span>
            {/* What the inspector would say, shown while it has focus. */}
            <code aria-hidden>
              {hotspot.selector} · {piecesIn(hotspot.box)} pieces
            </code>
          </span>
        </button>
      ))}
    </div>
  );
}
