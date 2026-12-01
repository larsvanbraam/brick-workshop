import { afterEach, describe, expect, it } from 'vite-plus/test';
import type { Server } from 'node:http';
import Anthropic from '@anthropic-ai/sdk';
import sharp from 'sharp';
import { MAX_PIECES } from '@brick-workshop/engine';
import { createWorkshopServer, describeGenerationError } from './server.ts';

const servers: Server[] = [];
afterEach(async () => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
async function start(options: Parameters<typeof createWorkshopServer>[0]) {
  const server = createWorkshopServer(options);
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No server address.');
  const url = `http://127.0.0.1:${address.port}`;
  return {
    url,
    post: (input: unknown, origin = url, signal?: AbortSignal) =>
      fetch(`${url}/api/workshop/generate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin },
        body: JSON.stringify(input),
        signal,
      }),
  };
}
const input = {
  prompt: 'Build a tiny reference',
  initial: { name: 'Draft', bricks: [] },
  images: [],
  consent: true,
  maxTurns: 2,
  maxPieces: 20,
  policy: {},
};
const reply = (content: unknown[], stop_reason: string) =>
  ({ content, stop_reason, usage: { input_tokens: 10, output_tokens: 5 } }) as Anthropic.Message;

describe('local workshop generation server', () => {
  it('normalizes real photo bytes and streams isolated validated drafts through mocked transport', async () => {
    const calls: Anthropic.MessageCreateParamsNonStreaming[] = [];
    const api = await start({
      model: 'test-model',
      transport: async (request) => {
        calls.push(request);
        return calls.length === 1
          ? reply(
              [
                {
                  type: 'tool_use',
                  id: 'base',
                  name: 'brick_place',
                  input: {
                    partId: '3001',
                    color: 4,
                    x: 0,
                    y: 0,
                    z: 0,
                  },
                },
              ],
              'tool_use',
            )
          : reply([{ type: 'text', text: 'A draft.' }], 'end_turn');
      },
    });
    const photo = await sharp({
      create: { width: 2, height: 2, channels: 3, background: '#ffffff' },
    })
      .png()
      .toBuffer();
    const response = await api.post({
      ...input,
      images: [{ mediaType: 'image/png', data: photo.toString('base64') }],
    });
    expect(response.status).toBe(200);
    const events = (await response.text())
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'tool', revision: 1, pieces: 1 }),
    );
    expect(events.at(-1)).toMatchObject({
      type: 'result',
      result: {
        complete: true,
        assembly: { bricks: expect.arrayContaining([expect.objectContaining({ id: 'ai-1' })]) },
        smoothing: expect.objectContaining({ corners: 4 }),
        document: { buildability: { certified: false } },
      },
    });
    const blocks = calls[0].messages[0].content as Anthropic.ImageBlockParam[];
    expect(blocks[1].source).toMatchObject({ type: 'base64', media_type: 'image/jpeg' });
    expect(input.initial.bricks).toEqual([]);
  });

  it('rejects missing consent, hostile origins, invalid builds, media and request overrides before API usage', async () => {
    let calls = 0;
    const api = await start({
      transport: async () => {
        calls += 1;
        return reply([], 'end_turn');
      },
    });
    expect((await api.post(input, 'https://other.example')).status).toBe(403);
    for (const invalid of [
      { ...input, consent: false },
      { ...input, apiKey: 'not-accepted' },
      { ...input, maxPieces: MAX_PIECES + 1 },
      { ...input, initial: { name: 'Broken', bricks: [{}] } },
      { ...input, images: [{ mediaType: 'image/png', data: 'aW1hZ2U=' }] },
    ])
      expect((await api.post(invalid)).status).toBe(400);
    expect(calls).toBe(0);
    const oversized = await api.post({ ...input, prompt: 'x'.repeat(12_000_001) });
    expect(oversized.status).toBe(413);
  });

  it('reports unconfigured state without exposing credentials', async () => {
    const api = await start({});
    expect(await (await fetch(`${api.url}/api/workshop/status`)).json()).toMatchObject({
      configured: false,
      busy: false,
    });
    expect((await api.post(input)).status).toBe(503);
  });

  it('reports the Claude Code backend when no API key or transport is given', async () => {
    const api = await start({ claudeCode: true });
    expect(await (await fetch(`${api.url}/api/workshop/status`)).json()).toMatchObject({
      configured: true,
      backend: 'claude-code',
    });
  });

  it('refuses concurrent runs and cancels transport on browser disconnect', async () => {
    let observedAbort!: () => void;
    const aborted = new Promise<void>((resolve) => {
      observedAbort = resolve;
    });
    const api = await start({
      transport: async (_request, options) =>
        new Promise((_resolve, reject) => {
          options!.signal!.addEventListener(
            'abort',
            () => {
              observedAbort();
              reject(new Error('aborted'));
            },
            { once: true },
          );
        }),
    });
    const controller = new AbortController();
    const response = await api.post(input, api.url, controller.signal);
    expect(response.status).toBe(200);
    expect((await api.post(input)).status).toBe(409);
    controller.abort();
    await aborted;
    expect(await (await fetch(`${api.url}/api/workshop/status`)).json()).toMatchObject({
      busy: false,
    });
  });

  it('streams throttled live drafts and always sends the final revision', async () => {
    let calls = 0;
    const place = (x: number) =>
      reply(
        [
          {
            type: 'tool_use',
            id: `p${x}`,
            name: 'brick_place',
            input: { partId: '3001', color: 4, x, y: 0, z: 0 },
          },
        ],
        'tool_use',
      );
    const api = await start({
      model: 'test-model',
      transport: async () => {
        calls += 1;
        if (calls <= 3) return place(calls * 4);
        // A slow last turn leaves time for the trailing draft to go out before the result.
        await new Promise((resolve) => setTimeout(resolve, 1400));
        return reply([{ type: 'text', text: 'Done.' }], 'end_turn');
      },
    });
    const response = await api.post({ ...input, maxTurns: 4 });
    const events = (await response.text())
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    const drafts = events.filter((event) => event.type === 'draft');
    // Three placements in a burst: the first goes out at once, the rest merge into a trailing one.
    expect(drafts.length).toBeGreaterThanOrEqual(1);
    expect(drafts.length).toBeLessThan(3);
    expect(drafts[0].assembly.bricks).toHaveLength(1);
    const revisions = events
      .filter((event) => event.type === 'tool' && event.tool === 'brick_place')
      .map((event) => event.revision);
    expect(drafts.at(-1).revision).toBe(revisions.at(-1));
    expect(drafts.at(-1).assembly.bricks).toHaveLength(3);
    expect(events.at(-1).type).toBe('result');
  });

  it('answers a failed run with a specific message', async () => {
    const api = await start({
      model: 'test-model',
      transport: async () => {
        throw new Anthropic.AuthenticationError(401, {}, 'nope', new Headers());
      },
    });
    const response = await api.post(input);
    const events = (await response.text())
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    expect(events.at(-1)).toEqual({
      type: 'error',
      error: expect.stringContaining('ANTHROPIC_API_KEY'),
    });
  });
});

describe('generation error messages', () => {
  const headers = new Headers();
  it('maps Anthropic API errors', () => {
    const describe = (error: unknown) => describeGenerationError(error, 'api', 'm-1');
    expect(describe(new Anthropic.PermissionDeniedError(403, {}, 'x', headers))).toContain('m-1');
    expect(describe(new Anthropic.NotFoundError(404, {}, 'x', headers))).toContain(
      'Model m-1 was not found',
    );
    expect(describe(new Anthropic.RateLimitError(429, {}, 'x', headers))).toContain('rate limit');
    expect(describe(new Anthropic.InternalServerError(529, {}, 'x', headers))).toContain(
      'overloaded',
    );
    expect(
      describe(
        new Anthropic.BadRequestError(
          400,
          { error: { message: 'Your credit balance is too low' } },
          'x',
          headers,
        ),
      ),
    ).toBe('Anthropic rejected the request: Your credit balance is too low');
    expect(describe(new Anthropic.APIConnectionTimeoutError())).toContain('in time');
    expect(describe(new Anthropic.APIConnectionError({}))).toContain("Couldn't reach Anthropic");
  });
  it('maps Claude Code and unknown errors', () => {
    expect(describeGenerationError(new Error('Not logged in'), 'claude-code')).toContain('log in');
    const long = describeGenerationError(new Error('x'.repeat(1000)), 'api');
    expect(long.startsWith('Generation failed: ')).toBe(true);
    expect(long.length).toBeLessThan(330);
  });
});
