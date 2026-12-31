// THE DOCUMENTS ON THE PAGE: those that people write here, the files they send, and what the sessions made, in one list. They are
// those of this instance, and none of it goes through a link. What is kept, and how, is in src/papers.mjs, src/files.mjs and
// src/made.mjs.
//
//   GET  /papers.json                               { papers, files, made }: everything this caller may see
//   POST /papers/<project>                          { kind, title }, or { kind, text } → a new one
//   GET  /papers/<project>/<id>?revision=<n>        one, in the pieces that the page changes
//   POST /papers/<project>/<id>                     { revision, and text, or settings and body, or book } → saved; with
//                                                   { apart: true }, the version before stays among the versions in any case
//   GET  /papers/<project>/<id>/versions            what it was
//   GET  /papers/<project>/<id>/file?as=docx        the file, made now; as=csv&sheet=2 for one sheet of a workbook
//   POST /papers/<project>/<id>/back|remove|recover|share|unshare
//
//   POST /asks/<project>                            { of, words } → a change asked for in words, which the model writes when it is free
//   GET  /asks/<project>/<id>                       what came of it; only whoever asked sees it
//   POST /asks/<project>/<id>/keep|close            { revision }: it becomes the next version; or nobody waits for it any more
//
//   POST /files/<project>                           the bytes of a file, as application/octet-stream, its name in x-peer-name
//   GET  /files/<project>/<id>                      a file that was sent (f3), or that a session made (r12.1)
//   GET  /files/<project>/<id>/file|words           its bytes; what is written in it, as a model reads it
//   POST /files/<project>/<id>/remove|recover       for a file that was sent
//   POST /files/<project>/<id>/share|unshare        for both

import { Stop } from '../../config.mjs';
import { sameBy } from '../../asks.mjs';
import { changeProblem, formatFor } from '../../draft.mjs';
import { readable, typeOf } from '../../files.mjs';
import { cleaned, Changed, composed } from '../../papers.mjs';
import { worded } from '../../requests.mjs';
import { bodyOf, rawOf, refuse } from '../api.mjs';
import { byOf, isTheirs, refusal } from './console-rules.mjs';

const MOST = 2_500_000; const LARGEST = 20 * 1024 ** 2;
// Nothing in what is kept is invisible, and an emoji made of several stays one: `shown` would write it in pieces.
const clean = (v) => (typeof v === 'string' ? cleaned(v) : Array.isArray(v) ? v.map(clean) : v !== null && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clean(x)])) : v);
const DOES = { back: 'rewind', remove: 'remove', recover: 'recover', share: 'share', unshare: 'unshare' };
const DONE = { compose: 'made', send: 'sent', save: 'wrote', rewind: 'brought back a version of', remove: 'removed', recover: 'brought back', share: 'opened to everybody', unshare: 'made private again' };
const no = (r) => (r ? refuse(r.code, r.words) : undefined);

