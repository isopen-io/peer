// THE DOCUMENTS ON THE PAGE: what each address under /papers does. They are those of this instance, for whoever may read here;
// none of it goes through a link. What is kept, and how, is in src/papers.mjs.
//
//   GET  /papers.json                               the documents of every project here
//   POST /papers/<project>                          { kind, title }, or { kind, text } → a new one
//   GET  /papers/<project>/<id>?revision=<n>        one, in the pieces that the page changes
//   POST /papers/<project>/<id>                     { revision, and text, or settings and body, or book } → saved; with
//                                                   { apart: true }, the version before stays among the versions in any case
//   GET  /papers/<project>/<id>/versions            what it was
//   GET  /papers/<project>/<id>/file?as=docx        the file, made now; as=csv&sheet=2 for one sheet of a workbook
//   POST /papers/<project>/<id>/back|remove|recover

import { cleaned, Changed, composed } from '../../papers.mjs';
import { bodyOf, refuse } from '../api.mjs';
import { byOf, refusal } from './console-rules.mjs';

const MOST = 2_500_000;
// Nothing in what is kept is invisible, and an emoji made of several stays one: `shown` would write it in pieces.
const clean = (v) => (typeof v === 'string' ? cleaned(v) : Array.isArray(v) ? v.map(clean) : v !== null && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clean(x)])) : v);
const DOES = { back: 'rewind', remove: 'remove', recover: 'recover' };
const DONE = { compose: 'made', save: 'wrote', rewind: 'brought back a version of', remove: 'removed', recover: 'brought back' };

// `papers`: what `papersWith` of src/papers.mjs gives; `projects` → { <name>: { repo } }; `permit(caller, what)` checks a code where one is
// asked, and → what writes a line of the journal. → [status, body], or null for any other address.
export const papersRoute = async (request, url, caller, { papers, projects, instance, write, permit }) => {
  const [head, ...rest] = url.pathname.split('/').slice(1).map((s) => { try { return decodeURIComponent(s); } catch { return refuse(400, 'unreadable address'); } });
  if (caller.kind === 'link' || !(head === 'papers.json' && rest.length === 0) && !(head === 'papers' && rest.length > 0 && rest.length < 4)) return null;
  const no = (r) => (r ? refuse(r.code, r.words) : undefined); const by = (wanted) => (request.method === wanted ? undefined : refuse(405, wanted)); const all = projects(); const known = (p) => ({ instance, repo: all[p.project].repo, ...p });
  no(refusal(caller, 'papers'));
  if (head === 'papers.json') { by('GET'); return [200, clean({ papers: Object.keys(all).flatMap((name) => papers.papersOf(name).map(known)).sort((a, b) => b.at - a.at) })]; }
  const [project, id, action] = rest; if (!Object.hasOwn(all, project)) refuse(404, `no project "${project}" here for you`);
  const there = () => { try { return papers.paper(project, id); } catch (e) { if (/^no document /.test(e.message)) refuse(404, e.message); throw e; } };
  const change = async (what, work) => {
    no(refusal(caller, what, { write })); const body = await bodyOf(request, MOST); const before = id === undefined ? null : there(); const noted = permit(caller, what); let made; try { made = work(body, byOf(caller)); } catch (e) { if (e instanceof Changed) refuse(412, e.message); throw e; }
    // Somebody who goes on writing is one line of the journal, not one for each word.
    if (what !== 'save' || made.at - (before?.at ?? 0) > 600_000 || JSON.stringify(before?.by) !== JSON.stringify(made.by)) noted(instance, `${DONE[what]} ${made.id} in ${all[project].repo}`);
    return [id ? 200 : 201, clean(known(made))];
  };
  if (id === undefined) { by('POST'); return change('compose', ({ kind, title, text }, who) => papers.openPaper(project, kind, { title, text, by: who })); }
  if (action !== undefined && Object.hasOwn(DOES, action)) {
    by('POST'); return change(DOES[action], ({ to, revision }, who) => ({ back: () => papers.bringBack(project, id, { to, revision, by: who }), remove: () => papers.removePaper(project, id, { by: who }), recover: () => papers.restorePaper(project, id) })[action]());
  }
  if (action === undefined && request.method === 'POST') return change('save', ({ revision, text, apart, ...pieces }, who) => papers.savePaper(project, id, { revision, by: who, apart: apart === true, text: text ?? composed(papers.paper(project, id).kind, pieces) }));
  if (![undefined, 'versions', 'file'].includes(action)) return null; by('GET'); there();
  if (action === 'versions') return [200, clean({ versions: papers.historyOf(project, id) })];
  const asked = url.searchParams.get('revision'); const revision = asked === null ? undefined : /^[1-9]\d{0,8}$/.test(asked) ? Number(asked) : refuse(400, '"revision" is the number of a version');
  if (action === undefined) return [200, clean(known(papers.paper(project, id, { revision })))];
  const one = url.searchParams.get('sheet'); const sheet = one === null ? undefined : /^[1-9]\d{0,4}$/.test(one) ? Number(one) : refuse(400, '"sheet" is the number of a sheet, from 1');
  const { name, type, bytes } = await papers.exported(project, id, url.searchParams.get('as') ?? '', { revision, sheet }); return [200, { name: cleaned(name), type, data: bytes.toString('base64') }];
};
