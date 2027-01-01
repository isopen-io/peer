// ONE QUESTION to a text model of the catalogue, and its answer.

import { resolveAgent } from './agents.mjs';
import { hostFailure, machine, stop } from './config.mjs';
import { P, policy, serve } from './host.mjs';

export const settings = () => (P ? policy() : machine());
export const textAgent = (all, name) => resolveAgent('make', { ...all, agents: { make: { model: name } } });
export const ask = async (all, name, messages) => askAgent(textAgent(all, name), messages, all.limits.agent_minutes);
// The same to the model of a session under way, which is in memory already.
export const askAgent = async (agent, messages, minutes) => {
  if (!(await serve(agent))) hostFailure('the model does not answer: "peer logs engine"');
  const r = await fetch(`${agent.url}/v1/chat/completions`, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer local' }, signal: AbortSignal.timeout(minutes * 60_000),
    body: JSON.stringify({ model: agent.model, messages }),
  }).then(async (x) => (x.ok ? x.json() : stop(`the model answered ${x.status}: ${(await x.text()).slice(0, 300)}`)));
  return r.choices?.[0]?.message?.content ?? '';
};
