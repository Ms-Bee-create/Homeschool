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
    const data = body.ping ? (mode === 'new' ? { bugHunt: true } : { error: 'bad request' }) : body.bugHunt ? { reply: 'Scan complete, sir: 2 writing bugs found.', bugHunt: true, bugs: calls.filter(c => c.bugHunt).length > 1 ? 1 : 2 } : { reply: mode === 'new' ? 'At your service, sir.' : 'Here is your sentence fixed.' };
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
  const openLesson = async (kid, id) => { await evalp(([k, i]) => { state.activeKid = k; state.leaderMode = false; state.tab = 'today'; state.world = null; state.quiz = null; state.lessonDetailId = i; const g = document.getElementById('whoGate'); if (g) g.style.display = 'none'; window.__fa.renderView(); }, [kid, id]); await sleep(300); };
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
  row('M1').review_status = null; await evalp(() => { state.lessonDetailId = null; window.__fa.renderView(); }); await sleep(2500); await evalp(() => localStorage.removeItem('al_nb_M1'));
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
  ok('Bug Hunt sends the typed sentences only (not the fill-in blanks after them)', b0.bugHunt === true && /#1: the robot are happy/.test(sent) && /#2: hello their friend/.test(sent) && b0.pieces === 2 && !b0.labels, JSON.stringify(b0));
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
  ok('Mom sees the notebook answers in Leader', /the robot are happy/.test(q) && /0101/.test(q), JSON.stringify([row('M1').work_blocks, row('M1').review_status, [/the robot are happy/.test(q), /0101/.test(q)]]));
  await evalp(() => { state.leaderMode = false; state.leaderUnlocked = false; });

  /* two devices writing at the same moment, approval in between, turn-in from an old page, deleted pictures */
  await page.evaluate(() => { state.leaderMode = false; state.leaderUnlocked = false; });
  let between = null;
  await page.route('**/rest/v1/al_assignments?**', async route => { if (route.request().method() === 'PATCH' && between) { const f = between; between = null; f(); } return route.fallback(); });
  const reset = async (blocks) => { await evalp(() => { state.lessonDetailId = null; Object.keys(localStorage).filter(k => k.indexOf('al_nb') === 0).forEach(k => localStorage.removeItem(k)); window.__fa.renderView(); });
    await sleep(300); Object.assign(row('M1'), { done: false, done_at: null, submitted_at: null, review_status: null, review_note: null, work_blocks: blocks }); await sync(); await openLesson('kid2', 'M1'); await sleep(1500); };
  const ans = () => ((row('M1').work_blocks || []).find(b => b.notebook) || { answers: {} }).answers;
  const nbBlockOf = (answers, rev) => ({ type: 'text', notebook: true, rev, text: 'Notebook', answers });
  const note2 = () => evalp(() => window.__fa.els.view.innerText);

  await reset([nbBlockOf({ 'Message 1': ['one'], 'Message 2': ['two'] }, 'r1')]);
  between = () => { row('M1').work_blocks = [nbBlockOf({ 'Message 1': ['one'], 'Message 2': ['other device, same moment'] }, 'r2')]; };
  await fields.nth(0).fill('this device, same moment'); await sleep(5000);
  ok('two writes at the same moment: both answers survive', ans()['Message 1']?.[0] === 'this device, same moment' && ans()['Message 2']?.[0] === 'other device, same moment', JSON.stringify(ans()));

  await reset([nbBlockOf({ '3 is ____ and 5 is ____': ['a', 'b'] }, 'r1')]);
  between = () => { row('M1').work_blocks = [nbBlockOf({ '3 is ____ and 5 is ____': ['a', 'B from there'] }, 'r2')]; };
  await fields.nth(2).fill('A from here'); await sleep(5000);
  ok('two blanks in one line are saved separately', JSON.stringify(ans()['3 is ____ and 5 is ____']) === JSON.stringify(['A from here', 'B from there']), JSON.stringify(ans()));

  await reset([nbBlockOf({ 'Message 1': ['before'] }, 'r1')]);
  between = () => { row('M1').review_status = 'approved'; };
  await fields.nth(0).fill('typed as it was approved'); await sleep(4000);
  ok('approved between reading and writing: not written over and not called saved', ans()['Message 1'][0] === 'before' && /Already approved/.test(await note2()), JSON.stringify(ans()));

  await reset([{ type: 'image', url: 'https://example.invalid/old.png' }, nbBlockOf({ 'Message 1': ['x'] }, 'r1')]);
  row('M1').work_blocks = [nbBlockOf({ 'Message 1': ['x'] }, 'r2')];   // picture deleted on the other device
  await openLesson('kid2', 'M1'); await sleep(2000);
  await fields.nth(1).fill('more'); await sleep(3500);
  ok('a picture deleted on another device stays deleted', !row('M1').work_blocks.some(b => b.type === 'image'), JSON.stringify(row('M1').work_blocks));

  const turnIn = () => evalp(() => { const b = [...window.__fa.els.view.querySelectorAll('button')].find(x => /turn (it )?in|done|send/i.test(x.textContent) && x.classList.contains('primary-btn')); if (!b) return [...window.__fa.els.view.querySelectorAll('button')].map(x => x.textContent.trim()).join(' | '); b.click(); const an = [...document.querySelectorAll('#ryAsk button')].find(x => /anyway/i.test(x.textContent)); if (an) an.click(); return ''; });
  await reset([nbBlockOf({ 'Message 1': ['mine'] }, 'r1')]);
  row('M1').work_blocks = [{ type: 'image', url: 'https://example.invalid/theirs.png' }, nbBlockOf({ 'Message 1': ['mine'], 'Message 2': ['theirs'] }, 'r2')];
  let clicked = await turnIn(); await sleep(3500);
  ok('turning in from an old page keeps what the other device added', !clicked && !!row('M1').submitted_at && ans()['Message 2']?.[0] === 'theirs' && row('M1').work_blocks.some(b => b.type === 'image'), clicked + JSON.stringify(row('M1')));

  await reset([nbBlockOf({ 'Message 1': ['start'] }, 'r1')]);
  o.net.failWrites = true; await fields.nth(0).fill('turned in offline'); clicked = await turnIn(); await sleep(1500);
  await page.reload(); await sleep(6000); await at('10:50');
  ok('offline turn-in is still waiting after a reload', !row('M1').submitted_at && await evalp(() => !!localStorage.getItem('al_nb_M1')));
  o.net.failWrites = false; await sync(); await sleep(4000);
  ok('and it is sent without opening the lesson', !!row('M1').submitted_at && ans()['Message 1']?.[0] === 'turned in offline', clicked + JSON.stringify(row('M1')));
  ok('the waiting copy is cleared once the server has it', await evalp(() => !localStorage.getItem('al_nb_M1')));

  /* a short screen (keyboard up): the panel's close button stays on screen, and typing folds the panel */
  await reset(null);
  await page.setViewportSize({ width: 640, height: 320 });
  await evalp(() => { if (document.getElementById('lessonHelperDet').style.display === 'none') document.getElementById('jarvisFab').click(); });
  const x = await evalp(() => { const r = document.querySelector('#lessonHelperDet button[aria-label="Close J.A.R.V.I.S."]').getBoundingClientRect(); return { t: r.top, b: r.bottom, h: window.innerHeight }; });
  ok('short screen: the close button is on screen', x.t >= 0 && x.b <= x.h, JSON.stringify(x));
  await fields.nth(0).focus(); await sleep(200);
  ok('tapping a notebook box folds the panel away', await evalp(() => document.getElementById('lessonHelperDet').style.display === 'none'));
  await page.setViewportSize({ width: 420, height: 900 });
  await reset(null); await evalp(() => { state.lessonDetailId = null; window.__fa.renderView(); });

  /* links: only the approved addresses */
  row('M2').passage = '**Watch.** https://www.youtube.com/watch?v=abcdefghijk and https://evil.example/x https://youtu.be/@someone https://www.youtube.com/watch?v=short https://www.microsoft.com/en-us/evalcenter/../../account https://www.youtube.com.evil.example/watch?v=abcdefghijk\n\n- ✎ Notebook: What happened';
  await sync(); await openLesson('kid2', 'M2');
  ok('only approved addresses become links', await evalp(() => { const h = [...document.querySelectorAll('.mission-text a')].map(e => e.getAttribute('href')); return h.length === 1 && /youtube/.test(h[0]); }));
  await evalp(() => { state.lessonDetailId = null; window.__fa.renderView(); });

  /* opening the app never changes a date, with none or only some of the mission rows loaded */
  const all = store.al_assignments.slice();
  for (const n of [0, 1, 2, 3]) {
    store.al_assignments.length = 0; let m = 0;
    all.forEach(r => { if (!/^M/.test(r.id) || m++ < n) store.al_assignments.push(r); });
    const was = JSON.stringify(store.al_assignments.map(r => [r.id, r.date]));
    await page.reload(); await sleep(6500);
    ok('login with ' + n + ' mission rows moves no lesson', JSON.stringify(store.al_assignments.map(r => [r.id, r.date])) === was);
  }
  store.al_assignments.length = 0; all.forEach(r => store.al_assignments.push(r)); await sync();

  /* ---------- second review (28 Nov): the races ---------- */
  await at('10:50'); await sync();
  const settle = () => evalp(() => { state.lessonDetailId = null; window.__fa.renderView(); });

  await reset([nbBlockOf({ 'Message 1': ['fix me'] }, 'r1')]);
  Object.assign(row('M1'), { review_status: 'flagged', review_note: 'note A' }); await sync(); await openLesson('kid2', 'M1'); await sleep(1500);
  between = () => { row('M1').review_note = 'note B'; };
  await turnIn(); await sleep(4500);
  ok('a newer note from the parent is not cleared by an older turn-in', row('M1').review_status === 'flagged' && row('M1').review_note === 'note B' && !!row('M1').submitted_at, JSON.stringify(row('M1')));

  await reset([{ type: 'text', text: 'there before' }]);
  between = () => { row('M1').work_blocks = [{ type: 'text', text: 'written by something without a mark' }]; };
  await fields.nth(0).fill('mine'); await sleep(5000);
  ok('a write with no mark, made between reading and saving, is not written over', row('M1').work_blocks.some(b => b.text === 'written by something without a mark') && ans()['Message 1']?.[0] === 'mine', JSON.stringify(row('M1').work_blocks));

  await reset(null); o.net.failWrites = true;
  await fields.nth(0).fill('tab one'); await sleep(2500);
  await evalp(() => { const r = JSON.parse(localStorage.getItem('al_nb_M1')); r.mine.find(b => b.notebook).answers['Message 2'] = ['tab two']; localStorage.setItem('al_nb_M1', JSON.stringify(r)); });
  await fields.nth(0).fill('tab one again'); await sleep(2500);
  o.net.failWrites = false; await sync(); await sleep(18000);
  ok("a second tab's waiting words are not replaced by this tab's", ans()['Message 1']?.[0] === 'tab one again' && ans()['Message 2']?.[0] === 'tab two', JSON.stringify(ans()));

  await reset(null);
  const slow = async route => { await new Promise(r => setTimeout(r, 2500)); return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: '{"Key":"x"}' }); };
  await page.route('**/storage/v1/object/**', slow);
  await page.locator('input[type=file]').first().setInputFiles({ name: 'late.png', mimeType: 'image/png', buffer: Buffer.from('x') });
  await sleep(200); await settle(); await openLesson('kid2', 'M1'); await sleep(300);
  await fields.nth(0).fill('typed while the picture uploads'); await sleep(7000);
  ok('a picture that finishes after the lesson was reopened does not replace newer typing', ans()['Message 1']?.[0] === 'typed while the picture uploads' && (row('M1').work_blocks || []).some(b => b.type === 'image'), JSON.stringify(row('M1').work_blocks));
  await page.unroute('**/storage/v1/object/**', slow);

  await reset([nbBlockOf({ 'Message 1': ['start'] }, 'r1')]);
  o.net.dropNext = 1; await fields.nth(0).fill('sent, answer lost'); await sleep(2500);
  const b1 = row('M1').work_blocks.find(b => b.notebook);
  const landedOnce = b1.answers['Message 1'][0] === 'sent, answer lost';
  b1.answers = { 'Message 1': ['edited later on the other tablet'] }; b1.revs = (b1.revs || []).concat('other'); b1.rev = 'other';
  await sleep(18000);
  ok('a save whose answer was lost is not sent again over a newer edit', landedOnce && ans()['Message 1']?.[0] === 'edited later on the other tablet', landedOnce + JSON.stringify(ans()));

  await reset([nbBlockOf({ 'Message 1': ['x'] }, 'r1')]);
  o.net.failWrites = true; await turnIn(); await sleep(1500); await settle();
  const newer = new Date(Date.now() + 3600000 * 24 * 400).toISOString(); row('M1').submitted_at = newer;
  o.net.failWrites = false; await sync(); await sleep(18000);
  ok('an old turn-in sent late keeps the newer turn-in time', row('M1').submitted_at === newer && await evalp(() => !localStorage.getItem('al_nb_M1')), row('M1').submitted_at);

  await reset([nbBlockOf({ 'Message 1': ['seen'] }, 'r1')]); await settle(); await sync();
  row('M1').work_blocks = [nbBlockOf({ 'Message 1': ['changed elsewhere, nothing else changed'] }, 'r2')]; await sync();
  ok('a full sync picks up work typed elsewhere', await evalp(() => /changed elsewhere/.test(JSON.stringify(state.assignments.M1.workBlocks))));

  const fillStorage = () => evalp(() => { const s = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (String(k).indexOf('al_nb_') === 0) throw new Error('full'); return s.call(this, k, v); }; });
  await reset(null); o.net.failWrites = true; await fillStorage();
  await fields.nth(0).fill('kept although storage is full'); await sleep(3000);
  await page.reload(); await sleep(6000); await at('10:50');
  o.net.failWrites = false; await sync(); await sleep(18000);
  ok('storage full: the words survive a reload and are sent', ans()['Message 1']?.[0] === 'kept although storage is full', JSON.stringify(ans()));
  await reset(null); o.net.failWrites = true; await fillStorage();
  await evalp(() => { IDBObjectStore.prototype.put = function () { throw new Error('full'); }; });
  await fields.nth(0).fill('nowhere to keep this'); await sleep(3000);
  const warned = await note2();
  ok('nowhere to keep it: the page says it is NOT saved', /NOT saved yet/.test(warned) && !/Saved on this device|kept on this device and will/.test(warned), warned.slice(-300));
  o.net.failWrites = false; await sleep(18000);
  ok('and it is still sent from the open page', ans()['Message 1']?.[0] === 'nowhere to keep this', JSON.stringify(ans()));
  await page.reload(); await sleep(6000); await at('10:50'); await sync();

  /* prompt names every object has, and the quiet hour on the lesson page */
  Object.assign(row('M2'), { passage: '- ✎ Notebook: __proto__\n- ✎ Notebook: constructor\n\n> **STOP.** Get a grown-up before this.', work_blocks: null }); await sync(); await openLesson('kid2', 'M2'); await sleep(1500);
  await page.locator('.nb-in').nth(0).fill('one'); await page.locator('.nb-in').nth(1).fill('two'); await sleep(3500);
  await openLesson('kid2', 'M2'); await sleep(1500);
  const protoVals = await evalp(() => [...document.querySelectorAll('.nb-in')].map(e => e.value));
  ok('prompts called __proto__ and constructor keep their answers', JSON.stringify(protoVals) === '["one","two"]', JSON.stringify([protoVals, row('M2').work_blocks]));
  await at('11:40'); await openLesson('kid2', 'M2');
  ok('quiet hour: a lesson opened directly says which steps wait', await evalp(() => !!window.__fa.els.view.querySelector('.sd-waitsteps')));
  await at('10:50'); await openLesson('kid2', 'M2');
  ok('outside the quiet hour there is no such notice', await evalp(() => !window.__fa.els.view.querySelector('.sd-waitsteps')));
  await settle();

  /* the helper after he has left */
  await evalp(() => { window.__spoke = 0; window.speechSynthesis.speak = () => { window.__spoke++; }; });
  const late = async route => { if (route.request().method() === 'POST') await new Promise(r => setTimeout(r, 2500)); return route.fallback(); };
  await page.route('**/functions/v1/troubleshoot', late);
  mode = 'new'; await openLesson('kid2', 'M1');
  await evalp(() => { if (document.getElementById('lessonHelperDet').style.display === 'none') document.getElementById('jarvisFab').click(); const i = document.querySelector('#lessonHelperDet input'); i.value = 'help'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); });
  await sleep(200); await settle(); await sleep(4000);
  ok('a reply that arrives after he left the lesson is not read aloud', await evalp(() => window.__spoke === 0));
  await page.unroute('**/functions/v1/troubleshoot', late);

  /* ---------- third review (29 Nov) ---------- */
  await at('10:50'); await sync();
  await reset([nbBlockOf({ 'Message 1': ['start'] }, 'r1')]);
  o.net.failWrites = true; await fields.nth(0).fill('older answer, turned in offline'); await turnIn(); await sleep(1500); await settle();
  const later = new Date(Date.now() + 3600000 * 24 * 400).toISOString();
  Object.assign(row('M1'), { submitted_at: later, work_blocks: [nbBlockOf({ 'Message 1': ['corrected on the laptop'] }, 'r9')] });
  o.net.failWrites = false; await sync(); await sleep(18000);
  ok('a late turn-in does not type over the newer answer, and keeps the older words', ans()['Message 1']?.[0] === 'corrected on the laptop' && row('M1').submitted_at === later && row('M1').work_blocks.some(b => !b.notebook && /older answer, turned in offline/.test(b.text || '')), JSON.stringify(row('M1').work_blocks));

  await reset(null); await openLesson('kid2', 'M1'); await sleep(1000);
  const page2 = await page.context().newPage();
  await page2.goto(page.url()).catch(() => {});
  await evalp(() => { const q = (id, answers) => localStorage.setItem('al_nbq_M1|' + id, JSON.stringify({ base: [], mine: [{ type: 'text', notebook: true, text: '', answers }], at: Date.now() })); q('1|other|000001', { 'Message 2': ['from the other tab'] }); });
  await page2.close();
  await fields.nth(0).fill('from this tab'); await sleep(5000);
  ok('a change waiting from another tab and one from this tab are both saved', ans()['Message 1']?.[0] === 'from this tab' && ans()['Message 2']?.[0] === 'from the other tab', JSON.stringify(ans()));
  ok('nothing is left waiting afterwards', await evalp(() => !Object.keys(localStorage).some(k => k.indexOf('al_nb') === 0 && k.indexOf('M1') >= 0)));

  await reset([nbBlockOf({ 'Message 1': ['x'] }, 'r1')]);
  Object.assign(row('M1'), { review_status: 'flagged', review_note: 'look again at number 1' }); await sync(); await sleep(2000);
  ok('a note sent while the lesson is open appears on it', await evalp(() => /look again at number 1/.test(document.getElementById('flagBanner')?.innerText || '')), (await note2()).slice(0, 200));
  Object.assign(row('M1'), { review_status: 'approved', review_note: null }); await sync(); await sleep(2000);
  ok('approved while open: the boxes lock and the note goes', await evalp(() => [...document.querySelectorAll('.nb-in')].every(e => e.readOnly) && !(document.getElementById('flagBanner')?.innerText || '').trim()));
  Object.assign(row('M1'), { review_status: null }); await sync(); await sleep(2000);
  ok('opened again by the parent: the boxes unlock', await evalp(() => [...document.querySelectorAll('.nb-in')].every(e => !e.readOnly)));
  await settle();

  /* ---------- fourth review (29 Nov) ---------- */
  await at('10:50'); await sync();
  await reset([nbBlockOf({ 'Message 1': ['wrong guess'], 'Message 2': [''] }, 'r1')]);
  o.net.failWrites = true; await fields.nth(0).fill(''); await sleep(2000); await fields.nth(1).fill('second'); await sleep(2000);
  o.net.failWrites = false; await sync(); await sleep(18000);
  ok('an answer emptied offline stays empty', !(ans()['Message 1'] || [''])[0] && ans()['Message 2']?.[0] === 'second', JSON.stringify(ans()));

  await reset([nbBlockOf({ 'Message 1': ['start'] }, 'r1')]);
  o.net.failWrites = true; await fields.nth(0).fill('old tablet words'); await sleep(2500);
  await at('10:51'); const turnedIn = await evalp(() => new Date().toISOString()); await at('10:52');   // the page runs on its own pretend clock, which stands still
  Object.assign(row('M1'), { submitted_at: turnedIn, work_blocks: [nbBlockOf({ 'Message 1': ['corrected and turned in'] }, 'r7')] });
  await fields.nth(1).fill('added later'); await sleep(2500);
  o.net.failWrites = false; await sync(); await sleep(18000);
  ok('a later edit elsewhere in the lesson does not bring the older answer back', ans()['Message 1']?.[0] === 'corrected and turned in' && ans()['Message 2']?.[0] === 'added later' && row('M1').work_blocks.some(b => /old tablet words/.test(b.text || '') && !b.notebook), JSON.stringify(row('M1').work_blocks));

  await reset([nbBlockOf({ 'Message 1': ['start'] }, 'r1')]);
  o.net.failWrites = true; await fields.nth(0).fill('my unsent draft'); await sleep(2500);
  Object.assign(row('M1'), { review_status: 'approved', submitted_at: new Date().toISOString(), work_blocks: [nbBlockOf({ 'Message 1': ['the approved answer'] }, 'r8')] });
  o.net.failWrites = false; await sync(); await sleep(18000);
  ok('approved with a draft waiting: the page shows the approved answer, locked', await evalp(() => { const e = document.querySelector('.nb-in'); return e.value === 'the approved answer' && e.readOnly; }), await evalp(() => document.querySelector('.nb-in').value));
  ok('and the draft is still kept on the device, the server unchanged', await evalp(() => /my unsent draft/.test(JSON.stringify(Object.keys(localStorage).filter(k => k.indexOf('al_nb') === 0).map(k => localStorage.getItem(k))))) && ans()['Message 1']?.[0] === 'the approved answer');
  ok('and nothing can be added or removed', await evalp(() => ![...document.querySelectorAll('button[title="Remove"]')].length && [...document.querySelectorAll('input[type=file]')].every(i => !i.offsetParent && i.closest('label') && !i.closest('label').offsetParent)));

  await reset([nbBlockOf({ 'Message 1': ['tablet words'] }, 'r1')]); await sync(); await sleep(3000);
  await fields.nth(0).focus();
  row('M1').work_blocks = [nbBlockOf({ 'Message 1': ['fixed on the laptop'] }, 'r2')]; await sync(); await sleep(3000);
  ok('a box being used takes the correction from the other device', await fields.nth(0).inputValue() === 'fixed on the laptop', await fields.nth(0).inputValue());
  await page.keyboard.press('End'); await page.keyboard.type(' too'); await sleep(5000);
  ok('and typing goes on from the corrected words', ans()['Message 1']?.[0] === 'fixed on the laptop too', JSON.stringify(ans()));

  await reset(null); o.net.failWrites = true;
  await evalp(() => { const s = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (String(k).indexOf('al_nb_') === 0) throw new Error('full'); return s.call(this, k, v); }; IDBObjectStore.prototype.put = function () { throw new Error('full'); }; });
  await fields.nth(0).fill('only the queued change has it'); await sleep(3000);
  ok('if the record cannot be written anywhere, the queued change is not cleared', await evalp(() => Object.keys(localStorage).some(k => k.indexOf('al_nbq_M1') === 0)));
  await page.reload(); await sleep(6000); await at('10:50'); o.net.failWrites = false; await sync(); await sleep(18000);
  ok('and it survives a reload', ans()['Message 1']?.[0] === 'only the queued change has it', JSON.stringify(ans()));

  /* ---------- fifth review (29 Nov) ---------- */
  await at('10:50'); await sync();
  await reset([nbBlockOf({ 'Message 1': ['wrong guess'] }, 'r1')]);
  o.net.failWrites = true; await fields.nth(0).fill(''); await sleep(2500);
  await at('10:51'); const turned5 = await evalp(() => new Date().toISOString()); await at('10:52');
  Object.assign(row('M1'), { submitted_at: turned5, work_blocks: [nbBlockOf({ 'Message 1': ['the right answer'] }, 'r5')] });
  o.net.failWrites = false; await sync(); await sleep(18000);
  ok('an older clear does not erase a newer turned-in answer', ans()['Message 1']?.[0] === 'the right answer', JSON.stringify(row('M1').work_blocks));

  await reset([nbBlockOf({ 'Message 1': ['x'] }, 'r1')]);
  const slow5 = async route => { await new Promise(r => setTimeout(r, 6000)); return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: '{"Key":"x"}' }); };
  await page.route('**/storage/v1/object/**', slow5);
  await page.locator('input[type=file]').first().setInputFiles({ name: 'toolate.png', mimeType: 'image/png', buffer: Buffer.from('x') });
  await sleep(300); Object.assign(row('M1'), { review_status: 'approved' }); await sync(); await sleep(9000);
  ok('a picture that finishes after approval is not put on the approved lesson', await evalp(() => !document.querySelector('img[src*="toolate"]')) && !(row('M1').work_blocks || []).some(b => b.type === 'image'), JSON.stringify(row('M1').work_blocks));
  ok('and it is kept in the draft on the device', await evalp(() => /toolate/.test(JSON.stringify(Object.keys(localStorage).filter(k => k.indexOf('al_nb') === 0).map(k => localStorage.getItem(k))))));
  await page.unroute('**/storage/v1/object/**', slow5);
  await settle();

  /* ---------- sixth review (29 Nov) ---------- */
  await at('10:50'); await sync();
  await reset([nbBlockOf({ 'Message 1': ['x'] }, 'r1')]);
  await page.route('**/storage/v1/object/**', slow5);
  await page.locator('input[type=file]').first().setInputFiles({ name: 'nodraft.png', mimeType: 'image/png', buffer: Buffer.from('x') });
  await sleep(300); Object.assign(row('M1'), { review_status: 'approved' }); await sync(); await sleep(9000);
  await settle(); await sync();
  ok('after approval, a late picture never shows up in the loaded lesson', await evalp(() => !/nodraft/.test(JSON.stringify(state.assignments.M1.workBlocks || []))));
  await page.unroute('**/storage/v1/object/**', slow5);

  await reset([nbBlockOf({ 'Message 1': ['x'] }, 'r1')]);
  await evalp(() => {
    window.__rec = { stopped: 0, released: 0 };
    navigator.mediaDevices.getUserMedia = () => Promise.resolve({ getTracks: () => [{ stop: () => { window.__rec.released++; } }] });
    window.MediaRecorder = function () { this.state = 'inactive'; this.start = () => { this.state = 'recording'; }; this.stop = () => { this.state = 'inactive'; window.__rec.stopped++; this.onstop(); }; };
  });
  row('M1').kid_id = 'kid1'; await sync(); await openLesson('kid1', 'M1'); await sleep(500);
  const talk = page.locator('button', { hasText: 'Tell it' });
  ok('the recording button is there to test', await talk.count() > 0);
  await talk.first().click(); await sleep(500);
  Object.assign(row('M1'), { review_status: 'approved' }); await sync(); await sleep(4000);
  ok('approval stops a recording in progress and frees the microphone', await evalp(() => window.__rec.stopped === 1 && window.__rec.released >= 1), JSON.stringify(await evalp(() => window.__rec)));
  await settle(); row('M1').kid_id = 'kid2'; row('M1').review_status = null; await sync();

  /* seventh review: a quick sync after approval does not reuse cached, unapproved work */
  const submitted7 = new Date().toISOString();
  await reset([nbBlockOf({ 'Message 1': ['approved words'] }, 'r1')]); await settle();
  row('M1').submitted_at = submitted7; await sync();
  await evalp(() => { state.assignments.M1.workBlocks = [{ type: 'image', url: 'x-never-approved.png' }]; });
  row('M1').review_status = 'approved';
  await evalp(() => window.__fa.syncAll()); await sleep(2500);
  ok('a quick sync after approval reads the approved work again', await evalp(() => { const w = JSON.stringify(state.assignments.M1.workBlocks || []); return /approved words/.test(w) && !/never-approved/.test(w); }), await evalp(() => JSON.stringify(state.assignments.M1.workBlocks)));
  row('M1').review_status = null; row('M1').submitted_at = null; await sync();

  /* eighth review: a work re-read that fails is asked for again */
  await reset([nbBlockOf({ 'Message 1': ['saved answer'] }, 'r1')]); await settle();
  row('M1').submitted_at = new Date().toISOString(); await sync();
  let blocked = 0;
  const drop = route => { if (/select=id(%2C|,)work_blocks/.test(route.request().url())) { blocked++; return route.abort(); } return route.fallback(); };
  await page.route('**/rest/v1/al_assignments*', drop);
  row('M1').review_status = 'approved'; await evalp(() => window.__fa.syncAll()); await sleep(2000);
  await page.unroute('**/rest/v1/al_assignments*', drop);
  await evalp(() => window.__fa.syncAll()); await sleep(2500);
  ok('work that could not be re-read is fetched by the next sync', blocked > 0 && await evalp(() => /saved answer/.test(JSON.stringify(state.assignments.M1.workBlocks || []))), blocked + ' ' + await evalp(() => JSON.stringify(state.assignments.M1.workBlocks)));
  row('M1').review_status = null; row('M1').submitted_at = null; await sync();

  /* ninth review: an ordinary lesson cannot be edited before its saved work arrives */
  store.al_assignments.push(mk('M9', 'kid2', 'manual', 'Reading', 'Plain lesson', { passage: 'Write one thing you learned.' }));
  Object.assign(row('M9'), { submitted_at: new Date().toISOString(), work_blocks: [{ type: 'text', text: 'the first answer' }] });
  await sync();
  await evalp(() => { state.lessonDetailId = null; window.__fa.renderView(); });
  const drop9 = route => { if (/select=id(%2C|,)work_blocks/.test(route.request().url())) return route.abort(); return route.fallback(); };
  await page.route('**/rest/v1/al_assignments*', drop9);
  row('M9').review_status = 'flagged'; row('M9').review_note = 'add one more'; await evalp(() => window.__fa.syncAll()); await sleep(2000);
  await openLesson('kid2', 'M9'); await sleep(800);
  ok('while the saved work is still coming there is no editor and no turn-in', await evalp(() => !!document.querySelector('.work-wait') && !document.querySelector('#view textarea') && !/turn it in|Save my fixes/i.test(document.querySelector('#view').textContent)), await evalp(() => document.querySelector('#view').textContent.slice(-200)));
  await page.unroute('**/rest/v1/al_assignments*', drop9);
  await evalp(() => window.__fa.syncAll()); await sleep(2500);
  ok('when it arrives the lesson opens with the saved answer', await evalp(() => !document.querySelector('.work-wait') && Array.from(document.querySelectorAll('textarea')).some(x => x.value === 'the first answer')), await evalp(() => JSON.stringify([state.assignments.M9 && state.assignments.M9.workBlocks, state.lessonDetailId, Array.from(document.querySelectorAll('textarea')).map(x => x.value)])));
  await evalp(() => { state.lessonDetailId = null; window.__fa.renderView(); });
  store.al_assignments.splice(store.al_assignments.indexOf(row('M9')), 1); await sync();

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
  kid2.day_plan = { end: '13:45', items: [['morning', '09:00'], ['choice', '13:20']], ideas: ['keep me'] };
  await sync();
  const p2 = await evalp(() => { const s = window.__fa.sd.planNow('kid2', new Date()); return { phase: s.phase, key: s.item && s.item.key, ideas: s.plan && s.plan.ideas }; });
  ok('an old 9:00 plan that had its own Choice block is not brought back, and its ideas are kept', p2.phase === 'running' && p2.key === 'choice' && p2.ideas && p2.ideas[0] === 'keep me', JSON.stringify(p2));
  await at('11:40', DAY); await sync(); await evalp(() => { state.activeKid = 'kid2'; state.tab = 'today'; state.lessonDetailId = null; window.__fa.renderView(); }); await sleep(300);
  const old = await evalp(() => window.__fa.els.view.innerText);
  ok('shared day off: the quiet-hour words are there too', /Mom is working|quiet goal/i.test(old) && /Hurt or scared/.test(old), old.slice(0, 400));
  ok('shared day off: a mission lesson shows its planned time', await evalp(() => !!window.__fa.els.view.querySelector('.sd-when')), old.slice(0, 600));
  const paper = await evalp(() => window.__fa.agendaHtml());
  const timed = /\b\d{1,2}:\d{2}(am|pm) Test lab/i.test(paper.replace(/&#?\w+;/g, ' '));
  ok('shared day off: the printed paper shows a time beside the mission title', timed, (paper.match(/class="it">[^<]{0,60}/g) || []).slice(0, 8).join(' | '));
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
