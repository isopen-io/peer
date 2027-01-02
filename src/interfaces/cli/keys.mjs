// peer keys: which keys of the providers are there, never what they are. One is typed at the terminal, unseen, or read from
// what is sent to the command: never from its arguments, which every program of this machine can read and your shell remembers.

import { machine, stop } from '../../config.mjs';
import { say } from '../../host.mjs';
import { forgetKey, keepKey, keyLines } from '../../models/keys.mjs';
import { forgetReach } from '../../models/reach.mjs';

const LONGEST = 16_384;
// Nothing is shown of what is typed, not even its length.
export const typed = (question, { input = process.stdin, output = process.stdout } = {}) => new Promise((done, fail) => {
  let text = ''; output.write(question); input.setRawMode(true); input.setEncoding('utf8'); input.resume();
  const end = (work) => { input.removeListener('data', hear); input.setRawMode(false); input.pause(); output.write('\n'); work(); };
  const hear = (piece) => {
    for (const c of piece.replace(/\x1b\[20[01]~/g, '')) {
      if (c === '\r' || c === '\n') return end(() => done(text)); if (c === '\x03' || c === '\x04') return end(() => fail(Object.assign(new Error('nothing was kept'), { left: true })));
      if (c === '\x7f' || c === '\b') text = text.slice(0, -1); else if (text.length < LONGEST) text += c;
    }
  };
  input.on('data', hear);
});
const sent = async (input) => { let text = ''; for await (const b of input.setEncoding('utf8')) { text += b; if (text.length > LONGEST) stop('this is too long to be a key'); } return text; };

export const keysText = () => {
  const lines = keyLines();
  return [...(lines.length === 0 ? ['no model of a provider, and no key: "peer help models" says how to have one'] : lines.map((l) => `  ${l.here ? '✓' : '·'} ${l.name.padEnd(16)}${l.text}${l.used ? '' : ', used by no model'}`)),
    '', 'peer keys add <provider>      keeps a key: you type it, or send it to the command', 'peer keys remove <provider>   forgets it'].join('\n');
};
export const keysCommand = async ([word, name, ...more], { input = process.stdin, output = process.stdout } = {}) => {
  if (word === undefined) return console.log(keysText());
  if (!['add', 'remove'].includes(word) || !name) return stop('usage: peer keys [add <provider> | remove <provider>]');
  if (more.length > 0) stop('a key is never given as an argument: it stays in the history of your shell, and other programs see it. Take it out of that history, or better, make a new one; then "peer keys add <provider>" alone asks for it');
  if (word === 'remove') { forgetKey(name); forgetReach(name); return say(`the key of "${name}" is forgotten here. At the provider it still works, until you revoke it there`); }
  let value; try { value = input.isTTY ? await typed(`The key of "${name}", which is not shown, then Enter: `, { input, output }) : await sent(input); } catch (e) { return stop(e.message); }
  const file = keepKey(name, value); forgetReach(name); const mine = Object.entries(machine().models).filter(([, m]) => m.provider === name).map(([n]) => n);
  return say(`kept in ${file}, which you alone can read. ${mine.length > 0 ? `"peer models test ${mine[0]}" tries it` : `Next: peer models add <name> --provider ${name} <model>`}`);
};
