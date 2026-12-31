#!/usr/bin/env node
import { app } from '../src/app.mjs';
import { serve } from '../src/serve.mjs';
import { main } from '../src/tool.mjs';

const words = process.argv.slice(2);
process.exitCode = words[0] === 'app' ? await app(words.slice(1)) : await main(words, { page: serve });
