import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {Store} from '../server/store.mjs';
import {createApp} from '../server/app.mjs';

test('one public school URL isolates concurrent consents, refresh and revocation without center users',async()=>{
  const store=new Store(':memory:',randomBytes(32)), owners=new Map(), calls=[];
  const pool={
    discard(binding){owners.delete(binding.id);},
    async call(binding,method,params){
      assert.equal(binding.sharedSchool,true);
      if(method==='school/login'){
        await new Promise(r=>setImmediate(r));
        if(params.password!=='example-private-password')return {ok:false};
        owners.set(binding.id,params.phone);return {ok:true};
      }
      calls.push(binding.id);
      return {content:[{type:'text',text:owners.get(binding.id)}]};
    }
  };
  let app;
  const server=createServer((req,res)=>app(req,res));
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const origin='http://127.0.0.1:'+server.address().port,base='/connect/xuexitong',resource=origin+base+'/mcp';
  app=createApp({store,pool,origin,secure:false,render:()=>{throw Error('Unexpected managed authorization');},log:()=>{}});
  const form=(path,fields,headers={})=>fetch(origin+base+'/oauth/'+path,{method:'POST',headers:{Origin:origin,...headers},body:new URLSearchParams(fields),redirect:'manual'});
  try {
    const anon=await fetch(resource);assert.equal(anon.status,401);
    assert.match(anon.headers.get('www-authenticate'),/oauth-protected-resource\/connect\/xuexitong\/mcp/);
    assert.equal((await (await fetch(origin+'/.well-known/oauth-protected-resource'+base+'/mcp')).json()).resource,resource);
    const callback='http://127.0.0.1:19999/callback';
    const registration=await fetch(origin+base+'/oauth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({redirect_uris:[callback],grant_types:['authorization_code','refresh_token'],response_types:['code'],token_endpoint_auth_method:'none',client_name:'Test Client'})});
    assert.equal(registration.status,201);const client_id=(await registration.json()).client_id;
    async function authorize(){
      const verifier=randomBytes(32).toString('base64url'),state=randomBytes(16).toString('hex');
      const qs=new URLSearchParams({response_type:'code',client_id,redirect_uri:callback,scope:'xuexitong:read',resource,state,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'});
      const r=await fetch(origin+base+'/oauth/authorize?'+qs),html=await r.text();assert.equal(r.status,200);
      assert.match(html,/登录并授权/);
      const request=html.match(/name="request" value="([^"]+)"/)[1];
      return {request,verifier,state,cookie:r.headers.get('set-cookie').split(';')[0]};
    }
    const [a,b]=await Promise.all([authorize(),authorize()]);
    const approve=(g,phone,password='example-private-password',headers={})=>form('approve',{request:g.request,phone,password},{Cookie:g.cookie,...headers});
    assert.equal((await approve(a,'13800000001',undefined,{Cookie:b.cookie})).status,403);
    assert.equal((await approve(a,'13800000001',undefined,{Origin:'https://other.example'})).status,403);
    const bad=await authorize();assert.equal((await approve(bad,'13800000003','incorrect')).status,401);assert.equal(owners.size,0);
    async function connect(g,phone){
      const r=await approve(g,phone);assert.equal(r.status,302);const redirect=new URL(r.headers.get('location'));assert.equal(redirect.searchParams.get('state'),g.state);
      const code=redirect.searchParams.get('code'),fields={grant_type:'authorization_code',client_id,code,redirect_uri:callback,resource,code_verifier:g.verifier};
      assert.equal((await form('token',{...fields,code_verifier:'incorrect'})).status,400);
      const response=await form('token',fields);assert.equal(response.status,200);assert.equal((await form('token',fields)).status,400);
      assert.equal((await approve(g,phone)).status,400);return response.json();
    }
    const [ta,tb]=await Promise.all([connect(a,'13800000001'),connect(b,'13800000002')]);
    const rpc=(token,extra={})=>fetch(resource,{method:'POST',headers:{Authorization:'Bearer '+token,Accept:'application/json, text/event-stream','Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'get_profile',arguments:extra}})});
    const profile=async(token,extra)=>{const r=await rpc(token,extra);assert.equal(r.status,200);return (await r.json()).result.content[0].text;};
    assert.equal(await profile(ta.access_token),'13800000001');assert.equal(await profile(tb.access_token,{binding:calls[0],account:'owner'}),'13800000002');
    assert.notEqual(calls[0],calls[1]);
    const next=await form('token',{grant_type:'refresh_token',refresh_token:ta.refresh_token,client_id});assert.equal(next.status,200);const refreshed=await next.json();assert.equal(await profile(refreshed.access_token),'13800000001');
    assert.equal((await form('revoke',{client_id,token:refreshed.refresh_token})).status,200);
    assert.equal((await rpc(ta.access_token)).status,401);assert.equal(await profile(tb.access_token),'13800000002');
    for(const table of ['users','accounts','bindings'])assert.equal(store.db.prepare('select count(*) n from '+table).get().n,0);
    const rows=JSON.stringify(store.db.prepare('select * from oauth').all());
    for(const sensitive of ['13800000001','13800000002','example-private-password'])assert.ok(!rows.includes(sensitive));
  } finally {app.locals.closeSchool();await new Promise(r=>server.close(r));store.close();}
});
