/* Mission lessons (27 Nov 2026): notebook boxes, the J.A.R.V.I.S. circle, Bug Hunt and the planner leaving mission days alone.
   FAKE database, made-up lesson text, and a stand-in for the helper function: nothing reaches the real Supabase or any AI.
   Run from the repo root: NODE_PATH=<node_modules> CHROME=<chrome.exe> SBJS=<supabase.js> node tools/lesson-audit/mission.js */
const h = require(process.cwd() + '/tools/lesson-audit/harness.js');
const results = []; let failed = 0;
const ok = (name, pass, extra) => { results.push((pass ? 'PASS ' : 'FAIL ') + name + (pass ? '' : '  ' + (extra || ''))); if (!pass) failed++; };
const DAY = '2026-11-30';
const PASS = '**Your mission.** Read the sample.\n\n| Part | Job |\n|---|---|\n| Chip | Thinks |\n| Disk | Keeps |\n\n> **STOP.** Get a grown-up before step 3.\n\n1. Write a message.\n\n- **✎ Notebook:** Message 1\n- **✎ Notebook:** Message 2\n- **✎ Notebook:** 3 is ____ and 5 is ____\n\n**Bug Hunt.** Type your sentences, then ask how many writing bugs you have.\n\n- **✎ Notebook:** Bugs squashed: ____\n<img src=x onerror="window.__xss=1">';
(async () => {
  const o = await h.open(), page = o.page, store = o.store, HID = h.HID;
  const calls = []; let mode = 'new';
  await page.route('**/functions/v1/troubleshoot', async route => {
    const hd = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: hd });
    const body = JSON.parse(route.request().postData() || '{}'); calls.push(body);
    const data = body.bugHunt ? (mode === 'new' ? { reply: 'Scan complete, sir: 2 writing bugs found.', bugHunt: true, bugs: calls.filter(c => c.bugHunt).length > 1 ? 1 : 2 } : { reply: 'Here is your sentence fixed.' }) : { reply: 'At your service, sir.' };
    return route.fulfill({ status: 200, headers: hd, body: JSON.stringify(data) });
  });
  const sleep = ms => page.waitForTimeout(ms);
  const evalp = (fn, arg) => page.evaluate(fn, arg);
  const at = async (hhmm, date) => { await page.clock.setFixedTime(new Date((date || DAY) + 'T' + hhmm + ':00-05:00')); };
  await sleep(6000);
  store.al_assignments.length = 0;
  const mk = (id, kid, block, subject, title, extra) => Object.assign({ id, household_id: HID, kid_id: kid, block, subject, title, date: DAY, xp: 10, done: false, passage: PASS, created_at: '2026-11-01T00:00:00Z' }, extra || {});
  store.al_assignments.push(mk('M1', 'kid2', 'manual', 'Reading', 'Test manual'), mk('M2', 'kid2', 'lab', 'Independent', 'Test lab', { passage: '**Build it.**\n\n- ✎ Notebook: What happened' }),
    mk('A1', 'kid1', null, 'Math', 'Anna test', { passage: 'Your Turn — 1. Count.', stage: 'practice' }), mk('O1', 'kid2', null, 'Math', 'Ordinary math', { date: '2026-11-27', stage: 'practice', passage: 'Plain words.' }),
    mk('M3', 'kid2', 'briefing', 'ELA', 'Test briefing'), mk('O2', 'kid2', null, 'Science', 'Ordinary science', { date: '2026-12-01', stage: 'practice', passage: 'Plain words.' }));
  const sync = async () => { await evalp(() => window.__fa.syncAll(true)); await sleep(900); };
  await at('10:50'); await sync();
  const openLesson = async (kid, id) => { await evalp(([k, i]) => { state.activeKid = k; state.leaderMode = false; state.tab = 'today'; state.world = null; state.quiz = null; state.lessonDetailId = i; const g = document.getElementById('whoGate'); if (g) g.remove(); window.__fa.renderView(); }, [kid, id]); await sleep(300); };
  const row = id => store.al_assignments.find(r => r.id === id);

  await openLesson('kid2', 'M1');
  const look = await evalp(() => { const v = window.__fa.els.view; return { text: v.innerText, tables: v.querySelectorAll('table').length, boxes: v.querySelectorAll('.nb').length, inputs: v.querySelectorAll('.nb-in').length, quote: !!v.querySelector('.md-box'), bad: !!window.__xss || !!v.querySelector('img[src="x"]') }; });
  ok('lesson draws bold, table and the STOP box instead of raw symbols', !/\*\*|\|---|✎ Notebook:/.test(look.text) && look.tables === 1 && look.quote, look.text.slice(0, 300));
  ok('four notebook boxes (five fields: two blanks in one line)', look.boxes === 4 && look.inputs === 5, JSON.stringify([look.boxes, look.inputs]));
  ok('HTML typed into a passage is shown as text, never run', !look.bad);

  const fields = page.locator('.nb-in');
  await fields.nth(0).fill('the robot are happy'); await fields.nth(1).fill('hello their friend'); await fields.nth(2).fill('0011'); await fields.nth(3).fill('0101'); await fields.nth(4).fill('2');
  await sleep(3500);
  const wb = () => (row('M1').work_blocks || []).find(b => b.notebook);
  ok('answers save by themselves to the lesson\'s work', wb() && /robot are happy/.test(wb().text) && /0011/.test(wb().text) && /0101/.test(wb().text), JSON.stringify(row('M1').work_blocks));
  ok('typing never marks the lesson done or reviewed', row('M1').done === false && !row('M1').review_status);
  await page.reload(); await sleep(6000); await at('10:50'); await sync();
  await openLesson('kid2', 'M1');
  const back = await evalp(() => [...document.querySelectorAll('.nb-in')].map(e => e.value));
  ok('answers are still there after a reload', JSON.stringify(back) === JSON.stringify(['the robot are happy', 'hello their friend', '0011', '0101', '2']), JSON.stringify(back));
  await fields.nth(0).fill('typed just before leaving'); await sleep(100);
  await page.reload(); await sleep(6000); await at('10:50'); await sync(); await openLesson('kid2', 'M1');
  ok('words typed a moment before a reload are not lost', (await fields.nth(0).inputValue()) === 'typed just before leaving', await fields.nth(0).inputValue());
  await fields.nth(0).fill('the robot are happy'); await sleep(3500);

  /* two devices, no connection, approved */
  const nbRow = () => (row('M1').work_blocks || []).find(b => b.notebook) || { answers: {} };
  const setServer = (key, val) => { const wbl = row('M1').work_blocks; const b = wbl.find(x => x.notebook); b.answers = Object.assign({}, b.answers, { [key]: [val] }); b.text = 'Notebook:\n' + Object.keys(b.answers).map(k => '- ' + k + ': ' + b.answers[k]).join('\n'); };
  await openLesson('kid2', 'M1'); await sleep(1500);
  setServer('Message 2', 'typed on the other tablet');
  row('M1').work_blocks.unshift({ type: 'image', url: 'https://example.invalid/photo.png' });
  await fields.nth(0).fill('typed on this laptop'); await sleep(3500);
  ok('two devices: this device keeps what the other one typed and its photo', nbRow().answers['Message 1'][0] === 'typed on this laptop' && nbRow().answers['Message 2'][0] === 'typed on the other tablet' && row('M1').work_blocks.some(b => b.type === 'image'), JSON.stringify(row('M1').work_blocks));
  ok('two devices: the other tablet\'s words appear in the box here', (await fields.nth(1).inputValue()) === 'typed on the other tablet', await fields.nth(1).inputValue());
  setServer('Message 2', 'changed again elsewhere');
  await openLesson('kid2', 'M1'); await sleep(1500);
  ok('opening a lesson fetches what was typed elsewhere', (await fields.nth(1).inputValue()) === 'changed again elsewhere', await fields.nth(1).inputValue());
  await fields.nth(0).fill(''); await sleep(3500);
  await openLesson('kid2', 'M1'); await sleep(1500);
  ok('an erased answer stays erased', (await fields.nth(0).inputValue()) === '' && !nbRow().answers['Message 1']?.[0], JSON.stringify(nbRow().answers));
  o.net.failWrites = true; await fields.nth(0).fill('written with no internet'); await sleep(3000);
  const note = await evalp(() => window.__fa.els.view.innerText);
  ok('no connection: it does not claim to be saved', /Not saved yet/.test(note));
  o.net.failWrites = false; await sleep(16000);
  ok('no connection: it is sent by itself once the connection is back', nbRow().answers['Message 1']?.[0] === 'written with no internet', JSON.stringify(nbRow().answers));
  row('M1').review_status = 'approved';
  await fields.nth(0).fill('after approval'); await sleep(3500);
  ok('approved work is never written over, even from an already open page', nbRow().answers['Message 1'][0] === 'written with no internet', JSON.stringify(nbRow().answers));
  row('M1').review_status = null; await evalp(() => localStorage.removeItem('al_nb_M1'));
  setServer('Message 1', 'the robot are happy'); setServer('Message 2', 'hello their friend');
  await openLesson('kid2', 'M1'); await sleep(1500);

  /* J.A.R.V.I.S. */
  const j = () => evalp(() => { const f = document.getElementById('jarvisFab'), p = document.getElementById('lessonHelperDet'); const r = f && f.getBoundingClientRect(); return { fab: !!f, shown: !!p && p.style.display !== 'none', round: f ? getComputedStyle(f).borderRadius : '', right: r ? window.innerWidth - r.right : null, bottom: r ? window.innerHeight - r.bottom : null }; });
  let js = await j();
  ok('Ryan gets a round J.A.R.V.I.S. button in the bottom right corner, closed at first', js.fab && !js.shown && js.round === '50%' && js.right >= 0 && js.right < 30 && js.bottom >= 0 && js.bottom < 100, JSON.stringify(js));
  await page.click('#jarvisFab'); await sleep(200);
  ok('tapping it opens the panel', (await j()).shown);
  await page.fill('#lessonHelperDet input', 'What is a chip?'); await page.click('#lessonHelperDet button:has-text("Send")'); await sleep(900);
  const c0 = calls[calls.length - 1] || {};
  ok('the question goes with the lesson title and text', c0.mode === 'lesson' && c0.kidId === 'kid2' && c0.assignmentTitle === 'Test manual' && /Your mission/.test(c0.passage || ''), JSON.stringify(c0).slice(0, 300));
  ok('it says it is a computer helper and that the leader can read the chat', await evalp(() => /not a person/.test(document.getElementById('lessonHelperDet').innerText) && /leader can read/.test(document.getElementById('lessonHelperDet').innerText)));
  await evalp(() => window.__fa.renderView()); await sleep(300);
  js = await j();
  ok('after the page redraws it is still open and still shows the chat', js.shown && await evalp(() => /What is a chip\?/.test(document.getElementById('lessonHelperDet').innerText)));
  ok('only one J.A.R.V.I.S. on the page', await evalp(() => document.querySelectorAll('#jarvisFab').length === 1 && document.querySelectorAll('#lessonHelperDet').length === 1));

  /* Bug Hunt */
  await page.click('#bugHuntBtn'); await sleep(1000);
  const b0 = calls[calls.length - 1];
  const sent = b0.messages[0].content;
  ok('Bug Hunt sends the typed sentences only (not the fill-in blanks after them)', b0.bugHunt === true && /#1: the robot are happy/.test(sent) && /#2: hello their friend/.test(sent) && JSON.stringify(b0.labels) === JSON.stringify(['Message 1', 'Message 2']), sent + ' ' + JSON.stringify(b0.labels));
  let bh = await evalp(() => document.getElementById('lessonHelperDet').innerText);
  ok('Bug Hunt shows the count and a score', /2 writing bugs found/.test(bh) && /Bugs left: 2 · Bugs squashed: 0/.test(bh), bh.slice(-300));
  await page.click('#bugHuntBtn'); await sleep(1000);
  ok('running it again counts the squashed bug', await evalp(() => /Bugs left: 1 · Bugs squashed: 1/.test(document.getElementById('lessonHelperDet').innerText)));
  mode = 'old'; await page.click('#bugHuntBtn'); await sleep(1000);
  bh = await evalp(() => document.getElementById('lessonHelperDet').innerText);
  ok('with the old helper function it says "not switched on yet" and never shows a rewritten sentence', /not switched on yet/.test(bh) && !/sentence fixed/.test(bh), bh.slice(-300));
  await openLesson('kid2', 'M2');
  ok('no Bug Hunt button on a lesson without a Bug Hunt', await evalp(() => !!document.getElementById('jarvisFab') && !document.getElementById('bugHuntBtn')));
  await openLesson('kid1', 'A1');
  ok('Anna keeps her fairy (no circle)', await evalp(() => !document.getElementById('jarvisFab') && /fairy/.test((document.getElementById('lessonHelperDet') || {}).innerText || '')));
  await evalp(() => { state.lessonDetailId = null; state.tab = 'home'; window.__fa.renderView(); });
  ok('the circle goes away when he leaves the lesson', await evalp(() => !document.getElementById('jarvisFab')));

  /* Mom sees the answers */
  Object.assign(row('M1'), { done: true, done_at: '2026-11-30T16:00:00Z', submitted_at: '2026-11-30T16:00:00Z' });
  await sync();
  await evalp(() => { state.leaderUnlocked = true; state.leaderMode = true; state.lessonDetailId = null; state.tab = 'leader'; window.__fa.renderView(); }); await sleep(900);
  const q = await evalp(() => document.body.textContent);
  ok('Mom sees the notebook answers in Leader', /the robot are happy/.test(q) && /0101/.test(q), q.slice(0, 600));
  await evalp(() => { state.leaderMode = false; state.leaderUnlocked = false; });

  /* planner: a mission day is left alone */
  const dates = () => JSON.stringify(['M1', 'M2', 'M3', 'O1', 'O2'].map(i => row(i).date));
  Object.assign(row('M1'), { done: false, done_at: null, submitted_at: null, work_blocks: null });
  await sync(); await at('08:00', '2026-11-27');
  const moves = await evalp(() => ['kid2'].flatMap(k => window.__fa.planKid(k, '2026-11-27')).map(c => ({ id: c.id, to: c.to })));
  ok('the planner never moves a mission lesson', !moves.some(m => /^M/.test(m.id)), JSON.stringify(moves));
  ok('the planner never moves another lesson onto a mission day', !moves.some(m => m.to === DAY), JSON.stringify(moves));

  /* an old saved day plan does not bring back the old times */
  const kid2 = store.al_kids.find(k => k.id === 'kid2');
  kid2.day_plan = { end: '13:45', items: [['morning', '09:00'], ['showTeach', '13:05'], ['catchup', '13:20']] };
  await sync();
  await evalp(() => window.__fa.sd.sdSave({ off: true })); await sleep(500);
  await at('14:45');
  const p = await evalp(() => { const s = window.__fa.sd.planNow('kid2', new Date()); return { phase: s.phase, key: s.item && s.item.key }; });
  ok('shared day off + old saved plan: the new 9:30 to 3:05 times are used', p.phase === 'running' && p.key === 'choice', JSON.stringify(p));
  await evalp(() => window.__fa.sd.sdSave({ off: false })); await sleep(500);

  /* small screen */
  await page.setViewportSize({ width: 320, height: 640 });
  await at('10:50'); await openLesson('kid2', 'M1');
  await evalp(() => { if (document.getElementById('lessonHelperDet').style.display === 'none') document.getElementById('jarvisFab').click(); });
  const fit = await evalp(() => { const r = document.getElementById('lessonHelperDet').getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, w: window.innerWidth, wide: [...document.querySelectorAll('.mission-text, .mission-text *')].filter(e => e.getBoundingClientRect().right > window.innerWidth + 1).length }; });
  ok('320 px wide: the panel and the lesson text with its boxes fit', fit.l >= 0 && fit.r <= fit.w && fit.t >= 0 && fit.wide === 0, JSON.stringify(fit));
  if (process.env.SHOTS) {
    await page.setViewportSize({ width: 900, height: 900 }); await evalp(() => window.scrollTo(0, 0));
    await page.screenshot({ path: process.env.SHOTS + '/mission-open.png' });
    await page.screenshot({ path: process.env.SHOTS + '/mission-panel.png' });
    await page.click('#jarvisFab'); await page.locator('.nb').first().scrollIntoViewIfNeeded(); await page.screenshot({ path: process.env.SHOTS + '/mission-boxes.png' });
  }

  console.log(results.join('\n'));
  console.log('\n' + (results.length - failed) + ' passed, ' + failed + ' failed; page errors: ' + JSON.stringify(o.errors));
  await o.browser.close();
  process.exit(failed || o.errors.length ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error('TEST CRASH', e); process.exit(2); });
