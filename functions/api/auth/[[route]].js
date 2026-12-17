// Private Google identity and assignment service, Cloudflare Pages Functions.
const PROJECTS=['iptbm','abh','atbi','km','cmu-insti-iptbm','cmu-insti-atbi','msu-naawan-iptbm','msu-naawan-atbi','msu-iit-iptbm','ustp-claveria-iptbm'];
const MENUS=['requests','scoreboard','activities','communications','chat'];
const SESSION='__Host-raise-session',FLOW='__Host-raise-oauth',TTL=28800;
const norm=s=>typeof s==='string'?s.trim().toLowerCase():'';
// Gmail ignores dots in personal Gmail addresses. Never normalize Workspace aliases or plus tags.
const mailbox=s=>{const a=norm(s);return /^[a-z0-9.]+@gmail\.com$/.test(a)?a.replace(/\./g,'').replace(/@gmailcom$/,'@gmail.com'):a};
const sameAdmin=(e,address)=>mailbox(address)===mailbox(e.SUPERADMIN_EMAIL);
const clientID=e=>e.GOOGLE_CLIENT_ID.trim(),clientSecret=e=>e.GOOGLE_CLIENT_SECRET.trim();
const emailOK=s=>s.length<=254&&/^[a-z0-9.!#$%&'*+/=?^_~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/.test(s)&&!s.includes('..');
const menusFor=(p,r)=>r==='viewer'||p.startsWith('cmu-insti-')?['scoreboard']:MENUS;
function validAssignment(d){return !!d&&emailOK(norm(d.email))&&PROJECTS.includes(d.project)&&['viewer','editor'].includes(d.role)&&typeof d.active==='boolean'&&Array.isArray(d.menus)&&d.menus.length<=MENUS.length&&new Set(d.menus).size===d.menus.length&&d.menus.every(m=>menusFor(d.project,d.role).includes(m))&&(d.revision===null||typeof d.revision==='string'&&d.revision.length<=80)}
const enc=s=>new TextEncoder().encode(s);
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
function unb64(s){if(!/^[A-Za-z0-9_-]+$/.test(s))throw Error('encoding');return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0))}
const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
const digest=async s=>b64(await crypto.subtle.digest('SHA-256',enc(s)));
const now=()=>Math.floor(Date.now()/1000);
const tokenOK=s=>/^[A-Za-z0-9_-]{43}$/.test(s);
const cookie=(r,n)=>(r.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(n+'='))?.slice(n.length+1)||'';
const setCookie=(n,v,a)=>n+'='+v+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+a;
function reply(body,status=200,cookies=[]){const h=new Headers({'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});for(const c of cookies)h.append('Set-Cookie',c);return new Response(JSON.stringify(body),{status,headers:h})}
function redirect(url,cookies=[]){const h=new Headers({'Location':url,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});for(const c of cookies)h.append('Set-Cookie',c);return new Response(null,{status:303,headers:h})}
// Only report names of failed settings. Never return their values, even on errors.
function configurationIssues(e,o){
 const issues=[];
 if(e.RAISE_GOOGLE_AUTH!=='1')issues.push('RAISE_GOOGLE_AUTH');
 if(!e.AUTH_DB||typeof e.AUTH_DB.prepare!=='function'||typeof e.AUTH_DB.batch!=='function')issues.push('AUTH_DB');
 if(typeof e.GOOGLE_CLIENT_ID!=='string'||!e.GOOGLE_CLIENT_ID.trim())issues.push('GOOGLE_CLIENT_ID');
 if(typeof e.GOOGLE_CLIENT_SECRET!=='string'||!e.GOOGLE_CLIENT_SECRET.trim())issues.push('GOOGLE_CLIENT_SECRET');
 if(!emailOK(norm(e.SUPERADMIN_EMAIL)))issues.push('SUPERADMIN_EMAIL');
 if(e.AUTH_ORIGIN!==o||!o.startsWith('https://'))issues.push('AUTH_ORIGIN');
 return issues;
}
function configured(e,o){return configurationIssues(e,o).length===0}
function identityAllowed(c){return (c.email_verified===true||c.email_verified==='true')&&typeof c.sub==='string'&&c.sub.length>0&&c.sub.length<=255&&emailOK(norm(c.email))&&(norm(c.email).endsWith('@gmail.com')||typeof c.hd==='string'&&!!c.hd&&norm(c.email).split('@')[1]===norm(c.hd))}
async function verifyGoogle(token,e,nonce){
 if(typeof token!=='string'||token.length>16000)throw Error('invalid token');const p=token.split('.');if(p.length!==3)throw Error('invalid token');
 const decode=s=>JSON.parse(new TextDecoder().decode(unb64(s))),h=decode(p[0]),c=decode(p[1]);
 if(h.alg!=='RS256'||typeof h.kid!=='string')throw Error('invalid signature');
 const res=await fetch('https://www.googleapis.com/oauth2/v3/certs',{signal:AbortSignal.timeout(10000)});if(!res.ok)throw Error('Google keys unavailable');
 const jwk=(await res.json()).keys?.find(k=>k.kid===h.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256'));if(!jwk)throw Error('Google key unavailable');
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,unb64(p[2]),enc(p[0]+'.'+p[1])))throw Error('invalid signature');
 if(!['https://accounts.google.com','accounts.google.com'].includes(c.iss)||c.aud!==clientID(e)||(c.azp&&c.azp!==clientID(e))||!Number.isFinite(c.exp)||c.exp<=now()||!Number.isFinite(c.iat)||c.iat>now()+60||c.nonce!==nonce||!identityAllowed(c))throw Error('invalid identity');
 return {email:norm(c.email),sub:c.sub};
}
const row=(db,q,...a)=>db.prepare(q).bind(...a).first(),run=(db,q,...a)=>db.prepare(q).bind(...a).run();
const adminView=id=>({email:id.email,subject:id.sub,project:'admin',role:'superadmin',menus:MENUS,revision:'bootstrap'});
function accountView(r){const menus=JSON.parse(r.menus);if(!validAssignment({...r,menus,active:!!r.active}))throw Error('invalid assignment');return {...r,menus}}
async function accountFor(e,id){
 const db=e.AUTH_DB;
 if(sameAdmin(e,id.email)){
  const email=norm(e.SUPERADMIN_EMAIL);
  // Retain the configured address as the primary key; preserve existing pinned subject.
  await run(db,'INSERT OR IGNORE INTO auth_bootstrap (email,subject) VALUES (?,?)',email,id.sub);
  const b=await row(db,'SELECT subject FROM auth_bootstrap WHERE email=?',email);
  return b?.subject===id.sub?adminView({email,sub:id.sub}):null;
 }
 const a=await row(db,'SELECT * FROM auth_accounts WHERE email=? AND active=1',id.email);if(!a||a.subject&&a.subject!==id.sub)return null;
 if(!a.subject)await run(db,'UPDATE auth_accounts SET subject=? WHERE email=? AND subject IS NULL AND active=1 AND revision=?',id.sub,id.email,a.revision);
 const b=await row(db,'SELECT * FROM auth_accounts WHERE email=? AND subject=? AND active=1',id.email,id.sub);return b?accountView(b):null;
}
async function current(req,e){
 const secret=cookie(req,SESSION);if(!tokenOK(secret))return null;
 const s=await row(e.AUTH_DB,'SELECT * FROM auth_sessions WHERE token_hash=? AND expires>?',await digest(secret),now());if(!s)return null;
 if(s.revision==='bootstrap'){
  if(!sameAdmin(e,s.email))return null;
  const b=await row(e.AUTH_DB,'SELECT subject FROM auth_bootstrap WHERE email=?',s.email);
  return b?.subject===s.subject?adminView({email:s.email,sub:s.subject}):null;
 }
 const a=await row(e.AUTH_DB,'SELECT * FROM auth_accounts WHERE email=? AND subject=? AND revision=? AND active=1',s.email,s.subject,s.revision);return a?accountView(a):null;
}
const publicAccount=a=>({email:a.email,project:a.project,role:a.role,menus:a.menus});
async function login(e,o){
 const state=random(),verifier=random(),nonce=random();
 const q=new URLSearchParams({client_id:clientID(e),redirect_uri:o+'/api/auth/callback',response_type:'code',scope:'openid email',state,nonce,code_challenge:await digest(verifier),code_challenge_method:'S256',prompt:'select_account'});
 return redirect('https://accounts.google.com/o/oauth2/v2/auth?'+q,[setCookie(FLOW,[state,verifier,nonce].join('.'),600)]);
}
async function callback(req,e,o,url){
 const clear=setCookie(FLOW,'',0),fail=x=>redirect(o+'/?login='+x+'#home',[clear]);
 let stage='token-exchange';
 const [state,verifier,nonce]=cookie(req,FLOW).split('.');
 if(![state,verifier,nonce].every(x=>typeof x==='string'&&tokenOK(x))||url.searchParams.get('state')!==state||!url.searchParams.get('code'))return fail('cancelled');
 try{
  const res=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({code:url.searchParams.get('code'),client_id:clientID(e),client_secret:clientSecret(e),redirect_uri:o+'/api/auth/callback',grant_type:'authorization_code',code_verifier:verifier}),signal:AbortSignal.timeout(15000)});
  if(!res.ok){
   const error=await res.json().catch(()=>null);
   return fail(error?.error==='invalid_client'?'oauth-client':error?.error==='invalid_grant'?'oauth-grant':'token-exchange');
  }
  stage='identity-verification';const id=await verifyGoogle((await res.json()).id_token,e,nonce);
  stage='account-check';const a=await accountFor(e,id);if(!a){const old=cookie(req,SESSION);if(tokenOK(old))await run(e.AUTH_DB,'DELETE FROM auth_sessions WHERE token_hash=?',await digest(old));return redirect(o+'/?login=not-assigned',[clear,setCookie(SESSION,'',0)])}
  stage='session-create';const secret=random(),old=cookie(req,SESSION);await run(e.AUTH_DB,'DELETE FROM auth_sessions WHERE expires<=?',now());
  if(tokenOK(old))await run(e.AUTH_DB,'DELETE FROM auth_sessions WHERE token_hash=?',await digest(old));
  await run(e.AUTH_DB,'INSERT INTO auth_sessions (token_hash,email,subject,revision,expires) VALUES (?,?,?,?,?)',await digest(secret),a.email,id.sub,a.revision,now()+TTL);
  return redirect(o+'/api/auth/complete',[clear,setCookie(SESSION,secret,TTL)]);
 }catch{return fail(stage)}
}
async function manage(req,e,actor){
 if(actor?.role!=='superadmin')return reply({ok:false,error:'Forbidden'},403);const db=e.AUTH_DB;
 if(req.method==='GET'){const r=await db.prepare('SELECT email,project,role,menus,active,revision,updated,subject IS NOT NULL AS linked FROM auth_accounts ORDER BY email LIMIT 500').all();return reply({ok:true,accounts:r.results.map(a=>({...a,menus:JSON.parse(a.menus),active:!!a.active,linked:!!a.linked})),superadmin:actor.email})}
 if(req.method!=='POST')return reply({ok:false,error:'Method not allowed'},405);
 if(req.headers.get('Origin')!==e.AUTH_ORIGIN)return reply({ok:false,error:'Invalid origin'},403);
 if(!req.headers.get('Content-Type')?.startsWith('application/json'))return reply({ok:false,error:'JSON required'},415);
 const raw=await req.text();if(raw.length>8192)return reply({ok:false,error:'Request too large'},413);
 let d;try{d=JSON.parse(raw)}catch{return reply({ok:false,error:'Invalid JSON'},400)}
 if(!validAssignment(d)||sameAdmin(e,d.email))return reply({ok:false,error:'Invalid assignment or reserved Superadmin'},400);
 const email=norm(d.email),rev=random(),updated=new Date().toISOString(),menus=JSON.stringify([...d.menus].sort()),old=await row(db,'SELECT revision FROM auth_accounts WHERE email=?',email);
 if(old?old.revision!==d.revision:d.revision!==null)return reply({ok:false,error:'Assignment changed. Refresh first.'},409);
 if(!old&&(await row(db,'SELECT COUNT(*) AS n FROM auth_accounts')).n>=500)return reply({ok:false,error:'Account limit reached'},409);
 const stmt=old?db.prepare('UPDATE auth_accounts SET project=?,role=?,menus=?,active=?,revision=?,updated=? WHERE email=? AND revision=?').bind(d.project,d.role,menus,+d.active,rev,updated,email,d.revision):db.prepare('INSERT OR IGNORE INTO auth_accounts (email,project,role,menus,active,revision,updated) VALUES (?,?,?,?,?,?,?)').bind(email,d.project,d.role,menus,+d.active,rev,updated);
 const audit=db.prepare('INSERT INTO auth_audit (actor,target,project,role,menus,active,revision,at) SELECT ?,email,project,role,menus,active,revision,updated FROM auth_accounts WHERE email=? AND revision=?').bind(actor.email,email,rev);
 const rs=await db.batch([stmt,audit]);return rs[0].meta.changes===1?reply({ok:true}):reply({ok:false,error:'Assignment changed. Refresh first.'},409);
}
export async function onRequest({request:req,env:e}){
 const url=new URL(req.url),o=url.origin,p=url.pathname.replace(/\/$/,'');
 const issues=configurationIssues(e,o);
 if(issues.length)return reply({ok:false,error:'Google authentication setup incomplete',...(p==='/api/auth/session'&&req.method==='GET'?{configuration_issues:issues}:{})},503);
 try{
  if(p==='/api/auth/login'&&req.method==='GET')return await login(e,o);
  if(p==='/api/auth/callback'&&req.method==='GET')return await callback(req,e,o,url);
  if(p==='/api/auth/complete'&&req.method==='GET'){
   try{
    const a=await current(req,e);
    if(!a)return redirect(o+'/?login='+(tokenOK(cookie(req,SESSION))?'session-invalid':'session-cookie')+'#home');
    return redirect(o+'/?login=success'+(a.role==='superadmin'?'#accounts':'#home'));
   }catch{return redirect(o+'/?login=session-check#home')}
  }
  if(p==='/api/auth/session'&&req.method==='GET'){
   if(url.searchParams.get('check')==='1'){
    try{await e.AUTH_DB.batch([
     e.AUTH_DB.prepare('SELECT email,subject FROM auth_bootstrap LIMIT 0'),
     e.AUTH_DB.prepare('SELECT token_hash,email,subject,revision,expires FROM auth_sessions LIMIT 0'),
     e.AUTH_DB.prepare('SELECT email,subject,project,role,menus,active,revision,updated FROM auth_accounts LIMIT 0'),
     e.AUTH_DB.prepare('SELECT actor,target,project,role,menus,active,revision,at FROM auth_audit LIMIT 0')
    ])}catch{return reply({ok:false,error:'Authentication database schema unavailable',stage:'database-check'},503)}
    try{const a=await current(req,e);return reply({ok:true,database:'ready',session:a?'authenticated':tokenOK(cookie(req,SESSION))?'invalid-or-expired':'not-signed-in',role:a?.role||null})}
    catch{return reply({ok:false,error:'Session database lookup failed',stage:'session-check'},503)}
   }
   const a=await current(req,e);return reply({ok:true,user:a?publicAccount(a):null})
  }
  if(p==='/api/auth/logout'&&req.method==='POST'){
   if(req.headers.get('Origin')!==o)return reply({ok:false,error:'Invalid origin'},403);const s=cookie(req,SESSION);if(tokenOK(s))await run(e.AUTH_DB,'DELETE FROM auth_sessions WHERE token_hash=?',await digest(s));return reply({ok:true},200,[setCookie(SESSION,'',0),setCookie(FLOW,'',0)]);
  }
  if(p==='/api/auth/accounts')return await manage(req,e,await current(req,e));
  return reply({ok:false,error:'Not found'},404);
 }catch{return reply({ok:false,error:'Authentication service unavailable'},503)}
}
