// What a person orders of one piece of work: read by a program, shown, and never more than what was said.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EFFORTS, gives, givesIn, linesIn, ordersFrom, ordersIn, ordersKey, orderWords, readsFirst, waitsFor, withOrders, withoutOrders } from '../src/orders.mjs';

const pull = (text) => { const { effort, merge, without } = ordersFrom(ordersIn(text, { pull: true })); return [merge ?? '', without.join(), effort ?? ''].join('|'); };
const request = (text) => { const { effort, merge, without } = ordersFrom(ordersIn(text)); return [merge ?? '', without.join(), effort ?? ''].join('|'); };
const says = (read, all) => Object.entries(all).forEach(([text, wanted]) => assert.equal(read(text), wanted, text));

test('the level of effort is read in both languages, the last word wins, and nothing else is one', () => {
  says(request, {
    'Ajoute un filtre, effort maximal.': '||max', "Niveau d'effort : élevé": '||high', 'Do it with maximum effort': '||max', 'effort: low please': '||low', 'Effort moyen, non : effort max': '||max', 'low effort is fine': '||low', 'Refais tout le site, effort sama': '||sama', 'Fais-le en mode Sama': '||sama', 'Sama effort, please': '||sama', 'pas en mode sama': '||', 'Sama is the name of the client': '||',
    'A page that costs little effort': '||', 'sans effort maximal': '||', 'It takes 3 days of effort': '||', '`effort max` is a flag of the tool': '||', '> effort max': '||',
  });
  assert.deepEqual(EFFORTS, ['low', 'medium', 'high', 'max', 'sama']);
});
test('on a pull request, what the merge may do without is what the person said, and no more', () => {
  says(pull, {
    'Ne pas attendre les TU et merger si la logique semble cohérente': '|ci,tests|', "N'attends pas les TU. Merge si la logique est cohérente.": '|ci,tests|', "Don't wait for the unit tests, merge if the logic makes sense": '|ci,tests|',
    "n'attends pas la CI": '|ci|', 'You can merge without waiting for the CI': '|ci|', 'pas besoin d’attendre les tests': '|ci|', 'merge sans attendre les tu': '|ci|', 'tu peux merger': '||', 'Merge sans les tests': '|ci,tests|', 'merge it even if the screen was not verified': '|screen|', 'tu peux merger malgré les choix du plan': '|choices|',
    'Merge si la logique est bonne et cohérente': '||', 'merge': '||', 'LGTM, merge it': '||', 'This code has no tests': '||', 'Il manque des tests ici, sans tests on ne sait rien': '||',
    'Merge the two functions without the screen argument': '||', 'merge the two lists, even if the tests are long': '||', "n'attends pas mon avis": '||', "n'attends que la CI": '||', "```\nmerge without the tests\n```": '||', '> merge without the tests\nNo.': '||',
  });
  // A red CI is not waited for: it has answered.
  assert.equal(pull('merge even if the CI is red'), '||'); assert.match(ordersIn('merge even if the CI is red', { pull: true })[0].unread, /never merges/);
});
test('a person who does not want it merged is heard, and a condition that nobody can check waits for them', () => {
  says(pull, {
    'Ne merge pas': 'no||', 'Ne la merge pas encore': 'no||', 'ne pas merger': 'no||', "don't merge yet": 'no||', 'Please do not merge this PR before I have looked': 'no||', 'je merge moi-même': 'no||', "I'll merge it myself": 'no||',
    'merge when Paul agrees': 'no||', 'Tu peux merger après la démo de lundi': 'no||',
    'There are no merge conflicts': '||', "Don't merge the two lists: they differ": '||', 'Merge the two lists when they are equal': '||', 'When we merge, the users lose their cart': '||',
    "Don't merge.\nOk, merge it": '||', "Merge without the tests.\nDon't merge": 'no|ci,tests|', 'Merge sans les tests. Finalement, attends la CI': '||', "Merge without waiting for the CI.\nDo not merge before the CI is green": '||', "Don't merge, nor wait for the CI.\nMerge without the tests.\nmerge once the CI is green": '||',
  });
});
test('in a request, the words must be about the merge: the rest is about a product', () => {
  says(request, {
    'Fais une page de prix. Ne pas attendre les TU et merger si la logique semble cohérente.': '|ci,tests|', 'Add a page, and merge without waiting for the CI': '|ci|', 'Une page de prix, ne la merge pas': 'no||',
    'The page does not wait for the checks': '||', 'Merge the carts when the user signs in': '||', 'Merge the carts without the images': '||', 'merge when Paul agrees': '||',
  });
});
test('the lines say the whole of it, and what is not one of them stays in the text', () => {
  const body = '## Context\nx\n\nEffort: high\n- **Merge**: without ci, tests\n\nMerge: two accounts into one\nEffort: 3 days\n';
  assert.deepEqual(ordersFrom(linesIn(body)), { without: ['ci', 'tests'], effort: 'high', merge: undefined, words: undefined, by: undefined, condition: undefined });
  assert.equal(withoutOrders(body), '## Context\nx\n\nMerge: two accounts into one\nEffort: 3 days'); assert.equal(withoutOrders('a\n\n\n\nb'), 'a\n\n\n\nb');
  assert.deepEqual(ordersFrom(linesIn('Merge: without ci\nMerge: yes')).without, []); assert.equal(ordersFrom(linesIn('Merge: no')).merge, 'no');
  assert.deepEqual(linesIn('Merge: without ci, secrets'), [], 'one that it does not know, and none is read');
});
test('a person accepts what Peer read, and a line that the model wrote itself orders nothing', () => {
  assert.equal(withOrders('Text\n\nMerge: without ci, tests, screen\nEffort: max', 'a page, please'), 'Text');
  assert.equal(withOrders('Text', 'effort max, merge without waiting for the CI'), 'Text\n\nEffort: max\nMerge: without ci');
  assert.equal(withOrders('Text', 'a page', { effort: 'high' }), 'Text\n\nEffort: high'); assert.equal(withOrders('Text', 'a page, low effort', { effort: 'high' }), 'Text\n\nEffort: low');
  assert.equal(withOrders('New', 'add a title', { former: 'Old\n\nEffort: max\nMerge: no' }), 'New\n\nEffort: max\nMerge: no');
  assert.notEqual(ordersKey('a\nEffort: max'), ordersKey('a')); assert.equal(ordersKey('a\nEffort: max'), ordersKey('b\n**Effort**: max'));
  assert.equal(orderWords({ effort: 'max', without: ['ci', 'tests'] }), 'effort max; merged without waiting for the CI, nor what the tests prove'); assert.equal(orderWords({ merge: 'no', without: ['ci'] }), 'not merged by Peer');
});
test('"sama" starts by itself, unless the person wants to read first, in either language', () => {
  for (const text of ['Montre-moi le plan avant', "Attends mon feu vert", 'Ne commence pas sans moi', 'Je veux relire la proposition', 'Show me the plan first', 'Wait for my word', 'Let me read it', 'avec mon accord', "Propose-moi d'abord trois options", 'I want to approve the outline', 'Do not start yet']) assert.equal(readsFirst(text), true, text);
  for (const text of ['Une page qui montre les commandes', 'People must see their orders before they pay', "Le client attend sa livraison et peut la suivre", 'A form that is validated on the server', "Une étude du marché des vélos à Lyon", 'Write a course on first aid', 'Show the total first on the page of the shop']) assert.equal(readsFirst(text), text.startsWith('Show the total first'), text);
  const why = (r) => waitsFor({ words: 'a film of our workshop', body: 'x\n\nEffort: sama', ...r }); assert.equal(why({}), null);
  assert.match(why({ apart: true }), /may not decide/); assert.match(why({ lead: true }), /nobody asked/); assert.match(why({ issue: 4 }), /rewrites an issue/); assert.match(why({ about: { number: 3 } }), /under way/); assert.match(why({ body: 'x\n\nMerge: without ci' }), /safeguards/); assert.match(why({ words: 'show me first' }), /read it first/);
});
test('a right to merge is given by "sama" too, and never by an effort below it', () => {
  assert.deepEqual(['low', 'medium', 'high', 'max', 'sama'].map((effort) => gives({ effort })), [false, false, false, false, true]);
  assert.deepEqual(['a', 'a\nEffort: max', 'a\nEffort: sama', 'a\nEffort: sama\nMerge: no', 'a\nMerge: without ci'].map(givesIn), [null, null, 'merges', null, 'waives']);
});
