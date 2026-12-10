import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== '--agent-dir' || !args[1].trim())) {
  console.error('Usage: node install.mjs [--agent-dir <directory>]');
  process.exit(2);
}

const destination = resolve(args[1] ?? (process.env.PI_CODING_AGENT_DIR || join(homedir(), '.pi', 'agent')));
const files = ['AGENTS.md', 'extensions/clipboard-image-attachments.ts', 'extensions/vscode-file-links.ts', 'extensions/copilot-payload-recovery.ts'];
console.log(`Pi agent directory: ${destination}`);
for (const relative of files) {
  const source = await readFile(new URL(`./agent/${relative}`, import.meta.url));
  const target = join(destination, relative);
  await mkdir(dirname(target), { recursive: true });
  try {
    await writeFile(target, source, { flag: 'wx' });
    console.log(`Installed: ${relative}`);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const existing = await readFile(target);
    const text = (data) => data.toString('utf8').replaceAll('\r\n', '\n');
    if (text(existing) === text(source)) {
      console.log(`Already installed: ${relative}`);
    } else {
      console.warn(`Not overwritten: ${relative} (merge manually if needed)`);
      process.exitCode = 1;
    }
  }
}
console.log('Start Pi from your project folder or run /reload in an open Pi session.');
