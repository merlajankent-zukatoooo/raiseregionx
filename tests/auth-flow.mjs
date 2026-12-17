// Integration regression: real WebCrypto + in-memory SQLite, simulated Google endpoints.
// No live credentials, real emails or production database access.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {webcrypto} from 'node:crypto';
const source=await readFile(new URL('../functions/api/auth/[[route]].js',import.meta.url),'utf8');
const schema=await readFile(new URL('../auth/schema.sql',import.meta.url),'utf8');
const db=new DatabaseSync(':memory:');db.exec(schema);
const wrap=(sql,args=[])=>({bind(...a){return wrap(sql,a)},async first(){return db.prepare(sql).get(...args)??null},async all(){return {results:db.prepare(sql).all(...args)}},async run(){const r=db.prepare(sql).run(...args);return {success:true,meta:{changes:Number(r.changes)}}}});
const D1={prepare:sql=>wrap(sql),async batch(stmts){return Promise.all(stmts.map(s=>s.all()))}};
const origin='https://example.org',client='test-client',secret='synthetic-secret',admin='some.user@gmail.com';
const env={RAISE_GOOGLE_AUTH:'1',AUTH_DB:D1,GOOGLE_CLIENT_ID:' '+client+' ',GOOGLE_CLIENT_SECRET:' '+secret+' ',SUPERADMIN_EMAIL:admin,AUTH_ORIGIN:origin};
const keys=await webcrypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const jwk=await webcrypto.subtle.exportKey('jwk',keys.publicKey);jwk.kid='test-key';
const enc=s=>Buffer.from(JSON.stringify(s)).toString('base64url');
let claims={},failToken=false,nonce='',challenge='',tamper=false;
async function fakeFetch(url,opts){
 if(url.includes('/certs'))return Response.json({keys:[jwk]});
 assert.equal(url,'https://oauth2.googleapis.com/token');
 assert.equal(opts.body.get('client_id'),client);assert.equal(opts.body.get('client_secret'),secret);
 assert.equal(opts.body.get('redirect_uri'),origin+'/api/auth/callback');
 assert.equal(Buffer.from(await webcrypto.subtle.digest('SHA-256',new TextEncoder().encode(opts.body.get('code_verifier')))).toString('base64url'),challenge);
 if(failToken)return Response.json({error:'invalid_client'},{status:400});
 const now=Math.floor(Date.now()/1000),data={iss:'https://accounts.google.com',aud:client,sub:'synthetic-admin',email:'someuser@gmail.com',email_verified:true,iat:now,exp:now+300,nonce,...claims};
 const body=enc({alg:'RS256',kid:jwk.kid})+'.'+enc(data);
 const sig=Buffer.from(await webcrypto.subtle.sign('RSASSA-PKCS1-v1_5',keys.privateKey,new TextEncoder().encode(body))).toString('base64url');
 return Response.json({id_token:body+'.'+(tamper?(sig[0]==='A'?'B':'A')+sig.slice(1):sig)});
}
const handler=new Function('crypto','fetch',source.replace('export async function onRequest','async function onRequest')+'\nreturn onRequest;')(webcrypto,fakeFetch);
const jar=new Map();
async function request(path,opts={}){
 const headers=new Headers(opts.headers);if(jar.size)headers.set('Cookie',[...jar].map(([n,v])=>n+'='+v).join('; '));
 const r=await handler({request:new Request(origin+path,{...opts,headers}),env});
 for(const c of r.headers.getSetCookie()){const [pair]=c.split(';'),i=pair.indexOf('='),n=pair.slice(0,i),v=pair.slice(i+1);if(c.includes('Max-Age=0'))jar.delete(n);else jar.set(n,v)}
 return r;
}
async function signIn(custom={},options={}){
 claims=custom;failToken=!!options.failToken;tamper=!!options.tamper;
 const start=await request('/api/auth/login');assert.equal(start.status,303);
 const u=new URL(start.headers.get('Location'));nonce=u.searchParams.get('nonce');challenge=u.searchParams.get('code_challenge');assert.equal(u.searchParams.get('code_challenge_method'),'S256');
 const r=await request('/api/auth/callback?code=test-code&state='+encodeURIComponent(options.badState?'bad':u.searchParams.get('state')));
 return r.headers.get('Location');
}
let url=await signIn();assert.equal(url,origin+'/api/auth/complete');
let done=await request('/api/auth/complete');assert.equal(done.headers.get('Location'),origin+'/?login=success#accounts');
let session=await (await request('/api/auth/session')).json();assert.equal(session.user.role,'superadmin');assert.equal(session.user.email,admin);
assert.equal(db.prepare('SELECT COUNT(*) n FROM auth_bootstrap').get().n,1);
assert.equal(db.prepare('SELECT COUNT(*) n FROM auth_sessions').get().n,1);
assert.equal((await request('/api/auth/accounts')).status,200);
assert.equal((await (await request('/api/auth/session?check=1')).json()).role,'superadmin');
await request('/api/auth/logout',{method:'POST',headers:{Origin:origin}});assert.equal((await (await request('/api/auth/session')).json()).user,null);
assert.equal((await request('/api/auth/accounts')).status,403);
assert.match(await signIn({sub:'different-subject'}),/not-assigned/);
assert.match(await signIn({email:'different@gmail.com'}),/not-assigned/);
assert.match(await signIn({email_verified:false}),/identity-verification/);
assert.match(await signIn({aud:'different-client'}),/identity-verification/);
assert.match(await signIn({nonce:'bad'}),/identity-verification/);
assert.match(await signIn({}, {badState:true}),/cancelled/);
assert.match(await signIn({}, {failToken:true}),/oauth-client/);
assert.match(await signIn({}, {tamper:true}),/identity-verification/);
url=await signIn({email_verified:'true'});assert.equal(url,origin+'/api/auth/complete');jar.delete('__Host-raise-session');
assert.match((await request('/api/auth/complete')).headers.get('Location'),/session-cookie/);
assert.equal((await request('/api/auth/accounts')).status,403);
console.log('PASS: signed-token callback, PKCE, Gmail aliases, pinned subject, session persistence, admin access, logout, invalid identity/state/credentials/signature and missing cookie.');
