// Runs each case in prompt-cases.json through the real summary provider with two prompts, interleaved, and prints
// the pairs plus word counts. Judge the pairs by reading them aloud: naturalness, usefulness, specificity, repetition, accuracy.
// Synthetic text only: never feed it real pane or transcript text. It calls the model, so it is not part of `npm test`.
// Usage: node --env-file=$HOME/.narrator/config.env measure/prompt-compare.mjs [oldPrompt.md] [newPrompt.md]
//   oldPrompt defaults to prompt.md as committed on main (git show main:narrator/prompt.md); newPrompt defaults to prompt.md.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createAnthropic } from '../lib/llm-anthropic.mjs';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const [oldArg, newArg] = process.argv.slice(2);
const oldRaw = oldArg ? fs.readFileSync(oldArg, 'utf8').trim() : execFileSync('git', ['show', 'main:narrator/prompt.md'], { cwd: here('..') }).toString().trim();
const newRaw = newArg ? fs.readFileSync(newArg, 'utf8').trim() : fs.readFileSync(here('../prompt.md'), 'utf8').trim();
const fill = (raw) => raw.replaceAll('{{user}}', process.env.NARRATOR_USER_NAME || 'the user');

const cases = JSON.parse(fs.readFileSync(here('./prompt-cases.json'), 'utf8'));
const make = (system) => createAnthropic({ apiKey: process.env.ANTHROPIC_API_KEY ?? '', baseUrl: process.env.NARRATOR_LLM_BASE_URL || undefined, modelId: process.env.NARRATOR_LLM_MODEL || undefined, system });
const models = { old: make(fill(oldRaw)), new: make(fill(newRaw)) };
const words = (s) => s.trim().split(/\s+/).length;
const total = { old: 0, new: 0 };

for (const c of cases) {
  console.log(`\n[${c.scenario}] ${c.id}`);
  for (const which of ['old', 'new']) {
    try {
      const r = await models[which].summarise({ text: c.text, lastTool: c.lastTool, label: c.label });
      total[which] += words(r.text);
      console.log(`  ${which.padEnd(3)} (${String(words(r.text)).padStart(2)}w) ${r.text}`);
    } catch (e) {
      console.log(`  ${which.padEnd(3)} ERROR ${e.name}`);
    }
  }
}
console.log(`\nmean words: old ${(total.old / cases.length).toFixed(1)}, new ${(total.new / cases.length).toFixed(1)}`);
