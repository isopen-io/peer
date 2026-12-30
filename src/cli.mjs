#!/usr/bin/env node
// THE ENTRY of every Peer process. What a node runs by itself loads no command line; the rest is the command line.

import { Stop } from './config.mjs';
import { NODE, node } from './node.mjs';
import { visible } from './rules.mjs';

try {
  if (NODE.includes(process.argv[2])) await node(...process.argv.slice(2));
  else await (await import('./interfaces/cli/cli.mjs')).main();
} catch (e) {
  console.error(e instanceof Stop ? `\nSTOPPED: ${visible(e.message)}` : e);
  process.exitCode = e instanceof Stop ? 1 : 2;
}
