import {check,catalog} from './catalog.mjs';

const GENERIC_CLIENTS=new Set(['','通用','通用连接','universal','auto','mcp 客户端','mcp client','mcp-client','client','default','unknown','fixture','test','personal']);

export function isGenericClient(value){
 return GENERIC_CLIENTS.has(String(value||'').trim().toLowerCase());
}

function matchKnownName(raw){
 const s=String(raw||'').trim();
 if(!s)return '';
 if(/claude[\s_-]*code/i.test(s))return 'Claude Code';
 if(/\bcodex\b/i.test(s))return 'Codex';
 if(/gemini[\s_-]*cli/i.test(s))return 'Gemini CLI';
 if(/antigravity|\bagy\b/i.test(s))return 'Antigravity';
 if(/\bcursor\b/i.test(s))return 'Cursor';
 if(/visual\s*studio\s*code|\bvs\s*code\b|\bvscode\b/i.test(s))return 'VS Code';
 if(/chatgpt|\bopenai\b/i.test(s))return 'ChatGPT';
 if(/\bclaude\b|\banthropic\b/i.test(s))return 'Claude';
 if(/\bgemini\b|\bgoogle\b/i.test(s))return 'Gemini';
 if(/windsurf/i.test(s))return 'Windsurf';
 if(/cherry[\s_-]*studio/i.test(s))return 'Cherry Studio';
 if(/mcp[\s_-]*inspector/i.test(s))return 'MCP Inspector';
 return '';
}

function matchRedirectUri(uri,clientName=''){
 if(!uri||typeof uri!=='string')return '';
 let parsed;
 try{parsed=new URL(uri);}catch{return '';}
 const proto=parsed.protocol.toLowerCase(),host=parsed.hostname.toLowerCase();
 if(proto==='cursor:')return 'Cursor';
 if(proto==='vscode:'||proto==='vscode-insiders:'||/(^|\.)vscode\.dev$/.test(host))return 'VS Code';
 if(proto==='windsurf:')return 'Windsurf';
 if(/(^|\.)(chatgpt\.com|openai\.com)$/.test(host))return 'ChatGPT';
 if(/(^|\.)(claude\.ai|anthropic\.com)$/.test(host))return 'Claude';
 if(/(^|\.)(gemini\.google\.com|notebooklm\.google\.com|aistudio\.google\.com|google\.com|googleusercontent\.com)$/.test(host)){
  return /gemini[\s_-]*cli/i.test(clientName)?'Gemini CLI':'Gemini';
 }
 return '';
}

function matchUserAgent(ua){
 const s=String(ua||'').trim();
 if(!s)return '';
 if(/claude-code/i.test(s))return 'Claude Code';
 if(/\bcodex(?:[_-]cli|[_-]mcp|\b)/i.test(s))return 'Codex';
 if(/gemini-?cli/i.test(s))return 'Gemini CLI';
 if(/antigravity/i.test(s))return 'Antigravity';
 if(/\bcursor\//i.test(s))return 'Cursor';
 if(/visual\s*studio\s*code|\bvscode\//i.test(s))return 'VS Code';
 if(/chatgpt|openai/i.test(s))return 'ChatGPT';
 if(/claude-user|anthropic/i.test(s))return 'Claude';
 if(/google-mcp|googleother/i.test(s))return 'Gemini';
 return '';
}

export function detectPlatform({redirectUri='',redirectUris=[],clientName='',userAgent=''}={}){
 for(const uri of [redirectUri,...(Array.isArray(redirectUris)?redirectUris:[])]){
  const byUri=matchRedirectUri(uri,clientName);
  if(byUri)return byUri;
 }
 const byName=matchKnownName(clientName);
 if(byName)return byName;
 const byUa=matchUserAgent(userAgent);
 if(byUa)return byUa;
 const cleaned=String(clientName||'').replace(/[\u0000-\u001f\u007f]+/g,' ').trim();
 if(cleaned&&!isGenericClient(cleaned))return cleaned.slice(0,40);
 return '';
}

export function connectionName(binding){
 const service=catalog[binding.service]?.name;
 return binding.label===`${binding.client} · ${service}`||binding.label===`通用 · ${service}`?service:binding.label;
}

export function connectionIcon(value){
 if(value===undefined||value===null||value==='')return null;
 check(typeof value==='string'&&/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(value),'请上传 PNG 图标');
 const encoded=value.slice(22),data=Buffer.from(encoded,'base64');
 check(data.length<=10240,'图标不能超过 10 KB');
 check(data.length>=33&&data.toString('base64')===encoded&&data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&data.toString('ascii',12,16)==='IHDR','PNG 图标无效');
 const width=data.readUInt32BE(16),height=data.readUInt32BE(20);
 check(width>0&&height>0&&width<=1024&&height<=1024,'图标尺寸不能超过 1024 × 1024');
 return value;
}
