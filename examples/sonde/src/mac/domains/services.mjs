// SERVICES of a Mac: what launchd holds for the whole machine, and what others than Apple added for this person. It only
// reads.

import { fact, group, look } from '../../facts.mjs';
import { AGENTS, agentsIn, OFF, offIn, SERVICES, servicesIn } from '../asks.mjs';

const APPLE = /^com\.apple\./; const FOLDER = 'Library/LaunchDaemons';
// How it is asked to end is not how it fails.
const ASKED = [-15, -9, 143, 137];
// A file of someone else says whether launchd starts it by itself. One that is not text says nothing.
const byItself = (m) => new Map(m.list(FOLDER).filter((f) => f.endsWith('.plist')).map((f) => { const text = m.raw(`${FOLDER}/${f}`) ?? ''; return [text.match(/<key>Label<\/key>\s*<string>([^<]+)</)?.[1] ?? f.slice(0, -6), /<key>(RunAtLoad|KeepAlive)<\/key>\s*(<true\/>|<dict>)/.test(text)]; }));
const said = (s, off, starts, description) => ({ unit: s.unit, description, runs: s.pid > 0 ? 'active' : !APPLE.test(s.unit) && s.code !== 0 && !ASKED.includes(s.code) ? 'failed' : 'inactive', starts: off.has(s.unit) ? 'masked' : starts.get(s.unit) ? 'enabled' : 'static', code: s.code, leans: null, may: [] });

export const servicesOf = (m) => {
  const off = m.say(OFF, offIn); const starts = byItself(m); const seen = new Set();
  const own = m.say(AGENTS, agentsIn).filter((s) => !APPLE.test(s.unit) && !s.unit.startsWith('application.'));
  return [...m.say(SERVICES, servicesIn).map((s) => said(s, off, starts, '')), ...own.map((s) => said(s, new Set(), new Map(), 'For this person'))].filter((s) => !seen.has(s.unit) && seen.add(s.unit)).sort((a, b) => (a.unit < b.unit ? -1 : 1));
};

export default {
  id: 'services', order: 70, name: 'Services', summary: 'What launchd runs in the background',
  read: ({ m }) => {
    const units = servicesOf(m); const failed = units.filter((u) => u.runs === 'failed');
    return {
      services: units,
      groups: [group('count', 'In this Mac', units.length === 0 ? [fact('systemd', 'launchd', 'no answer', { kind: 'state', detail: 'it gave no list of its services' })] : [
        fact('running', 'Running', units.filter((u) => u.runs === 'active').length), fact('others', 'From others than Apple', units.filter((u) => !APPLE.test(u.unit)).length), fact('failed', 'Failed', failed.length, { kind: 'state', state: failed.length > 0 ? 'bad' : 'good' }),
      ])],
      attention: failed.map((u) => look(`${u.unit} ended with the error ${u.code} and does not run`, `service.${u.unit}.runs`)),
    };
  },
};
