import { createHash, randomBytes } from 'node:crypto';
import { legacyInventory, legacyPage, legacyDiskOK } from './chat-log.js';
import { trustedHandle, trustedAvatar } from './tiktok.js';
import { auditArchive } from './chat-audit.js';

// Historic archive uses local Polish calendar days, stable TikTok account IDs,
// and actual broadcast IDs. The existing chat log remains append-only.
const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit' });
const day = at => calendar.format(new Date(at));
const digest = value => createHash('sha256').update(value).digest('hex').slice(0,32);
const types = new Set(['chat','like','gift','share','follow','subscribe','member']);
const stableId = value => /^\d{1,32}$/.test(value||'');
// An observed nickname is a separate, explicitly unverified identity. No mapping to account IDs.
const identityKey=e=>stableId(e.accountId)?String(e.accountId):(typeof e.name==='string'&&e.name.trim()?'nick:'+digest(e.name.normalize('NFC').trim()):'');
const identityType=account=>account.startsWith('hist:')?'historical':account.startsWith('nick:')?'nickname':'account';
const periods = { day: 1, week: 7, month: 30, all: 0 };
const metrics = new Set(['ranked','lives','likes','gifts','shares']);
const dayShift=(d,n)=>day(Date.parse(d+'T12:00:00Z')+n*86400000);
// Calendar midnight in the configured time zone (also across DST).
function dayStart(d){
  const utc=Date.parse(d+'T00:00:00Z');
  let lo=utc-86400000,hi=utc+86400000;
  while(lo<hi){const mid=Math.floor((lo+hi)/2);if(day(mid)<d)lo=mid+1;else hi=mid;}
  return lo;
}
const emptyCard=()=>({revision:0,channel:'',message:'',profile:'',period:'week',metric:'ranked',status:'off',claim:'',last:0,error:''});
export function analytics(db, now = Date.now, warn = () => console.warn('TikTok analytics temporarily unavailable')) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS tt_sessions(guild TEXT,profile TEXT,broadcast TEXT,started INTEGER,last INTEGER,ended INTEGER,peak INTEGER DEFAULT 0,PRIMARY KEY(guild,profile,broadcast));
    CREATE TABLE IF NOT EXISTS tt_users(guild TEXT,profile TEXT,account TEXT,name TEXT,last INTEGER,PRIMARY KEY(guild,profile,account));
    CREATE TABLE IF NOT EXISTS tt_daily(guild TEXT,profile TEXT,broadcast TEXT,day TEXT,account TEXT,chat INTEGER DEFAULT 0,ranked INTEGER DEFAULT 0,likes INTEGER DEFAULT 0,gifts INTEGER DEFAULT 0,shares INTEGER DEFAULT 0,follows INTEGER DEFAULT 0,subs INTEGER DEFAULT 0,PRIMARY KEY(guild,profile,broadcast,day,account));
    CREATE INDEX IF NOT EXISTS tt_daily_day ON tt_daily(guild,profile,day);
    CREATE INDEX IF NOT EXISTS tt_daily_account ON tt_daily(guild,profile,account,day);
    CREATE TABLE IF NOT EXISTS tt_session_totals(guild TEXT,profile TEXT,broadcast TEXT,chat INTEGER DEFAULT 0,likes INTEGER DEFAULT 0,gifts INTEGER DEFAULT 0,shares INTEGER DEFAULT 0,follows INTEGER DEFAULT 0,subs INTEGER DEFAULT 0,PRIMARY KEY(guild,profile,broadcast));
    CREATE TABLE IF NOT EXISTS tt_seen(id TEXT PRIMARY KEY,at INTEGER);
    CREATE INDEX IF NOT EXISTS tt_seen_at ON tt_seen(at);
    CREATE TABLE IF NOT EXISTS tt_quality_daily(guild TEXT,profile TEXT,day TEXT,stable INTEGER DEFAULT 0,nickname INTEGER DEFAULT 0,unnamed INTEGER DEFAULT 0,observedIds INTEGER DEFAULT 0,duplicates INTEGER DEFAULT 0,members INTEGER DEFAULT 0,PRIMARY KEY(guild,profile,day));
    CREATE TABLE IF NOT EXISTS tt_viewers(guild TEXT,profile TEXT,account TEXT,key TEXT NOT NULL UNIQUE,handle TEXT NOT NULL DEFAULT '',handleAt INTEGER DEFAULT 0,avatarUrl TEXT NOT NULL DEFAULT '',avatarAt INTEGER DEFAULT 0,PRIMARY KEY(guild,profile,account));
    INSERT OR IGNORE INTO tt_viewers(guild,profile,account,key) SELECT guild,profile,account,lower(hex(randomblob(16))) FROM tt_users u WHERE NOT EXISTS (SELECT 1 FROM tt_viewers v WHERE v.guild=u.guild AND v.profile=u.profile AND v.account=u.account);
    CREATE TABLE IF NOT EXISTS tt_import_scope(guild TEXT,profile TEXT,started INTEGER,earliest INTEGER,state TEXT,PRIMARY KEY(guild,profile));
    CREATE TABLE IF NOT EXISTS tt_import_bounds(guild TEXT,profile TEXT,broadcast TEXT,started INTEGER,PRIMARY KEY(guild,profile,broadcast));
    CREATE TABLE IF NOT EXISTS tt_import_files(guild TEXT,profile TEXT,name TEXT,size INTEGER,stamp TEXT,offset INTEGER DEFAULT 0,done INTEGER DEFAULT 0,imported INTEGER DEFAULT 0,overlap INTEGER DEFAULT 0,unresolved INTEGER DEFAULT 0,invalid INTEGER DEFAULT 0,changed INTEGER DEFAULT 0,PRIMARY KEY(guild,profile,name));
    CREATE TABLE IF NOT EXISTS tt_recording_health(guild TEXT,profile TEXT,active INTEGER NOT NULL DEFAULT 0,interrupted INTEGER NOT NULL DEFAULT 0,gap INTEGER NOT NULL DEFAULT 0,lastCommit INTEGER,PRIMARY KEY(guild,profile));
    CREATE TABLE IF NOT EXISTS tt_spam(guild TEXT,profile TEXT,account TEXT,at INTEGER,hash TEXT,PRIMARY KEY(guild,profile,account));
    CREATE TABLE IF NOT EXISTS tt_link_requests(guild TEXT,profile TEXT,discord TEXT,codehash TEXT UNIQUE,expires INTEGER,account TEXT,handle TEXT,PRIMARY KEY(guild,profile,discord));
    CREATE TABLE IF NOT EXISTS tt_rank_cards(guild TEXT PRIMARY KEY,body TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS tt_links(guild TEXT,profile TEXT,discord TEXT,account TEXT,handle TEXT,verified INTEGER,PRIMARY KEY(guild,profile,discord),UNIQUE(guild,profile,account));
  `);
  const start = db.prepare('INSERT INTO tt_sessions(guild,profile,broadcast,started,last) VALUES(?,?,?,?,?) ON CONFLICT(guild,profile,broadcast) DO UPDATE SET last=MAX(last,excluded.last),ended=NULL');
  const end = db.prepare('UPDATE tt_sessions SET ended=? WHERE guild=? AND profile=? AND broadcast=? AND ended IS NULL');
  const touch = db.prepare('UPDATE tt_sessions SET last=MAX(last,?),peak=MAX(peak,?) WHERE guild=? AND profile=? AND broadcast=?');
  const old = db.prepare('UPDATE tt_sessions SET ended=last WHERE guild=? AND profile=? AND broadcast<>? AND ended IS NULL');
  const seen = db.prepare('INSERT OR IGNORE INTO tt_seen VALUES(?,?)');
  const totals=db.prepare(`INSERT INTO tt_session_totals VALUES(?,?,?,?,?,?,?,?,?)
    ON CONFLICT(guild,profile,broadcast) DO UPDATE SET chat=chat+excluded.chat,likes=likes+excluded.likes,gifts=gifts+excluded.gifts,shares=shares+excluded.shares,follows=follows+excluded.follows,subs=subs+excluded.subs`);
  const user = db.prepare('INSERT INTO tt_users VALUES(?,?,?,?,?) ON CONFLICT(guild,profile,account) DO UPDATE SET name=excluded.name,last=excluded.last WHERE excluded.last>=last');
  const viewerWrite=db.prepare(`INSERT INTO tt_viewers(guild,profile,account,key,handle,handleAt,avatarUrl,avatarAt) VALUES(?,?,?,lower(hex(randomblob(16))),?,?,?,?)
    ON CONFLICT(guild,profile,account) DO UPDATE SET
      handle=CASE WHEN excluded.handle<>'' AND excluded.handleAt>=handleAt THEN excluded.handle ELSE handle END,
      handleAt=CASE WHEN excluded.handle<>'' THEN MAX(handleAt,excluded.handleAt) ELSE handleAt END,
      avatarUrl=CASE WHEN excluded.avatarUrl<>'' AND excluded.avatarAt>=avatarAt THEN excluded.avatarUrl ELSE avatarUrl END,
      avatarAt=CASE WHEN excluded.avatarUrl<>'' THEN MAX(avatarAt,excluded.avatarAt) ELSE avatarAt END
    WHERE (excluded.handle<>'' AND excluded.handleAt>=handleAt) OR (excluded.avatarUrl<>'' AND excluded.avatarAt>=avatarAt)`);
  const viewerGet=db.prepare('SELECT key,handle,avatarUrl FROM tt_viewers WHERE guild=? AND profile=? AND account=?');
  function viewerPublic(g,p,account){
    const row=viewerGet.get(g,p,account);
    if(!row)return {};
    const handle=stableId(account)?trustedHandle(row.handle):'';
    const avatarUrl=stableId(account)?trustedAvatar(row.avatarUrl):'';
    return {profileKey:row.key,...(handle?{handle,url:'https://www.tiktok.com/@'+handle}:{}),...(avatarUrl?{avatarUrl}:{})};
  }
  const qualityWrite=db.prepare(`INSERT INTO tt_quality_daily VALUES(?,?,?,?,?,?,?,?,?)
    ON CONFLICT(guild,profile,day) DO UPDATE SET stable=stable+excluded.stable,nickname=nickname+excluded.nickname,unnamed=unnamed+excluded.unnamed,observedIds=observedIds+excluded.observedIds,duplicates=duplicates+excluded.duplicates,members=members+excluded.members`);
  function quality(g,p,since,until){
    const counted=db.prepare(`SELECT COALESCE(SUM(CASE WHEN account LIKE 'nick:%' THEN chat ELSE 0 END),0) nicknameMessages,
      COALESCE(SUM(CASE WHEN account LIKE 'hist:%' THEN chat ELSE 0 END),0) historicalMessages,
      COALESCE(SUM(CASE WHEN account NOT LIKE 'nick:%' AND account NOT LIKE 'hist:%' THEN chat ELSE 0 END),0) stableMessages FROM tt_daily WHERE guild=? AND profile=? AND day>=? AND day<=?`).get(g,p,since,until);
    const q=db.prepare(`SELECT MIN(day) since,COALESCE(SUM(stable),0) stable,COALESCE(SUM(nickname),0) nickname,COALESCE(SUM(unnamed),0) unnamed,
      COALESCE(SUM(observedIds),0) observedIds,COALESCE(SUM(duplicates),0) duplicates,COALESCE(SUM(members),0) members FROM tt_quality_daily WHERE guild=? AND profile=? AND day>=? AND day<=?`).get(g,p,since,until);
    return {version:2,mode:'all-recorded-comments',since:q.since,stableMessages:counted.stableMessages,nicknameMessages:counted.nicknameMessages,
      historicalMessages:counted.historicalMessages,trackedMessages:counted.stableMessages+counted.nicknameMessages+counted.historicalMessages,knownRecordedMessages:counted.stableMessages+counted.nicknameMessages+counted.historicalMessages+q.unnamed,unnamedMessages:q.unnamed,observedIds:q.observedIds,technicalDuplicates:q.duplicates,memberEvents:q.members,
      legacyStableMessages:Math.max(0,counted.stableMessages-q.stable)};
  }
  const write = db.prepare(`INSERT INTO tt_daily VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(guild,profile,broadcast,day,account) DO UPDATE SET
    chat=chat+excluded.chat, ranked=ranked+excluded.ranked, likes=likes+excluded.likes,
    gifts=gifts+excluded.gifts, shares=shares+excluded.shares, follows=follows+excluded.follows, subs=subs+excluded.subs`);
  const requestLink=db.prepare('INSERT OR REPLACE INTO tt_link_requests VALUES(?,?,?,?,?,NULL,NULL)');
  const pendingLink=db.prepare('SELECT account,handle,expires FROM tt_link_requests WHERE guild=? AND profile=? AND discord=? AND expires>?');
  const getLink=db.prepare('SELECT account,handle FROM tt_links WHERE guild=? AND profile=? AND discord=?');
  const observeLink=db.prepare('UPDATE tt_link_requests SET account=?,handle=? WHERE guild=? AND profile=? AND codehash=? AND expires>? AND account IS NULL');
  const insertLink=db.prepare('INSERT INTO tt_links VALUES(?,?,?,?,?,?)');
  const clearRequest=db.prepare('DELETE FROM tt_link_requests WHERE guild=? AND profile=? AND discord=?');
  const clearLinks=db.prepare('DELETE FROM tt_links WHERE guild=? AND discord=?');
  const clearRequests=db.prepare('DELETE FROM tt_link_requests WHERE guild=? AND discord=?');
  const cardGet=db.prepare('SELECT body FROM tt_rank_cards WHERE guild=?');
  const cardPut=db.prepare('INSERT OR REPLACE INTO tt_rank_cards VALUES(?,?)');
  function getCard(g){const row=cardGet.get(g);return row?JSON.parse(row.body):emptyCard();}
  function putCard(g,c){cardPut.run(g,JSON.stringify(c));return c;}
  function cardView(g){const {claim,...c}=getCard(g);return c;}
  // Conservative, scoped write-health checkpoints. They never certify provider
  // completeness or rewrite existing counts. Active is deliberately kept set
  // until graceful close, so a process crash can never clear uncertainty.
  const healthRead=db.prepare('SELECT * FROM tt_recording_health WHERE guild=? AND profile=?');
  const healthOpen=db.prepare('INSERT INTO tt_recording_health(guild,profile,active) VALUES(?,?,1) ON CONFLICT(guild,profile) DO UPDATE SET active=1');
  const healthGap=db.prepare('INSERT INTO tt_recording_health(guild,profile,gap) VALUES(?,?,1) ON CONFLICT(guild,profile) DO UPDATE SET gap=1');
  const healthCommit=db.prepare('UPDATE tt_recording_health SET lastCommit=? WHERE guild=? AND profile=?');
  // Open the process-wide crash checkpoint before any receiver can accept
  // events. A scoped open may itself fail; this sentinel conservatively
  // preserves uncertainty even when a failed scope never got its own marker.
  db.exec('BEGIN');
  try{
    db.exec('UPDATE tt_recording_health SET interrupted=1,active=0 WHERE active=1');
    healthOpen.run('','');
    db.exec('COMMIT');
  }catch(e){try{db.exec('ROLLBACK');}catch{}throw e;}
  const activeScopes=new Set(),committedScopes=new Set(),dirtyGaps=new Map();
  let globalGap=false, revision=0;
  const scopeKey=(g,p)=>JSON.stringify([g,p]);
  function scopeOpen(g,p){
    const k=scopeKey(g,p);
    if(activeScopes.has(k))return;
    if(!healthRead.get(g,p)?.active)healthOpen.run(g,p);
    if(activeScopes.size<256)activeScopes.add(k);
  }
  function markGap(g,p){
    const k=scopeKey(g,p);revision++;
    if(dirtyGaps.has(k))return;
    if(dirtyGaps.size<256)dirtyGaps.set(k,[g,p]);
    else globalGap=true;
  }
  function saveGaps(){
    if(!dirtyGaps.size&&!globalGap)return true;
    if(now()<retryAt)return false;
    // At most one durable bit per scope. The sentinel covers conservative
    // uncertainty if an unusually large number of scopes fail before recovery.
    return guard(()=>{
      if(globalGap){healthGap.run('','');globalGap=false;}
      for(const [k,[g,p]] of dirtyGaps){healthGap.run(g,p);dirtyGaps.delete(k);}
    });
  }
  function recordingHealth(g,p){
    const count=pending.reduce((n,[guild,profile])=>n+ +(guild===g&&profile===p),0);
    try{
      const row=healthRead.get(g,p), all=healthRead.get('','');
      const observedGap=!!(row?.gap||all?.gap||globalGap||dirtyGaps.has(scopeKey(g,p)));
      const interrupted=!!(row?.interrupted||all?.interrupted);
      const state=now()<retryAt||capacityBlocked?'unavailable':observedGap?'incomplete':interrupted||!row?.active||!committedScopes.has(scopeKey(g,p))?'unknown':'recording';
      return {state,lastCommit:row?.lastCommit??null,pending:count,interrupted,observedGap};
    }catch{ return {state:'unavailable',lastCommit:null,pending:count,interrupted:true,observedGap:dirtyGaps.has(scopeKey(g,p))||globalGap}; }
  }
  function snapshot(){return {revision,pending:pending.length,retryAt,capacityBlocked};}
  function board(g,p,period='all',metric='ranked',details=true){
    if(!Object.hasOwn(periods,period)||!metrics.has(metric))throw Error('invalid ranking');
    flush();
    const until=day(now()), length=periods[period], since=length?dayShift(until,1-length):'';
    const historical=importScope.get();
    const firstSession=historical?.guild===g&&historical?.profile===p?(historical.earliest??historical.started):db.prepare('SELECT MIN(started) first FROM tt_sessions WHERE guild=? AND profile=?').get(g,p)?.first;
    const aggregates=(from,to,limit)=>db.prepare(`WITH totals AS (
      SELECT d.account,u.name,SUM(d.chat) messages,SUM(d.chat) ranked,COUNT(DISTINCT CASE WHEN d.chat>0 AND d.broadcast NOT LIKE 'legacy-unknown:%' THEN d.broadcast END) lives,
        SUM(d.likes) likes,SUM(d.gifts) gifts,SUM(d.shares) shares
      FROM tt_daily d JOIN tt_users u USING(guild,profile,account)
      WHERE d.guild=? AND d.profile=? AND d.day>=? AND d.day<=? GROUP BY d.account
      ), positions AS (SELECT *,ROW_NUMBER() OVER(ORDER BY ${metric} DESC,ranked DESC,lives DESC,name COLLATE NOCASE,account) position FROM totals WHERE ${metric}>0)
      SELECT * FROM positions ORDER BY position LIMIT ?`).all(g,p,from,to,limit);
    const rows=aggregates(since,until,10);
    // Compare named calendar periods only once recording reaches their start. Current day is explicitly partial.
    const priorFrom=length?dayShift(since,-length):'', priorTo=length?dayShift(since,-1):'';
    const comparable=!!(length&&firstSession&&day(firstSession)<priorFrom);
    const priorRank=comparable&&rows.length?db.prepare(`WITH totals AS (
      SELECT d.account,u.name,SUM(d.chat) ranked,COUNT(DISTINCT CASE WHEN d.chat>0 AND d.broadcast NOT LIKE 'legacy-unknown:%' THEN d.broadcast END) lives,
        SUM(d.likes) likes,SUM(d.gifts) gifts,SUM(d.shares) shares
      FROM tt_daily d JOIN tt_users u USING(guild,profile,account)
      WHERE d.guild=? AND d.profile=? AND d.day>=? AND d.day<=? GROUP BY d.account
      ), positions AS (SELECT account,ROW_NUMBER() OVER(ORDER BY ${metric} DESC,ranked DESC,lives DESC,name COLLATE NOCASE,account) position FROM totals WHERE ${metric}>0)
      SELECT account,position FROM positions WHERE account IN (${rows.map(()=>'?').join(',')})`).all(g,p,priorFrom,priorTo,...rows.map(row=>row.account)):[];
    const priorPositions=new Map(priorRank.map(row=>[row.account,row.position]));
    const chartFrom=since&&since>dayShift(until,-29)?since:dayShift(until,-29);
    const entries=rows.map(({account,...row})=>{
      const previous=priorPositions.get(account);
      const out={...row,...viewerPublic(g,p,account),identity:identityType(account),trend:previous===undefined?null:previous-row.position};
      if(details){
        const span=db.prepare('SELECT MIN(day) first,MAX(day) last FROM tt_daily WHERE guild=? AND profile=? AND account=?').get(g,p,account);
        const daily=db.prepare(`SELECT day,SUM(chat) ranked,SUM(chat) messages,COUNT(DISTINCT CASE WHEN chat>0 AND broadcast NOT LIKE 'legacy-unknown:%' THEN broadcast END) lives,SUM(likes) likes,SUM(gifts) gifts,SUM(shares) shares FROM tt_daily WHERE guild=? AND profile=? AND account=? AND day>=? AND day<=? GROUP BY day ORDER BY day`).all(g,p,account,chartFrom,until);
        out.first=span?.first;out.last=span?.last;
        // No fabricated previous measurements: days without data are explicitly absent.
        out.daily=daily;
      }
      return out;
    });
    return {period,metric,since,until,comparable,entries,quality:quality(g,p,since,until),recordingHealth:recordingHealth(g,p),available:now()>=retryAt&&!capacityBlocked};
  }
  const importScope=db.prepare('SELECT * FROM tt_import_scope LIMIT 1');
  const importFile=db.prepare('SELECT * FROM tt_import_files WHERE guild=? AND profile=? AND done=0 ORDER BY name LIMIT 1');
  const importBound=db.prepare('SELECT started FROM tt_import_bounds WHERE guild=? AND profile=? AND broadcast=?');
  const importSession=db.prepare(`INSERT INTO tt_sessions(guild,profile,broadcast,started,last,ended) VALUES(?,?,?,?,?,?)
    ON CONFLICT(guild,profile,broadcast) DO UPDATE SET started=MIN(started,excluded.started),last=MAX(last,excluded.last),ended=MAX(ended,excluded.ended)`);
  const importBaseline=db.prepare(`INSERT INTO tt_session_totals(guild,profile,broadcast,chat) SELECT ?,?,?,COALESCE(SUM(chat),0) FROM tt_daily WHERE guild=? AND profile=? AND broadcast=?
    ON CONFLICT(guild,profile,broadcast) DO UPDATE SET chat=MAX(chat,excluded.chat)`);
  const importCheckpoint=db.prepare(`UPDATE tt_import_files SET offset=?,done=?,imported=imported+?,overlap=overlap+?,unresolved=unresolved+?,invalid=invalid+?,changed=changed+? WHERE guild=? AND profile=? AND name=? AND offset=?`);
  let importBusy=false,importRetry=0,importFinished=false;
  function importStatus(g,p){
    const scope=importScope.get();
    if(!scope||scope.guild!==g||scope.profile!==p)return {state:'waiting'};
    const counts=db.prepare(`SELECT COUNT(*) files,COALESCE(SUM(done),0) completedFiles,COALESCE(SUM(imported),0) imported,COALESCE(SUM(overlap),0) overlap,COALESCE(SUM(unresolved),0) unresolved,COALESCE(SUM(invalid),0) invalid,COALESCE(SUM(changed),0) changedFiles FROM tt_import_files WHERE guild=? AND profile=?`).get(g,p);
    return {state:scope.state,...counts};
  }
  async function importLegacy(dir,g,p,valid=()=>true){
    if(!dir||!g||!/^[a-z0-9_-]{1,32}$/.test(p)||importBusy||importFinished||now()<importRetry||!valid())return;
    if(!legacyDiskOK(dir)||!capacity()){importRetry=now()+60000;return;}
    importBusy=true;importRetry=now()+500;
    try{
      let scope=importScope.get();
      if(scope&&scope.state==='complete'){importFinished=true;return;}
      if(scope&&(scope.guild!==g||scope.profile!==p))return;
      if(!scope){
        // Freeze original analytics boundaries, before any historical rows.
        // No guessed nickname mapping and no content-based deduplication.
        const files=await legacyInventory(dir,p);
        if(!valid())return;
        flush();if(now()<retryAt)return;
        db.exec('BEGIN');
        try{
          db.prepare('INSERT INTO tt_import_bounds SELECT guild,profile,broadcast,started FROM tt_sessions WHERE guild=? AND profile=?').run(g,p);
          // Defensive orphan data handling: if a prior database write recorded
          // activity but failed to save its session boundary, use the earliest
          // possible Polish calendar-day start, or zero when no day is known.
          db.prepare(`INSERT OR IGNORE INTO tt_import_bounds SELECT guild,profile,broadcast,CAST(strftime('%s',MIN(day)||'T00:00:00Z') AS INTEGER)*1000-7200000 FROM tt_daily WHERE guild=? AND profile=? GROUP BY guild,profile,broadcast`).run(g,p);
          db.prepare('INSERT OR IGNORE INTO tt_import_bounds SELECT guild,profile,broadcast,0 FROM tt_session_totals WHERE guild=? AND profile=?').run(g,p);
          const earliest=db.prepare('SELECT MIN(started) first FROM tt_import_bounds WHERE guild=? AND profile=?').get(g,p).first;
          db.prepare('INSERT INTO tt_import_scope VALUES(?,?,?,?,?)').run(g,p,now(),earliest,'running');
          const save=db.prepare('INSERT INTO tt_import_files(guild,profile,name,size,stamp) VALUES(?,?,?,?,?)');
          for(const f of files)save.run(g,p,f.name,f.size,f.stamp);
          db.exec('COMMIT');
        }catch(e){db.exec('ROLLBACK');throw e;}
        scope=importScope.get();
      }
      if(!valid())return;
      const file=importFile.get(g,p);
      if(!file){
        db.prepare("UPDATE tt_import_scope SET state='complete' WHERE guild=? AND profile=?").run(g,p);
        importFinished=true;revision++;
        const status=importStatus(g,p);
        console.log('TikTok historical import complete: imported='+status.imported+' overlap='+status.overlap+' unresolved='+status.unresolved+' invalid='+status.invalid+' changedFiles='+status.changedFiles);
        return;
      }
      const page=await legacyPage(dir,p,file,file.offset,scope.started);
      if(!valid()||!legacyDiskOK(dir)||!capacity())return;
      let imported=0,overlap=0,unresolved=0,invalid=0;
      db.exec('BEGIN');
      try{
        const baseline=new Set();
        for(const row of page.rows||[]){
          if(row.invalid){invalid++;continue;}
          const trusted=/^\d{8,32}$/.test(row.live),bound=trusted?importBound.get(g,p,row.live):null;
          if(bound&&row.at>=bound.started){overlap++;continue;}
          if(!trusted&&scope.earliest!==null&&row.at>=scope.earliest){unresolved++;continue;}
          const broadcast=trusted?row.live:row.live==='unknown'?'legacy-unknown:'+day(row.at):'legacy:'+digest(row.live);
          const date=day(row.at);
          // Keep the original tracked start/peak/state intact when a known
          // session has already been measured; historical-only sessions close.
          if(!bound)importSession.run(g,p,broadcast,row.at,row.at,row.at);
          if(!baseline.has(broadcast)){baseline.add(broadcast);importBaseline.run(g,p,broadcast,g,p,broadcast);}
          totals.run(g,p,broadcast,1,0,0,0,0,0);
          if(row.name){
            const account='hist:'+digest(row.name);
            user.run(g,p,account,row.name.slice(0,64),row.at);
            viewerWrite.run(g,p,account,'',row.at,'',row.at);
            write.run(g,p,broadcast,date,account,1,1,0,0,0,0,0);
          }else qualityWrite.run(g,p,date,0,0,1,0,0,0);
          imported++;
        }
        // The source identity is (immutable file, byte position). Aggregate
        // changes and cursor commit together: a restart cannot repeat a page.
        const result=importCheckpoint.run(page.offset??file.offset,+!!(page.done||page.changed),imported,overlap,unresolved,invalid,+!!page.changed,g,p,file.name,file.offset);
        if(result.changes!==1)throw Error('stale historical import');
        db.exec('COMMIT');revision++;
      }catch(e){db.exec('ROLLBACK');throw e;}
    }catch{importRetry=now()+60000;console.warn('TikTok historical import paused');}
    finally{importBusy=false;}
  }
  let auditBusy=false;
  async function audit(dir,g,p,b,valid){
    const fail=()=>({available:false});
    if(!b||!['catalog','messages'].includes(b.action)||!valid())return fail();
    const date=v=>v===''||typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T12:00:00Z'))&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
    const since=b.since??'',until=b.until||day(now()),query=b.query??'',session=b.session??'',page=b.page??0;
    if(!date(since)||!date(until)||since>until||until>day(now())||typeof query!=='string'||query.length>100||
      typeof session!=='string'||session!==''&&!/^[a-f0-9]{32}$/.test(session)||!Number.isSafeInteger(page)||page<0||page>100000)return {available:false,invalid:true};
    flush();if(now()<retryAt||capacityBlocked)return fail();
    const sessionKey=x=>digest(JSON.stringify([g,p,x]));
    // Never expose provider broadcast IDs. Date ranges and viewer keys are
    // resolved against the same guild/profile as the ranking.
    const allSessions=db.prepare('SELECT broadcast,started,last,ended FROM tt_sessions WHERE guild=? AND profile=? ORDER BY started DESC LIMIT 2001').all(g,p);
    const chosen=session?allSessions.find(x=>sessionKey(x.broadcast)===session):null;
    if(session&&!chosen)return {available:false,invalid:true};
    const scopeArgs=[g,p,since,until,chosen?.broadcast||'',chosen?.broadcast||''];
    const where="d.guild=? AND d.profile=? AND d.day>=? AND d.day<=? AND (?='' OR d.broadcast=?)";
    const scores=`WITH totals AS (SELECT d.account, u.name, SUM(d.chat) messages, COUNT(DISTINCT CASE WHEN d.chat>0 AND d.broadcast NOT LIKE 'legacy-unknown:%' THEN d.broadcast END) lives
      FROM tt_daily d JOIN tt_users u USING(guild,profile,account) WHERE ${where} GROUP BY d.account HAVING SUM(d.chat)>0),
      ranked AS (SELECT *,ROW_NUMBER() OVER(ORDER BY messages DESC,lives DESC,name COLLATE NOCASE,account) position FROM totals)`;
    if(b.action==='catalog'){
      const matches=db.prepare(scores+` SELECT ranked.*,v.key FROM ranked JOIN tt_viewers v ON v.guild=? AND v.profile=? AND v.account=ranked.account WHERE instr(lower(name),lower(?))>0 ORDER BY position LIMIT 51 OFFSET ?`).all(...scopeArgs,g,p,query,page*50);
      return {available:true,profile:p,since,until,session,page,recordingHealth:recordingHealth(g,p),more:matches.length>50,
        sessions:allSessions.slice(0,2000).map(x=>({key:sessionKey(x.broadcast),started:x.started,ended:x.ended})),sessionsLimited:allSessions.length>2000,
        viewers:matches.slice(0,50).map(x=>({key:x.key,name:x.name,messages:x.messages,position:x.position,identity:identityType(x.account)}))};
    }
    if(typeof b.viewer!=='string'||!/^[a-f0-9]{32}$/.test(b.viewer))return {available:false,invalid:true};
    const found=db.prepare('SELECT account FROM tt_viewers WHERE guild=? AND profile=? AND key=?').get(g,p,b.viewer);
    if(!found)return {available:false,invalid:true};
    const account=found.account;
    const measured=db.prepare(scores+' SELECT messages,position FROM ranked WHERE account=?').get(...scopeArgs,account);
    const name=db.prepare('SELECT name FROM tt_users WHERE guild=? AND profile=? AND account=?').get(g,p,account)?.name;
    if(name===undefined)return fail();
    if(auditBusy)return {available:false,busy:true};
    auditBusy=true;
    const before=snapshot();
    try{
      const history=importScope.get();
      const ambiguous=!!db.prepare('SELECT 1 FROM tt_sessions WHERE guild<>? AND profile=? LIMIT 1').get(g,p);
      const legacy=!ambiguous&&account.startsWith('hist:')&&history?.guild===g&&history?.profile===p;
      const files=legacy?db.prepare('SELECT * FROM tt_import_files WHERE guild=? AND profile=?').all(g,p):[];
      const sessionExists=db.prepare('SELECT 1 FROM tt_sessions WHERE guild=? AND profile=? AND broadcast=?');
      const result=await auditArchive(dir,{guild:g,profile:p,account,since,until,broadcast:chosen?.broadcast||'',query,page,
        day,digest,identityKey,legacy:legacy?history:null,files,valid,ambiguous,
        hasSession:live=>!!sessionExists.get(g,p,live),
        historicalBound:live=>importBound.get(g,p,live)?.started});
      if(!valid())return fail();
      const after=snapshot(),health=recordingHealth(g,p);
      const moving=before.revision!==after.revision||before.pending!==after.pending||after.pending>0;
      const partial=result.partial||health.observedGap||health.interrupted||health.state==='unavailable';
      return {available:true,profile:p,since,until,session,page,viewer:{name,identity:identityType(account),messages:measured?.messages||0,position:measured?.position??null},...result,
        recordingHealth:health,consistency:partial?'partial':moving?'recording':'stable',partial:partial||moving};
    }finally{auditBusy=false;}
  }
  function cardRead(g,p,b,mode){
    const c=getCard(g);
    if(!p||c.profile!==p||c.status!=='active'||!c.message||b.message!==c.message||b.channel!==c.channel||
      !Object.hasOwn(periods,b.period))return {error:'unavailable'};
    if(mode==='view'){
      if(!metrics.has(b.metric))return {error:'unavailable'};
      if(now()<retryAt||capacityBlocked)return {error:'data-unavailable'};
      const data=board(g,p,b.period,b.metric,false);
      return data.available&&data.recordingHealth.state!=='unavailable'?{board:data}:{error:'data-unavailable'};
    }
    if(typeof b.key!=='string'||!/^[a-f0-9]{32}$/.test(b.key))return {error:'unavailable'};
    flush();
    if(now()<retryAt||capacityBlocked)return {error:'data-unavailable'};
    const found=db.prepare('SELECT account FROM tt_viewers WHERE guild=? AND profile=? AND key=?').get(g,p,b.key);
    if(!found)return {error:'unavailable'};
    const account=found.account,until=day(now()),length=periods[b.period],since=length?dayShift(until,1-length):'';
    const name=db.prepare('SELECT name FROM tt_users WHERE guild=? AND profile=? AND account=?').get(g,p,account)?.name;
    if(name===undefined)return {error:'unavailable'};
    const stats=db.prepare(`SELECT COALESCE(SUM(chat),0) messages,COALESCE(SUM(chat),0) ranked,COUNT(DISTINCT CASE WHEN chat>0 AND broadcast NOT LIKE 'legacy-unknown:%' THEN broadcast END) lives,
      COALESCE(SUM(likes),0) likes,COALESCE(SUM(gifts),0) gifts,COALESCE(SUM(shares),0) shares FROM tt_daily WHERE guild=? AND profile=? AND account=? AND day>=? AND day<=?`).get(g,p,account,since,until);
    const span=db.prepare('SELECT MIN(day) first,MAX(day) last FROM tt_daily WHERE guild=? AND profile=? AND account=?').get(g,p,account);
    const chartFrom=since&&since>dayShift(until,-29)?since:dayShift(until,-29);
    const daily=db.prepare(`SELECT day,SUM(chat) ranked,SUM(chat) messages,COUNT(DISTINCT CASE WHEN chat>0 AND broadcast NOT LIKE 'legacy-unknown:%' THEN broadcast END) lives,SUM(likes) likes,SUM(gifts) gifts,SUM(shares) shares FROM tt_daily WHERE guild=? AND profile=? AND account=? AND day>=? AND day<=? GROUP BY day ORDER BY day`).all(g,p,account,chartFrom,until);
    const pos=db.prepare(`WITH totals AS (SELECT d.account,u.name,SUM(d.chat) ranked,COUNT(DISTINCT CASE WHEN d.chat>0 AND d.broadcast NOT LIKE 'legacy-unknown:%' THEN d.broadcast END) lives FROM tt_daily d JOIN tt_users u USING(guild,profile,account) WHERE d.guild=? AND d.profile=? AND d.day>=? AND d.day<=? GROUP BY d.account),positions AS (SELECT account,ROW_NUMBER() OVER(ORDER BY ranked DESC,lives DESC,name COLLATE NOCASE,account) position FROM totals WHERE ranked>0) SELECT position FROM positions WHERE account=?`).get(g,p,since,until,account);
    const health=recordingHealth(g,p);
    if(health.state==='unavailable')return {error:'data-unavailable'};
    return {profile:{name,...viewerPublic(g,p,account),identity:identityType(account),...stats,...span,daily,period:b.period,position:pos?.position??null,recordingHealth:health}};
  }
  function cardAction(g,p,action,b,channels){
    let c=getCard(g);
    if(!p||now()<retryAt)throw Error('unavailable card');
    if(b.revision!==c.revision)throw Error('stale card');
    if(action==='board-pause'){if(['sending','uncertain'].includes(c.status))throw Error('unresolved card');c={...c,status:'off',claim:'',revision:c.revision+1};putCard(g,c);return cardView(g);}
    const {channel,period,metric}=b.card||{};
    if(!channels.some(x=>x.id===channel)||!Object.hasOwn(periods,period)||!metrics.has(metric))throw Error('invalid card');
    // Keep a single card. A sent message is never replaced automatically. Disable before profile changes.
    if(c.message&&c.channel!==channel||c.status==='sending'||c.status==='uncertain')throw Error('unresolved card');
    if(action==='board-publish'&&!capacity())throw Error('unavailable card');
    const status=action==='board-publish'?(c.message?'active':'pending'):(c.status==='active'&&c.profile===p?'active':'off');
    c={...c,channel,period,metric,profile:p,status,revision:c.revision+1,claim:'',last:0,error:''};
    putCard(g,c);return cardView(g);
  }
  function cardWork(g,p,b){
    const c=getCard(g);
    if(b.action==='poll'){
      if(c.profile!==p||!p||!['pending','active'].includes(c.status)||now()-c.last<60000&&c.status==='active')return {idle:true};
      if(!capacity()||now()<retryAt)return {idle:true};
      const data=board(g,p,c.period,c.metric,false);
      // Outage cannot safely establish an independent write claim. Leave the existing
      // card untouched (admin sees state); never send a fallback or expose stale rows.
      if(!data.available||data.recordingHealth.state==='unavailable')return {idle:true};
      const token=randomBytes(16).toString('base64url');
      // Record the claim before a send. Crash during send is fail-closed, never send a duplicate.
      putCard(g,{...c,status:c.message?'active':'sending',claim:token,last:now()});
      return {channel:c.channel,message:c.message,token,board:data};
    }
    if(!['ack','fail'].includes(b.action)||!c.claim||c.claim!==b.token)return {idle:true};
    if(b.action==='ack'){
      if(!/^\d{17,20}$/.test(b.message||'')||(c.message&&b.message!==c.message))return {idle:true};
      putCard(g,{...c,status:'active',message:b.message,claim:'',error:''});return {ok:true};
    }
    putCard(g,{...c,status:c.message?'off':'uncertain',claim:'',error:'Nie udało się potwierdzić publikacji. Sprawdź kanał; Malina nie utworzy duplikatu.'});return {ok:true};
  }
  let pending=[], due=0, cleanupAt=0, retryAt=0, warnedAt=-Infinity, capacityBlocked=false, capacityCheck=0;
  // Bound allocation on the small VPS without ever deleting historic aggregates.
  const pageSize=db.prepare('PRAGMA page_size').get().page_size;
  function capacity(){
    if(now()<capacityCheck)return !capacityBlocked;
    capacityCheck=now()+60000;
    capacityBlocked=(db.prepare('PRAGMA page_count').get().page_count-db.prepare('PRAGMA freelist_count').get().freelist_count)*pageSize>=192*1024*1024;
    if(capacityBlocked&&now()-warnedAt>=60000){warnedAt=now();warn();}
    return !capacityBlocked;
  }
  function failed() {
    retryAt=now()+60000;
    if(now()-warnedAt>=60000){warnedAt=now();warn();}
  }
  function guard(fn) { if(now()<retryAt) return false; try{fn();return true;}catch{failed();return false;} }
  function flush() {
    if(now()<retryAt)return;
    saveGaps();
    if(!pending.length||now()<retryAt)return;
    const batch=pending;pending=[];
    let committed=false;
    const scopes=new Map(batch.map(([g,p])=>[scopeKey(g,p),[g,p]]));
    guard(()=>{
      if(!capacity())return;
      for(const [g,p] of scopes.values())scopeOpen(g,p);
      db.exec('BEGIN');
      try{
        for(const [g,p,b,e] of batch){
          const at=e.at, date=day(at), isChat=e.type==='chat';
          if(e.duplicate){if(isChat)qualityWrite.run(g,p,date,0,0,0,0,1,0);continue;}
          const trusted=e.eventIdSource!=='observed';
          // Only a trusted provider event ID identifies a technical duplicate.
          if(trusted&&!seen.run(digest(JSON.stringify([g,p,b,e.type,e.eventId])),at).changes){
            if(isChat)qualityWrite.run(g,p,date,0,0,0,0,1,0);
            continue;
          }
          touch.run(at,0,g,p,b);
          const isMember=e.type==='member';
          if(isMember){qualityWrite.run(g,p,date,0,0,0,0,0,1);continue;}
          totals.run(g,p,b,+isChat,+(e.type==='like'),+(e.type==='gift'),+(e.type==='share'),+(e.type==='follow'),+(e.type==='subscribe'));
          const account=identityKey(e);
          if(isChat)qualityWrite.run(g,p,date,+(!!account&&stableId(account)),+(account.startsWith('nick:')), +(!account),+(!trusted),0,0);
          // Without either stable ID or observed name, count only the session/quality totals.
          if(!account)continue;
          user.run(g,p,account,String(e.name||'').slice(0,64),at);
          viewerWrite.run(g,p,account,stableId(account)?trustedHandle(e.handle):'',at,stableId(account)?trustedAvatar(e.avatarUrl):'',at);
          // Compatibility column remains, but every distinct observed comment is ranked.
          // Historic raw chat counts are used by all ranking queries; no old data are rewritten.
          write.run(g,p,b,date,account,+isChat,+isChat,+(e.type==='like'),+(e.type==='gift'),+(e.type==='share'),+(e.type==='follow'),+(e.type==='subscribe'));
        }
        for(const [g,p] of scopes.values())healthCommit.run(now(),g,p);
        db.exec('COMMIT');committed=true;revision++;
        for(const k of scopes.keys())if(committedScopes.size<256)committedScopes.add(k);
      }catch(e){db.exec('ROLLBACK');throw e;}
    });
    if(!committed){for(const [g,p,,e] of batch)if(!e.duplicate)markGap(g,p);saveGaps();}
  }
  return {
    recordingReady:true,
    connect(g,p,b){
      if(!p||!b)return;
      flush();guard(()=>{if(capacity()){scopeOpen(g,p);old.run(g,p,b);start.run(g,p,b,now(),now());revision++;}});
    },
    end(g,p,b){if(b){flush();guard(()=>{end.run(now(),g,p,b);revision++;});}},
    observe(g,p,b,v){if(b&&Number.isFinite(v)&&v>=0)guard(()=>touch.run(now(),Math.floor(v),g,p,b));},
    observeProof(g,p,e){
      if(e.type!=='chat'||!/^\d{1,32}$/.test(e.accountId||'')||!/^\w[\w.]{1,23}$/.test(e.handle||'')||e.delay>120000)return;
      const match=/^!malina-link ([A-Za-z0-9_-]{22})$/.exec(e.text||'');
      if(match)guard(()=>observeLink.run(e.accountId,e.handle.toLowerCase(),g,p,digest(match[1]),now()));
    },
    link(g,p,discord,action,handle){
      if((!p&&action!=='unlink')||!/^\d{17,20}$/.test(discord)||now()<retryAt)return {error:'unavailable'};
      try{
        const linked=getLink.get(g,p,discord);
        if(action==='unlink'){clearRequests.run(g,discord);clearLinks.run(g,discord);return {unlinked:true};}
        if(action==='start'){
          if(linked)return {linked:linked.handle};
          if(!capacity())return {error:'unavailable'};
          const code=randomBytes(16).toString('base64url');
          requestLink.run(g,p,discord,digest(code),now()+10*60000);
          return {code,expires:now()+10*60000};
        }
        const proof=pendingLink.get(g,p,discord,now());
        if(action==='status')return linked?{linked:linked.handle}:proof?.account?{observed:proof.handle}:{waiting:!!proof};
        if(action==='confirm'){
          if(linked)return {linked:linked.handle};
          if(!proof?.account||typeof handle!=='string'||handle.replace(/^@/,'').toLowerCase()!==proof.handle)return {error:'proof'};
          try{insertLink.run(g,p,discord,proof.account,proof.handle,now());}
          catch(e){if(String(e.message).includes('UNIQUE constraint'))return {error:'conflict'};throw e;}
          clearRequest.run(g,p,discord);
          return {linked:proof.handle};
        }
      }catch{failed();return {error:'unavailable'};}
      return {error:'invalid'};
    },
    ingest(g,p,b,e){
      if(!p||!b||!types.has(e.type)||!e.eventId)return;
      if(now()<retryAt||capacityBlocked&&now()<capacityCheck){markGap(g,p);return;}
      if(pending.length>=1000){markGap(g,p);failed();return;}
      // Open the durable crash marker before accepting a buffered event.
      let opened=false;
      if(!guard(()=>{if(capacity()){scopeOpen(g,p);opened=true;}})||!opened){markGap(g,p);return;}
      revision++;
      if(!pending.length)due=now()+3000;
      pending.push([g,p,b,{type:e.type,eventId:e.eventId,eventIdSource:e.eventIdSource,name:e.name,accountId:e.accountId,handle:e.handle,avatarUrl:e.avatarUrl,at:Number.isSafeInteger(e.at)?e.at:now()}]);
      if(pending.length>=100)flush();
    },
    duplicate(g,p,b,e){
      if(!p||!b||e.type!=='chat'||e.eventIdSource==='observed'||now()<retryAt||pending.length>=1000)return;
      if(!pending.length)due=now()+3000;
      revision++;pending.push([g,p,b,{type:'chat',duplicate:true,at:Number.isSafeInteger(e.at)?e.at:now()}]);
      if(pending.length>=100)flush();
    },
    maintain(){
      if(now()>=due)flush();
      if(now()<cleanupAt)return;
      cleanupAt=now()+3600000;
      guard(()=>{
        db.prepare('DELETE FROM tt_seen WHERE at<?').run(now()-7*86400000);
        db.exec('DELETE FROM tt_seen WHERE id IN (SELECT id FROM tt_seen ORDER BY at DESC LIMIT -1 OFFSET 100000)');
        db.prepare('DELETE FROM tt_spam WHERE at<?').run(now()-86400000);
        db.prepare('DELETE FROM tt_link_requests WHERE expires<=?').run(now());
      });
    },
    view(g,p,period='all'){
      if(!Object.hasOwn(periods,period))throw Error('invalid period');
      flush();
      const until=day(now());
      const since=periods[period]?day(Date.parse(until+'T12:00:00Z')-(periods[period]-1)*86400000):'';
      const ranking=db.prepare(`SELECT u.name,CASE WHEN d.account LIKE 'hist:%' THEN 'historical' WHEN d.account LIKE 'nick:%' THEN 'nickname' ELSE 'account' END identity, SUM(d.chat) messages, SUM(d.chat) ranked, COUNT(DISTINCT CASE WHEN d.chat>0 AND d.broadcast NOT LIKE 'legacy-unknown:%' THEN d.broadcast END) lives,
        MAX(l.discord) discord, SUM(d.likes) likes, SUM(d.gifts) gifts, SUM(d.shares) shares, SUM(d.follows) follows, SUM(d.subs) subscriptions
        FROM tt_daily d JOIN tt_users u USING(guild,profile,account) LEFT JOIN tt_links l ON l.guild=d.guild AND l.profile=d.profile AND l.account=d.account WHERE d.guild=? AND d.profile=? AND d.day>=?
        GROUP BY d.account HAVING SUM(d.chat)>0 ORDER BY ranked DESC,lives DESC,messages DESC,u.name COLLATE NOCASE LIMIT 100`).all(g,p,since);
      const sessions=db.prepare(`SELECT broadcast,started,last,ended,peak,
        MAX(COALESCE((SELECT SUM(chat) FROM tt_daily d WHERE d.guild=s.guild AND d.profile=s.profile AND d.broadcast=s.broadcast),0),COALESCE((SELECT chat FROM tt_session_totals t WHERE t.guild=s.guild AND t.profile=s.profile AND t.broadcast=s.broadcast),0)) messages
        FROM tt_sessions s WHERE guild=? AND profile=? ORDER BY started DESC,broadcast LIMIT 50`).all(g,p).map(({broadcast,...s})=>({...s,sessionKey:digest(JSON.stringify([g,p,broadcast])),day:day(s.started)}));
      const q=quality(g,p,since,until);
      // Read-only dashboard aggregates. No new recorder, data migration, or
      // inferred samples. A legacy zero peak can mean "not measured".
      const activeViewers=db.prepare('SELECT COUNT(DISTINCT account) n FROM tt_daily WHERE guild=? AND profile=? AND day>=? AND day<=? AND chat>0').get(g,p,since,until).n;
      const peak=db.prepare('SELECT MAX(peak) n FROM tt_sessions WHERE guild=? AND profile=? AND started>=? AND started<? AND peak>0').get(g,p,since?dayStart(since):0,dayStart(dayShift(until,1))).n;
      const chartFrom=since&&since>dayShift(until,-29)?since:dayShift(until,-29);
      const daily=db.prepare(`SELECT day,SUM(messages) messages FROM (
        SELECT day,SUM(chat) messages FROM tt_daily WHERE guild=? AND profile=? AND day>=? AND day<=? GROUP BY day
        UNION ALL SELECT day,unnamed messages FROM tt_quality_daily WHERE guild=? AND profile=? AND day>=? AND day<=?
      ) GROUP BY day HAVING SUM(messages)>0 ORDER BY day`).all(g,p,chartFrom,until,g,p,chartFrom,until);
      const available=now()>=retryAt&&!capacityBlocked;
      return {period,since,ranking,sessions,quality:q,studio:available?{messages:q.knownRecordedMessages,activeViewers,peak:peak??null,daily,chartFrom,until}:null,recordingHealth:recordingHealth(g,p),available};
    },
    board,cardView,cardAction,cardWork,cardRead,importLegacy,importStatus,audit,
    close({clean=true}={}){
      flush();
      // Leave active markers intact if pending data or an unpersisted gap remains.
      if(clean&&!pending.length&&saveGaps()&&now()>=retryAt&&!capacityBlocked){
        if(guard(()=>db.exec('UPDATE tt_recording_health SET active=0 WHERE active=1'))){activeScopes.clear();committedScopes.clear();}
      }
    },
  };
}
