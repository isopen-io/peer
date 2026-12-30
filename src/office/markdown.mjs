// THE SETTINGS ON TOP OF A TEXT; its blocks are read in blocks.mjs. What is not understood is a problem that is said, never a
// piece that disappears.

import { parse } from 'yaml';

const isMap = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
// "---", settings in YAML, "---", then the text.
export const settingsOf = (text) => {
  const m = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').match(/^\s*---\n([\s\S]*?)\n---[ \t]*(?:\n|$)([\s\S]*)$/); if (!m) return { settings: {}, body: text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n') };
  try { const settings = parse(m[1], { maxAliasCount: 0 }) ?? {}; return isMap(settings) ? { settings, body: m[2] } : { problem: 'the settings between the two "---" are "name: value" lines' }; } catch (e) { return { problem: `the settings between the two "---" are not YAML: ${e.message.split('\n')[0]}` }; }
};
export * from './blocks.mjs';
