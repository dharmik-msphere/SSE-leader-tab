import { STEP } from '../config';
import { subscribe as step1 } from './step1-polling';
import { subscribe as step2 } from './step2-sse';
import { subscribe as step3 } from './step3-leader';

// Pick the active transport from the STEP constant. All three satisfy the
// `Subscribe` type, so App.tsx never needs to know which one is running.
const steps = {
    1: step1,
    2: step2,
    3: step3
};

export const subscribe = steps[STEP];
