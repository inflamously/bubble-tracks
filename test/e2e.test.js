// End to end: build a development track by running every CLI command in turn, as an agent would.
// Each command is its own test, named after it, with its output in the report.
// BUBBLES_TRANSCRIPT=<file> also writes the rendered session there, as material for the flow analysis.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync, spawnSync } from 'child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(__dirname, '..', 'skills', 'bubble', 'scripts', 'cli', 'bubble.js');
const INSTALL = path.join(__dirname, '..', 'install.js');
const CODEX_FOOTER = path.join(path.dirname(CLI), 'codex-statusline.js');

// Stop a real CLI process immediately after one replacement, bypassing its cleanup.
const INTERRUPT = `
  const fs = require('node:fs');
  const stopAfter = process.argv.pop();
  const rename = fs.renameSync;
  fs.renameSync = (from, to) => {
    rename(from, to);
    if (require('node:path').basename(to) === stopAfter) process.exit(77);
  };
  import(require('node:url').pathToFileURL(process.argv[1]));
`;

// Let a second CLI finish after a particular file check, without relying on process timing.
const COMPETE = `
  const fs = require('node:fs');
  const { afterRead, afterExists, args } = JSON.parse(process.argv.pop());
  const method = afterExists ? 'existsSync' : 'readFileSync';
  const check = fs[method];
  let ran = false;
  fs[method] = (file, ...options) => {
    const data = check(file, ...options);
    if (!ran && require('node:path').basename(file) === (afterExists ?? afterRead)) {
      ran = true;
      require('node:child_process').execFileSync(process.execPath, [...process.argv.slice(1, 4), ...args]);
    }
    return data;
  };
  import(require('node:url').pathToFileURL(process.argv[1]));
`;

/** A temp repo and an empty home, so the user's own abilities never leak in. */
function session() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bubbles-e2e-'));
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bubbles-e2e-home-'));
  const env = { ...process.env, HOME: home, USERPROFILE: home, BUBBLES_ASCII: '', CLAUDE_CODE_SESSION_ID: 'e2e-chat', CODEX_THREAD_ID: '', CLAUDE_CONFIG_DIR: '' };
  const transcript = [];
  /** A test that runs one command, reports its output, and checks the exit code and every pattern. */
  const step = (args, patterns = [], status = 0, interruption) => {
    const cmd = `bubble ${args.join(' ')}`;
    it(status ? `${cmd} → exit ${status}` : cmd, (t) => {
      const argv = [CLI, '--dir', dir, ...args];
      if (typeof interruption === 'string') {
        argv.unshift('-e', INTERRUPT);
        argv.push(interruption);
      } else if (interruption) {
        argv.unshift('-e', COMPETE);
        argv.push(JSON.stringify(interruption));
      }
      const r = spawnSync(process.execPath, argv, { encoding: 'utf8', env });
      const out = (r.stdout + r.stderr).trimEnd();
      transcript.push(`$ ${cmd}\n${out}\n[exit ${r.status}]`);
      for (const line of out.split('\n')) t.diagnostic(line);
      assert.strictEqual(r.status, status, `${cmd}\n${out}`);
      for (const p of [patterns].flat()) assert.match(out, p, cmd);
    });
  };
  /** A test that asks the Codex footer provider for this repo's line, reports it, and checks every pattern. */
  const codexFooterStep = (patterns) => {
    it('the Codex footer', (t) => {
      const request = {
        jsonrpc: '2.0', id: 1, method: 'resources/read',
        params: { uri: 'ui://bubble-tracks/footer', _meta: { 'com.openai/codex-statusline-state': { thread: { workspace: { cwd: dir } } } } },
      };
      const provider = spawnSync(process.execPath, [CODEX_FOOTER], { encoding: 'utf8', env, input: JSON.stringify(request) + '\n' });
      assert.strictEqual(provider.status, 0, provider.stderr);
      const footerLine = JSON.parse(JSON.parse(provider.stdout).result.contents[0].text).children[0];
      transcript.push(`(Codex footer)\n${footerLine}`);
      t.diagnostic(footerLine);
      for (const p of [patterns].flat()) assert.match(footerLine, p);
    });
  };
  /** A test that writes a made-up Claude Code log, so the commands after it run in a chat of that size. */
  const setBubbleUsage = (tokens) => {
    it(`(the chat holds ${tokens} tokens)`, () => {
      const project = path.join(home, '.claude', 'projects', 'made-up');
      fs.mkdirSync(project, { recursive: true });
      const answer = { type: 'assistant', message: { usage: { input_tokens: tokens } } };
      fs.writeFileSync(path.join(project, 'e2e-chat.jsonl'), JSON.stringify(answer) + '\n');
    });
  };
  const read = (name) => JSON.parse(fs.readFileSync(path.join(dir, '.bubble-tracks', `${name}.json`), 'utf8'));
  const exists = (name) => fs.existsSync(path.join(dir, '.bubble-tracks', `${name}.json`));
  function git(...args) {
    const isolated = Object.fromEntries(Object.entries(env).filter(([key]) => !/^GIT_/i.test(key)));
    execFileSync('git', args, { cwd: dir, env: { ...isolated, GIT_CONFIG_NOSYSTEM: '1' } });
  }
  return { dir, step, codexFooterStep, setBubbleUsage, read, exists, transcript, git };
}