// What this caller sees of the documents. `papers`, `files` and `made` give what src/papers.mjs, src/files.mjs and src/made.mjs
// export; `sessions(project)` → [{ id, by, given: [<id>] }]; `projects()` → { <name>: { repo } }.
// It is private to its owner and to who administers, until it is opened. `owner`: whose it is. `sessions`: the ones it was given to, of those that this caller sees.
export const seenBy = (caller, { papers, files, made, sessions, projects, instance }) => {
  const all = projects(); const reads = caller.may.includes('read'); const runs = caller.may.includes('admin') && caller.kind !== 'link'; const own = (by) => isTheirs(caller, by); const read = new Map();
  const sessionsOf = (project) => { if (!read.has(project)) read.set(project, sessions(project)); return read.get(project); };
  const known = (it) => ({ instance, repo: all[it.project].repo, ...it, sessions: sessionsOf(it.project).filter((s) => (reads || own(s.by)) && s.given.includes(it.id)).map((s) => s.id) });
  const sent = ({ sha256, by, ...f }) => known({ ...f, owner: by }); const done = (project) => (m) => { const { sessions: _, ...it } = known({ ...m, project, owner: sessionsOf(project).find((s) => s.id === m.session)?.by ?? null }); return it; };
  // What was given to one of their sessions is theirs to read: the session speaks of it.
  const sees = (it) => runs || own(it.owner) || sessionsOf(it.project).some((s) => own(s.by) && s.given.includes(it.id)) || (it.shared && (it.session !== null || reads));
  const list = (project) => ({ papers: papers.papersOf(project).map(known).filter(sees), files: files.filesOf(project).map(sent).filter(sees), made: made.madeOf(project).map(done(project)).filter(sees) });
  const there = (work) => { try { return work(); } catch (e) { if (e instanceof Stop) return null; throw e; } };
  const one = (project, id) => { if (/^d\d/.test(id)) { const p = there(() => papers.briefOf(project, id)); return p && known(p); } if (/^f\d/.test(id)) { const f = there(() => files.file(project, id)); return f && sent(f); } const m = made.madeOf(project).find((x) => x.id === id); return m ? done(project)(m) : null; };
  return { all, known, list, one, sees, own };
};
// Before anything is given to a session: whoever gives it may read it. Who sees only their own is not told whether there is another.
export const mayGive = (caller, project, ids, ground) => {
  if (ids === undefined || (Array.isArray(ids) && ids.length === 0)) return; if (caller.kind === 'link') refuse(403, 'documents stay on their machine: give them at its own page');
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) refuse(400, '"given" is a list of names such as "f3" or "d1"'); if (caller.may.includes('admin')) return;
  const view = seenBy(caller, ground); for (const id of ids) { const it = view.one(project, id); if (!it || !view.sees(it)) refuse(403, `${id} is not one of your documents`); }
};

// The conversation of somebody else says that something was given, not what a private document is called.
export const veiled = (caller, project, body, ground) => {
  if (!Array.isArray(body?.events) || !body.events.some((e) => e.given?.length > 0)) return body; const view = seenBy(caller, ground);
  return { ...body, events: body.events.map((e) => (e.given ? { ...e, given: e.given.map((g) => { const it = view.one(project, g.id); return it && view.sees(it) ? g : { ...g, name: 'a private document' }; }) } : e)) };
};

const asking = ({ id, project, of, words, at, state, revision, made, note, problem, text }, whole = false) => ({ id, project, of, words, at, state, revision, made, note, problem, text: whole ? text : null });

