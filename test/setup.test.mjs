import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import clipboardImages from '../agent/extensions/clipboard-image-attachments.ts';
import { renderVSCodeFileLinks } from '../agent/extensions/vscode-file-links.ts';

test('links go to VS Code without rewriting web URLs or code', () => {
  const uri = 'file:///C:/My%20Project/%E4%B8%AD%28x%29.md';
  const link = `[file](${uri})`;
  assert.equal(renderVSCodeFileLinks(link), '[file](vscode://file/C:/My%20Project/%E4%B8%AD%28x%29.md)');
  for (const input of [
    '[web](https://example.org)',
    '[network file](file://server/share/a.md)',
    '[fragment](file:///C:/a.md#L1)',
    '`' + link + '`',
    '```md\n' + link + '\n```',
  ]) assert.equal(renderVSCodeFileLinks(input), input);
});

test('clipboard screenshots become attachments only for eligible input', async (t) => {
  let handler;
  let blocked = false;
  clipboardImages({ on: (_event, fn) => { handler = fn; }, getSettings: () => ({ images: { blockImages: blocked } }) });
  const path = join(tmpdir(), `pi-clipboard-${randomUUID()}.png`);
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jVZkAAAAASUVORK5CYII=';
  await writeFile(path, Buffer.from(png, 'base64'), { flag: 'wx' });
  t.after(() => rm(path, { force: true }));
  const ctx = { model: { input: ['text', 'image'] }, ui: { notify() {} } };
  const event = { source: 'interactive', text: path + '这是什么？\n' + path };
  assert.deepEqual(await handler(event, ctx), {
    action: 'transform', text: '[图片 1]这是什么？\n[图片 1]', images: [{ type: 'image', mimeType: 'image/png', data: png }],
  });
  assert.equal(await handler({ ...event, source: 'extension' }, ctx), undefined);
  assert.equal(await handler(event, { ...ctx, model: { input: ['text'] } }), undefined);
  blocked = true;
  assert.equal(await handler(event, ctx), undefined);
});

test('installer is repeatable and preserves existing user configuration', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'pi-agent-setup-test-'));
  t.after(() => rm(dir, { force: true, recursive: true }));
  await writeFile(join(dir, 'settings.json'), '{"theme":"light"}');
  const install = fileURLToPath(new URL('../install.mjs', import.meta.url));
  const run = () => spawnSync(process.execPath, [install, '--agent-dir', dir], { encoding: 'utf8' });
  assert.equal(run().status, 0);
  assert.equal(run().status, 0);
  assert.match(await readFile(join(dir, 'AGENTS.md'), 'utf8'), /file:\/\/\//);
  assert.equal(await readFile(join(dir, 'settings.json'), 'utf8'), '{"theme":"light"}');
  await writeFile(join(dir, 'AGENTS.md'), '# Existing instructions');
  const conflict = run();
  assert.equal(conflict.status, 1);
  assert.match(conflict.stderr, /Not overwritten: AGENTS.md/);
  assert.equal(await readFile(join(dir, 'AGENTS.md'), 'utf8'), '# Existing instructions');
});
