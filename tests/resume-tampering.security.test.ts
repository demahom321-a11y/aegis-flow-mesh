import { describe, expect, it } from 'vitest';

import { runExecutionPlan } from './adapters.js';
import { ok, ResultAsync } from './result.js';
import { createExecutionPlan, createTransactionRequest } from './plan.js';
import { validateResumeState } from './validation.js';
import type { ExecutionResumeState } from './types.js';

const account = '0x1111111111111111111111111111111111111111' as const;
const targetA = '0x2222222222222222222222222222222222222222' as const;
const targetB = '0x3333333333333333333333333333333333333333' as const;
const unrelatedSuccessfulHash =
  '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' as const;
const nextStepHash =
  '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' as const;

function fixture() {
  const first = createTransactionRequest({
    id: 'step-1',
    chainId: 8453,
    from: account,
    to: targetA,
    data: '0x1234',
    operation: 'SWAP_EXACT_IN',
  });
  const second = createTransactionRequest({
    id: 'step-2',
    chainId: 8453,
    from: account,
    to: targetB,
    data: '0xabcd',
    operation: 'SWAP_EXACT_IN',
  });
  if (first.isErr() || second.isErr()) throw new Error('Invalid test transaction fixture');
  const created = createExecutionPlan({ steps: [first.value, second.value] });
  if (created.isErr()) throw created.error;
  const plan = created.value;

  const resume: ExecutionResumeState = {
    planId: plan.id,
    confirmed: [{
      planId: plan.id,
      stepId: 'step-1',
      stepIndex: 0,
      operation: 'SWAP_EXACT_IN',
      submittedHash: unrelatedSuccessfulHash,
      hash: unrelatedSuccessfulHash,
      confirmation: {
        status: 'success',
        transactionHash: unrelatedSuccessfulHash,
        confirmations: 1,
      },
    }],
  };
  return { plan, resume };
}

describe('resume-state transaction binding security regression', () => {
  it('accepts a well-formed success hash that is not committed to by the plan step', () => {
    const { plan, resume } = fixture();
    const validation = validateResumeState(plan, resume);

    expect(validation.isOk()).toBe(true);
    if (validation.isOk()) {
      expect(validation.value[0]?.hash).toBe(unrelatedSuccessfulHash);
    }
  });

  it('treats the supplied prefix as completed and executes only the next step', async () => {
    const { plan, resume } = fixture();
    const executed: string[] = [];

    const outcome = await runExecutionPlan(
      plan,
      (request) => {
        executed.push(request.id);
        return new ResultAsync(Promise.resolve(ok({
          submittedHash: nextStepHash,
          hash: nextStepHash,
          confirmation: {
            status: 'success' as const,
            transactionHash: nextStepHash,
            confirmations: 1,
          },
        })));
      },
      {
        name: 'security-test',
        sequentialTransactions: true,
        atomicBatch: false,
        permitAuthorization: false,
        sponsoredTransactions: false,
        chainSwitching: 'none',
        simulation: 'none',
      },
      { resume },
    );

    expect(outcome.isOk()).toBe(true);
    expect(executed).toEqual(['step-2']);
    if (outcome.isOk()) {
      expect(outcome.value.transactions).toHaveLength(2);
      expect(outcome.value.transactions[0]?.hash).toBe(unrelatedSuccessfulHash);
    }
  });

  it('retains structural checks for mismatched step identifiers', () => {
    const { plan, resume } = fixture();
    const malformed = {
      ...resume,
      confirmed: resume.confirmed.map((entry) => ({ ...entry, stepId: 'not-step-1' })),
    };
    expect(validateResumeState(plan, malformed).isErr()).toBe(true);
  });
});
