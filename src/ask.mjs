// ONE QUESTION to a text model, and its answer; and the models that decide, in the order that a person gives them. Wherever the
// model is: src/models/talk.mjs speaks to it.

import { resolveAgent } from './agents.mjs';
import { HostFailure, hostFailure, machine, Spent, stop } from './config.mjs';
import { P, policy, say, serve } from './host.mjs';
import { converse } from './models/talk.mjs';

export const settings = () => (P ? policy() : machine());
export const textAgent = (all, name) => resolveAgent('make', { ...all, agents: { make: { model: name } } });
const awake = async (agent) => { if (!(await serve(agent))) hostFailure(agent.provider ? `the provider "${agent.provider.name}" does not answer` : 'the model does not answer: "peer logs engine"'); };

// What the studio and the documents write, { role, content }, a picture being an address that holds it, in the form of a conversation.
const said = (content) => (typeof content === 'string' ? content : content.filter((p) => p.type === 'text').map((p) => p.text).join('\n'));
const shown = (content) => (typeof content === 'string' ? [] : content.flatMap((p) => { const [, mime, data] = /^data:([\w/.+-]+);base64,(.*)$/s.exec(p.image_url?.url ?? '') ?? []; return data ? [{ mime, data }] : []; }));
export const conversationOf = (messages) => ({
  system: messages.filter((m) => m.role === 'system').map((m) => said(m.content)).join('\n\n') || undefined,
  messages: messages.filter((m) => m.role !== 'system').map(({ role, content }) => (role === 'assistant' ? { role: 'model', text: said(content) } : { role: 'user', text: said(content), ...(shown(content).length > 0 && { pictures: shown(content) }) })),
});
export const ask = async (all, name, messages, more) => askAgent(textAgent(all, name), messages, all.limits.agent_minutes, more);
// The same to the model of a session under way, which is in memory already. A language that Peer does not speak is that of its tool alone.
export const askAgent = async (agent, messages, minutes, { role = 'hand' } = {}) => {
  const to = agent.speaks === 'responses' ? textAgent(settings(), agent.entry) : agent; await awake(to);
  const r = await converse(to, { ...conversationOf(messages), minutes, role, ...(to.speaks === 'anthropic' && { most: 32_000 }) });
  return r.stop === 'refused' ? stop(`the model refuses to answer: ${r.text.slice(0, 300) || 'it does not say why'}`) : r.text;
};

// --- who decides ------------------------------------------------------------------------------------
// `use.mind`, one model or several, or the one that writes.
export const minds = (all = settings()) => [all.use.mind ?? all.use.text].flat().map((name) => textAgent(all, name));
// The next one is asked only when the one before does not answer or cannot be asked, and it is said: from this machine to the cloud,
// or back, is a decision of the person who named both. The money of the day is not that: Peer waits for the next one.
// → what `converse` gives, and `by`, the one that answered.
export const converseWith = async ([agent, ...others], request) => {
  try { await awake(agent); return { ...(await converse(agent, request)), by: agent }; } catch (e) {
    if (!(e instanceof HostFailure) || e instanceof Spent || others.length === 0) throw e;
    say(`${e.message}. I ask ${others[0].entry ?? others[0].model}`); return converseWith(others, request);
  }
};
