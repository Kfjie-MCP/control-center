import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash,randomBytes} from 'node:crypto';
import {Store} from '../server/store.mjs';
import {createApp} from '../server/app.mjs';
import {resolvePairedAccount,withMultiAccountSchema} from '../server/workers.mjs';

test('isolated member provisioning and multi-account pairing across MCP services',async()=>{
 const store=new Store(':memory:',randomBytes(32)),routed=[];
 const pool={
  stop(){},
  stopForAccount(){},
  discard(){},
  async call(binding,method,params){
   const accounts=binding.accounts.map(id=>store.account(binding.user_id,id,true));
   const baseTools=[{name:'get_profile',description:'Profile',inputSchema:{type:'object',properties:{}}}];
   if(method==='tools/list')return {tools:withMultiAccountSchema(baseTools,accounts)};
   const chosen=resolvePairedAccount(accounts,params?.arguments?.account);
   routed.push({user:binding.user_id,service:binding.service,account:chosen.label});
   return {content:[{type:'text',text:`${chosen.label}:${chosen.identity}`}],isError:false};
  },
 };

 let app;
 const server=createServer((req,res)=>app(req,res));
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 app=createApp({store,pool,origin,secure:false,registrationEnabled:false,render:(res,ctx)=>res.json(ctx),log:()=>{}});

 const req=async(path,{method='GET',body,cookie,token}={})=>{
  const r=await fetch(origin+path,{
   method,
   headers:{
    Origin:origin,
    Accept:'application/json, text/event-stream',
    ...(cookie?{Cookie:cookie}:{}),
    ...(token?{Authorization:'Bearer '+token}:{}),
    ...(body!==undefined?{'Content-Type':'application/json'}:{}),
   },
   body:body!==undefined?JSON.stringify(body):undefined,
  });
  const text=await r.text();
  let data;try{data=JSON.parse(text);}catch{data=text;}
  return {status:r.status,data,headers:r.headers};
 };

 try{
  const admin=await store.createUser('kfjie','admin-long-password-123',true);
  const adminCookie='mcp_center_session='+store.newSession(admin.id);

  // Admin provisions an isolated member account while public registration stays closed
  assert.equal((await req('/center/api/register',{method:'POST',body:{username:'outsider',password:'outsider-pass-123'}})).status,403);
  const createdMember=await req('/center/api/users',{method:'POST',cookie:adminCookie,body:{username:'member_one'}});
  assert.equal(createdMember.status,201);
  assert.equal(createdMember.data.user.admin,false);
  assert.ok(createdMember.data.password.length>=12);

  // Member signs in with provisioned initial password and cannot access admin user management
  const memberLogin=await req('/center/api/login',{method:'POST',body:{username:'member_one',password:createdMember.data.password}});
  assert.equal(memberLogin.status,200);
  const memberCookie=memberLogin.headers.get('set-cookie').split(';')[0];
  assert.equal((await req('/center/api/users',{cookie:memberCookie})).status,403);

  // Admin creates multiple Xuexitong accounts and multiple Momo accounts under their own tenant
  const x1=(await req('/center/api/accounts',{method:'POST',cookie:adminCookie,body:{service:'xuexitong',label:'学习通 1',credentials:{phone:'13800000001',password:'pass-a'}}})).data;
  const x2=(await req('/center/api/accounts',{method:'POST',cookie:adminCookie,body:{service:'xuexitong',label:'学习通 2',credentials:{phone:'13800000002',password:'pass-b'}}})).data;
  const m1=(await req('/center/api/accounts',{method:'POST',cookie:adminCookie,body:{service:'momo',label:'墨墨 1',credentials:{token:'momo-secret-token-alpha-1234'}}})).data;
  const m2=(await req('/center/api/accounts',{method:'POST',cookie:adminCookie,body:{service:'momo',label:'墨墨 2',credentials:{token:'momo-secret-token-beta-5678'}}})).data;

  // Member creates their own Xuexitong account; strict tenant isolation blocks cross-tenant visibility & binding
  const mx=(await req('/center/api/accounts',{method:'POST',cookie:memberCookie,body:{service:'xuexitong',label:'成员账号',credentials:{phone:'13900000099',password:'pass-m'}}})).data;
  const memberSnap=await req('/center/api/data',{cookie:memberCookie});
  assert.deepEqual(memberSnap.data.accounts.map(a=>a.id),[mx.id]);
  assert.equal((await req('/center/api/bindings',{method:'POST',cookie:memberCookie,body:{service:'xuexitong',client:'ChatGPT',label:'越权尝试',accounts:[x1.id]}})).status,403);

  // Generalized multi-account pairing works for both Xuexitong and Momo
  const multiStudy=await req('/center/api/bindings',{method:'POST',cookie:adminCookie,body:{service:'xuexitong',label:'学习通',accounts:[x1.id,x2.id]}});
  assert.equal(multiStudy.status,201);
  const multiMomo=await req('/center/api/bindings',{method:'POST',cookie:adminCookie,body:{service:'momo',label:'墨墨',accounts:[m1.id,m2.id]}});
  assert.equal(multiMomo.status,201);

  const memberBinding=await req('/center/api/bindings',{method:'POST',cookie:memberCookie,body:{service:'xuexitong',label:'学习通',accounts:[mx.id]}});
  assert.equal(memberBinding.status,201);

  // Verify MCP instructions, dynamic account schema injection, and per-call account switching
  const studyToken=(await req('/center/api/bindings/'+multiStudy.data.binding.id+'/token',{method:'POST',cookie:adminCookie,body:{}})).data.token;
  const studyPath='/connect/'+multiStudy.data.binding.id+'/mcp';
  const initRes=await req(studyPath,{method:'POST',token:studyToken,body:{jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'test',version:'1'}}}});
  assert.match(initRes.data.result.instructions,/学习通 1, 学习通 2/);

  const listRes=await req(studyPath,{method:'POST',token:studyToken,body:{jsonrpc:'2.0',id:2,method:'tools/list',params:{}}});
  assert.match(listRes.data.result.tools[0].inputSchema.properties.account.description,/学习通 1 \/ 学习通 2/);

  const defaultCall=await req(studyPath,{method:'POST',token:studyToken,body:{jsonrpc:'2.0',id:3,method:'tools/call',params:{name:'get_profile',arguments:{}}}});
  assert.equal(defaultCall.data.result.content[0].text,'学习通 1:13800000001');

  const secondCall=await req(studyPath,{method:'POST',token:studyToken,body:{jsonrpc:'2.0',id:4,method:'tools/call',params:{name:'get_profile',arguments:{account:'学习通 2'}}}});
  assert.equal(secondCall.data.result.content[0].text,'学习通 2:13800000002');

  // Cannot select an account belonging to another tenant
  const illegalCall=await req(studyPath,{method:'POST',token:studyToken,body:{jsonrpc:'2.0',id:5,method:'tools/call',params:{name:'get_profile',arguments:{account:'成员账号'}}}});
  assert.ok(illegalCall.data.error);
  assert.match(illegalCall.data.error.message,/未在此连接中找到账号/);

  // Single-account binding keeps clean schema without redundant account selector
  const memberToken=(await req('/center/api/bindings/'+memberBinding.data.binding.id+'/token',{method:'POST',cookie:memberCookie,body:{}})).data.token;
  const singleList=await req('/connect/'+memberBinding.data.binding.id+'/mcp',{method:'POST',token:memberToken,body:{jsonrpc:'2.0',id:6,method:'tools/list',params:{}}});
  assert.equal(singleList.data.result.tools[0].inputSchema.properties.account,undefined);

  // Admin resets member password (encrypted accounts stay intact), then removes member cleanly
  const resetRes=await req('/center/api/users/'+createdMember.data.user.id+'/password',{method:'POST',cookie:adminCookie,body:{}});
  assert.equal(resetRes.status,200);
  assert.equal((await req('/center/api/data',{cookie:memberCookie})).status,401);
  const relogin=await req('/center/api/login',{method:'POST',body:{username:'member_one',password:resetRes.data.password}});
  assert.equal(relogin.status,200);

  assert.equal((await req('/center/api/users/'+createdMember.data.user.id,{method:'DELETE',cookie:adminCookie,body:{}})).status,200);
  assert.equal((await req('/connect/'+memberBinding.data.binding.id+'/mcp',{method:'POST',token:memberToken,body:{jsonrpc:'2.0',id:7,method:'tools/list',params:{}}})).status,404);
  assert.equal((await req(studyPath,{method:'POST',token:studyToken,body:{jsonrpc:'2.0',id:8,method:'tools/call',params:{name:'get_profile',arguments:{account:'学习通 2'}}}})).status,200);
 }finally{
  await new Promise(r=>server.close(r));
  store.close();
 }
});

