import { memo, useEffect, useRef } from 'react';
import { X } from 'lucide-react';

type Row = [keys: string[], action: string];

const MAC = typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform);
const COMMAND = MAC ? '⌘' : 'Ctrl';

function groups(trackpad: boolean): { title: string; rows: Row[] }[] {
  return [
    {
      title: 'Tools',
      rows: [
        [['V'], 'Select'],
        [['B'], 'Build with the part in hand'],
        [['E'], 'Erase'],
        [['/'], 'Search parts'],
        [['Esc'], 'Back to select, or clear the selection'],
      ],
    },
    {
      title: 'Building',
      rows: [
        [['Click'], 'Place the piece'],
        [['R', '⇧R'], 'Turn it a quarter right or left'],
        [['T', '⇧T'], 'Tip it onto its side'],
        [['[', ']'], 'Slide it along its long side'],
        [['↑', '↓'], 'Raise or lower it half a plate (⇧ for a brick)'],
        [['⇧ Click'], 'Remove a piece'],
        [['⌥ Click'], 'Pick up a piece’s part and color'],
      ],
    },
    {
      title: 'Selection',
      rows: [
        [['Click'], 'Select a piece'],
        [['⇧ Click'], 'Add or drop a piece'],
        [[`${COMMAND}A`], 'Select everything'],
        [['R', '⇧R'], 'Turn the selection'],
        [['↑', '↓'], 'Raise or lower the selection'],
        [['Delete'], 'Remove the selection'],
      ],
    },
    {
      title: 'Copy and paste',
      rows: [
        [[`${COMMAND}C`], 'Copy the selection'],
        [[`${COMMAND}X`], 'Cut the selection'],
        [[`${COMMAND}V`], 'Take the copy in hand, then click to place it'],
        [[`${COMMAND}D`], 'Duplicate the selection'],
        [['R', '⇧R'], 'Turn the copy in hand'],
      ],
    },
    {
      title: 'Camera',
      rows: trackpad
        ? [
            [['Scroll'], 'Orbit'],
            [['⇧ Scroll'], 'Pan'],
            [['Pinch'], 'Zoom'],
            [['Double-tap'], 'Focus on a spot'],
            [['F'], 'Fit the build in view'],
          ]
        : [
            [['Drag'], 'Orbit'],
            [['Right-drag', 'Space'], 'Pan'],
            [['Scroll'], 'Zoom'],
            [['Double-click'], 'Focus on a spot'],
            [['F'], 'Fit the build in view'],
          ],
    },
    {
      title: 'Building steps',
      rows: [
        [['→', '←'], 'Next or previous step'],
        [['Home', 'End'], 'The bare board or the finished build'],
        [['Esc'], 'Stop stepping and edit again'],
      ],
    },
    {
      title: 'History and files',
      rows: [
        [[`${COMMAND}Z`], 'Undo'],
        [[`⇧${COMMAND}Z`, `${COMMAND}Y`], 'Redo'],
        [[`${COMMAND}S`], 'Save the build'],
        [['?'], 'Show or hide these shortcuts'],
      ],
    },
    {
      title: 'Walking (cinematic mode)',
      rows: [
        [['W', 'A', 'S', 'D'], 'Walk'],
        [['Space'], 'Jump; double-tap to fly'],
        [['⇧'], 'Run, or sink while flying'],
        [['V'], 'Switch between first and third person'],
        [['M'], 'Mute footsteps'],
        [['Esc'], 'Stop walking, then leave cinematic mode'],
      ],
    },
  ];
}

/** Every keyboard and pointer shortcut, grouped by what it is for. Opened with ?. */
export const ShortcutSheet = memo(function ShortcutSheet({
  trackpad,
  onClose,
}: {
  trackpad: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const previous = document.activeElement;
    const modal = dialog.current;
    modal?.showModal();
    return () => {
      modal?.close();
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="shortcut-sheet"
      aria-labelledby="shortcut-sheet-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // A click on the backdrop, outside the sheet's box, closes it.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="shortcut-sheet-body">
        <header>
          <h2 id="shortcut-sheet-title">Keyboard shortcuts</h2>
          <button
            type="button"
            className="icon-button small"
            title="Close (Esc)"
            aria-label="Close shortcuts"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </header>
        <div className="shortcut-groups">
          {groups(trackpad).map((group) => (
            <section key={group.title}>
              <h3>{group.title}</h3>
              <dl>
                {group.rows.map(([keys, action]) => (
                  <div key={`${keys.join()}-${action}`}>
                    <dt>
                      {keys.map((key) => (
                        <kbd key={key}>{key}</kbd>
                      ))}
                    </dt>
                    <dd>{action}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </dialog>
  );
});
