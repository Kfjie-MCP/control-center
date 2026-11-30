import {randomUUID} from 'node:crypto';
import {InvalidTokenError} from '@modelcontextprotocol/sdk/server/auth/errors.js';
import {BindingProvider} from './provider.mjs';
import {hash, now, random} from './store.mjs';
import {check} from './catalog.mjs';

export const sharedSchoolId = 'xuexitong';
const consentPath = '/connect/xuexitong/oauth/approve';
const sessionLifetime = 30 * 86400;
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const workspace = id => ({id, user_id:'shared-school', service:'xuexitong', label:'学习通', accounts:[], sharedSchool:true});
const cookieName = request => 'cx_consent_' + hash(request).slice(0,20);

export class SchoolProvider extends BindingProvider {
  constructor({store, origin, pool}) {
    super({store, origin, id:sharedSchoolId});
    this.pool = pool;
    this.secure = new URL(origin).protocol === 'https:';
    this.pendingLogins = 0;
    this.attempts = new Map();
    store.db.exec('CREATE TABLE IF NOT EXISTS school_sessions(id TEXT PRIMARY KEY, expires INTEGER NOT NULL)');
    this.timer = setInterval(() => this.sweep(), 60000);
    this.timer.unref();
  }
  close() { clearInterval(this.timer); }
  sweep() {
    for (const {id} of this.store.db.prepare('SELECT id FROM school_sessions WHERE expires<=?').all(now())) this.discard(id);
    for (const [key,bucket] of this.attempts) if (bucket.until<=now()) this.attempts.delete(key);
  }
  discard(id) {
    this.pool.discard(workspace(id));
    this.store.db.prepare('DELETE FROM school_sessions WHERE id=?').run(id);
  }
  binding() { return {id:this.id, service:'xuexitong', label:'学习通'}; }
  tokenBinding(grant) {
    if (!grant?.binding || !this.store.db.prepare('SELECT 1 FROM school_sessions WHERE id=? AND expires>?').get(grant.binding, now())) throw new InvalidTokenError('学习通登录已过期，请重新连接');
    return workspace(grant.binding);
  }
  onAuthorized(grant) {
    this.tokenBinding(grant);
    this.store.db.prepare('UPDATE school_sessions SET expires=? WHERE id=?').run(now()+sessionLifetime,grant.binding);
  }
  async verifyAccessToken(token) {
    const grant = this.get('access',hash(token));
    if (!grant || grant.resource !== this.resource || grant.owner !== 'shared-school') throw new InvalidTokenError('Invalid access token');
    this.tokenBinding(grant);
    return {...grant,token};
  }
  async revokeToken(client, {token}) {
    for (const kind of ['access','refresh']) {
      const grant = this.get(kind,hash(token));
      if (grant?.clientId === client.client_id) this.discard(grant.binding);
    }
    await super.revokeToken(client,{token});
  }
  renderPage(request,res,error) {
    const grant = this.get('request',request);
    res.set({'Cache-Control':'no-store','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"});
    if (!grant) return res.status(400).type('text').send('授权已过期，请返回客户端重新连接。');
    const nonce = random();
    this.put('request',request,{...grant,browser:hash(nonce)},grant.expiresAt);
    res.cookie(cookieName(request),nonce,{path:consentPath,httpOnly:true,sameSite:'strict',secure:this.secure,maxAge:600000});
    const host = escape(new URL(grant.redirectUri).host);
    return res.type('html').send(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>学习通账号授权</title><style>
      :root{color-scheme:light dark;font:16px/1.55 system-ui;background:light-dark(#f5f7fa,#15181e);color:light-dark(#202632,#f4f6fa)}
      body{min-height:100svh;display:grid;place-items:center;margin:0}main{box-sizing:border-box;width:min(440px,94vw);padding:clamp(20px,5vw,36px);border:1px solid #80808038;border-radius:20px;background:light-dark(white,#232831);box-shadow:0 16px 44px #0002}
      h1{font-size:1.55rem;margin:0}p{margin:.8em 0;color:light-dark(#475466,#ccd4e2);overflow-wrap:anywhere}label{display:block;margin-top:14px;font-weight:600}input,button{box-sizing:border-box;width:100%;font:inherit;border-radius:10px;padding:10px 13px}input{margin-top:5px;border:1px solid #80808080;background:transparent;color:inherit}button{margin-top:20px;border:0;background:#3559a9;color:white;cursor:pointer}button:active{transform:translateY(1px)}small{display:block;margin-top:.8em}p[role=alert]{color:light-dark(#9e321b,#ffb5a6)}
      </style><main><h1>连接你的学习通</h1><p>允许 <strong>${escape(grant.clientName)}</strong> 读取你的课程、作业、通知和资料。回调至 ${host}。</p>
      <form method="post" action="${consentPath}"><input type="hidden" name="request" value="${escape(request)}">
      <label>学习通手机号<input name="phone" type="tel" autocomplete="username" maxlength="40" required></label>
      <label>学习通密码<input name="password" type="password" autocomplete="current-password" maxlength="256" required></label>
      <small>${escape(new URL(this.origin).host)} 是此 MCP 的运营站点。提交后，服务器会代你登录超星，仅保留本次连接的登录会话。</small>
      ${error?'<p role="alert">登录未完成，请检查账号密码；如超星要求额外验证，请先在学习通完成。</p>':''}<button>登录并授权</button></form></main></html>`);
  }
  async approveBrowser(req,res) {
    const {request,phone,password} = req.body;
    check(req.get('origin')===this.origin && typeof request==='string' && request.length===43,'请从授权页提交',403);
    const grant = this.get('request',request);
    check(grant,'授权已过期，请返回客户端重新连接');
    const nonce = (req.get('cookie')||'').split(';').map(v=>v.trim()).find(v=>v.startsWith(cookieName(request)+'='))?.split('=')[1];
    check(nonce && hash(nonce)===grant.browser,'请在发起授权的浏览器内登录',403);
    check(typeof phone==='string' && /^[+0-9][0-9 -]{4,39}$/.test(phone) && typeof password==='string' && password.length>0 && password.length<=256,'请检查手机号与密码');
    const accountKey=hash(phone.replace(/\D/g,''));
    const previous=this.attempts.get(accountKey);
    const bucket=previous?.until>now()?previous:{count:0,until:now()+600};
    check(bucket.count<8,'登录尝试过多，请稍后重试',429);
    check(this.pendingLogins<4,'登录请求较多，请稍后重试',429);
    check(this.store.db.prepare('SELECT COUNT(*) AS n FROM school_sessions').get().n<2000,'当前连接已满，请稍后重试',503);
    this.remove('request',request); // Atomically consume before asynchronous platform login.
    const id = randomUUID();
    this.store.db.prepare('INSERT INTO school_sessions VALUES (?,?)').run(id,now()+600);
    let approved = false;
    this.pendingLogins++;
    bucket.count++;this.attempts.set(accountKey,bucket);
    try {
      const login = await this.pool.call(workspace(id),'school/login',{phone:phone.trim(),password});
      if (login?.ok !== true) {
        if (grant.expiresAt>now()) this.put('request',request,grant,grant.expiresAt);
        this.renderPage(request,res.status(401),true);
        return null;
      }
      check(grant.expiresAt>now(),'授权已过期，请重新连接');
      const result = this.approvedCode(request,{...grant,binding:id});
      // Do not accept another submission on the same request after success.
      this.remove('request',request);
      approved = true;
      this.attempts.delete(accountKey);
      res.clearCookie(cookieName(request),{path:consentPath});
      return result.redirect;
    } finally {
      this.pendingLogins--;
      if (!approved) this.discard(id);
    }
  }
}