test('universal MCP link automatically identifies platforms across OAuth redirect_uri, User-Agent, custom schemes, and MCP initialize',async()=>{
 const store=new Store(':memory:',randomBytes(32));
 const pool={stop(){},stopForAccount(){},discard(){},async call(){return {tools:[]};}};
 let app;
 const server=createServer((req,res)=>app(req,res));
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 app=createApp({store,pool,origin,secure:false,registrationEnabled:false,render:(res,ctx)=>res.json(ctx),log:()=>{}});

 const req=async(path,{method='GET',body,form=false,cookie,token,userAgent,approvalJson=false}={})=>{
  const r=await fetch(origin+path,{
   method,
   redirect:'manual',
   headers:{
    Origin:origin,
    Accept:'application/json, text/event-stream',
    ...(userAgent?{'User-Agent':userAgent}:{}),
    ...(approvalJson?{'X-MCP-Approval':'json'}:{}),
    ...(cookie?{Cookie:cookie}:{}),
    ...(token?{Authorization:'Bearer '+token}:{}),
    ...(body!==undefined?{'Content-Type':form?'application/x-www-form-urlencoded':'application/json'}:{}),
   },
   body:body!==undefined?(form?new URLSearchParams(body):JSON.stringify(body)):undefined,
  });
  const text=await r.text();
  let data;try{data=JSON.parse(text);}catch{data=text;}
  return {status:r.status,data,headers:r.headers};
 };

 try{
  const admin=await store.createUser('kfjie','admin-long-password-123',true);
  const cookie='mcp_center_session='+store.newSession(admin.id);
  const acc=(await req('/center/api/accounts',{method:'POST',cookie,body:{service:'mailbridge',label:'主邮箱',credentials:{email:'a@example.com',provider:'qq',password:'secret-pass'}}})).data;

  // 1. Create a universal binding without pre-selecting any target platform
  const created=await req('/center/api/bindings',{method:'POST',cookie,body:{service:'mailbridge',label:'通用邮箱连接',accounts:[acc.id]}});
  assert.equal(created.status,201);
  assert.equal(created.data.binding.client,'通用');
  assert.deepEqual(created.data.binding.clients,[]);

  const basePath='/connect/'+created.data.binding.id;
  const resource=origin+basePath+'/mcp';
  const pkce=()=>{
   const verifier=randomBytes(32).toString('base64url');
   return {verifier,challenge:createHash('sha256').update(verifier).digest('base64url')};
  };

  // 2. ChatGPT connects to the universal link -> detected via redirect_uri + client_name
  const regChatGPT=await req(basePath+'/oauth/register',{
   method:'POST',
   body:{client_name:'OpenAI',redirect_uris:['https://chatgpt.com/connector_platform_oauth_redirect'],grant_types:['authorization_code','refresh_token'],response_types:['code'],token_endpoint_auth_method:'none'},
  });
  const p1=pkce();
  const authChatGPT=await req(basePath+'/oauth/authorize?'+new URLSearchParams({
   response_type:'code',client_id:regChatGPT.data.client_id,redirect_uri:'https://chatgpt.com/connector_platform_oauth_redirect',scope:'mail:full',resource,code_challenge:p1.challenge,code_challenge_method:'S256',state:'s1',
  }));
  assert.equal(authChatGPT.data.clientName,'ChatGPT');
  assert.equal(authChatGPT.data.platformName,'ChatGPT');

  // Unauthenticated /authorize has not polluted binding.clients yet
  assert.deepEqual((await req('/center/api/data',{cookie})).data.bindings[0].clients,[]);

  const approveChatGPT=await req(basePath+'/oauth/approve',{method:'POST',form:true,approvalJson:true,body:{request:authChatGPT.data.request,password:created.data.password}});
  const code1=new URL(approveChatGPT.data.redirect).searchParams.get('code');
  const tok1=await req(basePath+'/oauth/token',{method:'POST',form:true,body:{grant_type:'authorization_code',client_id:regChatGPT.data.client_id,redirect_uri:'https://chatgpt.com/connector_platform_oauth_redirect',code:code1,code_verifier:p1.verifier,resource}});
  assert.equal(tok1.status,200);
  assert.deepEqual((await req('/center/api/data',{cookie})).data.bindings[0].clients,['ChatGPT']);

  // 3. Claude Code connects to the SAME universal link via localhost + User-Agent (no client_name)
  const regClaudeCode=await req(basePath+'/oauth/register',{
   method:'POST',
   userAgent:'claude-code/1.0.28 node/22.0',
   body:{redirect_uris:['http://127.0.0.1:43123/callback'],grant_types:['authorization_code','refresh_token'],response_types:['code'],token_endpoint_auth_method:'none'},
  });
  const p2=pkce();
  const authClaudeCode=await req(basePath+'/oauth/authorize?'+new URLSearchParams({
   response_type:'code',client_id:regClaudeCode.data.client_id,redirect_uri:'http://127.0.0.1:43123/callback',scope:'mail:full',resource,code_challenge:p2.challenge,code_challenge_method:'S256',
  }));
  assert.equal(authClaudeCode.data.clientName,'Claude Code');
  const approveCC=await req(basePath+'/oauth/approve',{method:'POST',form:true,approvalJson:true,body:{request:authClaudeCode.data.request,password:created.data.password}});
  const code2=new URL(approveCC.data.redirect).searchParams.get('code');
  assert.equal((await req(basePath+'/oauth/token',{method:'POST',form:true,body:{grant_type:'authorization_code',client_id:regClaudeCode.data.client_id,redirect_uri:'http://127.0.0.1:43123/callback',code:code2,code_verifier:p2.verifier,resource}})).status,200);
  assert.deepEqual((await req('/center/api/data',{cookie})).data.bindings[0].clients,['Claude Code','ChatGPT']);

  // 4. Cursor custom URI scheme (cursor://) works end-to-end
  const regCursor=await req(basePath+'/oauth/register',{
   method:'POST',
   body:{redirect_uris:['cursor://anysphere.cursor-mcp/oauth/callback'],grant_types:['authorization_code'],response_types:['code'],token_endpoint_auth_method:'none'},
  });
  const p3=pkce();
  const authCursor=await req(basePath+'/oauth/authorize?'+new URLSearchParams({
   response_type:'code',client_id:regCursor.data.client_id,redirect_uri:'cursor://anysphere.cursor-mcp/oauth/callback',scope:'mail:full',resource,code_challenge:p3.challenge,code_challenge_method:'S256',
  }));
  assert.equal(authCursor.data.clientName,'Cursor');
  const approveCursor=await req(basePath+'/oauth/approve',{method:'POST',form:true,approvalJson:true,body:{request:authCursor.data.request,password:created.data.password}});
  assert.match(approveCursor.data.redirect,/^cursor:\/\/anysphere\.cursor-mcp\/oauth\/callback\?/);

  // 5. Unknown localhost client falls back gracefully to 'MCP 客户端' on consent page, then identifies via MCP initialize
  const regAnon=await req(basePath+'/oauth/register',{
   method:'POST',
   userAgent:'node',
   body:{redirect_uris:['http://localhost:51234/cb'],grant_types:['authorization_code'],response_types:['code'],token_endpoint_auth_method:'none'},
  });
  const p4=pkce();
  const authAnon=await req(basePath+'/oauth/authorize?'+new URLSearchParams({
   response_type:'code',client_id:regAnon.data.client_id,redirect_uri:'http://localhost:51234/cb',scope:'mail:full',resource,code_challenge:p4.challenge,code_challenge_method:'S256',
  }));
  assert.equal(authAnon.data.clientName,'MCP 客户端');

  const pat=(await req('/center/api/bindings/'+created.data.binding.id+'/token',{method:'POST',cookie,body:{}})).data.token;
  await req(basePath+'/mcp',{method:'POST',token:pat,body:{jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'codex-mcp-client',version:'0.9.0'}}}});
  assert.deepEqual((await req('/center/api/data',{cookie})).data.bindings[0].clients,['Codex','Claude Code','ChatGPT']);

  // 6. Resetting password invalidates tokens and resets detected clients list
  await req('/center/api/bindings/'+created.data.binding.id+'/password',{method:'POST',cookie,body:{}});
  assert.deepEqual((await req('/center/api/data',{cookie})).data.bindings[0].clients,[]);
 }finally{
  await new Promise(r=>server.close(r));
  store.close();
 }
});
