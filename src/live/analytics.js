import { createHash, randomBytes } from 'node:crypto';

// Historic archive uses local Polish calendar days, stable TikTok account IDs,
// and actual broadcast IDs. The existing chat log remains append-only.
const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit' });
const day = at => calendar.format(new Date(at));
const digest = value => createHash('sha256').update(value).digest('hex').slice(0,32);
const types = new Set(['chat','like','gift','share','follow','subscribe']);
const periods = { day: 1, week: 7, month: 30, all: 0 };
export function analytics(db, now = Date.now, warn = () => console.warn('TikTok analytics temporarily unavailable')) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS tt_sessions(guild TEXT,profile TEXT,broadcast TEXT,started INTEGER,last INTEGER,ended INTEGER,peak INTEGER DEFAULT 0,PRIMARY KEY(guild,profile,broadcast));
    CREATE TABLE IF NOT EXISTS tt_users(guild TEXT,profile TEXT,account TEXT,name TEXT,last INTEGER,PRIMARY KEY(guild,profile,account));
    CREATE TABLE IF NOT EXISTS tt_daily(guild TEXT,profile TEXT,broadcast TEXT,day TEXT,account TEXT,chat INTEGER DEFAULT 0,ranked INTEGER DEFAULT 0,likes INTEGER DEFAULT 0,gifts INTEGER DEFAULT 0,shares INTEGER DEFAULT 0,follows INTEGER DEFAULT 0,subs INTEGER DEFAULT 0,PRIMARY KEY(guild,profile,broadcast,day,account));
    CREATE INDEX IF NOT EXISTS tt_daily_day ON tt_daily(guild,profile,day);
    CREATE TABLE IF NOT EXISTS tt_session_totals(guild TEXT,profile TEXT,broadcast TEXT,chat INTEGER DEFAULT 0,likes INTEGER DEFAULT 0,gifts INTEGER DEFAULT 0,shares INTEGER DEFAULT 0,follows INTEGER DEFAULT 0,subs INTEGER DEFAULT 0,PRIMARY KEY(guild,profile,broadcast));
    CREATE TABLE IF NOT EXISTS tt_seen(id TEXT PRIMARY KEY,at INTEGER);
    CREATE INDEX IF NOT EXISTS tt_seen_at ON tt_seen(at);
    CREATE TABLE IF NOT EXISTS tt_spam(guild TEXT,profile TEXT,account TEXT,at INTEGER,hash TEXT,PRIMARY KEY(guild,profile,account));
    CREATE TABLE IF NOT EXISTS tt_link_requests(guild TEXT,profile TEXT,discord TEXT,codehash TEXT UNIQUE,expires INTEGER,account TEXT,handle TEXT,PRIMARY KEY(guild,profile,discord));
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
  const spamGet = db.prepare('SELECT at,hash FROM tt_spam WHERE guild=? AND profile=? AND account=?');
  const spamPut = db.prepare('INSERT INTO tt_spam VALUES(?,?,?,?,?) ON CONFLICT(guild,profile,account) DO UPDATE SET at=excluded.at,hash=excluded.hash');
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
    if(!pending.length||now()<retryAt)return;
    const batch=pending;pending=[];
    guard(()=>{
      if(!capacity())return;
      db.exec('BEGIN');
      try{
        for(const [g,p,b,e] of batch){
          const at=e.at;
          if(!seen.run(digest(JSON.stringify([g,p,b,e.type,e.eventId])),at).changes)continue;
          touch.run(at,0,g,p,b);
          totals.run(g,p,b,+(e.type==='chat'),+(e.type==='like'),+(e.type==='gift'),+(e.type==='share'),+(e.type==='follow'),+(e.type==='subscribe'));
          const isChat=e.type==='chat', account=e.accountId;
          // Never merge unknown identities by nick; those messages remain in raw chat logs.
          if(!/^\d{1,32}$/.test(account||''))continue;
          let ranked=0;
          if(isChat){
            const hash=digest(e.text.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu,' '));
            const previous=spamGet.get(g,p,account);
            if(e.text.trim()&&!/^!malina-link [A-Za-z0-9_-]{22}$/.test(e.text)&&(!previous||(at-previous.at>=2000&&(hash!==previous.hash||at-previous.at>=30000)))){
              ranked=1;spamPut.run(g,p,account,at,hash);
            }
          }
          user.run(g,p,account,String(e.name||'').slice(0,64),at);
          write.run(g,p,b,day(at),account,+isChat,ranked,+(e.type==='like'),+(e.type==='gift'),+(e.type==='share'),+(e.type==='follow'),+(e.type==='subscribe'));
        }
        db.exec('COMMIT');
      }catch(e){db.exec('ROLLBACK');throw e;}
    });
  }
  return {
    connect(g,p,b){
      if(!p||!b)return;
      flush();guard(()=>{if(capacity()){old.run(g,p,b);start.run(g,p,b,now(),now());}});
    },
    end(g,p,b){if(b){flush();guard(()=>end.run(now(),g,p,b));}},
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
      if(!p||!b||!types.has(e.type)||!e.eventId||now()<retryAt||capacityBlocked&&now()<capacityCheck)return;
      if(pending.length>=1000){failed();return;}
      if(!pending.length)due=now()+3000;
      pending.push([g,p,b,{...e,at:Number.isSafeInteger(e.at)?e.at:now(),text:String(e.text||'').slice(0,350)}]);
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
      const ranking=db.prepare(`SELECT u.name, SUM(d.chat) messages, SUM(d.ranked) ranked, COUNT(DISTINCT CASE WHEN d.chat>0 THEN d.broadcast END) lives,
        MAX(l.discord) discord, SUM(d.likes) likes, SUM(d.gifts) gifts, SUM(d.shares) shares, SUM(d.follows) follows, SUM(d.subs) subscriptions
        FROM tt_daily d JOIN tt_users u USING(guild,profile,account) LEFT JOIN tt_links l ON l.guild=d.guild AND l.profile=d.profile AND l.account=d.account WHERE d.guild=? AND d.profile=? AND d.day>=?
        GROUP BY d.account ORDER BY ranked DESC,lives DESC,messages DESC,u.name COLLATE NOCASE LIMIT 100`).all(g,p,since);
      const sessions=db.prepare(`SELECT started,last,ended,peak,
        COALESCE((SELECT SUM(chat) FROM tt_daily d WHERE d.guild=s.guild AND d.profile=s.profile AND d.broadcast=s.broadcast),0) messages
        FROM tt_sessions s WHERE guild=? AND profile=? ORDER BY started DESC LIMIT 50`).all(g,p);
      return {period,since,ranking,sessions,available:now()>=retryAt&&!capacityBlocked};
    },
    close:flush,
  };
}