describe('e2e: a development track from sketch to close', () => {
  // One session for the whole story: the tests below run in order, each building on the last.
  const { dir, step, codexFooterStep, setBubbleUsage, read, exists, transcript, git } = session();
  after(() => {
    if (process.env.BUBBLES_TRANSCRIPT) fs.writeFileSync(process.env.BUBBLES_TRANSCRIPT, transcript.join('\n\n') + '\n');
  });

  describe('sketch a track with one fog bubble', () => {
    step(['show'], /switch <name>/, 1);
    step(['frobnicate'], /unknown command "frobnicate" — try: help/, 1); // named even with no track yet
    step(['create', 'dev', 'Dev track'], [/created track "dev"/, /Dev track {3}S F/]);
    step(['create', 'dev'], /track "dev" already exists — use: switch dev/, 1);
    step(['switch', 'de'], /no track "de" — did you mean "dev"\? To resume: switch dev\. For a new track: create de/, 1); // a near miss writes nothing
    step(['switch', 'Dev'], /resumed track "dev" \(names ignore case: "Dev" is "dev"\)/); // case only: the same track
    step(['create', 'DEV'], /track "dev" already exists — use: switch dev/, 1);
    step(['add', 'Parse input'], [/added bubble "Parse input"/, /→ 1 {3}◐ todo {3}Parse input/]);
    step(['add', '?'], [/added fog "\?\?\?" — no reason yet, say why it's unclear: why 2 <text>/, /S ◐──❓ F/]);
    step(['add', 'Write output'], /S ◐──❓──○ F/);
    // a title that isn't 2–4 words only warns: the bubble is still added
    step(['insert', 'at', '2', 'Validate'], [/added bubble "Validate" \(⚠ 1 word — a title is 2–4 words; details go in a hint\)/, /2 {3}○ todo {3}Validate/]);
    step(['hint', '1', 'read stdin'], [/hint 1 on "Parse input": read stdin\n/, /↳ 1 read stdin/]);
    step(['boundary', '1', 'src/parse.ts'], [/boundary on "Parse input": src\/parse\.ts\n/, /▣ boundary \(bubble 1\): src\/parse\.ts\n/]);
    step(['hint', '1', 'one line each'], [/hint 2 on "Parse input": one line each\n/, /↳ 1 read stdin\n {8}↳ 2 one line each\n/]);
    // three hints at most: adding never wipes one, and overwriting or dropping needs force
    step(['hint', '1', 'skip empty lines'], /hint 3 on "Parse input": skip empty lines\n/);
    step(['hint', '1', 'trim spaces'], /"Parse input" has 3 hints, 3 at most — ask the human which one goes, then overwrite it with hint N M <text> --force, or drop it with hint N M - --force\n {4}1 {2}read stdin\n {4}2 {2}one line each\n {4}3 {2}skip empty lines/, 1);
    step(['hint', '1', '2', 'one JSON each'], /that overwrites hint 2 on "Parse input": one line each — confirm with the human, then re-run with --force, or add a hint instead: hint N <text>/, 1);
    step(['hint', '1', '2', 'one JSON each', '--force'], [/hint 2 on "Parse input": "one line each" → "one JSON each"/, /↳ 2 one JSON each\n/]);
    step(['hint', '1', '2', '--force'], /hint 2 needs text: hint N 2 <text> --force overwrites it \(hint N 2 - --force drops it\)/, 1);
    step(['hint', '1'], /hint needs text \(or with --force: M - to drop hint M, - to drop all\)/, 1);
    step(['hint', '1', '3', '-'], /that drops hint 3 on "Parse input": skip empty lines — confirm with the human, then re-run with --force/, 1);
    step(['hint', '1', '-'], /that drops 3 hints on "Parse input" — confirm with the human, then re-run with --force\n {4}1 {2}read stdin\n/, 1);
    step(['hint', '1', '3', '-', '--force'], /dropped hint 3 on "Parse input": skip empty lines/);
    step(['hint', '1', '2', '-', '--force'], /dropped hint 2 on "Parse input": one JSON each/);
    step(['hint', '1', '2', 'files'], /no hint 2 on "Parse input" — hint N M <text> overwrites hint M; a new hint can't start with a number/, 1);
    step(['hint', '2', '-'], /no hints on "Validate" to drop/);
    // the boundary is a field of its own: hints leave it alone
    step(['boundary', '1'], /usage: boundary N <places> \[--force\] \| boundary N - --force/, 1);
    step(['boundary', '1', 'src/parse.ts, test/'], /that replaces the boundary on "Parse input": src\/parse\.ts — confirm with the human, then re-run with --force/, 1);
    step(['boundary', '1', 'src/parse.ts, test/', '--force'], [/boundary on "Parse input": src\/parse\.ts, test\/\n/, /▣ boundary \(bubble 1\): src\/parse\.ts, test\/\n/]);
    step(['show', '--ascii'], /% boundary \(bubble 1\): src\/parse\.ts, test\/\n/);
    it('dev.json keeps the hint and the boundary apart', () => {
      const { hints, boundary } = read('dev').bubbles[0];
      assert.deepStrictEqual([hints, boundary], [['read stdin'], 'src/parse.ts, test/']);
    });
    // more than five places only warns: the boundary is still saved
    step(['boundary', '1', 'a.ts, b.ts, c.ts, d.ts, e.ts, f.ts', '--force'], [/f\.ts \(⚠ 6 places, about 5 at most — a wide boundary often means two bubbles\)\n/, /▣ boundary \(bubble 1\): a\.ts, b\.ts, c\.ts, d\.ts, e\.ts, f\.ts\n/]);
    step(['boundary', '1', '-'], /that clears the boundary on "Parse input": a\.ts, .* — confirm with the human, then re-run with --force/, 1);
    step(['boundary', '1', '-', '--force'], /cleared boundary on "Parse input"/);
    step(['boundary', '1', '-'], /no boundary on "Parse input" to clear/);
    step(['hint', '2', '--', '-v prints each rule'], /↳ 1 -v prints each rule/);
    step(['hint', '2', '-', '--force'], /dropped 1 hint on "Validate"/);
    step(['rename', '2', 'Check the input before parsing'], /renamed "Validate" → "Check the input before parsing" \(⚠ 5 words — a title is 2–4 words; details go in a hint\)/);
    step(['rename', '2', 'Check the input before processing'], /⚠ 5 words, 33 characters — use 2–4 words and at most 30 characters/);
    step(['rename', '2', 'Check unsupported input formats'], [/⚠ 31 characters — use 2–4 words and at most 30 characters\. Put details in a hint\./, /2 {3}○ todo {3}Check unsupported input formats/]);
    step(['rename', '2', 'Check input'], /renamed "Check unsupported input formats" → "Check input"\n/);
  });

  describe('plan: goal and guards on the track', () => {
    step(['goal', 'Parse and check input'], [/goal: Parse and check input/, /⚑ goal: Parse and check input/]);
    step(['goal', 'Parse input'], /already has a goal: "Parse and check input" — a new goal is a new track: diverge <name>/, 1);
    step(['goal', '-'], /a goal is set once and can't be cleared/, 1);
    step(['goal', 'Parse input', '--force'], /goal "Parse and check input" → "Parse input"/);
    step(['goal', 'Parse and check input', '--force'], /⚑ goal: Parse and check input/);
    step(['guard', 'show'], /no guards — add one: guard <text>/);
    step(['guard', 'no new deps'], [/guard 1: no new deps/, /¦ guards \(before you act\):\n {4}1 {2}no new deps/]);
    step(['guard', '--', '-v stays verbose'], / {4}2 {2}-v stays verbose/);
    step(['guard', '1', 'no new runtime deps'], [/guard 1: "no new deps" → "no new runtime deps"/, / {4}1 {2}no new runtime deps\n {4}2 {2}-v stays verbose/]);
    step(['guard', '3'], /guard 3 needs text: guard 3 <text> rewrites it/, 1);
    step(['guard', '9', 'x'], /no guard 9 — guard N <text> rewrites guard N/, 1);
    step(['guard', 'show', 'extra'], /usage: guard show/, 1);
    step(['guard', '2', '-'], /guards drop with: guard drop N \| guard drop --all/, 1);
    step(['guard', 'drop', '1', 'x'], /usage: guard drop N \| guard drop --all/, 1);
    step(['guard', 'drop', '9'], /no guard 9/, 1);
    step(['guard', 'drop', '2'], /dropped guard 2: -v stays verbose/);
    step(['guard', 'drop', '--all'], /dropping all 1 guard — confirm with the human, then re-run with --force\n {4}1 {2}no new runtime deps/, 1);
    step(['guard', '1', 'no new deps'], /guard 1: "no new runtime deps" → "no new deps"/);
    step(['guard', 'drop', '--all', '--force'], /dropped 1 guard/);
    step(['guard', 'show'], /no guards — add one: guard <text>/);
    step(['guard', 'no new deps'], /guard 1: no new deps/);
    step(['guard', 'show'], /^¦ guards \(before you act\):\n {4}1 {2}no new deps$/);
    it('show prints the goal but not the guards', () => {
      const r = spawnSync(process.execPath, [CLI, '--dir', dir, 'show'], { encoding: 'utf8' });
      assert.match(r.stdout, /⚑ goal: Parse and check input/);
      assert.doesNotMatch(r.stdout, /guards/);
    });
    it('dev.json holds the goal and guards', () => {
      assert.strictEqual(read('dev').goal, 'Parse and check input');
      assert.deepStrictEqual(read('dev').guards, ['no new deps']);
    });
  });

  describe("ownership: who does the bubbles' work", () => {
    step(['switch', 'dev', '--ownership', 'user'], [/resumed track "dev"\nownership agent → user — the human does every bubble's work; the agent hints and checks it/, /⚑ goal: .*\n◆ ownership: user — /]);
    step(['show'], /◆ ownership: user — the human does every bubble's work; the agent hints and checks it/);
    step(['switch', 'dev', '--ownership', 'user'], /ownership stays user — /);
    step(['switch', 'dev', '--ownership', 'both'], /unknown ownership "both" \(use: agent, hybrid, user\)/, 1);
    step(['switch', 'dev', '--ownership'], /--ownership needs a mode: agent, hybrid, user/, 1);
    step(['add', 'Mine', '--ownership', 'user'], /--ownership works only with switch, create and init/, 1);
    step(['switch', 'dev', '--ownership', 'agent'], /ownership user → agent — the agent does every bubble's work/);
    it('dev.json stores no ownership for agent, and show is back to what it was', () => {
      assert.ok(!('ownership' in read('dev')));
      const r = spawnSync(process.execPath, [CLI, '--dir', dir, 'show'], { encoding: 'utf8' });
      assert.doesNotMatch(r.stdout, /ownership/);
    });
  });

  describe('classify and fill the fog', () => {
    step(['rename', '3', 'Guess'], /"\?\?\?" is fog — plan it with fill/, 1); // fog is the human's to plan
    step(['why', '3', 'no output format chosen'], [/why on "\?\?\?": no output format chosen/, /\n {8}why: no output format chosen/]);
    step(['why', '1', 'x'], /"Parse input" isn't fog — use hint for a note on it/, 1);
    step(['next', '1', 'predict'], /"Parse input" isn't fog — only fog waits for something; fog it first: fog N/, 1);
    step(['next', '3'], /next needs a value/, 1);
    step(['next', '3', 'maybe'], /unknown fog mark "maybe" \(use: predict, research\)/, 1);
    step(['next', '3', 'predict'], [/"\?\?\?" waits for predict/, /❓ fog {4}\?\?\? \[predict\]\n {8}why: no output format chosen/]); // the listing prints the mark
    step(['next', '3', 'ku'], [/"\?\?\?" waits for the human/, /❓ fog {4}\?\?\?\n {8}why: no output format chosen/]); // an old word: kk and ku clear the mark
    step(['next', '3', 'uk'], [/"\?\?\?" waits for predict/, /❓ fog {4}\?\?\? \[predict\]/]); // uk reads as predict, uu as research
    step(['type', '1', 'uu'], /"Parse input" isn't fog — only fog waits for something/, 1); // type is next's old name: unnamed, still works
    step(['type', '3', 'uu'], [/"\?\?\?" waits for research/, /❓ fog {4}\?\?\? \[research\]\n {8}why: no output format chosen/]);
    it('the fog stores the mark, and no fogtype', () => {
      const bubble = read('dev').bubbles[2];
      assert.deepStrictEqual([bubble.mark, bubble.fogtype], ['research', undefined]);
    });
    step(['help'], [/\n {2}next \[N\] predict \| next \[N\] research\n/, /Use 2–4 words and at most 30 characters for bubble titles\./]);
    it('the help names next, and no longer type', () => {
      const help = spawnSync(process.execPath, [CLI, '--dir', dir, 'help'], { encoding: 'utf8' }).stdout;
      assert.doesNotMatch(help, /\n {2}type \[N\]/);
    });
    step(['answer', '3', 'json or csv, whatever the team reads'], [/answer on "\?\?\?": json or csv/, /\n {8}human: json or csv, whatever the team reads/]);
    // predict with no title prints the workflow for a fog and changes nothing; the fog stays the human's to fill
    step(['predict', '3'], [/predict #3 "\?\?\?" — run this once; you propose the bubble, the human decides/, /3\. Propose a title \(2–4 words and at most 30 characters\), a hint that says what the bubble does,\s+and a boundary/, /then hint 3 <text> and boundary 3 <places>/, /Rough idea: the human said what they know so far/, /── context: bubble #3 on track "dev"/, /#3 "\?\?\?" \(fog, research\)/, /human: json or csv, whatever the team reads/, /⏸ stop — the proposal waits on the fog\. The fog becomes todo only when the human approves or rewrites it: then fill 3 <title>, and if they changed, hint 3 M <text> --force or boundary 3 <places> --force\./]);
    step(['predict', '2'], /"Check input" isn't fog — only fog is predicted; fog it first: fog N/, 1);
    describe('another process holds the workspace lock', () => {
      const claim = path.join(dir, '.bubble-tracks', '.private', `transfer.${process.pid}.1.lock`);
      before(() => fs.writeFileSync(claim, ''));
      after(() => fs.unlinkSync(claim));
      step(['predict', '3', 'Stale prediction'], /^bubble: another track write is in progress after 1 second — run show before retrying$/, 1);
    });
    it('predict with no title left the fog as it was', () => {
      const bubble = read('dev').bubbles[2];
      assert.deepStrictEqual([bubble.state, bubble.title, bubble.mark, bubble.prediction], ['fog', '???', 'research', undefined]);
    });
    // predict with a title stores the prediction on the fog: the fog stays fog, and the human decides
    step(['predict', '3', 'Choose output formatting options'], /predicted "Choose output formatting options".*⚠ 32 characters/);
    step(['predict', '3', 'Pick', 'output', 'format'], /predicted "Pick output format" for "\?\?\?" — the human approves it or rewrites it/);
    it('the stored prediction is on the fog, which stays fog', () => {
      const bubble = read('dev').bubbles[2];
      assert.deepStrictEqual([bubble.state, bubble.title, bubble.prediction], ['fog', '???', 'Pick output format']);
    });
    step(['show'], [/3 {3}❓ fog {4}\?\?\? \[predicted\]/, /prediction: Pick output format/]); // a stored prediction shows as predicted
    step(['help'], /\n {2}predict \[N\] \[title\] /);
    step(['fill', '3'], [/accepted the prediction "Pick output format"\n⚠ no boundary on bubble 3 — name the places it may touch: boundary 3 <places>\n/, /S ◐──○──○──○ F/, /why: no output format chosen\n {8}human: json or csv/]); // bare fill accepts the stored prediction
    it('the filled bubble keeps why and answer, as the trail of how it was planned', () => {
      const b = read('dev').bubbles[2];
      assert.strictEqual(b.why, 'no output format chosen');
      assert.strictEqual(b.answer, 'json or csv, whatever the team reads');
    });
  });

  describe('research: the workflow, then findings on the bubble', () => {
    step(['research', '99'], /^bubble: no bubble at "99"$/, 1);
    step(['research', '2', 'rule', 'syntax'], [/research #2 "Check input" — run this once/, /the human adds: rule syntax/, /finding 2 <tip — source>/, /── context: bubble #2 on track "dev"/, /⏸ stop/]);
    step(['finding', '2', 'reuse the parser rules — src/rules.ts'], [/finding 1 on "Check input": reuse the parser rules/, /\n {8}found 1: reuse the parser rules — src\/rules.ts/]);
    step(['finding', '2', 'fail fast on the first bad rule — node:assert docs'], /found 2: fail fast/);
    step(['finding', '2', '2', '-'], /dropped finding 2 on "Check input"/);
    step(['boundary', '2', 'src/check.ts'], /2 {3}○ todo {3}Check input \[src\/check\.ts\]\n/); // not the active one: after its title
    step(['research', '2'], [/▣ boundary: src\/check\.ts\n/, /found 1: reuse the parser rules/]);
    step(['finding', '9', 'x'], /no bubble at "9"/, 1);
    it('dev.json holds the finding on the bubble', () => {
      assert.deepStrictEqual(read('dev').bubbles[1].findings, ['reuse the parser rules — src/rules.ts']);
    });
  });

  describe('reshape: fog, move, remove, handoff, title', () => {
    // a fog without a reason only warns: the bubble is fog all the same
    step(['fog', '4'], [/"Write output" is now fog — no reason yet, say why it's unclear: why 4 <text>/, /4 {3}❓ fog {4}Write output/]);
    step(['why', '4', 'no writer picked yet'], /why on "Write output": no writer picked yet/);
    step(['fog', '4'], /"Write output" is now fog\n/); // it has its reason: nothing to warn about
    // fog with a word also says what the fog waits for, in one step
    step(['fog', '4', 'predict'], [/"Write output" is now fog and waits for predict\n/, /4 {3}❓ fog {4}Write output \[predict\]/]);
    step(['fog', '4', 'research'], [/"Write output" is now fog and waits for research\n/, /4 {3}❓ fog {4}Write output \[research\]/]);
    step(['fog', '4', 'uk'], [/"Write output" is now fog and waits for predict\n/, /Write output \[predict\]/]); // the old words, read as in next
    step(['fog', '4', 'ku'], [/"Write output" is now fog\n/, /4 {3}❓ fog {4}Write output\n/]); // kk and ku: no mark
    step(['fog', '4', 'maybe'], /unknown fog mark "maybe" \(use: predict, research\)/, 1);
    step(['help'], /\n {2}fog \[N \| N:M\] \[predict \| research\]\n/);
    it('the help names no old fog type', () => {
      const help = spawnSync(process.execPath, [CLI, '--dir', dir, 'help'], { encoding: 'utf8' }).stdout;
      assert.doesNotMatch(help, /TYPE|known-known|\bkk\b/);
    });
    step(['why', '4', '-'], /cleared why on "Write output"/);
    // a note that names another bubble by number follows it when positions shift
    step(['hint', '2', 'feeds bubble 4, after bubble 1'], /↳ 1 feeds bubble 4, after bubble 1/);
    step(['move', '4', 'to', '1'], [/moved "Write output" to 1\nupdated 2 "bubble N" mentions in the notes/, /↳ 1 feeds bubble 1, after bubble 2/, /⚠ "Write output" is fog/]);
    step(['show'], /❓ needs you/, 3); // the fog gate
    codexFooterStep(/^Dev track {3}S ❓──○──○──○ F {3}❓ needs you$/); // only the active step, no neighbours
    step(['switch', 'dev'], /⚠ "Write output" is fog/); // warns, but exit 3 is show's alone
    step(['answer', 'maybe stdout'], [/answer on "Write output": maybe stdout/, /the human said what they know so far\. Read the code, ask them a few questions one at a time, then store your proposal: predict N <title>\./]);
    // the active fog names the step its reply asks for: the mark first, then the human's words
    step(['next', '1', 'research'], /⚠ "Write output" is fog — it waits for your research\. Run research 1, show the human the findings, then ask for a reply again\.$/);
    step(['finding', '1', 'stdout is enough — README'], /⚠ "Write output" is fog — its research is finished\. Show the human the findings and ask for a reply: their idea \(fill\), what they know so far \(answer\), or next 1 predict\. Don't research again unless they ask\.$/);
    step(['next', '1', 'predict'], /⚠ "Write output" is fog — it waits for your prediction\. Run predict 1, follow the printed workflow once, then show the human your proposal and wait\.$/);
    step(['predict', '1'], /Rough idea: the human said what they know so far \(below\)\..*[^]*human: maybe stdout/);
    step(['predict', '1', 'Print to stdout'], /predicted "Print to stdout" for "Write output"/);
    step(['show'], [/Write output \[predicted\]/, /the agent's prediction "Print to stdout" waits for the human/], 3);
    step(['next', '1', 'research'], [/Write output \[research\]\n/, /its research is finished/]); // a new reply drops the old prediction
    it('the old prediction is gone', () => assert.ok(!('prediction' in read('dev').bubbles[0])));
    step(['finding', '1', '-'], /it waits for your research/);
    step(['next', '1', 'ku'], /the human said what they know so far\. Read the code/); // no mark: their words lead again
    step(['answer', '1', '-'], /cleared answer on "Write output"/);
    step(['answer', '1', '-'], /no answer on "Write output" to clear/);
    step(['move', '1', 'to', '4'], [/S ◐──○──○──❓ F/, /↳ 1 feeds bubble 4, after bubble 1/]);
    // a removed bubble is named by its title from then on
    step(['remove', '4'], [/removed "Write output"\nupdated 1 "bubble N" mention in the notes/, /↳ 1 feeds bubble "Write output" \(removed\), after bubble 1/, /S ◐──○──○ F/]);
    step(['hint', '2', '1', 'before bubble 3', '--force'], /↳ 1 before bubble 3/);
    step(['insert', 'at', '3', '?', 'no writer picked yet'], [/added fog "\?\?\?" — why: no writer picked yet\nupdated 1 "bubble N" mention in the notes/, /↳ 1 before bubble 4/, /S ◐──○──❓──○ F/]);
    step(['remove', '3'], [/S ◐──○──○ F/, /↳ 1 before bubble 3/]);
    step(['hint', '2', '-', '--force'], /dropped 1 hint on "Check input"/);
    step(['handoff', 'next: parse'], [/switch dev/, /✎ handoff \(.+\): next: parse/]);
    // a change prints only the notes it touched, and names show for the rest
    step(['hint', '3', 'plain text first'], [/↳ 1 plain text first/, /unchanged, not printed: the notes of 1 other bubble and the handoff note — show prints everything/]);
    step(['show'], [/Check input.*\n {8}\S/, /↳ 1 plain text first/, /✎ handoff \(.+\): next: parse/]);
    step(['hint', '3', '-', '--force'], /dropped 1 hint/);
    step(['title', 'Dev flow'], /track "Dev track" → "Dev flow"/);
    it('dev.json holds the three todo bubbles', () => {
      assert.deepStrictEqual(read('dev').bubbles.map((b) => [b.title, b.state]), [
        ['Parse input', 'todo'],
        ['Check input', 'todo'],
        ['Pick output format', 'todo'],
      ]);
    });
  });

  describe('walk: done pops after the review and names the next step', () => {
    // review prints how to show the finished work to the human; it changes nothing
    step(['review', 'now'], /usage: review/, 1);
    step(['review'], [/review #1 "Parse input" — run this once, when its work is finished and before done/, /1\. The result, first, as a headline: a few words that say what exists now/, /2\. What it gives them: one sentence/, /3\. The result, shrunk/, /Its last line says how you checked it: the command\n {5}and its result, what you inspected and what you saw, or "not run" and what stays unchecked/, /Six lines at most, the check included/, /4\. One question about their use case/, /a plain Yes; one or\n {5}two things only they can settle \(a choice you made that they did not ask for, with the simpler way\n {5}next to it;/, /last, "Unsure: ask me about it"/, /5\. What a yes leads to, last/, /Talk about the work, not the track/, /#1 "Parse input" \(todo, active\)/, /⚠ no boundary on bubble 1 — name the places it may touch: boundary 1 <places>\n/, /after a yes: "Check input" \[src\/check\.ts\]/, /⏸ stop — show the review to the human and wait\. Only a yes on its own runs done/]);
    it('review left dev.json as it was: nothing popped', () => assert.strictEqual(read('dev').bubbles[0].state, 'todo'));
    // a heavy chat: review and done say so, and where the human reads it
    setBubbleUsage(151_008);
    step(['review'], /⚠ heavy chat — save what only this chat knows \(handoff <note>\), then tell the human in one line, below the review: "This chat holds 151k tokens\. Run `\/clear`, then `\/bubble switch dev`\. If this step needs more work first, `\/compact` fits better\."\n⏸ stop/);
    step(['done'], [/popped "Parse input"/, /S ●──◐──○ F/, /▶ go on — their yes covers the next step too\. Do its work, then show them the result and wait for a yes before you run done\. If the next step is fog or theirs to do, wait for them there\./, /⚠ heavy chat — .*, with the track line: "This chat holds 151k tokens\. Run `\/clear`, then `\/bubble switch dev`\."\n▶ go on/]);
    setBubbleUsage(40_000);
    codexFooterStep(/^Dev flow {3}S ●──◐──○ F {3}◐ Check input$/);
  });

  describe('ownership lock: a walked track only moves into hybrid', () => {
    step(['switch', 'dev', '--ownership', 'user'], /ownership is locked at agent since the first done — only hybrid is still open; a different mode is a new track: diverge <name>/, 1);
    step(['switch', 'dev', '--ownership', 'user', '--force'], /ownership is locked at agent/, 1); // nothing forces it
    step(['switch', 'dev', '--ownership', 'hybrid'], [/ownership agent → hybrid — the human does the bubbles they pick, /, /◆ ownership: hybrid — /]);
    step(['switch', 'dev', '--ownership', 'agent'], /a hybrid track stays hybrid — own N and own N - move single bubbles; a different mode is a new track: diverge <name>/, 1);
    step(['switch', 'dev', '--ownership', 'hybrid'], /ownership stays hybrid — /);
    it('dev.json is hybrid for good', () => assert.strictEqual(read('dev').ownership, 'hybrid'));
  });

  describe('own: the human takes bubbles, and hands them back', () => {
    step(['own', '3'], [/"Pick output format" is the human's to do/, /S ●──◐──◇ F/, /3 {3}◇ todo {3}Pick output format \[research\]\n {8}owner: human/]);
    step(['own'], [/"Check input" is the human's to do/, /S ●──◈──◇ F {3}Parse input ‹ ◈ Check input › Pick output format/]); // no N: the active bubble
    step(['show'], /\n\n◈ "Check input" is the human's to do — don't do its work yourself\. Hint from the project: where it stands \(its exact place\), the steps, what to check\. Once they say it's done, check it, then run done\.$/); // a notice, exit 0: 3 is fog's alone
    step(['own', '2:3', '-'], [/"Check input", "Pick output format" are the agent's to do/, /S ●──◐──○ F/, /○ todo {3}Pick output format \[research\]\n {8}owner: agent/]);
    step(['own', '1'], /"Parse input" is done — a done bubble keeps its owner/, 1);
    step(['own', '2', 'mine'], /unknown owner "mine" \(use: user, user\+agent, agent\)/, 1);
    step(['own', '2', 'user', 'agent'], /usage: own \[N \| N:M\] \[user \| user\+agent \| agent\] \| own \[N \| N:M\] -/, 1);
    it('dev.json names the agent on every bubble once they are handed back', () => {
      assert.ok(read('dev').bubbles.every((b) => b.owner === 'agent'));
    });
  });

  describe('fork: finishing the child leaves a hybrid parent for the human', () => {
    step(['fork', '2', 'dev-check'], [/forked "Check input" into track "dev-check"/, /⑂ fork of #2 "Check input" in dev.json/]);
    step(['show'], /Check input {3}S F {3}empty/); // an empty track isn't all done
    step(['done'], /the track is empty — add a bubble first/, 1);
    step(['add', 'Rule list'], /→ 1 {3}◐ todo {3}Rule list/);
    step(['switch', 'dev'], /resumed track "dev"/);
    step(['remove', '2'], /"Check input" has an open fork or side track: dev-check.json — close or delete it first/, 1);
    step(['fog', '2', '--force'], /"Check input" has an open fork: dev-check.json — close or delete it first/, 1);
    step(['done'], /"Check input" waits for its fork dev-check.json — finish that track first/, 1);
    step(['switch', 'dev-check'], /resumed track "dev-check"/);
    step(['done'], [/popped "Rule list"\nall done — closed track "dev-check": read-only from now on; a follow-up is a diverge or a new track\nfork finished — parent #2 "Check input" in dev\.json stays open for human acceptance/, /Check input {3}S ● F {3}🔒 closed/]); // the last done closes it, no ask
    step(['add', 'Late'], /track "dev-check" is closed/, 1);
    step(['switch', 'dev'], [/resumed track "dev"/, /2 {3}◐ todo {3}Check input ⑂ dev-check.json/, /✎ handoff/]);
    step(['done'], /2 {3}● done {3}Check input ⑂ dev-check.json/); // accepted on its own
    step(['switch', 'dev', 'Other'], /resumed track "dev" — the title stays "Dev flow"; to rename it: title Other/);
  });

  describe('diverge: a side track nothing waits for', () => {
    step(['diverge', '2', 'dev-alt', 'Alt idea'], [/diverged from "Check input" into track "dev-alt"/, /↗ diverged from #2/]);
    step(['add', 'Spike'], /◐ Spike/);
    step(['switch', 'dev'], /Check input ⑂ dev-check.json ↗ dev-alt.json/);
    step(['remove', '2'], /"Check input" has an open fork or side track: dev-alt.json — close or delete it first/, 1); // the closed fork no longer holds it
  });

  describe('--to: record work on another track', () => {
    step(['add', 'Extra', '--to', 'spacing', '--to', 'dev-alt'], /--to given twice — give it once \(text starting with - goes after --\)/, 1);
    step(['add', 'Extra', '--to', 'dev-alt', 'spacing'], /--to splits the text — put options after it \(text starting with - goes after --\)/, 1);
    step(['add', 'Extra', '--to', 'dev-alt'], /added bubble "Extra" \(⚠ 1 word — a title is 2–4 words; details go in a hint\) — on track "dev-alt"; the current track stays "dev"/);
    step(['hint', '2', 'from dev', '--to', 'dev-alt'], /↳ 1 from dev/);
    step(['boundary', '2', 'src/alt.ts', '--to', 'dev-alt'], /boundary on ".+": src\/alt\.ts — on track "dev-alt"; the current track stays "/);
    step(['move', '3', '--to', 'dev-alt'], [/moved "Pick output format" to track "dev-alt"\n\nAlt idea {3}S /, /Dev flow {3}S ●──● F {3}all done/]);
    it('the moved bubble keeps its fog mark', () => {
      assert.deepStrictEqual(read('dev-alt').bubbles.map((b) => b.title), ['Spike', 'Extra', 'Pick output format']);
      assert.strictEqual(read('dev-alt').bubbles[2].mark, 'research');
    });
  });

  describe('abilities: list and apply one', () => {
    step(['abilities'], /no abilities yet/);
    it('write a project ability, check.md', () => {
      fs.mkdirSync(path.join(dir, '.bubble-tracks', 'abilities'));
      fs.writeFileSync(
        path.join(dir, '.bubble-tracks', 'abilities', 'check.md'),
        '---\nname: check\ndescription: Check the bubble\ntype: bubble\n---\nRestate the bubble.\n',
      );
    });
    step(['abilities'], /check {12}bubble {2}project {2}Check the bubble/);
    step(['switch', 'dev-alt'], /resumed track "dev-alt"/);
    step(['boundary', '1', 'src/spike.ts'], /▣ boundary \(bubble 1\): src\/spike\.ts\n/);
    step(['bubble:check', 'focus', 'on', 'X'], [/ability "check" \(type: bubble\)/, /the human adds: focus on X/, /Restate the bubble\./, /#1 "Spike" \(todo\)\n▣ boundary: src\/spike\.ts\n/, /↺ one-off/]);
    step(['bubble:nope'], /no ability "nope"/, 1);
  });

  describe('tracks, close and delete', () => {
    step(['tracks'], [/→ dev-alt {10}Alt idea/, /  dev {14}Dev flow/, /1 closed hidden/]);
    step(['close', 'dev-alt'], /confirm with the human/, 1);
    step(['close', 'dev-alt', '--force'], [/closed track "dev-alt"/, /🔒 closed/]);
    step(['add', 'Late'], /track "dev-alt" is closed/, 1);
    step(['research', '1'], /track "dev-alt" is closed \(read-only\) — its bubbles can't take findings/, 1);
    step(['verify'], /track "dev-alt" is closed \(read-only\) — nothing left to verify/, 1);
    step(['switch', 'dev'], /resumed track "dev"/);
    step(['tracks'], /2 closed hidden/);
    step(['tracks', '--closed'], [/dev-alt .*🔒 closed/, /dev-check .*🔒 closed/]);
    step(['delete', 'dev-alt'], /confirm with the human/, 1);
    step(['delete', 'dev-alt', '--force'], /deleted track "dev-alt"/);
    it('dev-alt.json is gone', () => assert.ok(!exists('dev-alt')));
    step(['close', 'dev', '--force'], [/closed track "dev"/, /fork "dev-check": already closed/]);
    step(['tracks', '--all'], [/dev {14}Dev flow .*🔒 closed/, /dev-check .*🔒 closed/]);
  });

  describe('draft: the proposal, stored until the human approves it', () => {
    const gate = (file) =>
      spawnSync(process.execPath, [path.join(path.dirname(CLI), 'fog-gate.js')], {
        encoding: 'utf8',
        input: JSON.stringify({ cwd: dir, tool_input: { file_path: path.join(dir, file) } }),
      });
    step(['add', 'Late', '--draft'], /--draft works only with create — approve turns a draft into a track/, 1);
    step(['create', 'plan', 'Plan', '--draft'], [/created draft "plan"/, /Plan {3}S F {3}◌ draft/, /◌ draft — a proposal, not a track yet: project edits are blocked and done refuses\. Change it with the human; on their go, run: approve/]);
    step(['approve'], /the draft has no bubbles — add one before the human approves it/, 1);
    step(['goal', 'Ship the parser'], /⚑ goal: Ship the parser/);
    step(['goal', 'Ship the checked parser'], /goal "Ship the parser" → "Ship the checked parser"/); // a draft's goal is still open
    step(['guard', 'no new deps'], /guard 1: no new deps/);
    step(['add', 'Parse input'], /S ○ F {3}◌ draft/); // nothing is active on a draft
    step(['hint', '1', 'read stdin'], /↳ 1 read stdin\n/);
    step(['boundary', '1', 'src/parse.ts'], /Parse input \[src\/parse\.ts\]\n {8}↳ 1 read stdin\n/);
    // a draft is still being refined: hints and boundaries change without --force
    step(['hint', '1', '1', 'read a file'], /hint 1 on "Parse input": "read stdin" → "read a file"/);
    step(['hint', '1', '-'], /dropped 1 hint on "Parse input"/);
    step(['hint', '1', 'read stdin'], /↳ 1 read stdin\n/);
    step(['boundary', '1', 'src/'], /boundary on "Parse input": src\/\n/);
    step(['boundary', '1', 'src/parse.ts'], /boundary on "Parse input": src\/parse\.ts\n/);
    step(['add', '?', 'no output format chosen'], /S ○──❓ F {3}◌ draft/);
    // show is the proposal: goal, guards, every hint and boundary, no active mark; fog doesn't exit 3 yet
    step(['show'], [/⚑ goal: Ship the checked parser\n¦ guards \(before you act\):\n {4}1 {2}no new deps\n\n {2}1 {3}○ todo {3}Parse input \[src\/parse\.ts\]\n {8}↳ 1 read stdin\n {2}2 {3}❓ fog {4}\?\?\?\n {8}why: no output format chosen\n\n◌ draft — /]);
    step(['done'], /track "plan" is a draft — no work starts before the human approves it: approve/, 1);
    step(['fork', '1', 'plan-deep'], /track "plan" is a draft — fork from it once the human approved it: approve/, 1);
    step(['close', 'plan', '--force'], /track "plan" is a draft — approve makes it a track, delete plan --force removes it/, 1);
    it('the gate blocks project edits on a draft, but not the plan folder', () => {
      const r = gate('src/parse.ts');
      assert.strictEqual(r.status, 2);
      assert.match(r.stderr, /Track "plan" is a draft — the human hasn't approved the plan yet\./);
      assert.strictEqual(gate('.bubble-tracks/abilities/check.md').status, 0);
    });
    step(['tracks'], /→ plan {13}Plan {3}S ○──❓ F {3}◌ draft/);
    step(['switch', 'plan'], [/resumed draft "plan"/, /◌ draft — /]);
    // verify hands the whole draft to a reader without the chat; it changes nothing
    step(['verify', 'now'], /usage: verify/, 1);
    step(['verify'], [/verify "plan" — run this once, without the chat's context; it only proposes/, /a vague boundary/, /a missing guard/, /a bubble to split: more than a human can judge in one review/, /several jobs/, /a wide boundary: more than about five places/, /mixed kinds of work/, /no structure named: no hint says which format and ruleset/, /a hint that needs the chat/, /any kind of work, not only code/, /Propose, don't apply/, /a split: hint N M … --force and a narrower boundary N … --force for the first part, then insert at\n {7}N\+1 <title>/, /a boundary: boundary N <places>/, /a split adds bubbles, never nesting/, /── context: track "plan" — Plan ──\nPlan {3}S ○──❓ F {3}◌ draft\n⚑ goal: Ship the checked parser\n¦ guards \(before you act\):\n {4}1 {2}no new deps/, /Parse input \[src\/parse\.ts\]\n {8}↳ 1 read stdin\n/, /⏸ stop — show the gaps to the human as proposed changes and wait/]);
    it('verify left plan.json as it was: still a draft', () => assert.strictEqual(read('plan').draft, true));
    step(['approve', 'now'], /usage: approve/, 1);
    step(['boundary', '1', '-'], /cleared boundary on "Parse input"/);
    step(['approve'], [/approved — the draft is a track now: keep to its guards\. Run verify once, then ask the human about every fog, and wait for another go before the first bubble\n⚠ no boundary on bubble 1 — name the places it may touch: boundary 1 <places>\n/, /S ◐──❓ F {3}◐ Parse input › \?\?\?/, /¦ guards \(before you act\):/, /→ 1 {3}◐ todo {3}Parse input/]);
    step(['approve'], /the current track is no draft — nothing to approve/, 1);
    step(['hint', '1', '-'], /that drops 1 hint on "Parse input" — confirm with the human, then re-run with --force/, 1); // approved: it needs force now
    it('plan.json is a normal track now, and the gate lets edits through', () => {
      assert.ok(!('draft' in read('plan')));
      assert.strictEqual(gate('src/parse.ts').status, 0);
    });
    step(['goal', 'Ship it'], /already has a goal/, 1); // approved: the goal is set
    // an abandoned draft goes with delete, even while it is current
    step(['create', 'scrap', '--draft'], /created draft "scrap"/);
    step(['delete', 'scrap'], /confirm with the human/, 1);
    step(['delete', 'scrap', '--force'], /deleted draft "scrap" — no track is current now: switch <name>/);
    it('scrap.json is gone', () => assert.ok(!exists('scrap')));
    step(['switch', 'dev'], /resumed track "dev"/);
  });

  describe('init: the default track next to named ones', () => {
    step(['init', 'P'], /created track "track"/);
    step(['add', 'One'], /→ 1 {3}◐ todo {3}One/);
    step(['create', 'solo', 'Solo', '--ownership', 'user'], [/created track "solo" .*\nownership: user — the human does every bubble's work; the agent hints and checks it/, /◆ ownership: user/]);
    step(['create', 'duo', '--ownership', 'half'], /unknown ownership "half"/, 1);
    it('a bad mode creates no track', () => assert.ok(!exists('duo')));
    step(['add', 'Mine'], /S ◈ F {3}◈ Mine/); // on a user track every bubble is the human's
    step(['add', 'Yours'], /S ◈──◇ F/);
    step(['own', '2'], /every bubble on a user track is the human's already — own N - hands one to the agent/, 1);
    step(['own', '2', '-'], /this turns the user track hybrid for good \(a hybrid track stays hybrid\) — confirm with the human, then re-run with --force/, 1); // a permanent step: the human confirms first
    it('the refused hand-back changes nothing', () => assert.strictEqual(read('solo').ownership, 'user'));
    step(['own', '2', '-', '--force'], [/"Yours" is the agent's to do\nownership user → hybrid — /, /S ◈──○ F/, /1 {3}◈ todo {3}Mine\n {8}owner: human\n {2}2 {3}○ todo {3}Yours\n {8}owner: agent/]);
    step(['done'], [/popped "Mine"/, /S ◆──◐ F/, /Human-led Hybrid — Honor a pause/]);
    step(['done'], [/popped "Yours"\nall done — closed track "solo"/, /🔒 closed/]); // the last one: nothing comes next, so neither line
    step(['create', 'diary', 'Diary', '--ownership', 'user'], /created track "diary"/);
    step(['add', 'Write entry'], /S ◈ F/);
    step(['add', 'Read it'], /S ◈──◇ F/);
    step(['show'], /^(?![\s\S]* {8}owner:)/); // no owner under a bubble: on a user track the mode says it
    step(['done'], [/S ◆──◈ F/, /\n\n⏸ stop — that was their own work, so there is no yes that covers the next step\. Show them the track line and what comes next, and wait for their go\.$/]); // a user track: no "go on"
    step(['fork', 'diary-check'], /forked "Read it"/);
    step(['add', 'Fix typos'], /S ◐ F/);
    step(['done'], /fork finished — popped "Read it" in diary\.json/); // no hybrid parent: it finishes too
    step(['switch', 'track'], /resumed track "track"/);
    step(['own', '1', '-'], /every bubble on an agent track is the agent's already — own N takes one for the human/, 1);
    step(['own', '1'], /this turns the agent track hybrid for good \(a hybrid track stays hybrid\) — confirm with the human, then re-run with --force/, 1);
    it('the refused own changes nothing', () => assert.ok(!('ownership' in read('track')) && read('track').bubbles[0].owner === 'agent'));
    step(['own', '1', '--force'], [/"One" is the human's to do\nownership agent → hybrid — /, /S ◈ F/]);
    step(['switch', 'track', '--ownership', 'agent'], /a hybrid track stays hybrid — /, 1); // also with nothing done yet
  });

  describe('human-led Hybrid: accept and choose how to continue in one reply', () => {
    step(['create', 'rooms', 'Meeting rooms', '--ownership', 'hybrid'], /ownership: hybrid/);
    // a new bubble has no owner: the human chooses one of three, and until then no work starts
    step(['add', 'Compare rooms'], [/S ◐ F/, / {8}owner: not chosen yet/, /◐ "Compare rooms" has no owner yet — don't start\. Ask the human how to work on it, unless they said so already, and store their answer:\n {2}1\. Manual: the human does it, the agent helps on request — own 1 user\n {2}2\. Hybrid \(pair\): the human drives, the agent works with them — own 1 user\+agent\n {2}3\. Agentic: the agent does all of it, the human reviews — own 1 agent$/]);
    step(['add', 'Choose room'], /S ◐──○ F/);
    step(['add', 'Share choice'], /S ◐──○──○ F/);
    step(['own', '1', 'user+agent'], [/"Compare rooms" is shared: the human drives, the agent works with them/, /S ◈──○──○ F/, / {8}owner: human \+ agent/, /◈ "Compare rooms" is shared: the human drives — do only the parts they give you$/]);
    step(['review'], /after a yes: "Choose room" — nobody has chosen who does it: ask the human/);
    step(['own', '2', 'user+agent'], /S ◈──◇──○ F/);
    step(['review'], /after a yes: "Choose room" — shared: the human drives/);
    step(['own', '2', 'user'], [/S ◈──◇──○ F/, /"Choose room" is the human's to do/]);
    step(['own', '1', 'agent'], [/S ◐──◇──○ F/, /"Compare rooms" is the agent's to do/, /→ 1 {3}◐ todo {3}Compare rooms\n {8}owner: agent/]);
    step(['done'], [/S ●──◈──○ F/, /◈ "Choose room" is the human's to do\n\nHuman-led Hybrid — Honor a pause\./]);
    step(['done'], [/S ●──◆──◐ F/, /◐ "Share choice" has no owner yet/, /Human-led Hybrid — Honor a pause\. Otherwise continue as agreed without asking again\. Ask only for a missing choice\. Start only delegated work\. The next result needs fresh acceptance\.$/]);
    step(['done'], /all done — closed track "rooms"/);
  });

  describe('owner: a fog has none until it is filled', () => {
    step(['create', 'garden', 'Garden plan', '--ownership', 'hybrid'], /ownership: hybrid/);
    step(['add', '?', 'Which plants survive the shade?'], /→ 1 {3}❓ fog {4}\?\?\?\n {8}why: /);
    it('garden.json: the fog has no owner', () => assert.strictEqual(read('garden').bubbles[0].owner, null));
    step(['fill', '1', 'Pick shade plants'], /→ 1 {3}◐ todo {3}Pick shade plants\n {8}owner: not chosen yet/);
    step(['close', 'garden', '--force'], /closed track "garden"/);
  });

  describe('approve: a hybrid draft names what the agent gets', () => {
    step(['create', 'fair', 'School fair', '--ownership', 'hybrid', '--draft'], /ownership: hybrid/);
    step(['add', 'Order tables'], / {8}owner: not chosen yet/);
    step(['add', 'Draw map'], /Draw map/);
    step(['own', '2', 'agent'], /"Draw map" is the agent's to do/);
    step(['approve'], [/before the first bubble\nthe agent owns: 2 "Draw map"\n⚠ no boundary/, /"Order tables" has no owner yet/]);
    step(['close', 'fair', '--force'], /closed track "fair"/);
    step(['create', 'raffle', 'Raffle', '--ownership', 'hybrid', '--draft'], /ownership: hybrid/);
    step(['add', 'Collect prizes'], /Collect prizes/);
    step(['approve'], /before the first bubble\nthe agent owns: no bubble\n/);
    step(['close', 'raffle', '--force'], /closed track "raffle"/);
  });

  describe('fork: a human-led parent needs its own acceptance', () => {
    step(['help'], [/human-led Hybrid parents wait for acceptance/, /stops at each human-led Hybrid parent/]);
    step(['create', 'report', 'Board report', '--ownership', 'hybrid'], /ownership: hybrid/);
    step(['add', 'Report totals'], /S ◐ F/);
    step(['own', '1'], /S ◈ F/);
    step(['fork', 'counts'], /forked "Report totals"/);
    step(['add', 'Count visits'], /S ◐ F/);
    step(['switch', 'report'], /S ◈ F/);
    step(['done'], /waits for its fork counts\.json/, 1);
    step(['insert', 'at', '1', 'Check sources'], /S ◐──◇ F/);
    step(['fork', 'sources'], /forked "Check sources"/);
    step(['add', 'Check records'], /S ◐ F/);
    step(['close', 'counts', '--force'], [/closed track "counts"/, /parent #2 "Report totals" in report\.json stays open for human acceptance/]);
    step(['review'], /after a yes: parent "Check sources" in report\.json will need separate human acceptance/);
    step(['done'], [/all done — closed track "sources"/, /fork finished — parent #1 "Check sources" in report\.json stays open for human acceptance/]);
    step(['switch', 'report'], [/S ◐──◇ F/, /Review this parent separately/]);
    step(['review'], /review #1 "Check sources"/);
    step(['done'], [/S ●──◈ F/, /"Report totals" is the human's to do/, /Review this parent separately/]);
    step(['review'], /review #2 "Report totals"/);
    step(['done'], /all done — closed track "report"/);
  });

  describe('Git identity is opt-in for each track', () => {
    const tip = /Git detected\. Run "bubble git enable" to give bubbles on this track stable UUIDs\./;
    const quiet = /^(?![\s\S]*Git detected)/;
    step(['help'], /git enable +give existing and future bubbles/);
    step(['git', 'enable'], /track "report" is closed/, 1);
    step(['create', 'shipping'], [/created track "shipping"/, quiet]);
    step(['add', 'Pack order'], [/Pack order/, /^(?![\s\S]*\[git\])/]);
    step(['add', '?', 'Destination unknown'], /Destination unknown/);
    step(['done'], /popped "Pack order"/);
    step(['git'], /usage: git enable/, 1);
    step(['git', 'enable', '--to', 'dev'], /--to works only with/, 1);
    step(['git', 'enable', 'extra'], /usage: git enable/, 1);
    step(['git', 'enable'], /git enable needs a Git working tree/, 1);
    it('refusal leaves the track ordinary, even when Git appears later', () => {
      fs.mkdirSync(path.join(dir, '.git'));
      assert.strictEqual(read('shipping').extensions, undefined);
      assert.ok(read('shipping').bubbles.every(b => !('uuid' in b)));
    });
    step(['create', 'labels'], tip);
    step(['add', 'Pick size'], quiet);
    step(['show'], quiet);
    step(['done'], quiet);
    step(['switch', 'labels'], quiet);
    step(['create', 'returns', '--draft'], quiet);
    step(['add', 'Check receipt'], quiet);
    step(['switch', 'returns'], quiet);
    step(['approve'], tip);
    step(['switch', 'shipping'], [tip, /Destination unknown/]);
    it('the tip leaves enablement to the human', () => {
      for (const name of ['labels', 'returns', 'shipping']) {
        const track = read(name);
        assert.strictEqual(track.extensions, undefined);
        assert.ok(track.bubbles.every(b => !('uuid' in b)));
      }
    });
    step(['git', 'enable'], [/Git mode enabled on track "shipping" — each bubble has a UUID/, /S ●──❓ F/, quiet]);
    step(['switch'], quiet);
    step(['show'], /Destination unknown/, 3);
    step(['git', 'enable'], /Git mode already enabled on track "shipping"/);
    step(['fill', 'Print label'], /filled "Print label"/);
    step(['add', 'Send package'], /added bubble "Send package"\nsuccess: \[git\] Checked track data/);
    it('done, filled and new bubbles have distinct UUIDs alongside their local ids', () => {
      const { extensions, bubbles } = read('shipping');
      assert.deepStrictEqual(bubbles.map(b => b.id), [1, 2, 3]);
      const uuids = bubbles.map(bubble => extensions.git.bubbles[bubble.id].uuid);
      assert.strictEqual(new Set(uuids).size, 3);
      for (const uuid of uuids) {
        assert.match(uuid, /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
      }
      assert.deepStrictEqual(fs.readdirSync(path.join(dir, '.git')), []);
    });

    step(['add', 'Check address', '--at', '2'], [/added bubble "Check address"/, /→ 2 {3}◐ todo {3}Check address/]);
    it('saves the new bubble at the requested position with its own Git identity', () => {
      const { bubbles, extensions } = read('shipping');
      assert.deepStrictEqual(bubbles.map(bubble => bubble.id), [1, 4, 2, 3]);
      assert.strictEqual(bubbles[1].title, 'Check address');
      assert.ok(extensions.git.bubbles[4].uuid);
    });

    step(['move', '2', 'to', '4'], /moved "Check address" to 4/);
    step(['remove', '4'], /removed "Check address"/);
    it('drops the removed Git identity without reusing its local ID', () => {
      const { extensions, nextId } = read('shipping');
      assert.deepStrictEqual(Object.keys(extensions.git.bubbles), ['1', '2', '3']);
      assert.strictEqual(nextId, 5);
    });

    describe('a competing writer updates a Git track before the pending add can save', () => {
      step(['add', 'Stale addition'], /^bubble: track "shipping" changed since it was read — run show and check bubble numbers before retrying$/, 1,
        { afterRead: 'shipping.json', args: ['hint', '1', 'Keep dry'] });
      it('keeps the winning edit without allocating an ID for the rejected addition', () => {
        const track = read('shipping');
        assert.ok(track.bubbles[0].hints.includes('Keep dry'));
        assert.strictEqual(track.nextId, 5);
        assert.deepStrictEqual(Object.keys(track.extensions.git.bubbles), ['1', '2', '3']);
      });
    });

    describe('move --to survives an interrupted save and an interrupted recovery', () => {
      const file = path.join(dir, '.bubble-tracks', 'shipping.json');
      const journal = path.join(dir, '.bubble-tracks', '.private', 'transfer.json');
      let original;
      let intact;
      let uuid;
      before(() => {
        original = fs.readFileSync(file, 'utf8');
        uuid = read('shipping').extensions.git.bubbles[2].uuid;
      });
      step(['switch', 'returns'], /resumed track "returns"/);
      step(['git', 'enable'], /Git mode enabled/);
      step(['switch', 'shipping'], /resumed track "shipping"/);
      step(['move', '2', '--to', 'returns'], [], 77, 'transfer.json');
      it('changes one letter of the proposed destination title in the journal', () => {
        intact = fs.readFileSync(journal, 'utf8');
        const record = JSON.parse(intact);
        record.target.after.bubbles[1].title = 'Paint label';
        fs.writeFileSync(journal, JSON.stringify(record));
      });
      step(['show'], /cannot recover .*transfer\.json — transfer checksum missing or incorrect/, 1);
      it('keeps the corrupted journal and both original files until the intact record is restored', () => {
        const record = JSON.parse(fs.readFileSync(journal, 'utf8'));
        assert.strictEqual(record.target.after.bubbles[1].title, 'Paint label');
        assert.strictEqual(fs.readFileSync(file, 'utf8'), original);
        assert.strictEqual(fs.readFileSync(path.join(dir, '.bubble-tracks', 'returns.json'), 'utf8'), record.target.before);
        fs.writeFileSync(journal, intact);
      });
      step(['show'], [], 77, 'returns.json');
      it('simulates a separate edit after the destination save', () => {
        fs.appendFileSync(file, ' ');
      });
      step(['show'], /cannot recover .*transfer\.json — track "shipping" changed during the move/, 1);
      it('preserves the edit until the original is restored', () => {
        assert.strictEqual(fs.readFileSync(file, 'utf8'), original + ' ');
        fs.writeFileSync(file, original);
      });
      step(['move', '2', '--to', 'returns'], /recovered interrupted move from "shipping" to "returns" — skipped "move"/, 1);
      it('finishes the first move once and leaves the new bubble 2 in place', () => {
        assert.deepStrictEqual(read('shipping').bubbles.map(b => b.title), ['Pack order', 'Send package']);
        assert.deepStrictEqual(read('returns').bubbles.map(b => b.title), ['Check receipt', 'Print label']);
        assert.strictEqual(read('returns').extensions.git.bubbles[2].uuid, uuid);
        assert.deepStrictEqual(fs.readdirSync(path.join(dir, '.bubble-tracks', '.private')), []);
      });
      step(['move', '2', '--to', 'returns'], [], 77, 'shipping.json');
      step(['show'], [/recovered interrupted move from "shipping" to "returns"/, /Pack order/]);
      it('cleans up a completed move without appending another copy', () => {
        assert.deepStrictEqual(read('returns').bubbles.map(b => b.title), ['Check receipt', 'Print label', 'Send package']);
      });
    });

    describe('moving between tracks with different Git settings', () => {
      step(['create', 'archive'], /created track "archive"/);
      step(['add', 'Keep receipt'], /added bubble "Keep receipt"/);
      step(['move', '1', '--to', 'shipping'], /success: \[git\] Checked transfer data/);
      step(['switch', 'shipping'], /resumed track "shipping"/);
      step(['move', '2', '--to', 'archive'], [
        /\[git\] Move paused\. Git is disabled on the destination track\./,
        /switch to the destination and run "bubble git enable", then switch back and retry/,
        /re-run the move with --force/,
      ], 1);
      it('keeps the original UUID on the source while the choice is open', () => {
        const source = read('shipping');
        assert.ok(source.extensions.git.bubbles[source.bubbles[1].id].uuid);
        assert.deepStrictEqual(read('archive').bubbles, []);
      });
      step(['move', '2', '--to', 'archive', '--force'], /warning: \[git\] Git is disabled on the destination track\. Moved bubbles lose their UUIDs\./);
      it('moves without enabling Git when UUID loss was confirmed', () => {
        assert.strictEqual(read('archive').bubbles[0].title, 'Keep receipt');
        assert.strictEqual(read('archive').extensions, undefined);
      });
    });

    describe('another process finishes the move before the retry acquires its lock', () => {
      step(['add', 'Send confirmation'], /added bubble "Send confirmation"/);
      step(['move', '1', '--to', 'returns'], [], 77, 'transfer.json');
      step(['move', '1', '--to', 'returns'], /another process finished the pending move — skipped "move"/, 1,
        { afterExists: 'transfer.json', args: ['show'] });
      it('leaves the new first bubble in place', () => {
        assert.deepStrictEqual(read('shipping').bubbles.map(b => b.title), ['Send confirmation']);
        assert.strictEqual(read('returns').bubbles.at(-1).title, 'Pack order');
      });
    });

    describe('a project upgrade keeps the UUID when a legacy bubble moves', () => {
      const uuid = '550e8400-e29b-41d4-a716-446655440000';
      before(() => {
        const source = { git: true, bubbles: [{ title: 'Print receipt', state: 'todo', uuid }] };
        const target = { git: true, bubbles: [], nextId: 9 };
        fs.writeFileSync(path.join(dir, '.bubble-tracks', 'orders.json'), JSON.stringify(source));
        fs.writeFileSync(path.join(dir, '.bubble-tracks', 'receipts.json'), JSON.stringify(target));
      });
      for (const flags of [['--dry-run'], []]) {
        const command = ['node', 'install.js', 'agents-md', '--project', dir, ...flags].join(' ');
        it(command, t => {
          const result = spawnSync(process.execPath, [INSTALL, 'agents-md', '--project', dir, ...flags], { encoding: 'utf8' });
          const out = (result.stdout + result.stderr).trimEnd();
          transcript.push(`$ ${command}\n${out}\n[exit ${result.status}]`);
          t.diagnostic(out);
          assert.strictEqual(result.status, 0, out);
          assert.match(out, flags.length ? /would migrate .*orders\.json/ : /migrated .*orders\.json \(backup: .bak\)/);
          if (flags.length) {
            assert.strictEqual(read('orders').bubbles[0].uuid, uuid);
          } else {
            assert.strictEqual(read('orders').extensions.git.bubbles[1].uuid, uuid);
          }
        });
      }
      step(['switch', 'orders'], /resumed track "orders"/);
      step(['move', '1', '--to', 'receipts'], /success: \[git\] Checked transfer data/);
      it('keeps the identity under the destination ID only', () => {
        assert.deepStrictEqual(read('orders').extensions.git.bubbles, {});
        assert.deepStrictEqual(read('receipts').extensions.git.bubbles, { 9: { uuid } });
      });
      step(['switch', 'shipping'], /resumed track "shipping"/);
    });

    describe('a legacy track with conflicting Git identities', () => {
      before(() => {
        const track = {
          git: true, bubbles: [{ id: 1, title: 'Send order', state: 'todo', uuid: 'inline' }],
          extensions: { git: { bubbles: { 1: { uuid: 'indexed' } } } },
        };
        fs.writeFileSync(path.join(dir, '.bubble-tracks', 'shipping.json'), JSON.stringify(track));
      });
      step(['show'], /Conflicting Git UUIDs for bubble ID 1/, 1);
    });

    describe('Git identities stored as an array', () => {
      before(() => {
        const track = { bubbles: [], extensions: { git: { bubbles: [] } } };
        fs.writeFileSync(path.join(dir, '.bubble-tracks', 'shipping.json'), JSON.stringify(track));
      });

      step(['show'], /extensions\.git\.bubbles must be an object keyed by bubble ID/, 1);
    });
  });

  describe('track branches start at approval or by explicit request', () => {
    before(() => {
      git('init', '--quiet', '--initial-branch=release');
      fs.writeFileSync(path.join(dir, '.gitignore'), '.bubble-tracks/\n');
      // Include the local skill and AGENTS.md installed earlier in this session.
      git('add', '.');
      git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'Starting point');
    });
    step(['create', 'packing', '--draft'], /created draft/);
    step(['add', 'Pack order'], /Pack order/);
    step(['git', 'branch'], /Enable Git on this track first/, 1);
    step(['git', 'enable'], /Approval will create and switch to Git branch "bubble\/packing"/);
    step(['git', 'branch'], /A Git draft starts its branch on approval/, 1);
    step(['approve'], /Created and switched to Git branch "bubble\/packing" from "release" at [a-f0-9]{40}/);
    step(['fork', 'cartons'], /Fork shares Git branch "bubble\/packing"/);
    step(['git', 'enable'], /Git mode enabled/);
    step(['git', 'branch'], /Forks share their parent/, 1);
    step(['switch', 'packing'], /Verified Git branch "bubble\/packing" from "release"/);
    it('returns to the base branch outside the CLI', () => git('switch', '--quiet', 'release'));
    step(['switch', 'cartons'], /Expected Git branch "bubble\/packing", found "release"/, 1);
    step(['create', 'dispatch'], /created track/);
    step(['git', 'enable'], /To isolate this track, run "bubble git branch" to create and switch to "bubble\/dispatch"/);
    it('leaves a local note in the checkout', () => fs.writeFileSync(path.join(dir, 'note.txt'), 'Keep dry'));
    step(['git', 'branch'], /Unrelated local changes.*\n\?\? note\.txt/, 1);
    it('moves the note out of the way', () => fs.unlinkSync(path.join(dir, 'note.txt')));
    step(['git', 'branch'], /Created and switched to Git branch "bubble\/dispatch" from "release"/);
    step(['git', 'branch'], /Already on Git branch "bubble\/dispatch"/);
  });

  describe('record only accepted files on the track branch', () => {
    step(['help'], /done --commit <file>/);
    step(['add', 'Ship order', '--commit'], /--commit works only with done/, 1);
    step(['add', 'Ship order'], /Ship order/);
    step(['add', 'Confirm shipping'], /Confirm shipping/);
    step(['done', '--commit'], /name the accepted files/, 1);
    step(['done', '--commit', '.bubble-tracks/dispatch.json'], /outside Git and track metadata/, 1);
    step(['done', '--commit', 'label.txt'], /stage "label.txt" first/, 1);
    it('prepares an accepted file with a second edit still under review', () => {
      git('config', 'user.name', 'Test');
      git('config', 'user.email', 'test@example.invalid');
      fs.writeFileSync(path.join(dir, 'label.txt'), 'Standard\n');
      git('add', 'label.txt');
      fs.appendFileSync(path.join(dir, 'label.txt'), 'Express\n');
    });
    step(['done', '--commit', 'label.txt'], /both staged and unstaged edits/, 1);
    it('accepts the second edit too', () => git('add', 'label.txt'));
    step(['done', '--commit', 'label.txt'], [/popped "Ship order"/, /Git checkpoint [a-f0-9]{40}/, /◐ Confirm shipping/]);
    it('keeps the original checkpoint in track data', () => {
      assert.match(read('dispatch').extensions.git.bubbles[1].commit, /^[a-f0-9]{40}(?:[a-f0-9]{24})?$/);
    });
    step(['done', '--commit', 'label.txt'], [/skipped empty commit/, /closed track "dispatch"/]);

    step(['switch', 'cartons'], /Expected Git branch/, 1);
    it('returns to the fork branch', () => git('switch', '--quiet', 'bubble/packing'));
    step(['switch', 'cartons'], /Verified Git branch/);
    step(['add', 'Choose size'], /Choose size/);
    it('stages the carton size', () => {
      fs.writeFileSync(path.join(dir, 'size.txt'), 'Large\n');
      git('add', 'size.txt');
    });
    step(['done', '--commit', 'size.txt'], [], 77, 'cartons.json');
    step(['add', 'Wait here'], /A Git checkpoint is pending/, 1);
    step(['done', '--commit', 'size.txt'], [/Recovered interrupted checkpoint/, /fork finished — popped "Pack order"/,
      /Skipped the repeated done/]);
    step(['show'], /closed/);
  });
});
