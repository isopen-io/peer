// A MACHINE THAT IS ASKED: on a Mac and on Windows a value is what a program says, and not what a file holds.
//
// Each value has a path all the same ("pmset/ac/displaysleep"), so that a setting is planned, noted, read back and undone
// by the same rules as on Linux. What a person may keep private, such as a serial number, is never asked for the page.

export const words = (text) => (text ?? '').split(/\s+/).filter(Boolean);
export const linesIn = (text) => text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
export const jsonIn = (text) => { try { return JSON.parse(text); } catch { return null; } };
export const listIn = (x) => (Array.isArray(x) ? x : x === null || x === undefined ? [] : [x]);

// `values` names the first part of each path, and says the rest: { sysctl: (say, name) => text or null }.
export const telling = (files, { run, who, journal, boot, values }) => {
  const read = new Map(); let started;
  // What a program said, once it is understood: the same words are not read twice.
  const say = (asked, understand) => {
    const { out } = run(asked); const had = read.get(understand); if (had?.out === out) return had.is;
    const is = understand(out); read.set(understand, { out, is }); return is;
  };
  const text = (path) => { const at = path.indexOf('/'); const kind = path.slice(0, at); const t = Object.hasOwn(values, kind) ? values[kind](say, path.slice(at + 1)) : null; return t === undefined ? null : t; };
  const at = (tree) => ({ ...tree, who, journal, say, text, shown: text, takes: () => true, boot: () => (started ??= boot(say) ?? undefined), still: () => at(tree.still()) });
  return at(files);
};
