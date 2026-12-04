import express from 'express';
import {rateLimit} from 'express-rate-limit';
import {randomUUID} from 'node:crypto';
import {resolve} from 'node:path';
import {Server} from '@modelcontextprotocol/sdk/server/index.js';
import {StreamableHTTPServerTransport} from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import {ListToolsRequestSchema,CallToolRequestSchema,ListResourcesRequestSchema,ListResourceTemplatesRequestSchema,ReadResourceRequestSchema} from '@modelcontextprotocol/sdk/types.js';
import {authorizationHandler} from '@modelcontextprotocol/sdk/server/auth/handlers/authorize.js';
import {tokenHandler} from '@modelcontextprotocol/sdk/server/auth/handlers/token.js';
import {clientRegistrationHandler} from '@modelcontextprotocol/sdk/server/auth/handlers/register.js';
import {revocationHandler} from '@modelcontextprotocol/sdk/server/auth/handlers/revoke.js';
import {createOAuthMetadata} from '@modelcontextprotocol/sdk/server/auth/router.js';
import {BindingProvider,registerContext} from './provider.mjs';
import {diagnostic,tokenDiagnostics} from './diagnostics.mjs';
import {connectionName,connectionIcon,detectPlatform} from './branding.mjs';
import {sendAuthorizationRedirect} from './redirect.mjs';
import {now,random,hash,passwordHash,passwordMatches} from './store.mjs';
import {catalog,check,cleanText,credentialsFor} from './catalog.mjs';

const cookieName='mcp_center_session';

