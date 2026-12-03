import { describe, expect, it } from 'vite-plus/test';
import { DESK_ASSEMBLY, ANCHORS } from './scene-units.ts';
import { SANDBOX_HOME, Sandbox } from './sandbox.ts';

function memory() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

describe('the sandbox plate', () => {
  it('takes a brick on its open studs', () => {
    const sandbox = new Sandbox(DESK_ASSEMBLY, memory());
    // The plate's front left corner is open: the starter bricks stand further in.
    const brick = sandbox.ghost('3003', 4, ANCHORS.sandbox.x[0], ANCHORS.sandbox.z[0], 0);
    expect(brick.y).toBe(ANCHORS.sandbox.y[1]);
    expect(sandbox.place(brick)).toEqual({ ok: true });
    expect(sandbox.topAt(brick.x, brick.z)).toBe(brick.y + 3);
    expect(sandbox.visitorAt(brick.x, brick.z)?.id).toBe(brick.id);
  });

  it('stacks on the highest thing under the footprint', () => {
    const sandbox = new Sandbox(DESK_ASSEMBLY, memory());
    const first = sandbox.ghost('3003', 4, SANDBOX_HOME.x, SANDBOX_HOME.z, 0);
    sandbox.place(first);
    const second = sandbox.ghost('3003', 1, SANDBOX_HOME.x, SANDBOX_HOME.z, 0);
    expect(second.y).toBe(first.y + 3);
    expect(sandbox.place(second).ok).toBe(true);
  });

  it("says no on the desk's smooth tiles, in the engine's words", () => {
    const sandbox = new Sandbox(DESK_ASSEMBLY, memory());
    // In front of the keyboard: veneer tiles, no studs.
    const brick = sandbox.ghost('3003', 4, 30, 0, 0);
    const verdict = sandbox.place(brick);
    expect(verdict.ok).toBe(false);
    expect(verdict.code).toBe('unsupported');
    expect(verdict.engine).toMatch(/stud/);
  });

  it("won't take a piece out from under another", () => {
    const sandbox = new Sandbox(DESK_ASSEMBLY, memory());
    const bottom = sandbox.ghost('3001', 4, SANDBOX_HOME.x, SANDBOX_HOME.z, 0);
    sandbox.place(bottom);
    sandbox.place(sandbox.ghost('3003', 1, SANDBOX_HOME.x, SANDBOX_HOME.z, 0));
    expect(sandbox.remove(bottom.id).ok).toBe(false);
  });

  it('keeps what was built for the next visit', () => {
    const storage = memory();
    const sandbox = new Sandbox(DESK_ASSEMBLY, storage);
    sandbox.place(sandbox.ghost('3003', 4, SANDBOX_HOME.x, SANDBOX_HOME.z, 0));
    const again = new Sandbox(DESK_ASSEMBLY, storage);
    expect(again.placed).toHaveLength(1);
    again.clear();
    expect(new Sandbox(DESK_ASSEMBLY, storage).placed).toHaveLength(0);
  });
});
