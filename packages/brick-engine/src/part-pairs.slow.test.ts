import { describe, expect, it } from 'vite-plus/test';
import { footprint, getConnectionSites, validateAssembly } from './index.ts';
import { DEFAULT_BOARD_PARTS, base, empty } from './test-fixtures.ts';

describe('upright part pairs', () => {
  // Every part pair in every rotation is ~1M validations, so each lower rotation gets its own
  // test (and timeout) instead of one test that grows past its budget as parts are added.
  it.each([0, 90, 180, 270] as const)(
    'connects supported part pairs only when the lower part (rotated %i) provides an aligned stud',
    (lowerRotation) => {
      // Mismatches are gathered and checked once: an expect per pair costs more than the pair.
      const mismatches: string[] = [];
      for (const lowerPart of DEFAULT_BOARD_PARTS)
        for (const upperPart of DEFAULT_BOARD_PARTS) {
          for (const upperRotation of [0, 90, 180, 270] as const) {
            const lower = { ...base, partId: lowerPart.id, rotation: lowerRotation };
            const size = footprint(lower);
            const upperSize = footprint({ ...base, partId: upperPart.id, rotation: upperRotation });
            const upper = {
              ...base,
              id: 'upper',
              partId: upperPart.id,
              rotation: upperRotation,
              x: Math.min(size.width - 1, 16 - upperSize.width),
              z: Math.min(size.depth - 1, 16 - upperSize.depth),
              y: lowerPart.height,
            };
            const issues = validateAssembly({ ...empty, bricks: [lower, upper] });
            const receivers = getConnectionSites(upper, 'bottom');
            const connects = getConnectionSites(lower, 'top').some((stud) =>
              receivers.some((receiver) => stud.x === receiver.x && stud.z === receiver.z),
            );
            // A resting part also stands on the lower part's top, studs or not.
            const supported = connects || !!upperPart.rests;
            if (
              supported
                ? issues.length
                : issues.length !== 1 ||
                  issues[0].brickId !== 'upper' ||
                  issues[0].code !== 'unsupported'
            )
              mismatches.push(
                `${upperPart.id}@${upperRotation} on ${lowerPart.id}: ${JSON.stringify(issues)}`,
              );
          }
        }
      expect(mismatches).toEqual([]);
    },
    120_000,
  );
});