export function createApp({store,pool,origin,render,attachments,staticDir,secure=true,registrationEnabled=false,log=diagnostic}){
 const app=express();app.disable('x-powered-by');app.set('trust proxy','loopback');
 app.use((req,res,next)=>{res.set({'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});next();});
 app.get('/center/healthz',(_req,res)=>res.json({ok:true}));

 const api=express.Router();
 api.use(express.json({limit:'300kb'}));
 api.use((req,res,next)=>{
  res.set('Cache-Control','no-store');
  const cookies=Object.fromEntries((req.get('cookie')||'').split(';').map(v=>v.trim().split('=')));
  req.sessionToken=cookies[cookieName];
  req.user=store.session(req.sessionToken);
  if(!['GET','HEAD','OPTIONS'].includes(req.method)&&(req.get('origin')!==origin||!req.is('application/json'))){
   return res.status(403).json({error:'请求来源无效，请刷新页面'});
  }
  next();
 });

 const authLimit=rateLimit({windowMs:15*60000,limit:20,message:{error:'尝试过于频繁，请稍后再试'}});
 const registrationLimit=rateLimit({windowMs:3600000,limit:6,message:{error:'注册过于频繁，请稍后再试'}});
 const cookie=(res,token)=>res.cookie(cookieName,token,{httpOnly:true,secure,sameSite:'lax',path:'/center',maxAge:7*86400*1000});

 api.get('/session',(req,res)=>res.json({user:req.user,registrationEnabled}));
 api.post('/register',(_req,res,next)=>registrationEnabled?next():res.status(403).json({error:'注册已关闭'}));
 api.post('/register',registrationLimit,async(req,res)=>{
  const username=cleanText(req.body.username,3,32).toLowerCase(),password=req.body.password;
  check(/^[a-z0-9_-]+$/.test(username),'用户名使用 3–32 位字母、数字、下划线或短横线');
  check(typeof password==='string'&&password.length>=12&&password.length<=128,'密码需为 12–128 位');
  check(store.db.prepare('SELECT COUNT(*) n FROM users').get().n<500,'注册名额已满',503);
  check(!store.db.prepare('SELECT id FROM users WHERE username=?').get(username),'用户名不可用',409);
  const user=await store.createUser(username,password);
  cookie(res,store.newSession(user.id));
  store.event(user.id,'注册账号',username);
  res.status(201).json({user});
 });

 api.post('/login',authLimit,async(req,res)=>{
  const username=cleanText(req.body.username,1,32).toLowerCase(),password=String(req.body.password||'');
  check(password.length<=128,'账号或密码不正确',401);
  const record=store.db.prepare('SELECT * FROM users WHERE username=?').get(username);
  const valid=await passwordMatches(password,record?.password||'00000000000000000000000000000000:0000000000000000000000000000000000000000000000000000000000000000');
  check(record&&valid,'账号或密码不正确',401);
  cookie(res,store.newSession(record.id));
  res.json({user:store.user(record.id)});
 });

 api.use((req,res,next)=>req.user?next():res.status(401).json({error:'请先登录'}));

 api.post('/logout',(req,res)=>{
  store.db.prepare('DELETE FROM sessions WHERE key=?').run(hash(req.sessionToken));
  res.clearCookie(cookieName,{path:'/center',httpOnly:true,secure,sameSite:'lax'}).json({ok:true});
 });

 api.post('/password',authLimit,async(req,res)=>{
  const user=store.db.prepare('SELECT password FROM users WHERE id=?').get(req.user.id);
  check(await passwordMatches(String(req.body.current||''),user.password),'当前密码不正确',401);
  check(typeof req.body.password==='string'&&req.body.password.length>=12&&req.body.password.length<=128,'密码需为 12–128 位');
  store.db.prepare('UPDATE users SET password=? WHERE id=?').run(await passwordHash(req.body.password),req.user.id);
  store.db.prepare('DELETE FROM sessions WHERE user_id=?').run(req.user.id);
  cookie(res,store.newSession(req.user.id));
  store.event(req.user.id,'修改登录密码',req.user.username);
  res.json({ok:true});
 });

 // Isolated tenant account provisioning (admin only; never exposes tenant credentials)
 api.get('/users',(req,res)=>{
  check(req.user.admin,'需要管理员权限',403);
  res.json({users:store.listUsers()});
 });
 api.post('/users',async(req,res)=>{
  check(req.user.admin,'需要管理员权限',403);
  const username=cleanText(req.body.username,3,32).toLowerCase();
  check(/^[a-z0-9_-]+$/.test(username),'用户名使用 3–32 位字母、数字、下划线或短横线');
  check(store.db.prepare('SELECT COUNT(*) n FROM users').get().n<500,'用户数量已达上限',503);
  check(!store.db.prepare('SELECT id FROM users WHERE username=?').get(username),'用户名已存在',409);
  const supplied=typeof req.body.password==='string'&&req.body.password.trim()?req.body.password:'';
  if(supplied)check(supplied.length>=12&&supplied.length<=128,'初始密码需为 12–128 位');
  const password=supplied||random().slice(0,20);
  const created=await store.createUser(username,password,false);
  store.event(req.user.id,'创建成员账号',username);
  res.status(201).json({user:created,password});
 });
 api.post('/users/:id/password',async(req,res)=>{
  check(req.user.admin,'需要管理员权限',403);
  const target=store.user(req.params.id);
  check(target,'用户不存在',404);
  check(target.id!==req.user.id&&!target.admin,'请通过个人菜单修改管理员密码');
  const password=random().slice(0,20);
  store.db.prepare('UPDATE users SET password=? WHERE id=?').run(await passwordHash(password),target.id);
  store.db.prepare('DELETE FROM sessions WHERE user_id=?').run(target.id);
  store.event(req.user.id,'重置成员密码',target.username);
  res.json({password});
 });
 api.delete('/users/:id',(req,res)=>{
  check(req.user.admin,'需要管理员权限',403);
  const target=store.user(req.params.id);
  check(target,'用户不存在',404);
  check(target.id!==req.user.id&&!target.admin,'不能删除管理员账号');
  const snap=store.snapshot(target.id);
  for(const b of snap.bindings){
   if(!b.legacy){
    store.db.prepare('DELETE FROM oauth WHERE binding=?').run(b.id);
    pool.stop?.(b.id);
    pool.discard?.({...b,user_id:target.id});
   }
  }
  for(const a of snap.accounts)pool.stopForAccount?.(a.id);
  store.db.exec('BEGIN');
  try{
   store.db.prepare('DELETE FROM sessions WHERE user_id=?').run(target.id);
   store.db.prepare('DELETE FROM bindings WHERE user_id=?').run(target.id);
   store.db.prepare('DELETE FROM legacy_bindings WHERE user_id=?').run(target.id);
   store.db.prepare('DELETE FROM accounts WHERE user_id=?').run(target.id);
   store.db.prepare('DELETE FROM events WHERE user_id=?').run(target.id);
   store.db.prepare('DELETE FROM users WHERE id=?').run(target.id);
   store.db.exec('COMMIT');
  }catch(e){store.db.exec('ROLLBACK');throw e;}
  store.event(req.user.id,'删除成员账号',target.username);
  res.json({ok:true});
 });

 api.get('/data',(req,res)=>res.json(store.snapshot(req.user.id)));
 api.put('/legacy-bindings/:id',(req,res)=>{
  const b=store.legacyBinding(req.params.id,req.user.id);
  check(b,'连接不存在',404);
  const label=cleanText(req.body.label,1,60),icon=req.body.icon===undefined?b.icon:connectionIcon(req.body.icon);
  store.db.prepare('UPDATE legacy_bindings SET label=?,icon=? WHERE id=? AND user_id=?').run(label,icon,b.id,req.user.id);
  store.event(req.user.id,'编辑旧连接',label);
  res.json(store.legacyBinding(b.id,req.user.id));
 });

 api.post('/accounts',(req,res)=>{
  const service=cleanText(req.body.service),label=cleanText(req.body.label,1,60);
  check(catalog[service],'未知服务');
  check(store.db.prepare('SELECT COUNT(*) n FROM accounts WHERE user_id=?').get(req.user.id).n<25,'每个用户最多添加 25 个账号');
  const {identity,credentials}=credentialsFor(service,req.body.credentials);
  res.status(201).json(store.createAccount(req.user.id,service,label,identity,credentials));
 });
 api.put('/accounts/:id',(req,res)=>{
  const account=store.account(req.user.id,req.params.id);
  check(account,'账号不存在',404);
  const label=cleanText(req.body.label,1,60);
  const {identity,credentials}=credentialsFor(account.service,req.body.credentials);
  store.db.prepare('UPDATE accounts SET label=?,identity=?,secret=?,version=version+1,verified=0 WHERE id=? AND user_id=?').run(label,identity,store.seal(credentials,req.user.id,account.id),account.id,req.user.id);
  pool.stopForAccount(account.id);
  for(const b of store.snapshot(req.user.id).bindings)if(b.accounts.includes(account.id))pool.discard?.({...b,user_id:req.user.id});
  store.event(req.user.id,'更新账号',label);
  res.json(store.account(req.user.id,account.id));
 });
 api.delete('/accounts/:id',(req,res)=>{
  const account=store.account(req.user.id,req.params.id);
  check(account,'账号不存在',404);
  for(const b of store.snapshot(req.user.id).bindings){
   if(b.accounts.includes(account.id)){
    store.db.prepare('UPDATE bindings SET revoked=1 WHERE id=?').run(b.id);
    store.db.prepare('DELETE FROM oauth WHERE binding=?').run(b.id);
    pool.stop(b.id);
    pool.discard?.({...b,user_id:req.user.id});
   }
  }
  pool.stopForAccount(account.id);
  store.db.prepare('DELETE FROM accounts WHERE id=? AND user_id=?').run(account.id,req.user.id);
  store.event(req.user.id,'删除账号',account.label);
  res.json({ok:true});
 });
 api.post('/accounts/:id/verify',rateLimit({windowMs:60000,limit:10,message:{error:'检查过于频繁，请稍后重试'}}),async(req,res)=>{
  const account=store.account(req.user.id,req.params.id);
  check(account,'账号不存在',404);
  const binding={id:'verify-'+account.id,user_id:req.user.id,service:account.service,accounts:[account.id]};
  try{
   let result;
   if(account.service==='mailbridge')result=await pool.call(binding,'tools/call',{name:'mail_list_folders',arguments:{account:account.id}});
   else if(account.service==='xuexitong')result=await pool.call(binding,'tools/call',{name:'get_profile',arguments:{}});
   else if(account.service==='momo')result=await pool.call(binding,'tools/call',{name:'maimemo_get_study_progress',arguments:{}});
   else result=await pool.call(binding,'tools/list');
   check(result&&!result.isError&&!JSON.stringify(result).includes('登录失败'),'凭据或连接验证失败，请检查填写内容',422);
   store.db.prepare('UPDATE accounts SET verified=? WHERE id=? AND user_id=?').run(now(),account.id,req.user.id);
   store.event(req.user.id,'检查账号',account.label);
   res.json({ok:true,kind:['mailbridge','xuexitong','momo'].includes(account.service)?'account':'service'});
  }finally{
   pool.stop(binding.id);
   pool.discard?.(binding);
  }
 });

 // Generalized multi-account pairing across all MCP services within the current user's tenant
 api.post('/bindings',async(req,res)=>{
  const service=cleanText(req.body.service),client=typeof req.body.client==='string'&&req.body.client.trim()?cleanText(req.body.client,1,40):'通用',label=cleanText(req.body.label,1,60),ids=req.body.accounts;
  check(catalog[service],'未知服务');
  check(Array.isArray(ids)&&ids.length>0&&ids.length<=10&&new Set(ids).size===ids.length,'请选择要配对的账号');
  check(ids.every(id=>typeof id==='string'&&store.account(req.user.id,id)?.service===service),'账号不属于当前用户或服务',403);
  check(store.db.prepare('SELECT COUNT(*) n FROM bindings WHERE user_id=? AND revoked=0').get(req.user.id).n<40,'最多保留 40 条有效连接');
  const icon=connectionIcon(req.body.icon),id=randomUUID(),password=random();
  store.db.prepare('INSERT INTO bindings(id,user_id,service,label,client,accounts,password,created) VALUES (?,?,?,?,?,?,?,?)').run(id,req.user.id,service,label,client,JSON.stringify(ids),await passwordHash(password),now());
  store.db.prepare('UPDATE bindings SET icon=? WHERE id=?').run(icon,id);
  store.event(req.user.id,'创建连接',label);
  res.status(201).json({binding:store.publicBinding(store.binding(id,req.user.id)),password});
 });
 api.put('/bindings/:id',(req,res)=>{
  const b=store.binding(req.params.id,req.user.id);
  check(b&&!b.revoked,'连接不存在或已撤销',404);
  const label=cleanText(req.body.label,1,60),icon=req.body.icon===undefined?b.icon:connectionIcon(req.body.icon);
  store.db.prepare('UPDATE bindings SET label=?,icon=? WHERE id=? AND user_id=?').run(label,icon,b.id,req.user.id);
  store.event(req.user.id,'编辑连接',label);
  res.json(store.publicBinding(store.binding(b.id,req.user.id)));
 });
 api.post('/bindings/:id/password',async(req,res)=>{
  const b=store.binding(req.params.id,req.user.id);
  check(b&&!b.revoked,'连接不存在或已撤销',404);
  const password=random();
  store.db.prepare("UPDATE bindings SET password=?,clients='[]' WHERE id=?").run(await passwordHash(password),b.id);
  store.db.prepare('DELETE FROM oauth WHERE binding=?').run(b.id);
  pool.stop(b.id);
  pool.discard?.({...b,user_id:req.user.id});
  store.event(req.user.id,'重置连接密码',b.label);
  res.json({password});
 });
 api.delete('/bindings/:id',(req,res)=>{
  const b=store.binding(req.params.id,req.user.id);
  check(b,'连接不存在',404);
  store.db.prepare('UPDATE bindings SET revoked=1 WHERE id=?').run(b.id);
  store.db.prepare('DELETE FROM oauth WHERE binding=?').run(b.id);
  pool.stop(b.id);
  pool.discard?.({...b,user_id:req.user.id});
  store.event(req.user.id,'撤销连接',b.label);
  res.json({ok:true});
 });
 api.post('/bindings/:id/token',(req,res)=>{
  const b=store.binding(req.params.id,req.user.id);
  check(b&&!b.revoked,'连接不存在或已撤销',404);
  const token=random(),p=new BindingProvider({store,id:b.id,origin,render});
  p.put('access',hash(token),{owner:b.user_id,binding:b.id,clientId:'personal',resource:p.resource,scopes:[catalog[b.service].scope],expiresAt:now()+90*86400},now()+90*86400);
  store.event(req.user.id,'生成访问令牌',b.label);
  res.json({token,expiresAt:now()+90*86400});
 });

 app.use('/center/api',api);

 const oauthCache=new Map();
 if(attachments)app.get('/connect/:id/downloads/:token',(req,res)=>attachments.serve(req,res));
 const approvalLimit=rateLimit({windowMs:15*60000,limit:20,message:{error:'授权尝试过于频繁'}});

 function providerFor(id){
  check(/^[a-f0-9-]{36}$/.test(id),'连接不存在',404);
  const b=store.binding(id);
  check(b&&!b.revoked&&b.accounts.length>0,'连接不存在或已撤销',404);
  return new BindingProvider({store,id,origin,render});
 }
 function metadata(p){
  const data=createOAuthMetadata({provider:p,issuerUrl:new URL(p.issuer),scopesSupported:[catalog[p.binding().service].scope,'offline_access']});
  for(const [key,suffix]of Object.entries({authorization_endpoint:'authorize',token_endpoint:'token',registration_endpoint:'register',revocation_endpoint:'revoke'}))data[key]=p.issuer+'/oauth/'+suffix;
  data.authorization_response_iss_parameter_supported=true;
  return data;
 }
 function resourceMetadata(p){
  return {resource:p.resource,authorization_servers:[p.issuer],bearer_methods_supported:['header'],scopes_supported:[catalog[p.binding().service].scope]};
 }

 const wellKnownCors=(req,res,next)=>{
  res.set({'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, OPTIONS','Access-Control-Allow-Headers':'MCP-Protocol-Version, Content-Type, Accept','Cache-Control':'no-store'});
  if(req.method==='OPTIONS')return res.status(204).end();
  next();
 };
 for(const route of ['/.well-known/oauth-authorization-server/connect/:id','/.well-known/openid-configuration/connect/:id','/connect/:id/.well-known/oauth-authorization-server','/connect/:id/.well-known/openid-configuration']){
  app.options(route,wellKnownCors);
  app.get(route,wellKnownCors,(req,res)=>res.json(metadata(providerFor(req.params.id))));
 }
 for(const route of ['/.well-known/oauth-protected-resource/connect/:id/mcp','/connect/:id/.well-known/oauth-protected-resource','/connect/:id/mcp/.well-known/oauth-protected-resource']){
  app.options(route,wellKnownCors);
  app.get(route,wellKnownCors,(req,res)=>res.json(resourceMetadata(providerFor(req.params.id))));
 }

 app.use('/connect/:id',rateLimit({windowMs:60000,limit:120,message:{error:'请求过于频繁'}}),(req,res,next)=>{
  req.provider=providerFor(req.params.id);
  next();
 });
 app.use('/connect/:id/oauth',(req,res,next)=>{
  const p=req.provider;
  let router=oauthCache.get(p.id);
  if(!router){
   router=express.Router();
   router.use('/authorize',authorizationHandler({provider:p,rateLimit:false}));
   router.use('/register',(req,_res,next)=>registerContext.run({userAgent:req.get('user-agent')||''},next),clientRegistrationHandler({clientsStore:p.clientsStore,clientSecretExpirySeconds:0,rateLimit:false}));
   router.use('/token',tokenDiagnostics(log),tokenHandler({provider:p,rateLimit:false}));
   router.use('/revoke',revocationHandler({provider:p,rateLimit:false}));
   router.post('/approve',approvalLimit,express.urlencoded({extended:false,limit:'16kb'}),async(req,res)=>{
    const result=await p.approve(String(req.body.request||''),String(req.body.password||''));
    res.set('Cache-Control','no-store');
    if(req.get('x-mcp-approval')==='json'){
     if(result.error)return res.status(result.error==='password_incorrect'?401:400).json({error:result.error});
     return res.json({redirect:result.redirect});
    }
    if(result.error)return p.renderPage(String(req.body.request||''),res.status(result.error==='password_incorrect'?401:400),result.error);
    return sendAuthorizationRedirect(req,res,result.redirect);
   });
   if(oauthCache.size>1000)oauthCache.delete(oauthCache.keys().next().value);
   oauthCache.set(p.id,router);
  }
  router(req,res,next);
 });

 app.all('/connect/:id/mcp',express.json({limit:'2mb'}),async(req,res)=>{
  const p=req.provider,b=p.binding();
  const token=/^Bearer\s+(\S+)$/i.exec(req.get('authorization')||'')?.[1];
  try{
   await p.verifyAccessToken(token||'');
  }catch{
   const reason=token?'invalid_or_expired_token':req.get('authorization')?'malformed_authorization':'missing_token';
   log({event:'mcp_auth_denied',binding:b.id,service:b.service,reason});
   const metadata=`resource_metadata="${origin}/.well-known/oauth-protected-resource/connect/${b.id}/mcp"`,scope=`scope="${catalog[b.service].scope}"`;
   const challenge=token?`Bearer error="invalid_token", error_description="The access token is expired or invalid", ${scope}, ${metadata}`:`Bearer ${scope}, ${metadata}`;
   return res.status(401).set({'WWW-Authenticate':challenge,'Cache-Control':'no-store'}).json({error:token?'invalid_token':'unauthorized'});
  }
  if(req.method!=='POST')return res.status(405).set('Allow','POST').json({error:'method_not_allowed'});
  const initMsg=Array.isArray(req.body)?req.body.find(m=>m?.method==='initialize'):req.body?.method==='initialize'?req.body:null;
  if(initMsg){
   const mcpClient=detectPlatform({clientName:initMsg.params?.clientInfo?.name,userAgent:req.get('user-agent')||''});
   if(mcpClient)store.recordClient(b.id,mcpClient);
  }
  const pairedLabels=b.accounts.map(aid=>store.account(b.user_id,aid)?.label).filter(Boolean);
  const multiHint=pairedLabels.length>1?` Paired accounts: ${pairedLabels.join(', ')} (default: ${pairedLabels[0]}). Pass the optional "account" argument to select a specific account.`:'';
  const server=new Server(
   {name:connectionName(b),version:'2.0.0',...(b.icon?{icons:[{src:b.icon,mimeType:'image/png'}]}:{})},
   {capabilities:{tools:{},resources:{}},instructions:'Only the accounts paired with this connection are available. Ask for explicit confirmation before destructive actions or sending messages.'+multiHint},
  );
  for(const [schema,method]of [[ListToolsRequestSchema,'tools/list'],[CallToolRequestSchema,'tools/call'],[ListResourcesRequestSchema,'resources/list'],[ListResourceTemplatesRequestSchema,'resources/templates/list'],[ReadResourceRequestSchema,'resources/read']]){
   server.setRequestHandler(schema,async request=>{
    const current=store.binding(b.id);
    check(current&&!current.revoked,'连接已撤销',403);
    const imageOnly=b.service==='transcriptor'&&method==='tools/call'&&request.params?.name==='get_video_frame_image';
    const params=imageOnly?{...request.params,name:'get_video_frame'}:request.params;
    const started=Date.now(),requestId=randomUUID();
    let result;
    try{
     result=await pool.call(current,method,params);
     if(attachments)result=await attachments.transform(current,method,params,result);
     log({event:'mcp_operation',requestId,binding:b.id,service:b.service,method,...(method==='tools/call'&&/^[A-Za-z0-9_-]{1,80}$/.test(params?.name)?{tool:params.name}:{}),ms:Date.now()-started,outcome:result?.isError?'tool_error':'success'});
    }catch(error){
     log({event:'mcp_operation',requestId,binding:b.id,service:b.service,method,ms:Date.now()-started,outcome:'error',status:error.status||500});
     throw error;
    }
    if(imageOnly)delete result.structuredContent;
    if(method==='tools/list'&&b.service==='transcriptor'){
     const frame=result.tools.find(t=>t.name==='get_video_frame');
     if(frame)result.tools.push({name:'get_video_frame_image',description:'Capture a video frame as standard MCP image content for visual analysis. Use when the client shows only frame metadata.',inputSchema:frame.inputSchema,annotations:frame.annotations});
    }
    store.db.prepare('UPDATE bindings SET last_used=? WHERE id=?').run(now(),p.id);
    if(method==='tools/list')for(const tool of result.tools){tool.securitySchemes=[{type:'oauth2',scopes:[catalog[b.service].scope]}];}
    return result;
   });
  }
  const transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});
  res.on('close',()=>{void transport.close();void server.close();});
  await server.connect(transport);
  await transport.handleRequest(req,res,req.body);
 });

 if(staticDir){
  app.use('/center',express.static(resolve(staticDir),{index:'index.html',dotfiles:'deny',setHeaders:res=>res.set('Cache-Control','no-cache')}));
  app.get('/',(_req,res)=>res.redirect('/center/'));
 }
 app.use((error,_req,res,_next)=>{
  if(res.headersSent)return res.end();
  const status=error.status||500;
  res.status(status).json({error:status<500?error.message:'服务暂时不可用，请稍后重试'});
 });
 return app;
}
