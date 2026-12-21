// Self-check: node --experimental-strip-types apps/web/src/tax/notice.test.ts
import assert from 'node:assert/strict';
import { approvalState, daysLeft, nextCaseId, noticeStats, withEvent } from './notice.ts';

const now = new Date('2026-12-21T10:00:00').getTime();
assert.equal(daysLeft('2026-12-23', now), 2);
assert.equal(daysLeft('2026-12-21', now), 0);
assert.equal(daysLeft('2026-12-20', now), -1);
assert.equal(daysLeft(undefined, now), Infinity);
assert.equal(daysLeft('garbage', now), Infinity);

assert.equal(nextCaseId([], 2026), 'NTC-2026-0001');
assert.equal(nextCaseId([{ caseId: 'NTC-2026-0148' }, { caseId: 'NTC-2025-0900' }, {}], 2026), 'NTC-2026-0149');

const draft = { text: 'x', version: 2 };
assert.equal(approvalState({ draft }).valid, false);
assert.equal(approvalState({ draft, approval: { decision: 'Approved', by: 'A', at: '2026-12-21', version: 2 } }).valid, true);
const stale = approvalState({ draft: { text: 'y', version: 3 }, approval: { decision: 'Approved', by: 'A', at: '2026-12-21', version: 2 } });
assert.equal(stale.valid, false);
assert.match(stale.label, /invalidated/);
assert.equal(approvalState({ draft, approval: { decision: 'Rejected', by: 'A', at: '2026-12-21', version: 2 } }).valid, false);

const s = noticeStats([
  { status: 'Investigation', deadline: '2026-12-22' },
  { status: 'Pending approval', deadline: '2027-01-30' },
  { status: 'Submitted', deadline: '2026-12-01' },
], now);
assert.deepEqual(s, { total: 3, open: 2, urgent: 1, drafting: 1, pending: 1, submitted: 1 });

assert.equal(withEvent({ timeline: [] }, 'me').timeline.length, 0);
assert.equal(withEvent({}, 'me', 'did it').timeline![0].text, 'did it');
console.log('notice.ts self-check passed');
