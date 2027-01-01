// THE FLEET: several machines on the same repositories. Git is all they share: a task belongs to whoever pushed its
// branch first, and a machine that joins or leaves changes nothing for the others.
//
//   writer   takes tasks, and plays the checks that another system cannot
//   bench    does closed issues again when you ask, and takes no task
//   model    serves a model to the others, and takes no task

export const ROLES = ['writer', 'bench', 'model'];
const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const machinesOf = (fleet) => (isMap(fleet) && isMap(fleet.machines) ? Object.entries(fleet.machines).filter(([, m]) => isMap(m)) : []);

export const me = ({ fleet }) => (fleet ? { name: fleet.name, ...fleet.machines[fleet.name] } : null);
// Without a fleet, this machine works as it always did.
export const mayClaim = (settings) => { const mine = me(settings); return mine === null || mine.role === 'writer'; };
export const serves = (machine, os) => machine?.role === 'writer' && machine.os === os;
export const helpers = ({ fleet }, os) => machinesOf(fleet).filter(([n, m]) => n !== fleet.name && serves(m, os)).map(([n]) => n);

// `use: { text: big }` then names that machine like any other model. Its own file does not list itself: there, it is the engine.
export const modelsFrom = (fleet) => Object.fromEntries(machinesOf(fleet).filter(([n, m]) => m.role === 'model' && n !== fleet.name && m.url && m.model)
  .map(([n, { model, url, context, vision }]) => [n, { kind: 'text', model, url, ...(context === undefined ? {} : { context }), ...(vision === undefined ? {} : { vision }) }]));

const webAddress = (url) => { try { return ['http:', 'https:'].includes(new URL(url).protocol); } catch { return false; } };
export const fleetProblems = (fleet, known) => (isMap(fleet) ? [
  ...(typeof fleet.name === 'string' && !Object.hasOwn(isMap(fleet.machines) ? fleet.machines : {}, fleet.name) ? [`fleet.name: "${fleet.name}" is not one of fleet.machines`] : []),
  ...machinesOf(fleet).flatMap(([n, m]) => [
    ...(/^[a-z0-9][a-z0-9.-]*$/.test(n) ? [] : [`fleet.machines.${n}: use lower-case letters, digits, dots and dashes`]),
    ...(m.role === 'model' ? ['url', 'model'].filter((k) => !m[k]).map((k) => `fleet.machines.${n}.${k}: missing, the others reach its model with it`) : []),
    ...(m.role === 'model' && typeof m.url === 'string' && !webAddress(m.url) ? [`fleet.machines.${n}.url: expected an address, such as http://192.168.1.20:8010`] : []),
    ...(m.role === 'model' && (known.includes(n) || n === 'default') ? [`fleet.machines.${n}: a model of the catalogue already has this name`] : []),
  ]),
] : []);

// --- what a person sees ------------------------------------------------------------------------------
const DOES = { writer: () => 'takes tasks', bench: () => 'takes no task, replays closed issues', model: (n, m) => `takes no task, serves ${m.model} at ${m.url}, named "${n}" in "use"` };
export const fleetLines = ({ fleet }) => machinesOf(fleet).map(([n, m]) => `${n === fleet.name ? '▸' : ' '} ${n.padEnd(12)} ${m.role.padEnd(7)} ${(m.os ?? '').padEnd(8)} ${DOES[m.role](n, m)}`);
export const fleetText = (settings) => (settings.fleet ? [...fleetLines(settings), '', '▸ this machine. Each one has its own peer.yaml; a task belongs to whoever pushed its branch first.'].join('\n')
  : 'this machine works alone: "fleet" in peer.yaml names others (docs/settings/peer-yaml.md)');

// Any answer proves the server is there: some ask for a key.
const answers = async (url) => { try { await fetch(`${url.replace(/\/$/, '')}/v1/models`, { headers: { authorization: 'Bearer local' }, signal: AbortSignal.timeout(5000) }); return true; } catch { return false; } };
export const doctorLines = async (settings, { reach = answers, os } = {}) => {
  const all = settings ?? (await import('./config.mjs')).machine();
  if (!all.fleet) return [];
  const here = os ?? (await import('./platform.mjs')).OS; const mine = me(all);
  return [
    { ok: true, good: `fleet: this machine is ${mine.name}, ${mine.role}` },
    ...(mine.os && mine.os !== here ? [{ ok: false, good: '', bad: `fleet.machines.${mine.name}.os says ${mine.os}, and this is ${here}` }] : []),
    ...await Promise.all(machinesOf(all.fleet).filter(([n]) => n !== mine.name).map(async ([n, m]) => (m.role === 'model'
      ? { ok: await reach(m.url), good: `${n} serves ${m.model}`, bad: `${n} does not answer at ${m.url}` } : { ok: true, good: `${n}: ${m.role}${m.os ? `, ${m.os}` : ''}` }))),
  ];
};
