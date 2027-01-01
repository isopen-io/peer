// THE EYES of an acceptance test: the door between the model and the driver.
//
// The model speaks to Peer, which passes each command on and takes the pictures itself, on every platform. So it is known
// which pictures were taken, a copy of each stays with the task, and each one carries a number that only its reader learns.

import { randomInt } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { hostFailure } from './config.mjs';
import { giveAgent, NOTES, P } from './host.mjs';
import { numbered } from './sight.mjs';
import { forModel, mark, readPicture, writePicture } from './visual.mjs';
import { END, isAnswer, send } from '../tools/screen.mjs';

const MOST = 20;

export const openEyes = async ({ session, port, folder, name }) => {
  const pictures = [];
  readdirSync(folder).filter((f) => f.startsWith(`${name}-seen-`)).forEach((f) => rmSync(join(folder, f)));
  const hand = (file, picture) => {
    const number = randomInt(1000, 10_000);
    giveAgent(file, writePicture(mark(forModel(picture), number)));
    pictures.push({ name: file, mark: number }); numbered(file, number);
    return join(P.work, NOTES, file);
  };
  let taken = 0;
  const shoot = async () => {
    if (taken >= MOST) return `absent: ${MOST} pictures at most`;
    taken += 1;
    const kept = join(folder, `${name}-seen-${taken}.png`);
    await session.capture(kept);
    if (!existsSync(kept)) return 'absent: the screen gives no picture';
    return `ok: open ${hand(`screen-${taken}.png`, readPicture(readFileSync(kept)))}`;
  };
  let answers = 0;
  const pass = async (line) => { const text = await send(session.port, line); if (isAnswer(line, text)) answers += 1; return text; };
  let queue = Promise.resolve();
  const server = createServer((c) => {
    c.setEncoding('utf8');
    c.on('error', () => {});
    c.once('data', (d) => {
      const line = d.trim();
      // One command at a time, whoever asks. A name of a file given with "shot" is not used.
      queue = queue.then(async () => c.end(`${await (/^shot\b/.test(line) ? shoot() : pass(line)).catch((e) => `absent: ${String(e.message).split('\n')[0]}`)}${END}`));
    });
  });
  await new Promise((ok, ko) => { server.once('error', ko); server.listen(port, '127.0.0.1', ok); }).catch((e) => hostFailure(`port ${port}: ${e.message}`));
  return {
    port, pictures, answers: () => answers, close: () => server.close(),
    // Said beside the prompt and not in it: a project's own prompt gets it too.
    instructions: (command, sees, shots, through = false) => {
      const open = through ? 'then ask what it shows in `.peer-task/look.json`, as said further down' : 'then open the file it names with your file-reading tool';
      if (!sees) return '## What only a picture shows\nYou cannot see pictures here. A colour, an overlap or a cut text is `unverifiable` for you: never deduce it from the names on screen.';
      const differing = shots.filter((s) => s.beyond).map((s) => ({ ...s, path: hand(s.picture, s.sheet) }));
      return [
        `## Look at the screen\nNames and positions say nothing of a cut text, an overlap or a colour. To look as a person does: \`${command} shot\`, ${open}. Do it on each screen the task changed: cut or overlapping text, missing picture, wrong colour, unreadable contrast. Positions for \`xy\` come from \`read\`, not from a picture.`,
        'Peer draws a number under each picture: it is not part of the application. Give it back for each picture you opened or had looked at, in the JSON of your VERDICT line, beside "criteria": "looked":{"screen-1.png":"<the number under it>"}',
        differing.length > 0 && `## Screens that differ from the base branch\nIn each picture, the base is on the left, the task on the right, and what differs is framed in red. ${through ? 'Ask about each one.' : 'Open each one.'}\n${differing.map((s) => `- "${s.name}": ${s.said}. Picture: ${s.path}`).join('\n')}\nA difference is not a defect: say whether the request asks for it, or whether it follows from what the request asks. A side effect nobody asked for is not intended. In the same JSON: "differences":{"<name>":{"intended":true or false,"why":"what you saw"}}`,
      ].filter(Boolean).join('\n\n');
    },
  };
};
