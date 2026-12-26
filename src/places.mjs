// WHERE A THING IS JUDGED: on this machine, in a job of the project's CI, on another machine of the fleet, or nowhere.
// Pure functions, no input or output: the caller says which system this is and which programs it has.
//
// What has no place stops the task. What is judged elsewhere is never shown as passed here.

export const SYSTEMS = ['linux', 'macos', 'windows'];
const names = { linux: 'Linux', macos: 'macOS', windows: 'Windows' };
const and = (list) => list.map((o) => names[o] ?? o).join(' or ');

// What a driver asks of the machine, whether or not the project says it.
export const DRIVER_NEEDS = { terminal: ['tmux'], desktop: ['Xvfb', 'xdotool', 'xwd'] };
export const asPlaced = (target) => {
  if (target.driver === 'desktop') return { ...target, on: (target.on ?? ['linux']).filter((o) => o === 'linux'), needs: [...DRIVER_NEEDS.desktop, ...(target.needs ?? [])] };
  return target.driver === 'terminal' && target.screen ? { ...target, needs: [...DRIVER_NEEDS.terminal, ...(target.needs ?? [])] } : target;
};

const lacking = ({ on, needs = [] }, { os, has }) => {
  if (on && !on.includes(os)) return on.length > 0 ? `it runs on ${and(on)}, and this machine is ${names[os] ?? os}` : 'Peer has no way to play it on that system';
  const missing = needs.filter((p) => !has(p));
  return missing.length > 0 ? `${missing.join(', ')} ${missing.length > 1 ? 'are' : 'is'} missing here` : null;
};
// → { here: true } | { ci: job } | { fleet: machine, os } | { nowhere: why }. `fleet` is null when no machine can be asked.
export const placeOf = (item, host, fleet) => {
  const why = lacking(item, host);
  if (!why) return { here: true };
  if (item.ci) return { ci: item.ci };
  // What runs outside the sandbox is played on the machine of its owner alone.
  const other = !item.host && Object.entries(fleet?.machines ?? {}).find(([name, m]) => name !== fleet.name && m?.role === 'writer' && m.os && (item.on ? item.on.includes(m.os) : true));
  return other ? { fleet: other[0], os: other[1].os } : { nowhere: why };
};
export const inPlace = (item, host) => lacking(item, host) === null;
export const sayPlace = (place) => (place?.ci ? `the CI job "${place.ci}"` : place?.fleet ? `the machine "${place.fleet}"` : 'nobody');
export const noPlace = (what, why) => `${what} has no place to be judged: ${why}. Install what is missing, or name the CI job that judges it ("ci:" in .peer/project.yaml)`;

const checksOf = ({ zones = {}, checks = [] }) => [...Object.values(zones).flatMap((z) => z.checks ?? []), ...checks];
// Every check and target that nobody would judge: a task that touches it would stop.
export const placementProblems = (project, host, fleet) => [
  ...checksOf(project).map((c) => [`"${c.name}"`, placeOf(c, host, fleet)]),
  ...Object.entries(project.acceptance?.targets ?? {}).map(([n, t]) => [`the target "${n}"`, placeOf(asPlaced(t), host, null)]),
].filter(([, p]) => p.nowhere).map(([what, p]) => noPlace(what, p.nowhere));
// What is judged, but not here: said, so that nobody believes this machine did it.
export const judgedElsewhere = (project, host, fleet) => [
  ...checksOf(project).map((c) => [c.name, placeOf(c, host, fleet)]),
  ...Object.entries(project.acceptance?.targets ?? {}).map(([n, t]) => [n, placeOf(asPlaced(t), host, null)]),
].filter(([, p]) => p.ci || p.fleet).map(([name, place]) => ({ name, place }));
// The zones whose failing test can never be proven here.
export const testsNotPlayed = (project, host) => Object.entries(project.zones ?? {}).filter(([, z]) => z.tests && !inPlace(z.tests, host)).map(([name]) => name);