// `write`: dashboard.write; `permit(caller, what)` checks a code where one is asked, and → what writes a line of the journal.
// → [status, body], or null for any other address.
export const papersRoute = async (request, url, caller, ground) => {
  const { papers, files, made, asks, instance, write, permit } = ground;
  const [head, ...rest] = url.pathname.split('/').slice(1).map((s) => { try { return decodeURIComponent(s); } catch { return refuse(400, 'unreadable address'); } });
  if (caller.kind === 'link' || !(head === 'papers.json' && rest.length === 0) && !(['papers', 'files', 'asks'].includes(head) && rest.length > 0 && rest.length < 4)) return null;
  const by = (wanted) => (request.method === wanted ? undefined : refuse(405, wanted)); no(refusal(caller, 'papers')); const view = seenBy(caller, ground); const { all, known } = view;
  if (head === 'papers.json') { by('GET'); const lists = Object.keys(all).map(view.list); return [200, clean({ ...Object.fromEntries(['papers', 'files', 'made'].map((k) => [k, lists.flatMap((l) => l[k]).sort((a, b) => b.at - a.at)])), asks: Object.keys(all).flatMap((p) => asks.asksOf(p)).filter((a) => sameBy(a.by, byOf(caller))).map((a) => asking(a)), loop: await ground.loop() })]; }
  const [project, id, action] = rest; if (!Object.hasOwn(all, project)) refuse(404, `no project "${project}" here for you`);
  if (head === 'asks') {
    const allow = (what, theirs) => no(refusal(caller, what, { write, theirs }));
    if (id === undefined) {
      by('POST'); allow('ask', true); const { of, words } = await bodyOf(request); worded(words); const it = typeof of === 'string' ? view.one(project, of) : null; no(refusal(caller, 'paper', { theirs: it !== null && view.sees(it) }));
      if (!it) refuse(404, `no document "${of}" in ${project}`); if (it.gone) refuse(409, `${of} was removed: bring it back first`); const isPaper = /^d\d/.test(of); const wrong = isPaper ? null : changeProblem(it.format ?? formatFor(it.name)); if (wrong) refuse(409, wrong);
      const noted = permit(caller, 'ask'); const a = asks.openAsk(project, { of, words, by: byOf(caller), revision: isPaper ? it.revision : null, copy: isPaper && refusal(caller, 'save', { theirs: view.own(it.owner) }) !== null }); noted(instance, `asked for a change to ${of} in ${all[project].repo}`); return [201, clean(asking(a))];
    }
    // Nobody else learns that something was asked.
    let a; try { a = asks.askOf(project, id); } catch { a = null; } if (!a || !sameBy(a.by, byOf(caller))) refuse(404, `nothing was asked as "${id}" in ${project}`);
    if (action === undefined) { by('GET'); return [200, clean(asking(a, true))]; }
    if (action === 'close') { by('POST'); allow('ask', true); await bodyOf(request); return [200, clean(asking(asks.closeAsk(project, id)))]; }
    if (action !== 'keep') return null; by('POST'); const { revision } = await bodyOf(request); const it = view.one(project, a.of); allow('save', it !== null && view.own(it.owner)); if (a.state !== 'ready') refuse(409, `${id} holds no text to keep`);
    const noted = permit(caller, 'save'); let p; try { p = papers.savePaper(project, a.of, { text: a.text, revision, by: byOf(caller), ai: true, apart: true, why: 'written by the model' }); } catch (e) { if (e instanceof Changed) refuse(412, e.message); throw e; }
    asks.closeAsk(project, id); noted(instance, `kept a change of the model to ${a.of} in ${all[project].repo}`); return [200, clean(known(p))];
  }
  // The one it is about, once it is known that they may see it.
  const it = id === undefined ? null : view.one(project, id); const theirs = it !== null && view.own(it.owner);
  if (id !== undefined) { no(refusal(caller, 'paper', { theirs: it !== null && view.sees(it) })); if (!it) refuse(404, `no ${head === 'files' ? 'file' : 'document'} "${id}" in ${project}`); }
  const allowed = (what) => no(refusal(caller, what, { write, theirs: id === undefined || theirs })); const line = (what, result) => `${DONE[what]} ${result.id} in ${all[project].repo}`;

  if (head === 'files') {
    if (id === undefined) {
      by('POST'); allowed('send'); if (!/^application\/octet-stream\b/.test(request.headers['content-type'] ?? '')) refuse(415, 'send the bytes of the file, with content-type: application/octet-stream');
      let name; try { name = decodeURIComponent(request.headers['x-peer-name'] ?? ''); } catch { name = ''; } if (name.trim() === '') refuse(400, 'give the name of the file in x-peer-name, as encodeURIComponent writes it');
      const bytes = await rawOf(request, LARGEST); readable(cleaned(name), bytes); const noted = permit(caller, 'send'); const f = files.sendFile(project, { name, bytes, by: byOf(caller) }); noted(instance, line('send', f)); return [201, clean(view.one(project, f.id))];
    }
    const isSent = /^f\d/.test(id); if (/^d\d/.test(id)) return null;
    if (isSent && ['remove', 'recover'].includes(action)) { by('POST'); allowed(action); await bodyOf(request); const noted = permit(caller, action); files[action === 'remove' ? 'removeFile' : 'restoreFile'](project, id, { by: byOf(caller) }); noted(instance, line(action, it)); return [200, clean(view.one(project, id))]; }
    if (['share', 'unshare'].includes(action)) {
      by('POST'); allowed(action); if (!isSent && !it.session) refuse(409, `${id} was made for an issue: whoever reads this instance reads it`); await bodyOf(request); const noted = permit(caller, action);
      (isSent ? files.shareFile : made.shareMade)(project, id, action === 'share', { by: byOf(caller) }); noted(instance, line(action, it)); return [200, clean(view.one(project, id))];
    }
    if (![undefined, 'file', 'words'].includes(action)) return null; by('GET');
    if (action === undefined) return [200, clean(it)];
    // A library that is not here yet is not fetched for a look: whoever serves this page serves others meanwhile.
    if (action === 'words') { const { text = null, problem = null } = isSent ? await files.wordsOf(project, id, { fetch: false }) : made.madeWords(project, id); return [200, { text, problem }]; }
    return [200, { name: cleaned(it.name), type: typeOf(it.format ?? it.name.split('.').at(-1)), data: (isSent ? files.bytesOf(project, id) : made.madeBytes(project, id)).toString('base64') }];
  }
  if (id !== undefined && !/^d\d/.test(id)) return null;
  const change = async (what, work) => {
    allowed(what); const body = await bodyOf(request, MOST); const noted = permit(caller, what); let result; try { result = work(body, byOf(caller)); } catch (e) { if (e instanceof Changed) refuse(412, e.message); throw e; }
    // Somebody who goes on writing is one line of the journal, not one for each word.
    if (what !== 'save' || result.at - (it?.at ?? 0) > 600_000 || JSON.stringify(it?.by) !== JSON.stringify(result.by)) noted(instance, line(what, result));
    return [id ? 200 : 201, clean(known(result))];
  };
  // With "words", the model writes its first text.
  if (id === undefined) { by('POST'); return change('compose', ({ kind, title, text, words }, who) => { if (words !== undefined) worded(words); const p = papers.openPaper(project, kind, { title, text, by: who }); if (words !== undefined) try { asks.openAsk(project, { of: p.id, words, by: who, revision: p.revision, first: true }); } catch (e) { papers.removePaper(project, p.id, { by: who }); throw e; } return p; }); }
  if (action !== undefined && Object.hasOwn(DOES, action)) {
    by('POST'); return change(DOES[action], ({ to, revision }, who) => ({ back: () => papers.bringBack(project, id, { to, revision, by: who }), remove: () => papers.removePaper(project, id, { by: who }), recover: () => papers.restorePaper(project, id), share: () => papers.sharePaper(project, id, true, { by: who }), unshare: () => papers.sharePaper(project, id, false) })[action]());
  }
  if (action === undefined && request.method === 'POST') return change('save', ({ revision, text, apart, ...pieces }, who) => papers.savePaper(project, id, { revision, by: who, apart: apart === true, text: text ?? composed(papers.paper(project, id).kind, pieces) }));
  if (![undefined, 'versions', 'file'].includes(action)) return null; by('GET');
  if (action === 'versions') return [200, clean({ versions: papers.historyOf(project, id) })];
  const asked = url.searchParams.get('revision'); const revision = asked === null ? undefined : /^[1-9]\d{0,8}$/.test(asked) ? Number(asked) : refuse(400, '"revision" is the number of a version');
  if (action === undefined) return [200, clean(known(papers.paper(project, id, { revision })))];
  const one = url.searchParams.get('sheet'); const sheet = one === null ? undefined : /^[1-9]\d{0,4}$/.test(one) ? Number(one) : refuse(400, '"sheet" is the number of a sheet, from 1');
  const { name, type, bytes } = await papers.exported(project, id, url.searchParams.get('as') ?? '', { revision, sheet }); return [200, { name: cleaned(name), type, data: bytes.toString('base64') }];
};
