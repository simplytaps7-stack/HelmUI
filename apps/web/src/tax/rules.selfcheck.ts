// Self-check for the rule engine. Run from apps/web: $(ls -d ../../node_modules/.pnpm/esbuild@*/node_modules/esbuild/bin/esbuild | head -1) src/tax/rules.selfcheck.ts --bundle --platform=node --define:import.meta.env={} | node
import { checkDraft, draftUntilValid, templateDraft } from './rules';
import { SEED } from './seed';

const ok = (cond: unknown, msg: string) => { if (!cond) throw new Error(`FAIL: ${msg}`); console.log(`PASS: ${msg}`); };
const failing = (text: string, n: (typeof SEED)[number]) => checkDraft(text, n).filter((c) => !c.ok).map((c) => c.id);

for (const n of SEED.filter((x) => x.din)) ok(failing(templateDraft(n), n).length === 0, `${n.id} (${n.dept} ${n.section}) template meets every rule`);
const northstar = SEED.find((x) => !x.din)!;
ok(failing(templateDraft(northstar), northstar).join() === 'din', 'missing DIN is the only failing rule');
const abc = SEED[0];
ok(failing(templateDraft(abc).replace(/Annexure \d+/g, 'Doc'), abc).includes('annexure'), 'removing annexures fails the annexure rule');
ok(failing(templateDraft(abc).replace(/to be furnished/g, 'enclosed'), abc).includes('gaps'), 'asserting a partial document fails the evidence-gap rule');
ok(failing('Generic reply', { ...abc, section: '999' }).join() === 'pack', 'unknown section has no rule pack and blocks approval');
draftUntilValid(northstar).then((d) => {
  ok(d.attempts.length === 1 && d.attempts[0].source.startsWith('Rule template'), 'without an AI model, the template is used once (rebuild cannot invent facts)');
  ok(d.attempts[0].failed.length === 1, 'attempt records the failing rule for the consultant');
});
