// Some tests only mean something in this system's real sandbox. Without one they are skipped, except where its absence is
// itself a failure: PEER_REAL_SANDBOX=1, on the CI.
import { platform } from '../src/platform.mjs';

const missing = platform().sandbox.problem();
if (missing && process.env.PEER_REAL_SANDBOX) throw new Error(missing);
export const withoutSandbox = missing ?? false;
