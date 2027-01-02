import { createP3ServerAtoms } from "@t3tools/client-runtime/p3/serverAtoms";

import { connectionAtomRuntime } from "../connection/runtime";

export const p3ServerEnvironment = createP3ServerAtoms(connectionAtomRuntime);
