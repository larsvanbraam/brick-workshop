/** What a CPU profile from bench.mjs spent its time on: node tooling/bench/top.mjs <file> [rows] [--total] */
import { readFileSync } from 'node:fs';

const [file, rows = '40', by] = process.argv.slice(2);
const { nodes, samples, timeDeltas } = JSON.parse(readFileSync(file, 'utf8'));
const byId = new Map(nodes.map((node) => [node.id, node]));
const own = new Map();
samples.forEach((id, i) => own.set(id, (own.get(id) ?? 0) + timeDeltas[i] / 1000));
const name = ({ callFrame: f }) =>
  `${f.functionName || '(anonymous)'} ${f.url.split('/').at(-1).split('?')[0]}:${f.lineNumber + 1}:${f.columnNumber + 1}`;
const sums = new Map();
const add = (key, ms) => sums.set(key, (sums.get(key) ?? 0) + ms);
if (by === '--total') {
  // Once for each function on the stack, however often it is there.
  const visit = (node, above) => {
    const key = name(node);
    const stack = above.includes(key) ? above : [...above, key];
    const ms = own.get(node.id) ?? 0;
    if (ms) for (const each of stack) add(each, ms);
    for (const child of node.children ?? []) visit(byId.get(child), stack);
  };
  visit(nodes[0], []);
} else for (const [id, ms] of own) add(name(byId.get(id)), ms);
const all = timeDeltas.reduce((total, value) => total + value, 0) / 1000;
for (const [key, ms] of [...sums].sort((a, b) => b[1] - a[1]).slice(0, Number(rows)))
  console.log(
    `${((ms / all) * 100).toFixed(1).padStart(5)}% ${ms.toFixed(0).padStart(6)} ms  ${key}`,
  );
