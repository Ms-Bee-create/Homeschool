/* Loads the real Forge Academy page in headless Chromium with a fake in-memory Supabase, lets the app create
   its lessons, and returns the page. Needs: npm i playwright-core @supabase/supabase-js (in any folder; set NODE_PATH).
   Never talks to the real Supabase. */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path');
const HID = '11111111-1111-1111-1111-111111111111';
const CHROME = process.env.CHROME || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const SBJS = process.env.SBJS || '/var/tmp/sbtest/node_modules/@supabase/supabase-js/dist/umd/supabase.js';
exports.HID = HID;
/* Optional copy of the family's real schedule: SEED=/path/to/export.json (made with EXPORT_AND_ROLEPLAY.md step 1).
   The rows go into the fake database only, so tapping Done, answering quizzes and submitting work is safe: nothing reaches the real Supabase. */
function seedStore(store){
  const file = process.env.SEED; if(!file) return;
  const exp = JSON.parse(fs.readFileSync(file,'utf8'));
  const html = fs.readFileSync(path.resolve(__dirname,'../../index.html'),'utf8');
  const i = html.indexOf('var FIELD_MAP = {'), j = html.indexOf('\n};', i);
  const FIELD_MAP = new Function(html.slice(i, j+3).replace('var FIELD_MAP =','return')+';')();
  const toRow = (coll,o)=>{ const m = FIELD_MAP[coll]||{}, r = {}; Object.keys(o).forEach(k=>{ r[m[k]||k] = o[k]; }); return r; };
  store.al_kids = Object.keys(exp.kids||{}).map(id=>Object.assign({household_id:HID}, toRow('kids',exp.kids[id]), {id}));
  store.al_assignments = Object.keys(exp.assignments||{}).map(id=>Object.assign({household_id:HID}, toRow('assignments',exp.assignments[id]), {id}));
  console.log('SEED: '+store.al_kids.length+' kids, '+store.al_assignments.length+' lessons loaded into the fake database');
}
exports.open = async function(opts){
  const store = { al_kids: [
    {id:'kid1',household_id:HID,name:'Anna',grade:2}, {id:'kid2',household_id:HID,name:'Ryan',grade:4}
  ] };
  seedStore(store);
  /* The schedule becomes fixed by default on 30 Nov 2026 (before that the planners run as before). Pass {fixedSchedule:true} or {fixedSchedule:false} to force it. */
  if(opts && (opts.fixedSchedule===false || opts.fixedSchedule===true)) store.al_settings = [{household_id:HID, family_goal:{fixedSchedule:opts.fixedSchedule}}];
  const b = await chromium.launch({executablePath:CHROME, args:['--no-sandbox']});
  const ctx = await b.newContext({viewport:{width:420,height:900}, timezoneId:'America/New_York'});
  await ctx.addInitScript(([hid])=>{
    const exp = Math.floor(Date.now()/1000)+86400*30;
    const fake = btoa(JSON.stringify({alg:'HS256',typ:'JWT'}))+'.'+btoa(JSON.stringify({sub:hid,exp,role:'authenticated'}))+'.sig';
    localStorage.setItem('sb-fbrnxuargsilbyyjrjop-auth-token', JSON.stringify({access_token:fake,token_type:'bearer',expires_in:3600*24*30,expires_at:exp,refresh_token:'r',user:{id:hid,aud:'authenticated',role:'authenticated',email:'m@x.com',app_metadata:{},user_metadata:{},created_at:'2026-01-01'}}));
  },[HID]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e=>errors.push(e.message));
  await page.route('**/cdn.jsdelivr.net/**', r=>r.fulfill({contentType:'application/javascript', body:fs.readFileSync(SBJS,'utf8')}));
  /* jsonb "contains", as the database does it: every part of want is found somewhere in have. */
  function holds(have, want){
    if(Array.isArray(want)) return Array.isArray(have) && want.every(w=>have.some(h=>holds(h,w)));
    if(want && typeof want==='object') return !!have && typeof have==='object' && !Array.isArray(have) && Object.keys(want).every(k=>holds(have[k],want[k]));
    return have===want;
  }
  function stable(v){ return JSON.stringify(v, (k,x)=>x && typeof x==='object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o,n)=>{ o[n]=x[n]; return o; }, {}) : x); }
  function match(row, q){
    for(const [k,v] of q){
      if(k==='or'){ const ok = v.replace(/^\(|\)$/g,'').split(',').some(c=>{ const parts=c.split('.'), col=parts[0], op=parts[1], val=parts.slice(2).join('.'), cur=row[col]; if(op==='is'&&val==='null') return cur==null; if(op==='neq') return String(cur)!==val; if(op==='eq') return String(cur)===val; return false; }); if(!ok) return false; continue; }
      if(['select','order','limit','offset','on_conflict','columns'].includes(k)) continue;
      let m;
      if(v==='is.null'){ if(row[k]!=null) return false; }
      else if((m=v.match(/^(not\.)?cs\.([\[{].*)$/))){ if(row[k]==null) return false; if(holds(row[k], JSON.parse(m[2]))===!!m[1]) return false; }
      else if((m=v.match(/^eq\.(.*)$/))){ if(row[k] && typeof row[k]==='object'){ if(stable(row[k])!==stable(JSON.parse(m[1]))) return false; } else if(String(row[k])!==m[1]) return false; }   // jsonb equality ignores key order
      else if((m=v.match(/^in\.\((.*)\)$/))){ if(!m[1].split(',').map(s=>s.replace(/^"|"$/g,'')).includes(String(row[k]))) return false; }
    }
    return true;
  }
  /* Test switch (default off): net.dropNext = how many write requests the fake server APPLIES but whose answer is lost (the browser sees a failed request). net.writes counts writes. */
  const net = { dropNext: 0, writes: 0, failWrites: false, failed: 0, hang: 0, missing: {}, log: [], reads: {}, hangReads: {}, reject: {} };   // reject: row ids the fake server answers with a 400 (a refused row)   // missing: tables that answer like a table that does not exist yet; log: every write {method, table}
  await page.route('**/fbrnxuargsilbyyjrjop.supabase.co/**', async route=>{
    const u = new URL(route.request().url()), m = route.request().method(), p = u.pathname;
    const isWrite = m!=='GET' && m!=='OPTIONS' && /^\/rest\/v1\//.test(p);
    if(isWrite && net.hang>0){ net.hang--; return new Promise(()=>{}); }   // a request that never answers
    if(isWrite && net.failWrites){ net.failed++; return route.abort('failed'); }   // writes that never reach the server
    const r = { request: ()=>route.request(), fulfill: o=>{ if(isWrite){ net.writes++; if(net.dropNext>0){ net.dropNext--; return route.abort('failed'); } } return route.fulfill(o); } };
    const h = {'content-type':'application/json','access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*','access-control-expose-headers':'*'};
    if(m==='OPTIONS') return r.fulfill({status:204,headers:h});
    let mt;
    if((mt=p.match(/^\/rest\/v1\/rpc\/(\w+)/))) return r.fulfill({status:200,headers:h,body:JSON.stringify(mt[1]==='server_time'?new Date().toISOString():null)});
    if((mt=p.match(/^\/rest\/v1\/(\w+)/))){
      const t = mt[1];
      if(net.missing[t]) return r.fulfill({status:404,headers:h,body:JSON.stringify({code:'PGRST205',message:"Could not find the table 'public."+t+"' in the schema cache"})});
      if(isWrite) net.log.push({method:m, table:t});
      if(m==='GET'){ net.reads[t] = (net.reads[t]||0)+1; if(net.hangReads[t]) return new Promise(()=>{}); }   // hangReads: a read that never answers
      const rows = store[t] = store[t] || [];
      const q = [...u.searchParams.entries()];
      if(m==='GET'){
        const obj = (r.request().headers()['accept']||'').includes('pgrst.object');
        const out = rows.filter(x=>match(x,q));
        return r.fulfill({status:200,headers:h,body:JSON.stringify(obj?(out[0]||null):out)});
      }
      if(m==='POST'){
        let body = JSON.parse(r.request().postData()||'{}'); const arr = Array.isArray(body)?body:[body]; const made = [];
        if(arr.some(x=>x && net.reject[x.id])) return r.fulfill({status:400,headers:h,body:JSON.stringify({code:'23514',message:'new row violates check constraint'})});
        const ignoreDup = /ignore-duplicates/.test(r.request().headers()['prefer']||'') && u.searchParams.get('on_conflict');
        arr.forEach(x=>{ if(ignoreDup && x.id && rows.some(y=>y.id===x.id)) return; const row = Object.assign({id:'a'+Math.random().toString(36).slice(2,10),household_id:HID},x); rows.push(row); made.push(row); });
        return r.fulfill({status:201,headers:h,body:JSON.stringify(made)});
      }
      if(m==='PATCH'){ const body = JSON.parse(r.request().postData()||'{}'); const hit = rows.filter(x=>match(x,q)); hit.forEach(x=>Object.assign(x,body)); return r.fulfill({status:200,headers:h,body:JSON.stringify(hit)}); }
      if(m==='DELETE'){ const keep = rows.filter(x=>!match(x,q)); store[t] = keep; return r.fulfill({status:200,headers:h,body:'[]'}); }
    }
    if(p.includes('/auth/v1/user')) return r.fulfill({status:200,headers:h,body:JSON.stringify({id:HID,aud:'authenticated',email:'m@x.com',app_metadata:{},user_metadata:{}})});
    return r.fulfill({status:200,headers:h,body:'{}'});
  });
  /* The app keeps its functions inside a closure, so the audit copy exposes the few it needs. The real index.html is not changed. */
  const src = fs.readFileSync(path.resolve(__dirname,'../../index.html'),'utf8');
  const hook = 'window.state = state;';
  if(src.split(hook).length!==2) throw new Error('hook line "window.state = state;" not found exactly once');
  const tmp = path.resolve(__dirname,'.audit-copy.html');
  fs.writeFileSync(tmp, src.replace(hook, hook+' window.__fa = {sb:(typeof sb!=="undefined"?sb:null), autoReviewStats:(typeof autoReviewStats!=="undefined"?autoReviewStats:null), autoReviewCard:(typeof autoReviewCard!=="undefined"?autoReviewCard:null), johnnyRestartCard:(typeof johnnyRestartCard!=="undefined"?johnnyRestartCard:null), ryanProjectCard:(typeof ryanProjectCard!=="undefined"?ryanProjectCard:null), state:(typeof state!=="undefined"?state:null), restartJohnnyOS:(typeof restartJohnnyOS!=="undefined"?restartJohnnyOS:null), RYAN_JOHNNY_BUILD:(typeof RYAN_JOHNNY_BUILD!=="undefined"?RYAN_JOHNNY_BUILD:null), quizNeeded:quizNeeded, worldUnlocked:worldUnlocked, worldDeliveryDone:worldDeliveryDone, worldData:worldData, patchFlaggedStranded:patchFlaggedStranded, quizHelpHold:quizHelpHold, quizClaim:(typeof quizClaim!=="undefined"?quizClaim:null), autoCheckSweep:(typeof autoCheckSweep!=="undefined"?autoCheckSweep:null), agendaNeedsHand:(typeof agendaNeedsHand!=="undefined"?agendaNeedsHand:null), todayISO:(typeof todayISO!=="undefined"?todayISO:null), worldZones:(typeof worldZones!=="undefined"?worldZones:null), worldTodayPlan:(typeof worldTodayPlan!=="undefined"?worldTodayPlan:null), sb:sb, renderView:renderView, renderLessonDetail:renderLessonDetail, els:els, STANDARD_STATUS:STANDARD_STATUS, runAutoMigrations:runAutoMigrations, daysOffApply:daysOffApply, contentPacks:contentPacks, isDayOffIso:isDayOffIso, addSchoolDays:addSchoolDays, EXPLAINER_CARDS:EXPLAINER_CARDS, planSchedule:planSchedule, schedMissing:schedMissing, schedClass:schedClass, rhythmAllows:rhythmAllows, subjKey:subjKey, SUBJECT_DAY_CAP:SUBJECT_DAY_CAP, blockKeyFor:blockKeyFor, blockComplete:blockComplete, renderDailyBlockCard:renderDailyBlockCard, isWarmup:isWarmup, todayISO:todayISO, isoDate:isoDate, estMinutesFor:estMinutesFor, planKid:planKid, toggleAssignment:toggleAssignment, SG:(typeof SG!=="undefined"?SG:null), db:db, grantXP:grantXP, syncAll:syncAll, syncState:syncState, autoApproveQuizOnly:autoApproveQuizOnly, patchAnnaStuffieScripts:(typeof patchAnnaStuffieScripts!=="undefined"?patchAnnaStuffieScripts:null), ANNA_STUFFIE_SCHOOL:(typeof ANNA_STUFFIE_SCHOOL!=="undefined"?ANNA_STUFFIE_SCHOOL:null), ANNA_REGROUPING:(typeof ANNA_REGROUPING!=="undefined"?ANNA_REGROUPING:null), patchRyanGameDays:(typeof patchRyanGameDays!=="undefined"?patchRyanGameDays:null), RYAN_GAMEDAY_FIX:(typeof RYAN_GAMEDAY_FIX!=="undefined"?RYAN_GAMEDAY_FIX:null), reviewPassageFor:(typeof reviewPassageFor!=="undefined"?reviewPassageFor:null), REVIEW_GAMES_RYAN_MATH:(typeof REVIEW_GAMES_RYAN_MATH!=="undefined"?REVIEW_GAMES_RYAN_MATH:null), renderMorningLaunch:(typeof renderMorningLaunch!=="undefined"?renderMorningLaunch:null), fillAnnaCreativeStudio:(typeof fillAnnaCreativeStudio!=="undefined"?fillAnnaCreativeStudio:null), annaStudioSeen:(typeof annaStudioSeen!=="undefined"?annaStudioSeen:null), loadCounts:(typeof loadCounts!=="undefined"?loadCounts:null), queueSkillReview:(typeof queueSkillReview!=="undefined"?queueSkillReview:null), agendaHtml:(typeof agendaHtml!=="undefined"?agendaHtml:null), familyGoal:(typeof familyGoal!=="undefined"?familyGoal:null), scheduleFixed:(typeof scheduleFixed!=="undefined"?scheduleFixed:null), weekCheckCard:(typeof weekCheckCard!=="undefined"?weekCheckCard:null), saveFamilyGoal:(typeof saveFamilyGoal!=="undefined"?saveFamilyGoal:null), RYAN_PROJECTS:(typeof RYAN_PROJECTS!=="undefined"?RYAN_PROJECTS:null), rpWeek:(typeof rpWeek!=="undefined"?rpWeek:null), familyGoalProgress:familyGoalProgress, goalChoreCount:goalChoreCount, goalChores:goalChores, forcedSignOutCheck:forcedSignOutCheck, requestSignOut:requestSignOut, deviceId:deviceId, devicesCard:devicesCard, syncAll:(typeof syncAll!=="undefined"?syncAll:null), sd:(typeof sdExpose!=="undefined"?sdExpose():null)};'));
  await page.goto('file://'+tmp);
  return {browser:b, page, store, errors, net, ctx};
};
