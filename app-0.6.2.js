/* mathcore: expression parser, evaluator, TeX preview, interval parser and graders.
   Shared by the browser app (window.MC) and the Node build checks (module.exports). */
(function(root){
'use strict';
const PI=Math.PI;
/* ---------- tokenizer ---------- */
const FN={
  sin:Math.sin,cos:Math.cos,tan:Math.tan,
  cot:x=>1/Math.tan(x),sec:x=>1/Math.cos(x),csc:x=>1/Math.sin(x),
  arcsin:Math.asin,arccos:Math.acos,arctan:Math.atan,arccot:x=>PI/2-Math.atan(x),
  sinh:Math.sinh,cosh:Math.cosh,tanh:Math.tanh,coth:x=>1/Math.tanh(x),
  arsinh:Math.asinh,arcosh:Math.acosh,artanh:Math.atanh,
  ln:Math.log,lg:Math.log10,log:Math.log10,log2:Math.log2,log10:Math.log10,exp:Math.exp,
  sqrt:Math.sqrt,cbrt:Math.cbrt,abs:Math.abs,sgn:x=>x>0?1:x<0?-1:0
};
const ALIAS={asin:'arcsin',acos:'arccos',atan:'arctan',acot:'arccot',asinh:'arsinh',acosh:'arcosh',atanh:'artanh',arcsinh:'arsinh',arccosh:'arcosh',arctanh:'artanh',sign:'sgn',sh:'sinh',ch:'cosh',th:'tanh',tg:'tan',ctg:'cot',cosec:'csc'};
const CONST={pi:PI,'π':PI,e:Math.E};
const TEXFN={sin:'\\sin',cos:'\\cos',tan:'\\tan',cot:'\\cot',sec:'\\sec',csc:'\\csc',arcsin:'\\arcsin',arccos:'\\arccos',arctan:'\\arctan',arccot:'\\operatorname{arccot}',
  sinh:'\\sinh',cosh:'\\cosh',tanh:'\\tanh',coth:'\\coth',arsinh:'\\operatorname{arsinh}',arcosh:'\\operatorname{arcosh}',artanh:'\\operatorname{artanh}',
  ln:'\\ln',lg:'\\lg',log:'\\log',log2:'\\log_2',log10:'\\log_{10}',exp:'\\exp',sgn:'\\operatorname{sgn}'};
function perr(code,pos,extra){const e=new Error(code);e.code=code;e.pos=pos;e.extra=extra;return e;}
function norm(s){
  return String(s)
    .replace(/[‎‏‪-‮⁦-⁩]/g,'')
    .replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776))
    .replace(/[−–—]/g,'-').replace(/[×·⋅∙]/g,'*').replace(/÷/g,'/').replace(/，/g,',').replace(/٫/g,'.').replace(/٬/g,',')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/g,r=>{const t=[...r].map(c=>SUP[c]).join('');return /^[0-9]$/.test(t)?'^'+t:'^('+t+')';})
    .replace(/[½⅓⅔¼¾⅕⅙⅛]/g,c=>'('+VUL[c]+')').replace(/∛/g,'cbrt').replace(/ℯ/g,'e').replace(/∣/g,'|')
    .replace(/∞/g,'inf').replace(/θ/g,'theta').replace(/\*\*/g,'^');
}
const SUP={'⁰':'0','¹':'1','²':'2','³':'3','⁴':'4','⁵':'5','⁶':'6','⁷':'7','⁸':'8','⁹':'9','⁻':'-','⁺':'+'};
const VUL={'½':'1/2','⅓':'1/3','⅔':'2/3','¼':'1/4','¾':'3/4','⅕':'1/5','⅙':'1/6','⅛':'1/8'};
function tokenize(src,vars){
  const s=norm(src);const T=[];let i=0;
  while(i<s.length){
    const c=s[i];
    if(/\s/.test(c)){i++;continue;}
    if(/[0-9.]/.test(c)){let j=i;while(j<s.length&&/[0-9.]/.test(s[j]))j++;
      if(s[j]==='e'&&/[0-9+-]/.test(s[j+1]||'')&&/[0-9]/.test((s[j+1]==='+'||s[j+1]==='-')?s[j+2]||'':s[j+1])){ /* 1e-3 */
        j++;if(s[j]==='+'||s[j]==='-')j++;while(j<s.length&&/[0-9]/.test(s[j]))j++;}
      const t=s.slice(i,j);if((t.match(/\./g)||[]).length>1||t==='.')throw perr('num',i,t);
      T.push({k:'n',v:parseFloat(t),p:i,t});i=j;continue;}
    if(/[A-Za-zπ√]/.test(c)){
      if(c==='√'){T.push({k:'f',v:'sqrt',p:i});i++;continue;}
      let j=i;while(j<s.length&&/[A-Za-z0-9π_]/.test(s[j]))j++;
      let w=s.slice(i,j);
      /* split runs like "xsin", "2pi", "xy" greedily into known words */
      const parts=splitWord(w,vars);if(!parts)throw perr('name',i,w);
      let p=i;for(const q of parts){T.push(Object.assign({p},q));p+=q.len;}
      i=j;continue;}
    if('+-*/^(),|[]{}'.includes(c)){T.push({k:c,p:i});i++;continue;}
    throw perr('char',i,c);
  }
  return T;
}
function splitWord(w,vars){
  const names=Object.keys(FN).concat(Object.keys(ALIAS));
  const out=[];let i=0;
  while(i<w.length){
    if(w.startsWith('theta',i)&&vars.includes('theta')){out.push({k:'v',v:'theta',len:5});i+=5;continue;}
    let best=null;
    for(const n of names){if(w.startsWith(n,i)&&(!best||n.length>best.length))best=n;}
    if(best){const v=ALIAS[best]||best;out.push({k:'f',v,len:best.length});i+=best.length;continue;}
    if(w.startsWith('theta',i)&&vars.includes('theta')){out.push({k:'v',v:'theta',len:5});i+=5;continue;}
    if(w.startsWith('pi',i)){out.push({k:'c',v:'pi',len:2});i+=2;continue;}
    if(w.startsWith('inf',i)){out.push({k:'c',v:'inf',len:3});i+=3;continue;}
    const ch=w[i];
    if(ch==='π'){out.push({k:'c',v:'pi',len:1});i++;continue;}
    if(/[0-9]/.test(ch)){let j=i;while(j<w.length&&/[0-9]/.test(w[j]))j++;out.push({k:'n',v:+w.slice(i,j),len:j-i,t:w.slice(i,j)});i=j;continue;}
    if(vars.includes(ch)){out.push({k:'v',v:ch,len:1});i++;continue;}
    if(ch==='e'){out.push({k:'c',v:'e',len:1});i++;continue;}
    return null;
  }
  return out;
}
/* ---------- parser (recursive descent) ----------
   expr := term (('+'|'-') term)*
   term := unary (('*'|'/'|implicit) unary)*
   unary := ('-'|'+') unary | power
   power := atom ('^' unary)?
   atom := number | const | var | func arg | '(' expr ')' | '|' expr '|'                     */
function parse(src,opt){
  opt=opt||{};const vars=opt.vars||['x'];
  const T=tokenize(src,vars);let i=0;
  if(!T.length)throw perr('empty',0);
  const peek=()=>T[i],next=()=>T[i++];
  const startsAtom=t=>t&&(t.k==='n'||t.k==='c'||t.k==='v'||t.k==='f'||t.k==='('||(t.k==='|'&&absDepth===0));
  let absDepth=0;
  function expr(){let a=term();while(peek()&&(peek().k==='+'||peek().k==='-')){const o=next().k;const b=term();a={t:o,a,b};}return a;}
  function term(){let a=unary();
    for(;;){const t=peek();if(!t)break;
      if(t.k==='*'||t.k==='/'){next();const b=unary();a={t:t.k,a,b};continue;}
      if(startsAtom(t)){const b=power();a={t:'*',a,b,imp:1};continue;}
      break;}
    return a;}
  function unary(){const t=peek();if(t&&(t.k==='-'||t.k==='+')){next();const a=unary();return t.k==='-'?{t:'neg',a}:a;}return power();}
  function power(){let a=atom();if(peek()&&peek().k==='^'){next();const b=unary();a={t:'^',a,b};}return a;}
  function argOf(fname){
    const t=peek();if(!t)throw perr('end',src.length);
    /* sin^2 x  -> (sin x)^2 */
    if(t.k==='^'){next();const ex=unary();const inner=argOf(fname);return {t:'^',a:inner,b:ex};}
    if(t.k==='('){next();const a=expr();
      if(peek()&&peek().k===','){next();const b=expr();expect(')');
        if(fname==='log')return {t:'logb',a,b};
        throw perr('args',t.p,fname);}
      expect(')');return {t:'fn',f:fname,a};}
    /* function without parentheses: takes the next power-level factor (sin 2x -> sin(2x)) */
    let a=power();
    while(peek()&&(peek().k==='n'||peek().k==='v'||peek().k==='c')&&a.t!=='fn'){const b=power();a={t:'*',a,b,imp:1};}
    return {t:'fn',f:fname,a};
  }
  function expect(k){const t=next();if(!t||t.k!==k)throw perr(k===')'?'paren':'expect',t?t.p:src.length,k);}
  function atom(){
    const t=next();if(!t)throw perr('end',src.length);
    if(t.k==='n')return {t:'n',v:t.v,s:t.t};
    if(t.k==='c'){if(t.v==='inf')return {t:'n',v:Infinity,s:'inf'};return {t:'c',v:t.v};}
    if(t.k==='v')return {t:'v',v:t.v};
    if(t.k==='f')return argOf(t.v);
    if(t.k==='('){const a=expr();expect(')');return {t:'()',a};}
    if(t.k==='['||t.k==='{'){const a=expr();const cl=t.k==='['?']':'}';const u=next();if(!u||u.k!==cl)throw perr('paren',u?u.p:src.length);return {t:'()',a};}
    if(t.k==='|'){absDepth++;const a=expr();absDepth--;const u=next();if(!u||u.k!=='|')throw perr('abs',u?u.p:src.length);return {t:'fn',f:'abs',a};}
    throw perr('unexp',t.p,t.k);
  }
  const ast=expr();
  if(i<T.length){const t=T[i];throw perr(t.k===')'?'paren':'unexp',t.p,t.k);}
  return ast;
}
/* real power: odd roots of negatives are real */
function rpow(a,b){
  if(a<0&&!Number.isInteger(b)){
    for(let q=1;q<=15;q+=2){const p=Math.round(b*q);if(Math.abs(p/q-b)<1e-12){const r=Math.pow(-a,p/q);return (p%2===0)?r:-r;}}
    return NaN;}
  return Math.pow(a,b);
}
function evalAst(n,env){
  switch(n.t){
    case 'n':return n.v;
    case 'c':return CONST[n.v];
    case 'v':{const v=env[n.v];if(v===undefined)throw perr('var',0,n.v);return v;}
    case '()':return evalAst(n.a,env);
    case 'neg':return -evalAst(n.a,env);
    case '+':return evalAst(n.a,env)+evalAst(n.b,env);
    case '-':return evalAst(n.a,env)-evalAst(n.b,env);
    case '*':return evalAst(n.a,env)*evalAst(n.b,env);
    case '/':return evalAst(n.a,env)/evalAst(n.b,env);
    case '^':return rpow(evalAst(n.a,env),evalAst(n.b,env));
    case 'fn':{const x=evalAst(n.a,env);if(n.f==='sqrt'&&x<0)return NaN;if((n.f==='ln'||n.f==='lg'||n.f==='log'||n.f==='log2'||n.f==='log10')&&x<=0)return NaN;return FN[n.f](x);}
    case 'logb':{const b=evalAst(n.a,env),x=evalAst(n.b,env);if(b<=0||b===1||x<=0)return NaN;return Math.log(x)/Math.log(b);}
  }
  throw perr('node',0,n.t);
}
function compile(src,opt){const ast=parse(src,opt);const f=env=>{const v=evalAst(ast,env);return Number.isFinite(v)?v:(v===Infinity||v===-Infinity?v:NaN);};f.ast=ast;return f;}
function usesVar(n,v){if(!n||typeof n!=='object')return false;if(n.t==='v'&&n.v===v)return true;return usesVar(n.a,v)||usesVar(n.b,v);}
/* ---------- TeX preview of an AST ---------- */
const PREC={'+':1,'-':1,'*':2,'/':2,neg:3,'^':4};
function texNum(n){if(n.s==='inf')return '\\infty';return n.s!=null?n.s:String(n.v);}
function toTeX(n,parent){
  switch(n.t){
    case 'n':return texNum(n);
    case 'c':return n.v==='pi'?'\\pi':'e';
    case 'v':return n.v==='theta'?'\\theta':n.v;
    case '()':return '\\left('+toTeX(n.a)+'\\right)';
    case 'neg':{const a=toTeX(n.a,'neg');const need=n.a.t==='+'||n.a.t==='-';return '-'+(need?'\\left('+a+'\\right)':a);}
    case '+':return toTeX(n.a,'+')+'+'+toTeX(n.b,'+');
    case '-':{const b=toTeX(n.b,'-');const need=n.b.t==='+'||n.b.t==='-';return toTeX(n.a,'+')+'-'+(need?'\\left('+b+'\\right)':b);}
    case '*':{const a=toTeX(n.a,'*'),b=toTeX(n.b,'*');const wrap=(x,s)=>(x.t==='+'||x.t==='-')?'\\left('+s+'\\right)':s;
      const A=wrap(n.a,a),B=wrap(n.b,b);
      const numNum=(n.b.t==='n'||(n.b.t==='^'&&n.b.a.t==='n'));const sep=numNum?' \\cdot ':(n.imp?'\\,':' \\cdot ');return A+sep+B;}
    case '/':return '\\frac{'+strip(n.a)+'}{'+strip(n.b)+'}';
    case '^':{let a=toTeX(n.a,'^');if(['+','-','*','/','neg','^'].includes(n.a.t))a='\\left('+a+'\\right)';
      if(n.a.t==='fn'&&n.a.f!=='sqrt'&&n.a.f!=='abs')a='\\left('+a+'\\right)';
      return a+'^{'+strip(n.b)+'}';}
    case 'fn':{const x=strip(n.a);
      if(n.f==='sqrt')return '\\sqrt{'+x+'}';if(n.f==='cbrt')return '\\sqrt[3]{'+x+'}';if(n.f==='abs')return '\\left|'+x+'\\right|';
      if(n.f==='exp')return 'e^{'+x+'}';
      return TEXFN[n.f]+'\\left('+x+'\\right)';}
    case 'logb':return '\\log_{'+strip(n.a)+'}\\left('+strip(n.b)+'\\right)';
  }
  return '?';
}
function strip(n){return n.t==='()'?toTeX(n.a):toTeX(n);}
/* ---------- numeric parsing (accepts 2/3, sqrt(2)/2, pi/3, -inf) ---------- */
function num(src){const f=compile(src,{vars:[]});const ast=f.ast;const v=evalAst(ast,{});return v;}
/* ---------- intervals ---------- */
/* returns array of pieces {a,b,ca,cb} (ca/cb = closed ends); singletons have a===b,ca=cb=true */
function parseSet(src){
  let s=norm(src).trim().replace(/\s+/g,'');
  if(!s)throw perr('empty',0);
  s=s.replace(/\\cup/g,'∪').replace(/\\cap/g,'∩').replace(/\\setminus/g,'∖').replace(/\\varnothing|\\emptyset/g,'∅').replace(/\\mathbb\{R\}/g,'R')
     .replace(/ℝ/g,'R').replace(/[∅Ø]/g,'{}').replace(/[⧵\\]/g,'∖');
  /* split at top level into operands and the operators ∪ (also U/u), ∩, ∖ */
  const ops=[],items=[];let d=0,cur='';
  for(const c of s){if('([{'.includes(c))d++;if(')]}'.includes(c))d--;
    const op=c==='U'||c==='u'||c==='∪'?'∪':(c==='∩'||c==='∖')?c:null;
    if(d===0&&op){items.push(cur);ops.push(op);cur='';}else cur+=c;}
  items.push(cur);
  const sets=items.map(operand);
  if(!ops.some(o=>o!=='∪'))return [].concat(...sets);
  /* ∩ and ∖ bind tighter than ∪; left to right */
  const terms=[];let acc=canon(sets[0]);
  for(let k=0;k<ops.length;k++){const B=canon(sets[k+1]);
    if(ops[k]==='∪'){terms.push(acc);acc=B;}
    else acc=ops[k]==='∩'?inter(acc,B):inter(acc,compl(B));}
  terms.push(acc);
  return canon([].concat(...terms));
}
function operand(p){
  if(!p)throw perr('set',0);
  if(/^R$/i.test(p)||/^\(-inf,\+?inf\)$/i.test(p))return [{a:-Infinity,b:Infinity,ca:false,cb:false}];
  if(/^(empty|\{\})$/i.test(p))return [];
  if(p[0]==='{'&&p[p.length-1]==='}'){const out=[];for(const q of splitTop(p.slice(1,-1),c=>c===','||c===';')){const v=num(q);if(!Number.isFinite(v))throw perr('ends',0,p);out.push({a:v,b:v,ca:true,cb:true});}return out;}
  const L=p[0],R=p[p.length-1];
  if(L==='('&&R===')'){let d=0;for(const c of p.slice(1,-1)){if('([{'.includes(c))d++;if(')]}'.includes(c))d--;if(d===0&&/[U∪∩∖]/.test(c))return canon(parseSet(p.slice(1,-1)));}}
  if(!'[('.includes(L)||!'])'.includes(R))throw perr('bracket',0,p);
  const ab=splitTop(p.slice(1,-1),c=>c===','||c===';');
  if(ab.length!==2)throw perr('two',0,p);
  const a=num(ab[0]),b=num(ab[1]);
  if(Number.isNaN(a)||Number.isNaN(b))throw perr('ends',0,p);
  if(a>b)throw perr('order',0,p);
  return [{a,b,ca:L==='['&&Number.isFinite(a),cb:R===']'&&Number.isFinite(b),rawL:L,rawR:R}];
}
/* intersection and complement of canonical unions */
function inter(A,B){const out=[];
  for(const p of A)for(const q of B){
    let a,ca,b,cb;
    if(close(p.a,q.a)){a=p.a;ca=p.ca&&q.ca;}else if(p.a>q.a){a=p.a;ca=p.ca;}else{a=q.a;ca=q.ca;}
    if(close(p.b,q.b)){b=p.b;cb=p.cb&&q.cb;}else if(p.b<q.b){b=p.b;cb=p.cb;}else{b=q.b;cb=q.cb;}
    if(a<b&&!close(a,b))out.push({a,b,ca,cb});else if(close(a,b)&&ca&&cb)out.push({a,b:a,ca:true,cb:true});}
  return canon(out);}
function compl(A){const out=[];let a=-Infinity,ca=false;
  for(const p of canon(A)){const b=p.a,cb=!p.ca&&Number.isFinite(p.a);
    if(a<b&&!close(a,b))out.push({a,b,ca:ca&&Number.isFinite(a),cb});else if(close(a,b)&&ca&&cb)out.push({a,b:a,ca:true,cb:true});
    a=p.b;ca=!p.cb&&Number.isFinite(p.b);}
  if(a<Infinity)out.push({a,b:Infinity,ca:ca&&Number.isFinite(a),cb:false});
  return out;}
function splitTop(s,isSep){const out=[];let d=0,cur='';
  for(const c of s){if('([{'.includes(c))d++;if(')]}'.includes(c))d--;if(d===0&&isSep(c)){out.push(cur);cur='';}else cur+=c;}
  out.push(cur);return out;}
const close=(u,v)=>(u===v)||(Number.isFinite(u)&&Number.isFinite(v)&&Math.abs(u-v)<=1e-9*Math.max(1,Math.abs(u),Math.abs(v)));
/* merge touching pieces into a canonical union */
function canon(P){
  const A=P.map(p=>Object.assign({},p)).sort((x,y)=>x.a-y.a||(x.ca===y.ca?0:x.ca?-1:1));
  const out=[];
  for(const p of A){const q=out[out.length-1];
    if(q&&(p.a<q.b||(close(p.a,q.b)&&(p.ca||q.cb)))){
      if(p.b>q.b||(close(p.b,q.b)&&p.cb)){q.cb=close(p.b,q.b)?(q.cb||p.cb):p.cb;q.b=Math.max(q.b,p.b);}
      if(close(p.a,q.a))q.ca=q.ca||p.ca;
    }else out.push(p);}
  return out;
}
function inSet(P,x){return P.some(p=>(x>p.a||(close(x,p.a)&&p.ca))&&(x<p.b||(close(x,p.b)&&p.cb))&&(x>=p.a-1e-12||p.a===-Infinity));}
/* compare two sets; returns null if equal, else a diagnostic object */
function cmpSets(student,expected){
  const S=canon(student),E=canon(expected);
  const ends=[];E.concat(S).forEach(p=>{[p.a,p.b].forEach(v=>{if(Number.isFinite(v)&&!ends.some(u=>close(u,v)))ends.push(v);});});
  ends.sort((a,b)=>a-b);
  /* test points: each endpoint and the midpoints between them, plus far points */
  const pts=[];const xs=[-1e6].concat(ends).concat([1e6]);
  for(let k=0;k<xs.length-1;k++){pts.push({x:(xs[k]+xs[k+1])/2,end:false});}
  ends.forEach(v=>pts.push({x:v,end:true}));
  for(const t of pts.sort((a,b)=>a.x-b.x)){
    const e=inSet(E,t.x),s=inSet(S,t.x);
    if(e!==s)return {kind:t.end?(e?'include':'exclude'):(e?'missing':'extra'),x:t.x};
  }
  return null;
}
/* ---------- expression grading ---------- */
function samplePts(dom,n,rnd){
  const P=dom&&dom.length?dom:[{a:-5,b:5}];const out=[];rnd=rnd||Math.random;
  for(let k=0;k<n;k++){const p=P[k%P.length];const a=Math.max(p.a,-8),b=Math.min(p.b,8);
    if(a===b){out.push(a);continue;}
    const pad=(b-a)*0.02;out.push(a+pad+(b-a-2*pad)*rnd());}
  return out;
}
function mulberry(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function same(u,v){if(!Number.isFinite(u)||!Number.isFinite(v))return false;return Math.abs(u-v)<=1e-7*Math.max(1,Math.abs(u),Math.abs(v));}
/* compares student expression with expected over sample points; returns {ok, why, x} */
function cmpExpr(stSrc,exSrc,opt){
  opt=opt||{};const v=opt.v||'x';const vars=[v].concat(opt.params||[]);
  const fs=compile(stSrc,{vars}),fe=compile(exSrc,{vars});
  const rnd=mulberry(opt.seed||12345);const pts=samplePts(opt.dom,opt.n||60,rnd);
  let tested=0,bad=0,neg=0,shift=null,shiftOk=true,firstBad=null,stNaN=0;
  for(const x of pts){
    const env={};env[v]=x;(opt.params||[]).forEach((p,k)=>{env[p]=(opt.pv||[])[k]||1.37+k;});
    const e=fe(env);if(!Number.isFinite(e))continue;
    const s=fs(env);tested++;
    if(!Number.isFinite(s)){stNaN++;bad++;if(firstBad===null)firstBad=x;continue;}
    if(!same(s,e)){bad++;if(firstBad===null)firstBad=x;}
    if(same(s,-e))neg++;
    const d=s-e;if(shift===null)shift=d;else if(!same(d,shift))shiftOk=false;
  }
  if(tested<5)return {ok:false,why:'notest'};
  if(!bad)return {ok:true};
  if(stNaN===tested)return {ok:false,why:'undef'};
  if(neg===tested)return {ok:false,why:'sign'};
  if(shiftOk&&shift!==null&&Number.isFinite(shift))return {ok:false,why:'shift',c:shift};
  if(bad<tested*0.75)return {ok:false,why:'partial',x:firstBad};
  return {ok:false,why:'diff',x:firstBad};
}
function cmpNum(stSrc,expected,tol){
  const v=num(stSrc);
  if(!Number.isFinite(expected)&&!Number.isNaN(expected))return v===expected?{ok:true,v}:{ok:false,why:v===-expected?'sign':'diff',v};
  if(!Number.isFinite(v))return Number.isNaN(v)?{ok:false,why:'nan'}:{ok:false,why:'diff',v};
  const t=tol==null?1e-6:tol;
  if(Math.abs(v-expected)<=t*Math.max(1,Math.abs(expected)))return {ok:true,v};
  if(Math.abs(v+expected)<=t*Math.max(1,Math.abs(expected))&&expected!==0)return {ok:false,why:'sign',v};
  return {ok:false,why:'diff',v};
}
const MC={parse,compile,evalAst,toTeX,num,parseSet,canon,cmpSets,inSet,cmpExpr,cmpNum,usesVar,rpow,mulberry,norm};
if(typeof module!=='undefined'&&module.exports)module.exports=MC;else root.MC=MC;
})(typeof self!=='undefined'?self:this);

/* Interactive widgets. Each widget: CW[name](host, cfg, lang) -> optional cleanup function. */
(function(){
'use strict';
const T={
 ar:{fx:'اكتب دالة في x:',bad:'تعذّر فهم الدالة',ok:'تم الرسم',reset:'إعادة الضبط',zoomIn:'تكبير',zoomOut:'تصغير',play:'تشغيل',pause:'إيقاف',
  base:'الدالة الأصلية',vlt:n=>'الخط الرأسي يقطع المنحنى في '+n+(n===1?' نقطة':' نقاط'),hlt:n=>'الخط الأفقي يقطع المنحنى في '+n+(n===1?' نقطة':' نقاط'),
  vltOk:'نقطة واحدة على الأكثر لكل خط رأسي ← دالة',vltBad:'نقطتان أو أكثر ← ليس رسماً لدالة في x',hltOk:'نقطة واحدة على الأكثر ← واحد لواحد',hltBad:'أكثر من نقطة ← ليست واحداً لواحد',
  shiftR:h=>'إزاحة أفقية '+Math.abs(h)+(h>0?' لليمين':' لليسار'),shiftU:k=>'إزاحة رأسية '+Math.abs(k)+(k>0?' للأعلى':' للأسفل'),
  stretchV:a=>Math.abs(a)>1?'مطّ رأسي بمعامل '+Math.abs(a):'انكماش رأسي بمعامل '+Math.abs(a),stretchH:b=>Math.abs(b)>1?'انكماش أفقي بمعامل '+Math.abs(b):'مطّ أفقي بمعامل '+(1/Math.abs(b)).toFixed(2).replace(/\.?0+$/,''),
  reflX:'انعكاس حول المحور x',reflY:'انعكاس حول المحور y',none:'بدون تحويل',
  pt:'النقطة',mirror:'صورتها',on:'على',angle:'الزاوية',neg:'r سالب: النقطة في الاتجاه المعاكس للزاوية',
  even:'f(−x) = f(x) عند هذه القيمة',odd:'f(−x) = −f(x) عند هذه القيمة',neither:'لا تساوي f(x) ولا −f(x)',undef:'غير معرّفة هنا',
  inc:'f(x₁) < f(x₂): تزايد بين النقطتين',dec:'f(x₁) > f(x₂): تناقص بين النقطتين',eq:'f(x₁) = f(x₂)',
  deleted:'جوار مثقوب (نحذف المركز)',inner:'خارج مجال الدالة الخارجية',outer:'',dom:'خارج المجال',
  nb:'الجوار',sel:'اختر:',
  eps:'ε',delta:'δ',bigX:'X',h:'المسافة من النقطة',terms:'الحدود الأولى:',
  Nis:(e,N)=>'عند ε = '+e+' يكفي N = '+N+': كل الحدود بعد الحد رقم '+N+' داخل الشريط',Nzero:e=>'عند ε = '+e+' كل الحدود داخل الشريط من البداية (N = 1 يكفي)',
  beh:{conv:'تقترب الحدود من عدد ثابت ← متقاربة',alt:'الإشارة تتبدل والحدود تقترب من عدد ثابت ← متقاربة',osc:'تتذبذب الحدود لكن اتجاهها العام نحو عدد ثابت ← متقاربة',jump:'تقفز الحدود بين قيمتين ولا تستقر ← متباعدة',inf:'تكبر الحدود بلا حد ← متباعدة (إلى ∞)'},
  bis:(m,e,f)=>'تقريب الجذر (منتصف الفترة) ≈ '+m+' ، والخطأ لا يزيد على '+e+' ؛ قيمة الدالة عنده '+f,
  par:v=>'الحدود الفردية (بنفسجي) ← '+v[0]+' ، والزوجية (وردي) ← '+v[1],
  noBand:'لا يوجد عدد a تبقى كل الحدود المتأخرة قريبة منه: المتتالية متباعدة',
  left:'من اليسار',right:'من اليمين',limIs:(v)=>'القيم من الجهتين تقترب من '+v+' ← النهاية موجودة وتساوي '+v,limNo:(l,r)=>'من اليسار نحو '+l+' ومن اليمين نحو '+r+' ← النهاية غير موجودة',
  limInf:'القيم تكبر بلا حد ← لا توجد نهاية حقيقية (النهاية ∞)',valNote:v=>v==null?'الدالة غير معرّفة عند النقطة نفسها، وهذا لا يمنع وجود النهاية':'قيمة الدالة عند النقطة نفسها '+v+'، والنهاية لا تعتمد عليها',
  dOk:'كل نقاط المنحنى في الشريط الرأسي (عدا المركز) داخل الشريط الأفقي ✓',dBad:'يوجد x في الشريط الرأسي صورته خارج الشريط الأفقي ✗ — صغّر δ',
  dBest:d=>'أكبر δ يعمل تقريباً: '+d,xOk:'كل نقاط المنحنى بعد X داخل الشريط ✓',xBad:'توجد نقاط بعد X خارج الشريط ✗ — كبّر X',xBest:x=>'أصغر X يعمل تقريباً: '+x,
  sec:'ميل القاطع',tan:'ميل المماس',secTo:v=>'كلما صغر Δx اقترب ميل القاطع من '+v+' ← هذا هو المشتق',
  sideSlopes:(l,r)=>'ميل القاطع من اليسار ← '+l+' ، ومن اليمين ← '+r,sideSame:'الميلان من الجهتين متساويان ← المشتق موجود',sideDiff:'الميلان من الجهتين مختلفان ← لا مشتق عند النقطة (زاوية)',
  sideInf:'الميل يكبر بلا حد ← مماس رأسي، ولا مشتق منتهٍ',sideOsc:'ميل القاطع يتذبذب ولا يستقر ← لا مشتق',fromL:'Δx سالب (من اليسار)',fromR:'Δx موجب (من اليمين)',
  dpos:'f′(x) > 0 : الدالة تتزايد هنا',dneg:'f′(x) < 0 : الدالة تتناقص هنا',dzero:'f′(x) ≈ 0 : مماس أفقي',
  dyIs:(a,b,c)=>'Δy = '+a+' , dy = '+b+' , Δy − dy = '+c,dyRatio:r=>'نسبة الفرق إلى Δx = '+r+' ← تقترب من 0 كلما صغر Δx'},
 en:{fx:'Type a function of x:',bad:'Could not read the function',ok:'Plotted',reset:'Reset',zoomIn:'Zoom in',zoomOut:'Zoom out',play:'Play',pause:'Pause',
  base:'Original function',vlt:n=>'The vertical line meets the curve at '+n+(n===1?' point':' points'),hlt:n=>'The horizontal line meets the curve at '+n+(n===1?' point':' points'),
  vltOk:'At most one point on every vertical line → a function',vltBad:'Two or more points → not the graph of a function of x',hltOk:'At most one point → one-to-one',hltBad:'More than one point → not one-to-one',
  shiftR:h=>'horizontal shift '+Math.abs(h)+(h>0?' right':' left'),shiftU:k=>'vertical shift '+Math.abs(k)+(k>0?' up':' down'),
  stretchV:a=>Math.abs(a)>1?'vertical stretch by '+Math.abs(a):'vertical shrink by '+Math.abs(a),stretchH:b=>Math.abs(b)>1?'horizontal shrink by '+Math.abs(b):'horizontal stretch by '+(1/Math.abs(b)).toFixed(2).replace(/\.?0+$/,''),
  reflX:'reflection about the x-axis',reflY:'reflection about the y-axis',none:'no transformation',
  pt:'point',mirror:'its image',on:'on',angle:'angle',neg:'r is negative: the point is opposite to the angle direction',
  even:'f(−x) = f(x) at this input',odd:'f(−x) = −f(x) at this input',neither:'equals neither f(x) nor −f(x)',undef:'undefined here',
  inc:'f(x₁) < f(x₂): increasing between the points',dec:'f(x₁) > f(x₂): decreasing between the points',eq:'f(x₁) = f(x₂)',
  deleted:'deleted neighborhood (the center is removed)',inner:'outside the domain of the outer function',outer:'',dom:'outside the domain',
  nb:'Neighborhood',sel:'Choose:',
  eps:'ε',delta:'δ',bigX:'X',h:'distance from the point',terms:'First terms:',
  Nis:(e,N)=>'For ε = '+e+', N = '+N+' is enough: every term after term '+N+' lies in the band',Nzero:e=>'For ε = '+e+', every term lies in the band from the start (N = 1 works)',
  beh:{conv:'The terms approach a fixed number → convergent',alt:'The sign alternates and the terms approach a fixed number → convergent',osc:'The terms oscillate but trend toward a fixed number → convergent',jump:'The terms jump between two values and never settle → divergent',inf:'The terms grow without bound → divergent (to ∞)'},
  bis:(m,e,f)=>'Root estimate (midpoint) ≈ '+m+' , error at most '+e+' ; function value there '+f,
  par:v=>'Odd terms (purple) → '+v[0]+' , even terms (pink) → '+v[1],
  noBand:'No number a keeps all the late terms close to it: the sequence diverges',
  left:'from the left',right:'from the right',limIs:(v)=>'The values on both sides approach '+v+' → the limit exists and equals '+v,limNo:(l,r)=>'From the left toward '+l+', from the right toward '+r+' → the limit does not exist',
  limInf:'The values grow without bound → no real limit (the limit is ∞)',valNote:v=>v==null?'The function is undefined at the point itself; this does not stop the limit from existing':'The value of the function at the point itself is '+v+'; the limit does not depend on it',
  dOk:'Every point of the curve in the vertical strip (except the center) is inside the horizontal band ✓',dBad:'Some x in the vertical strip has its image outside the band ✗ — make δ smaller',
  dBest:d=>'Largest δ that works, approximately: '+d,xOk:'Every point of the curve after X is inside the band ✓',xBad:'Some points after X are outside the band ✗ — make X larger',xBest:x=>'Smallest X that works, approximately: '+x,
  sec:'secant slope',tan:'tangent slope',secTo:v=>'As Δx shrinks, the secant slope approaches '+v+' → this is the derivative',
  sideSlopes:(l,r)=>'Secant slope from the left → '+l+' , from the right → '+r,sideSame:'The two one-sided slopes agree → the derivative exists',sideDiff:'The one-sided slopes differ → no derivative at the point (a corner)',
  sideInf:'The slope grows without bound → a vertical tangent, no finite derivative',sideOsc:'The secant slope oscillates and never settles → no derivative',fromL:'Δx negative (from the left)',fromR:'Δx positive (from the right)',
  dpos:"f′(x) > 0 : the function is increasing here",dneg:"f′(x) < 0 : the function is decreasing here",dzero:"f′(x) ≈ 0 : a horizontal tangent",
  dyIs:(a,b,c)=>'Δy = '+a+' , dy = '+b+' , difference Δy − dy = '+c,dyRatio:r=>'Difference divided by Δx = '+r+' → tends to 0 as Δx shrinks'}
};
const tx=(t)=>window.CCtex?window.CCtex(t):t;
const el=(tag,cls,html)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e;};
const fmt=(v,d)=>{if(!Number.isFinite(v))return v===Infinity?'∞':v===-Infinity?'−∞':'—';const p=Math.pow(10,d==null?3:d);let r=Math.round(v*p)/p;if(Object.is(r,-0))r=0;return String(r).replace('-','−');};
const PI=Math.PI;
const fe=v=>{const x=Math.pow(10,v);return String(+x.toPrecision(2));};
function css(v){return getComputedStyle(document.documentElement).getPropertyValue(v).trim();}
const PAL=['#4f3fe8','#e8458b','#0e9f6e','#d97706','#0ea5c6','#7c3aed'];
const PALD=['#a497ff','#ff6aa9','#3ddc97','#f2b84b','#2dd4e8','#c4a7ff'];
function col(i){return (document.documentElement.dataset.theme==='dark'?PALD:PAL)[(i-1+60)%6];}
function comp(src,vars){try{return MC.compile(src,{vars:vars||['x']});}catch(e){return null;}}

/* ---------------- canvas plot with pan / zoom ---------------- */
function Plot(host,view,opt){
  opt=opt||{};
  const box=el('div','wcv'+(opt.square?' sq':''));const cv=el('canvas');box.appendChild(cv);
  const ro=el('div','wro');ro.hidden=true;box.appendChild(ro);
  const zb=el('div','wzoom');zb.innerHTML='<button type="button" data-z="in">+</button><button type="button" data-z="out">−</button><button type="button" data-z="r">⟲</button>';box.appendChild(zb);
  host.appendChild(box);
  const P={box,cv,ro,v:view.slice(),v0:view.slice(),layers:[],onHover:null,drag:null,square:!!opt.square,piX:!!opt.piX};
  const L=document.documentElement.lang==='en'?'en':'ar';
  zb.querySelector('[data-z=in]').setAttribute('aria-label',T[L].zoomIn);zb.querySelector('[data-z=out]').setAttribute('aria-label',T[L].zoomOut);zb.querySelector('[data-z=r]').setAttribute('aria-label',T[L].reset);
  let W=0,H=0,dpr=1,ctx=cv.getContext('2d');
  P.X=x=>(x-P.v[0])/(P.v[1]-P.v[0])*W;
  P.Y=y=>H-(y-P.v[2])/(P.v[3]-P.v[2])*H;
  P.ix=px=>P.v[0]+px/W*(P.v[1]-P.v[0]);
  P.iy=py=>P.v[2]+(H-py)/H*(P.v[3]-P.v[2]);
  function fitSquare(){if(!P.square||!W)return;const cx=(P.v[0]+P.v[1])/2,cy=(P.v[2]+P.v[3])/2;const sx=(P.v[1]-P.v[0])/W,sy=(P.v[3]-P.v[2])/H;const s=Math.max(sx,sy);
    P.v=[cx-s*W/2,cx+s*W/2,cy-s*H/2,cy+s*H/2];}
  function size(){const r=box.getBoundingClientRect();W=r.width;H=r.height;dpr=window.devicePixelRatio||1;cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);fitSquare();P.draw();}
  function step(span,px){const raw=span/(px/70);const p=Math.pow(10,Math.floor(Math.log10(raw)));const m=raw/p;return (m<1.5?1:m<3.5?2:m<7.5?5:10)*p;}
  P.ctx=()=>ctx;
  P.draw=function(){
    if(!W)return;
    const dark=document.documentElement.dataset.theme==='dark';
    ctx.clearRect(0,0,W,H);
    const gc=dark?'#232734':'#e6e6df',ac=dark?'#8a90a2':'#3b3e48',tc=dark?'#8a90a2':'#5c606c';
    let sx=step(P.v[1]-P.v[0],W),sy=step(P.v[3]-P.v[2],H);
    if(P.piX){const k=Math.max(1,Math.round(sx/(PI/2)));sx=k*PI/2;}
    ctx.lineWidth=1;ctx.strokeStyle=gc;ctx.beginPath();
    for(let x=Math.ceil(P.v[0]/sx)*sx;x<=P.v[1];x+=sx){const X=Math.round(P.X(x))+.5;ctx.moveTo(X,0);ctx.lineTo(X,H);}
    for(let y=Math.ceil(P.v[2]/sy)*sy;y<=P.v[3];y+=sy){const Y=Math.round(P.Y(y))+.5;ctx.moveTo(0,Y);ctx.lineTo(W,Y);}
    ctx.stroke();
    const ox=Math.min(Math.max(P.X(0),0),W),oy=Math.min(Math.max(P.Y(0),0),H);
    ctx.strokeStyle=ac;ctx.lineWidth=1.3;ctx.beginPath();ctx.moveTo(0,oy);ctx.lineTo(W,oy);ctx.moveTo(ox,0);ctx.lineTo(ox,H);ctx.stroke();
    ctx.fillStyle=tc;ctx.font='11px Rubik,sans-serif';ctx.textAlign='center';ctx.textBaseline='top';
    for(let x=Math.ceil(P.v[0]/sx)*sx;x<=P.v[1];x+=sx){if(Math.abs(x)<sx/1e6)continue;const lab=P.piX?piLab(x):fmt(x,4);ctx.fillText(lab,P.X(x),Math.min(oy+4,H-14));}
    ctx.textAlign='right';ctx.textBaseline='middle';
    for(let y=Math.ceil(P.v[2]/sy)*sy;y<=P.v[3];y+=sy){if(Math.abs(y)<sy/1e6)continue;ctx.fillText(fmt(y,4),Math.max(ox-4,26),P.Y(y));}
    P.layers.forEach(f=>f(ctx,P));
  };
  function piLab(x){const k=Math.round(x/(PI/2));if(k===0)return '0';const g=k%2===0;const n=g?k/2:k;const s=(n<0?'−':'')+(Math.abs(n)===1?'':Math.abs(n))+'π';return g?s:s+'/2';}
  /* curve drawing helpers */
  P.fn=function(f,c,w,dash,a,b){
    a=a==null?P.v[0]:Math.max(a,P.v[0]);b=b==null?P.v[1]:Math.min(b,P.v[1]);if(b<=a)return;
    const n=Math.max(200,Math.round(W*1.5));const span=P.v[3]-P.v[2];
    ctx.strokeStyle=c;ctx.lineWidth=w||2.6;ctx.setLineDash(dash?[7,6]:[]);ctx.lineJoin='round';ctx.beginPath();
    let pen=false,py=null;
    for(let k=0;k<=n;k++){const x=a+(b-a)*k/n;let y;try{y=f(x);}catch(e){y=NaN;}
      if(!Number.isFinite(y)||Math.abs(y)>1e6){pen=false;py=null;continue;}
      if(py!==null&&Math.abs(y-py)>span*1.2){pen=false;}
      const X=P.X(x),Y=Math.max(-2*H,Math.min(3*H,P.Y(y)));
      if(pen)ctx.lineTo(X,Y);else ctx.moveTo(X,Y);pen=true;py=y;}
    ctx.stroke();ctx.setLineDash([]);
  };
  P.par=function(fx,fy,t0,t1,c,w,dash,n){
    n=n||900;ctx.strokeStyle=c;ctx.lineWidth=w||2.6;ctx.setLineDash(dash?[7,6]:[]);ctx.beginPath();let pen=false;
    for(let k=0;k<=n;k++){const t=t0+(t1-t0)*k/n;const x=fx(t),y=fy(t);if(!Number.isFinite(x)||!Number.isFinite(y)){pen=false;continue;}
      const X=P.X(x),Y=P.Y(y);if(pen)ctx.lineTo(X,Y);else ctx.moveTo(X,Y);pen=true;}
    ctx.stroke();ctx.setLineDash([]);
  };
  P.dot=function(x,y,c,open,r){if(!Number.isFinite(x)||!Number.isFinite(y))return;ctx.beginPath();ctx.arc(P.X(x),P.Y(y),r||5.5,0,2*PI);
    if(open){ctx.fillStyle=css('--sf')||'#fff';ctx.fill();ctx.lineWidth=2.2;ctx.strokeStyle=c;ctx.stroke();}else{ctx.fillStyle=c;ctx.fill();}};
  P.line=function(x1,y1,x2,y2,c,w,dash){ctx.strokeStyle=c;ctx.lineWidth=w||1.5;ctx.setLineDash(dash?[6,5]:[]);ctx.beginPath();ctx.moveTo(P.X(x1),P.Y(y1));ctx.lineTo(P.X(x2),P.Y(y2));ctx.stroke();ctx.setLineDash([]);};
  P.text=function(x,y,s,c,dx,dy,align){ctx.fillStyle=c;ctx.font='600 13px Rubik,sans-serif';ctx.textAlign=align||'left';ctx.textBaseline='bottom';ctx.fillText(s,P.X(x)+(dx||6),P.Y(y)+(dy||-6));};
  /* interaction */
  const pts=new Map();let pinch=null;
  cv.addEventListener('pointerdown',e=>{cv.setPointerCapture(e.pointerId);pts.set(e.pointerId,{x:e.offsetX,y:e.offsetY});
    if(P.onDown&&pts.size===1&&P.onDown(P.ix(e.offsetX),P.iy(e.offsetY),e)){P.drag='handle';return;}
    P.drag='pan';P._v=P.v.slice();P._p={x:e.offsetX,y:e.offsetY};
    if(pts.size===2){const a=[...pts.values()];pinch={d:Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y),v:P.v.slice()};}});
  cv.addEventListener('pointermove',e=>{
    if(pts.has(e.pointerId))pts.set(e.pointerId,{x:e.offsetX,y:e.offsetY});
    if(P.drag==='handle'&&P.onMove){P.onMove(P.ix(e.offsetX),P.iy(e.offsetY));return;}
    if(pinch&&pts.size===2){const a=[...pts.values()];const d=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);const k=pinch.d/d;const v=pinch.v;const cx=(v[0]+v[1])/2,cy=(v[2]+v[3])/2;
      P.v=[cx-(cx-v[0])*k,cx+(v[1]-cx)*k,cy-(cy-v[2])*k,cy+(v[3]-cy)*k];P.draw();return;}
    if(P.drag==='pan'&&P._p){const dx=(e.offsetX-P._p.x)/W*(P._v[1]-P._v[0]),dy=(e.offsetY-P._p.y)/H*(P._v[3]-P._v[2]);P.v=[P._v[0]-dx,P._v[1]-dx,P._v[2]+dy,P._v[3]+dy];P.draw();return;}
    if(P.onHover){const s=P.onHover(P.ix(e.offsetX),P.iy(e.offsetY));if(s){ro.hidden=false;ro.innerHTML=s;}else ro.hidden=true;}
  });
  const up=e=>{pts.delete(e.pointerId);if(pts.size<2)pinch=null;if(!pts.size){P.drag=null;P._p=null;if(P.onUp)P.onUp();}};
  cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);cv.addEventListener('pointerleave',()=>{if(!P.drag)ro.hidden=true;});
  P.zoom=function(k,cx,cy){cx=cx==null?(P.v[0]+P.v[1])/2:cx;cy=cy==null?(P.v[2]+P.v[3])/2:cy;P.v=[cx-(cx-P.v[0])*k,cx+(P.v[1]-cx)*k,cy-(cy-P.v[2])*k,cy+(P.v[3]-cy)*k];P.draw();};
  cv.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey&&!P.wheelFree)return;e.preventDefault();P.zoom(e.deltaY>0?1.15:1/1.15,P.ix(e.offsetX),P.iy(e.offsetY));},{passive:false});
  zb.addEventListener('click',e=>{const b=e.target.closest('[data-z]');if(!b)return;const z=b.dataset.z;if(z==='in')P.zoom(1/1.4);else if(z==='out')P.zoom(1.4);else{P.v=P.v0.slice();fitSquare();P.draw();}});
  const RO=new ResizeObserver(size);RO.observe(box);
  const th=()=>P.draw();document.addEventListener('cc-theme',th);
  P.destroy=()=>{RO.disconnect();document.removeEventListener('cc-theme',th);};
  return P;
}
function slider(host,label,min,max,step,val,fmtf,on){
  const l=el('label','');l.innerHTML='<span>'+label+'</span><input type="range"><b></b>';
  const r=l.querySelector('input'),b=l.querySelector('b');r.min=min;r.max=max;r.step=step;r.value=val;r.setAttribute('aria-label',l.textContent.trim());
  const sh=()=>{b.innerHTML=fmtf?fmtf(+r.value):fmt(+r.value);};sh();
  r.addEventListener('input',()=>{sh();on(+r.value);});host.appendChild(l);
  return {get v(){return +r.value;},set(v){r.value=v;sh();},el:r};
}
function chips(host,items,cur,on){const w=el('div','wchips');items.forEach((it,i)=>{const b=el('button',i===cur?'on':'',it.lbl);b.type='button';b.onclick=()=>{[...w.children].forEach(x=>x.classList.remove('on'));b.classList.add('on');on(i);};w.appendChild(b);});host.appendChild(w);return w;}
function lblHtml(s){return tx(s);}
const CW={};

/* ---------- plot: free function plotter, presets, vertical / horizontal line test ---------- */
CW.plot=function(host,cfg,lang){
  const S=T[lang];const P=Plot(host,cfg.view||[-6,6,-4,4],{piX:cfg.piX,square:cfg.square});
  let fns=(cfg.fns||[]).map(f=>Object.assign({},f,{F:comp(f.e,['x'])}));
  const pars=(cfg.par||[]).map(p=>({fx:comp(p.x,['t']),fy:comp(p.y,['t']),t:p.t,c:p.c||1}));
  let vx=cfg.vlt==='v'?(cfg.at!=null?cfg.at:0.5):null,hy=cfg.vlt==='h'?(cfg.at!=null?cfg.at:1):null;
  const info=cfg.vlt?el('div','winfo'):null;
  P.layers.push((ctx,P)=>{
    (cfg.asym||[]).forEach(a=>{if(a[0]==='x')P.line(a[1],P.v[2],a[1],P.v[3],col(6),1.4,true);else P.line(P.v[0],a[1],P.v[1],a[1],col(6),1.4,true);});
    fns.forEach(f=>{if(f.F)P.fn(x=>f.F({x}),col(f.c||1),f.w||2.6,f.dash,f.a,f.b);});
    pars.forEach(p=>{if(p.fx&&p.fy)P.par(t=>p.fx({t}),t=>p.fy({t}),p.t[0],p.t[1],col(p.c));});
    (cfg.pts||[]).forEach(p=>P.dot(p[0],p[1],col(p[3]||1),p[2]));
    fns.forEach(f=>{if(f.F&&f.lbl&&f.lx!=null){const y=f.F({x:f.lx});P.text(f.lx,y,f.lbl,col(f.c||1));}});
    if(vx!==null){const n=countV(vx);P.line(vx,P.v[2],vx,P.v[3],n>1?'#bf3232':'#14915a',2.2);
      inter(vx).forEach(y=>P.dot(vx,y,n>1?'#bf3232':'#14915a',false,5));
      info.innerHTML=S.vlt(n)+' — '+(n>1?S.vltBad:S.vltOk);}
    if(hy!==null){const xs=interH(hy);const n=xs.length;P.line(P.v[0],hy,P.v[1],hy,n>1?'#bf3232':'#14915a',2.2);xs.forEach(x=>P.dot(x,hy,n>1?'#bf3232':'#14915a',false,5));
      info.innerHTML=S.hlt(n)+' — '+(n>1?S.hltBad:S.hltOk);}
  });
  function inter(a){const ys=[];
    fns.forEach(f=>{if(!f.F)return;if(f.a!=null&&a<f.a)return;if(f.b!=null&&a>f.b)return;const y=f.F({x:a});if(Number.isFinite(y))ys.push(y);});
    pars.forEach(p=>{const N=2000;let px=null,pt=null;for(let k=0;k<=N;k++){const t=p.t[0]+(p.t[1]-p.t[0])*k/N;const x=p.fx({t})-a;
      if(px!==null&&Number.isFinite(x)&&Number.isFinite(px)&&(x===0||(px<0)!==(x<0))){let lo=pt,hi=t;for(let j=0;j<40;j++){const m=(lo+hi)/2;const xm=p.fx({t:m})-a;if((xm<0)===(px<0))lo=m;else hi=m;}
        const y=p.fy({t:(lo+hi)/2});if(!ys.some(u=>Math.abs(u-y)<1e-6))ys.push(y);}
      px=x;pt=t;}});
    return ys;}
  function countV(a){return inter(a).length;}
  function interH(b){const xs=[];fns.forEach(f=>{if(!f.F)return;const a0=f.a!=null?f.a:P.v[0]-20,b0=f.b!=null?f.b:P.v[1]+20;const N=4000;let pv=null,px=null;
    for(let k=0;k<=N;k++){const x=a0+(b0-a0)*k/N;const v=f.F({x})-b;if(Number.isFinite(v)&&Math.abs(v)<1e-12){if(!xs.some(u=>Math.abs(u-x)<1e-6))xs.push(x);}
      else if(pv!==null&&Number.isFinite(v)&&Number.isFinite(pv)&&(pv<0)!==(v<0)&&Math.abs(v-pv)<10){let lo=px,hi=x;for(let j=0;j<50;j++){const m=(lo+hi)/2;const vm=f.F({x:m})-b;if((vm<0)===(pv<0))lo=m;else hi=m;}xs.push((lo+hi)/2);}
      pv=v;px=x;}});return xs;}
  if(cfg.vlt){P.onDown=(x,y)=>{if(vx!==null){vx=x;P.draw();return true;}hy=y;P.draw();return true;};P.onMove=(x,y)=>{if(vx!==null)vx=x;else hy=y;P.draw();};host.appendChild(info);}
  P.onHover=(x)=>{const f=fns.find(f=>f.F);if(!f||cfg.vlt)return null;const y=f.F({x});return 'x = '+fmt(x,2)+' , y = '+fmt(y,3);};
  if(cfg.input||cfg.presets){
    const row=el('div','wfx');row.innerHTML='<span>'+S.fx+'</span><input type="text" spellcheck="false" autocomplete="off"><span class="st"></span>';
    const inp=row.querySelector('input'),st=row.querySelector('.st');inp.value=fns[0]?fns[0].e:'x^2';inp.setAttribute('aria-label',S.fx);
    const pv=el('div','wform');
    const upd=()=>{const F=comp(inp.value,['x']);if(!F){st.className='st bad';st.textContent=S.bad;return;}st.className='st ok';st.textContent='';
      fns[0]={e:inp.value,F,c:1};try{pv.innerHTML=tx('y='+MC.toTeX(MC.parse(inp.value,{vars:['x']})));}catch(e){}P.draw();};
    inp.addEventListener('input',upd);host.appendChild(row);host.appendChild(pv);
    if(cfg.presets)chips(host,cfg.presets.map(p=>({lbl:tx(p.t||p.e)})),-1,i=>{inp.value=cfg.presets[i].e;if(cfg.presets[i].view){P.v=cfg.presets[i].view.slice();}upd();});
    upd();
  }
  return P.destroy;
};

/* ---------- trans: y = a f(b(x - h)) + k ---------- */
const BASES=[{e:'x^2',t:'x^2',key:[0,0]},{e:'sqrt(x)',t:'\\sqrt{x}',key:[0,0]},{e:'abs(x)',t:'|x|',key:[0,0]},{e:'x^3',t:'x^3',key:[0,0]},{e:'1/x',t:'\\tfrac{1}{x}',key:[1,1]},{e:'sin(x)',t:'\\sin x',key:[0,0]},{e:'2^x',t:'2^x',key:[0,1]}];
CW.trans=function(host,cfg,lang){
  const S=T[lang];let bi=cfg.base||0;let a=1,b=1,h=0,k=0;
  const pv=el('div','wform');host.appendChild(pv);
  const P=Plot(host,cfg.view||[-7,7,-5,5]);
  const info=el('div','winfo');
  P.layers.push((ctx,P)=>{
    const B=comp(BASES[bi].e);P.fn(x=>B({x}),col(0)==='#6b7280'?'#9aa0ac':'#9aa0ac',2,true);
    P.fn(x=>a*B({x:b*(x-h)})+k,col(1),2.8);
    const kp=BASES[bi].key;const X=kp[0]/b+h,Y=a*kp[1]+k;P.dot(kp[0],kp[1],'#9aa0ac',false,4);P.dot(X,Y,col(2),false,6);P.text(X,Y,'('+fmt(X,2)+', '+fmt(Y,2)+')',col(2));
  });
  const row=el('div','wrow');host.appendChild(row);host.appendChild(info);
  const sa=slider(row,'a',-3,3,0.5,1,null,v=>{a=v;u();});
  const sb=slider(row,'b',-3,3,0.5,1,null,v=>{b=v===0?0.5:v;u();});
  const sh=slider(row,'h',-5,5,0.5,0,null,v=>{h=v;u();});
  const sk=slider(row,'k',-5,5,0.5,0,null,v=>{k=v;u();});
  const ch=chips(host,BASES.map(x=>({lbl:tx('f(x)='+x.t)})),bi,i=>{bi=i;u();});
  host.insertBefore(ch,pv);
  function u(){
    const num=v=>fmt(v,2).replace('−','-');
    const inner=(b===1?'':b===-1?'-':num(b))+(h===0?'x':(b===1?'':'(')+'x'+(h>0?'-'+num(h):'+'+num(-h))+(b===1?'':')'));
    const fx=BASES[bi].t.replace(/x/g,'{'+inner+'}').replace('\\sqrt{{','\\sqrt{{');
    const A=a===1?'':a===-1?'-':num(a)+'\\,';
    pv.innerHTML=tx('y='+A+'f\\!\\left('+inner+'\\right)'+(k===0?'':(k>0?'+':'')+num(k))+'\\quad\\text{ }f(x)='+BASES[bi].t);
    const parts=[];if(h)parts.push(S.shiftR(h));if(b!==1){if(b<0)parts.push(S.reflY);if(Math.abs(b)!==1)parts.push(S.stretchH(b));}
    if(a!==1){if(a<0)parts.push(S.reflX);if(Math.abs(a)!==1)parts.push(S.stretchV(a));}if(k)parts.push(S.shiftU(k));
    info.textContent=parts.length?parts.join(' · '):S.none;P.draw();}
  u();return P.destroy;
};

/* ---------- inv: f, f^-1 and the mirror line y = x ---------- */
CW.inv=function(host,cfg,lang){
  const S=T[lang];let pi=0;let s=cfg.pairs[0].s0;
  const pv=el('div','wform');host.appendChild(pv);
  const P=Plot(host,cfg.view||[-4,6,-4,6],{square:true});
  const row=el('div','wrow');const info=el('div','winfo');
  P.layers.push((ctx,P)=>{const p=cfg.pairs[pi];const F=comp(p.f),G=comp(p.g);
    P.line(P.v[0],P.v[0],P.v[1],P.v[1],'#9aa0ac',1.4,true);
    P.fn(x=>F({x}),col(1),2.8,false,p.fd[0],p.fd[1]);P.fn(x=>G({x}),col(2),2.8,false,p.gd[0],p.gd[1]);
    const y=F({x:s});if(Number.isFinite(y)){P.line(s,y,y,s,col(4),1.6,true);P.dot(s,y,col(1));P.dot(y,s,col(2));
      P.text(s,y,'('+fmt(s,2)+', '+fmt(y,2)+')',col(1));P.text(y,s,'('+fmt(y,2)+', '+fmt(s,2)+')',col(2),6,18);
      info.innerHTML=tx('f('+fmt(s,2).replace('−','-')+')='+fmt(y,3).replace('−','-')+'\\quad\\Longleftrightarrow\\quad f^{-1}('+fmt(y,3).replace('−','-')+')='+fmt(s,2).replace('−','-'));}});
  const ch=chips(host,cfg.pairs.map(p=>({lbl:tx(p.t)})),0,i=>{pi=i;const p=cfg.pairs[i];sl.el.min=p.fd[0]+0.01;sl.el.max=p.fd[1];sl.el.step=(p.fd[1]-p.fd[0])/200;s=p.s0;sl.set(s);head();P.draw();});
  host.insertBefore(ch,pv);
  host.appendChild(row);host.appendChild(info);
  const p0=cfg.pairs[0];const sl=slider(row,'x',p0.fd[0]+0.01,p0.fd[1],(p0.fd[1]-p0.fd[0])/200,s,v=>fmt(v,2),v=>{s=v;P.draw();});
  function head(){const p=cfg.pairs[pi];pv.innerHTML=tx('\\color{'+col(1)+'}{y='+p.ft+'}\\qquad\\color{'+col(2)+'}{y='+p.gt+'}');}
  head();return P.destroy;
};

/* ---------- polar curves r = f(theta) ---------- */
CW.polar=function(host,cfg,lang){
  const S=T[lang];let cur=0;let th=0,playing=null;
  const pv=el('div','wform');host.appendChild(pv);
  const P=Plot(host,cfg.view||[-3,3,-3,3],{square:true});
  let R=null,t0=0,t1=2*PI;
  const info=el('div','winfo');
  P.layers.push((ctx,P)=>{if(!R)return;const f=t=>R({theta:t});
    const dark=document.documentElement.dataset.theme==='dark';ctx.strokeStyle=dark?'#2e3343':'#d3d3ca';ctx.lineWidth=1;
    for(let r=1;r<=Math.ceil(Math.max(Math.abs(P.v[0]),Math.abs(P.v[1]),Math.abs(P.v[2]),Math.abs(P.v[3]))*1.5);r++){ctx.beginPath();ctx.arc(P.X(0),P.Y(0),Math.abs(P.X(r)-P.X(0)),0,2*PI);ctx.stroke();}
    P.par(t=>f(t)*Math.cos(t),t=>f(t)*Math.sin(t),t0,t1,'#9aa0ac',1.6,true);
    P.par(t=>f(t)*Math.cos(t),t=>f(t)*Math.sin(t),t0,th,col(1),3);
    const r=f(th);const x=r*Math.cos(th),y=r*Math.sin(th);const L=Math.max(Math.abs(r),1)+1;
    P.line(0,0,L*Math.cos(th),L*Math.sin(th),col(4),1.5,true);
    ctx.strokeStyle=col(4);ctx.lineWidth=1.6;ctx.beginPath();const rr=22;ctx.arc(P.X(0),P.Y(0),rr,0,-th,th>0);ctx.stroke();
    if(Number.isFinite(r)){P.line(0,0,x,y,r<0?col(2):col(3),2.2);P.dot(x,y,r<0?col(2):col(3));}
    info.innerHTML=tx('\\theta='+fmt(th,3).replace('−','-')+',\\; r='+fmt(r,3).replace('−','-')+',\\; (x,y)=('+fmt(x,3).replace('−','-')+','+fmt(y,3).replace('−','-')+')')+(r<0?' — '+S.neg:'');});
  const row=el('div','wfx');row.innerHTML='<span>r(θ) =</span><input type="text" spellcheck="false" autocomplete="off">';const inp=row.querySelector('input');inp.setAttribute('aria-label','r(θ)');
  const ch=chips(host,cfg.presets.map(p=>({lbl:tx(p.t)})),0,i=>{cur=i;inp.value=cfg.presets[i].r;t0=cfg.presets[i].th[0];t1=cfg.presets[i].th[1];sl.el.min=t0;sl.el.max=t1;th=t1;sl.set(th);if(cfg.presets[i].view)P.v=cfg.presets[i].view.slice();set();});
  host.insertBefore(ch,pv);host.appendChild(row);
  const rw=el('div','wrow');host.appendChild(rw);host.appendChild(info);
  const sl=slider(rw,'θ',0,2*PI,0.01,2*PI,v=>fmt(v,2),v=>{th=v;P.draw();});
  const pb=el('button','btn',S.play);pb.type='button';rw.appendChild(pb);
  pb.onclick=()=>{if(playing){cancelAnimationFrame(playing);playing=null;pb.textContent=S.play;return;}pb.textContent=S.pause;th=t0;let last=performance.now();
    const go=(now)=>{th+=(now-last)/1000*(t1-t0)/5;last=now;if(th>=t1){th=t1;sl.set(th);P.draw();playing=null;pb.textContent=S.play;return;}sl.set(th);P.draw();playing=requestAnimationFrame(go);};playing=requestAnimationFrame(go);};
  function set(){R=comp(inp.value,['theta']);try{pv.innerHTML=tx('r='+MC.toTeX(MC.parse(inp.value,{vars:['theta']})));}catch(e){}P.draw();}
  inp.addEventListener('input',set);
  const p=cfg.presets[0];inp.value=p.r;t0=p.th[0];t1=p.th[1];sl.el.min=t0;sl.el.max=t1;th=t1;sl.set(th);set();
  return ()=>{if(playing)cancelAnimationFrame(playing);P.destroy();};
};

/* ---------- parametric curves x = x(t), y = y(t) ---------- */
CW.param=function(host,cfg,lang){
  const S=T[lang];let cur=0,t=0,playing=null;
  const pv=el('div','wform');host.appendChild(pv);
  const P=Plot(host,cfg.presets[0].view||[-2,2,-2,2],{square:true});
  let FX,FY,pr;
  const info=el('div','winfo');
  P.layers.push((ctx,P)=>{if(!FX)return;
    P.par(s=>FX({t:s}),s=>FY({t:s}),pr.t[0],pr.t[1],'#9aa0ac',1.6,true);
    P.par(s=>FX({t:s}),s=>FY({t:s}),pr.t[0],t,col(1),3);
    if(pr.wheel){const a=pr.wheel;ctx.strokeStyle=col(4);ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(P.X(a*t),P.Y(a),Math.abs(P.X(a)-P.X(0)),0,2*PI);ctx.stroke();P.line(a*t,a,FX({t}),FY({t}),col(4),1.4);P.dot(a*t,a,col(4),false,3.5);}
    const x=FX({t}),y=FY({t});P.dot(x,y,col(2));
    info.innerHTML=tx('t='+fmt(t,2).replace('−','-')+',\\;\\; x='+fmt(x,3).replace('−','-')+',\\;\\; y='+fmt(y,3).replace('−','-'));});
  const ch=chips(host,cfg.presets.map(p=>({lbl:tx(p.t2||p.name)})),0,i=>load(i));
  host.insertBefore(ch,pv);
  const rw=el('div','wrow');host.appendChild(rw);host.appendChild(info);
  const sl=slider(rw,'t',0,1,0.005,0,v=>fmt(v,2),v=>{t=v;P.draw();});
  const pb=el('button','btn',S.play);pb.type='button';rw.appendChild(pb);
  pb.onclick=()=>{if(playing){cancelAnimationFrame(playing);playing=null;pb.textContent=S.play;return;}pb.textContent=S.pause;t=pr.t[0];let last=performance.now();
    const go=(now)=>{t+=(now-last)/1000*(pr.t[1]-pr.t[0])/6;last=now;if(t>=pr.t[1]){t=pr.t[1];sl.set(t);P.draw();playing=null;pb.textContent=S.play;return;}sl.set(t);P.draw();playing=requestAnimationFrame(go);};playing=requestAnimationFrame(go);};
  function load(i){cur=i;pr=cfg.presets[i];FX=comp(pr.x,['t']);FY=comp(pr.y,['t']);sl.el.min=pr.t[0];sl.el.max=pr.t[1];sl.el.step=(pr.t[1]-pr.t[0])/400;t=pr.t[1];sl.set(t);
    if(pr.view){P.v=pr.view.slice();P.v0=pr.view.slice();}
    pv.innerHTML=tx('x='+pr.xt+',\\quad y='+pr.yt);P.draw();}
  load(0);
  return ()=>{if(playing)cancelAnimationFrame(playing);P.destroy();};
};

/* ---------- unit circle and the sine / cosine graphs ---------- */
CW.unit=function(host,cfg,lang){
  const S=T[lang];let th=PI/6,playing=null;
  const P=Plot(host,[-1.6,7.2,-1.7,1.7],{});P.box.style.aspectRatio='2.2/1';
  const info=el('div','winfo');
  P.layers.push((ctx,P)=>{
    const cx=0,cy=0;ctx.strokeStyle=col(0)==='#6b7280'?'#9aa0ac':'#9aa0ac';ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(P.X(cx),P.Y(cy),Math.abs(P.X(1)-P.X(0)),0,2*PI);ctx.stroke();
    const c=Math.cos(th),s=Math.sin(th);
    P.line(0,0,c,s,col(4),2);P.line(c,0,c,s,col(1),2.6);P.line(0,0,c,0,col(3),2.6);
    ctx.strokeStyle=col(4);ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(P.X(0),P.Y(0),18,0,-(th%(2*PI)),true);ctx.stroke();
    P.dot(c,s,col(2));
    /* sine graph starting at x = 1.6 */
    const off=1.6,k=1;P.fn(x=>Math.sin((x-off)/k),'#9aa0ac',1.5,true,off,off+2*PI);
    P.fn(x=>Math.sin((x-off)/k),col(1),2.8,false,off,off+(th%(2*PI)));
    P.fn(x=>Math.cos((x-off)/k),col(3),2.2,true,off,off+(th%(2*PI)));
    const xg=off+(th%(2*PI));P.dot(xg,Math.sin(th),col(1),false,5);P.line(c,s,xg,Math.sin(th),col(1),1,true);
    info.innerHTML=tx('\\theta='+fmt(th,3)+'\\ \\text{rad}='+fmt(th*180/PI,1)+'^\\circ,\\quad \\color{'+col(1)+'}{\\sin\\theta='+fmt(s,3).replace('−','-')+'},\\quad \\color{'+col(3)+'}{\\cos\\theta='+fmt(c,3).replace('−','-')+'}');});
  const rw=el('div','wrow');host.appendChild(rw);host.appendChild(info);
  const sl=slider(rw,'θ',0,2*PI,0.01,th,v=>fmt(v,2),v=>{th=v;stop();P.draw();});
  const pb=el('button','btn',S.play);pb.type='button';rw.appendChild(pb);
  function stop(){if(playing){cancelAnimationFrame(playing);playing=null;pb.textContent=S.play;}}
  function play(){pb.textContent=S.pause;let last=performance.now();const go=(now)=>{th=(th+(now-last)/1000*0.9)%(2*PI);last=now;sl.set(th);P.draw();playing=requestAnimationFrame(go);};playing=requestAnimationFrame(go);}
  pb.onclick=()=>{if(playing)stop();else play();};
  const RMo=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(cfg.demo&&!RMo)play();
  return ()=>{stop();P.destroy();};
};

/* ---------- nbhd: delta-neighborhood on the number line ---------- */
CW.nbhd=function(host,cfg,lang){
  const S=T[lang];let x0=cfg.x0||1,d=cfg.d||0.5,del=!!cfg.deleted;
  const P=Plot(host,[x0-3,x0+3,-1,1]);P.box.style.aspectRatio='4/1';
  const info=el('div','wform');
  P.layers.push((ctx,P)=>{const c=col(1);ctx.strokeStyle=c;ctx.lineWidth=7;ctx.globalAlpha=.85;ctx.beginPath();ctx.moveTo(P.X(x0-d),P.Y(0));ctx.lineTo(P.X(x0+d),P.Y(0));ctx.stroke();ctx.globalAlpha=1;
    P.dot(x0-d,0,c,true,6);P.dot(x0+d,0,c,true,6);if(del)P.dot(x0,0,c,true,6);else P.dot(x0,0,col(2),false,4);
    P.text(x0-d,0,fmt(x0-d,2),c,-12,-12);P.text(x0+d,0,fmt(x0+d,2),c,-12,-12);});
  const rw=el('div','wrow');host.appendChild(rw);host.appendChild(info);
  slider(rw,'x₀',-3,3,0.5,x0,null,v=>{x0=v;P.v=[x0-3,x0+3,-1,1];u();});
  slider(rw,'δ',0.05,2,0.05,d,null,v=>{d=v;u();});
  const cb=el('label','');cb.innerHTML='<input type="checkbox"> '+S.deleted;cb.querySelector('input').checked=del;cb.querySelector('input').onchange=e=>{del=e.target.checked;u();};rw.appendChild(cb);
  function u(){const a=fmt(x0-d,2).replace('−','-'),b=fmt(x0+d,2).replace('−','-'),c=fmt(x0,2).replace('−','-');
    info.innerHTML=del?tx('\\mathring{U}_{\\delta}('+c+')=('+a+','+c+')\\cup('+c+','+b+')=\\{x:0<|x-'+c+'|<'+fmt(d,2)+'\\}'):tx('U_{\\delta}('+c+')=('+a+','+b+')=\\{x:|x-'+c+'|<'+fmt(d,2)+'\\}');P.draw();}
  u();return P.destroy;
};

/* ---------- sym: test f(-x) against f(x) and -f(x) ---------- */
CW.sym=function(host,cfg,lang){
  const S=T[lang];let i=0,x=1.2;
  const pv=el('div','wform');host.appendChild(pv);
  const P=Plot(host,cfg.view||[-4,4,-4,4]);const info=el('div','winfo');
  P.layers.push((ctx,P)=>{const F=comp(cfg.fns[i].e);P.fn(t=>F({x:t}),col(1),2.8);
    const a=F({x}),b=F({x:-x});
    P.line(P.v[0],0,P.v[1],0,'#9aa0ac',.5);
    if(Number.isFinite(a))P.dot(x,a,col(1));if(Number.isFinite(b))P.dot(-x,b,col(2));
    if(Number.isFinite(a)&&Number.isFinite(b)){P.line(x,a,-x,b,col(4),1.3,true);P.text(x,a,'(x, f(x))',col(1));P.text(-x,b,'(−x, f(−x))',col(2),-6,-6,'right');}
    const near=(u,v)=>Math.abs(u-v)<1e-9*Math.max(1,Math.abs(u));
    info.innerHTML=tx('x='+fmt(x,2).replace('−','-')+':\\; f(x)='+fmt(a,3).replace('−','-')+',\\; f(-x)='+fmt(b,3).replace('−','-'))+' — '+(!Number.isFinite(a)||!Number.isFinite(b)?S.undef:near(a,b)&&near(a,-b)?S.even+' · '+S.odd:near(a,b)?S.even:near(b,-a)?S.odd:S.neither);});
  const ch=chips(host,cfg.fns.map(f=>({lbl:tx(f.t)})),0,k=>{i=k;head();P.draw();});host.insertBefore(ch,pv);
  const rw=el('div','wrow');host.appendChild(rw);host.appendChild(info);
  slider(rw,'x',0,3.5,0.05,x,null,v=>{x=v;P.draw();});
  function head(){pv.innerHTML=tx('f(x)='+cfg.fns[i].t);}head();return P.destroy;
};

/* ---------- mono: compare f(x1) and f(x2) ---------- */
CW.mono=function(host,cfg,lang){
  const S=T[lang];let i=0,x1=-1,x2=1;
  const pv=el('div','wform');host.appendChild(pv);
  const P=Plot(host,cfg.view||[-4,4,-2,6]);const info=el('div','winfo');
  P.layers.push((ctx,P)=>{const F=comp(cfg.fns[i].e);P.fn(t=>F({x:t}),col(1),2.8);
    const a=F({x:x1}),b=F({x:x2});
    if(Number.isFinite(a)){P.line(x1,0,x1,a,col(3),1.4,true);P.dot(x1,a,col(3));P.text(x1,a,'x₁',col(3));}
    if(Number.isFinite(b)){P.line(x2,0,x2,b,col(2),1.4,true);P.dot(x2,b,col(2));P.text(x2,b,'x₂',col(2));}
    const lo=Math.min(x1,x2),hi=Math.max(x1,x2);const fl=F({x:lo}),fh=F({x:hi});
    info.innerHTML=tx('x_1='+fmt(lo,2).replace('−','-')+',\\ x_2='+fmt(hi,2).replace('−','-')+':\\; f(x_1)='+fmt(fl,3).replace('−','-')+',\\; f(x_2)='+fmt(fh,3).replace('−','-'))+' — '+(!Number.isFinite(fl)||!Number.isFinite(fh)?S.undef:Math.abs(fl-fh)<1e-12?S.eq:fl<fh?S.inc:S.dec);});
  const ch=chips(host,cfg.fns.map(f=>({lbl:tx(f.t)})),0,k=>{i=k;head();P.draw();});host.insertBefore(ch,pv);
  const rw=el('div','wrow');host.appendChild(rw);host.appendChild(info);
  slider(rw,'x₁',-3.5,3.5,0.05,x1,null,v=>{x1=v;P.draw();});slider(rw,'x₂',-3.5,3.5,0.05,x2,null,v=>{x2=v;P.draw();});
  function head(){pv.innerHTML=tx('f(x)='+cfg.fns[i].t);}head();return P.destroy;
};

/* ---------- comp: composition machine x -> g(x) -> f(g(x)) ---------- */
CW.comp=function(host,cfg,lang){
  const S=T[lang];let i=0,x=cfg.x0||1;
  const pv=el('div','wform');host.appendChild(pv);
  const flow=el('div','flow');host.appendChild(flow);
  const rw=el('div','wrow');host.appendChild(rw);
  const ch=chips(host,cfg.pairs.map(p=>({lbl:tx(p.t)})),0,k=>{i=k;u();});host.insertBefore(ch,pv);
  slider(rw,'x',cfg.min!=null?cfg.min:-3,cfg.max!=null?cfg.max:5,0.05,x,null,v=>{x=v;u();});
  function u(){const p=cfg.pairs[i];const G=comp(p.g),F=comp(p.f);const gx=G({x});const fx=Number.isFinite(gx)?F({x:gx}):NaN;
    pv.innerHTML=tx('u=g(x)='+p.gt+',\\qquad y=f(u)='+p.ft);
    const box=(v,lab,bad)=>'<div class="fb'+(bad?' op':'')+'"><b>'+(Number.isFinite(v)?fmt(v,3):'✗')+'</b><small>'+lab+'</small></div>';
    flow.innerHTML=box(x,'x')+'<span class="fa">→</span>'+'<div class="fb op"><b>g</b><small>'+tx(p.gt)+'</small></div><span class="fa">→</span>'+box(gx,'u = g(x)',!Number.isFinite(gx))+'<span class="fa">→</span>'+'<div class="fb op"><b>f</b><small>'+tx(p.ft)+'</small></div><span class="fa">→</span>'+box(fx,'y = f(u)',!Number.isFinite(fx))+
      (!Number.isFinite(gx)?'<div class="winfo" style="width:100%">x '+S.dom+' g</div>':!Number.isFinite(fx)?'<div class="winfo" style="width:100%">u = '+fmt(gx,3)+' '+S.inner+'</div>':'');}
  u();
};

/* ---------- seq: terms of a sequence, optional epsilon band and N(eps) ---------- */
CW.seq=function(host,cfg,lang){
  const S=T[lang];let i=cfg.start||0,le=Math.log10(cfg.eps||0.2);
  const pv=el('div','wform');host.appendChild(pv);
  const P=Plot(host,cfg.seqs[i].view||[0,30,-1.5,1.5]);const info=el('div','winfo');
  let F=null,N=0;
  function calcN(q,eps){if(q.a==null)return null;let last=0;const M=q.rec?(q.big||5000):(q.big||200000);for(let n=1;n<=M;n++){const v=F({n});if(!(Math.abs(v-q.a)<eps))last=n;}return last;}
  P.layers.push((ctx,P)=>{const q=cfg.seqs[i];const eps=+fe(le);const nm=q.nmax||40;
    if(cfg.band&&q.a!=null){const c=col(3);ctx.fillStyle=c;ctx.globalAlpha=.12;const y1=P.Y(q.a+eps),y2=P.Y(q.a-eps);ctx.fillRect(0,y1,P.X(P.v[1])+9999,y2-y1);ctx.globalAlpha=1;
      P.line(P.v[0],q.a+eps,P.v[1],q.a+eps,c,1.3,true);P.line(P.v[0],q.a-eps,P.v[1],q.a-eps,c,1.3,true);P.line(P.v[0],q.a,P.v[1],q.a,col(5),1.2);
      if(N>0&&N<=P.v[1]){P.line(N+0.5,P.v[2],N+0.5,P.v[3],col(4),1.6,true);P.text(N+0.5,P.v[3]-(P.v[3]-P.v[2])*0.06,'N = '+N,col(4));}}
    if(q.a!=null&&!cfg.band)P.line(P.v[0],q.a,P.v[1],q.a,col(5),1.2,true);
    if(q.par){q.par.forEach((L,k)=>{if(L!=null)P.line(P.v[0],L,P.v[1],L,col(k?2:1),1.3,true);});}
    for(let n=1;n<=nm;n++){const v=F({n});if(!Number.isFinite(v))continue;const inside=!cfg.band||q.a==null?null:n>N;
      P.dot(n,v,q.par?col(n%2?1:2):inside===null?col(1):inside?col(3):col(2),false,n>60?2.6:4);}
  });
  const ch=chips(host,cfg.seqs.map(q=>({lbl:tx(q.rec?q.t:'x_n='+q.t)})),i,k=>{i=k;if(cfg.seqs[i].view){P.v=cfg.seqs[i].view.slice();P.v0=P.v.slice();}u();});host.insertBefore(ch,pv);
  const rw=el('div','wrow');host.appendChild(rw);host.appendChild(info);
  if(cfg.band)slider(rw,'ε',-3,0,0.05,le,fe,v=>{le=v;u();});
  function recF(q){const g=comp(q.rec,['x']);const a=[NaN,q.x1];const M=q.big||5000;for(let n=2;n<=M;n++)a[n]=g({x:a[n-1]});return o=>o.n<a.length?a[o.n]:a[a.length-1];}
  function u(){const q=cfg.seqs[i];F=q.rec?recF(q):comp(q.e,['n']);const eps=+fe(le);
    pv.innerHTML=tx((q.rec?q.t:'x_n='+q.t)+(q.a!=null?'\\quad\\to\\quad '+q.at:''));
    const first=[];for(let n=1;n<=6;n++)first.push(fmt(F({n}),4));
    let h=S.terms+' <span dir="ltr">'+first.join(' , ')+' , …</span>';
    if(q.k)h+='<br>'+S.beh[q.k];
    if(q.par)h+='<br>'+S.par(q.par.map(v=>v==null?'—':fmt(v,3)));
    if(cfg.band){if(q.a==null){N=0;h+='<br>'+S.noBand;}else{N=calcN(q,eps);h+='<br>'+(N===0?S.Nzero(fe(le)):S.Nis(fe(le),N));}}
    info.innerHTML=h;P.draw();}
  u();return P.destroy;
};

/* ---------- lim: approach a point from the left and from the right ---------- */
CW.lim=function(host,cfg,lang){
  const S=T[lang];let i=0,lh=-0.3;
  const pv=el('div','wform');host.appendChild(pv);
  const P=Plot(host,cfg.fns[0].view||[-3,3,-2,4]);const info=el('div','winfo');let F=null;
  P.layers.push((ctx,P)=>{const q=cfg.fns[i];const h=+fe(lh);
    P.fn(x=>F({x}),col(1),2.8,false,null,q.a-1e-9);P.fn(x=>F({x}),col(1),2.8,false,q.a+1e-9,null);
    if(q.L!=null&&q.L!=='inf')P.dot(q.a,q.L,col(1),true);
    if(q.R!=null&&q.R!=='inf'&&q.R!==q.L)P.dot(q.a,q.R,col(1),true);
    if(q.v!=null)P.dot(q.a,q.v,col(1),false);
    P.line(q.a,P.v[2],q.a,P.v[3],'#9aa0ac',1,true);
    [[-1,col(3)],[1,col(2)]].forEach(([s,c])=>{const x=q.a+s*h,y=F({x});if(!Number.isFinite(y))return;
      P.line(x,0,x,y,c,1.3,true);P.line(0,y,x,y,c,1.3,true);P.dot(x,y,c,false,6);P.dot(x,0,c,false,4);});
  });
  const ch=chips(host,cfg.fns.map(q=>({lbl:tx(q.t)})),0,k=>{i=k;if(cfg.fns[i].view){P.v=cfg.fns[i].view.slice();P.v0=P.v.slice();}u();});host.insertBefore(ch,pv);
  const rw=el('div','wrow');host.appendChild(rw);host.appendChild(info);
  slider(rw,'h',-3,0,0.05,lh,fe,v=>{lh=v;u();});
  const sv=v=>v==='inf'?'∞':v==='-inf'?'−∞':fmt(v,4);
  function u(){const q=cfg.fns[i];F=comp(q.e,['x']);const h=+fe(lh);
    pv.innerHTML=tx('f(x)='+q.t+',\\qquad x\\to '+q.at);
    const l=F({x:q.a-h}),r=F({x:q.a+h});
    let s='<span dir="ltr">x = '+fmt(q.a-h,4)+' → f = '+fmt(l,5)+'</span> ('+S.left+')<br><span dir="ltr">x = '+fmt(q.a+h,4)+' → f = '+fmt(r,5)+'</span> ('+S.right+')';
    if(h<0.0021){s+='<br><b>'+(q.L==='inf'&&q.R==='inf'?S.limInf:q.L===q.R?S.limIs(sv(q.L)):S.limNo(sv(q.L),sv(q.R)))+'</b>';if(q.vn)s+='<br>'+S.valNote(q.v==null?null:fmt(q.v,4));}
    info.innerHTML=s;P.draw();}
  u();return P.destroy;
};

/* ---------- epsd: epsilon band, delta strip (or X for limits at infinity) ---------- */
CW.epsd=function(host,cfg,lang){
  const S=T[lang];let i=0,le=Math.log10(cfg.eps||0.5),ld=Math.log10(cfg.d||0.5),X=cfg.X||5;
  const pv=el('div','wform');host.appendChild(pv);
  const P=Plot(host,cfg.fns[0].view||[-1,5,-1,6]);const info=el('div','winfo');let F=null,ok=true,bad=[];
  const inf=()=>cfg.fns[i].mode==='inf';
  function check(){const q=cfg.fns[i];const eps=+fe(le);bad=[];
    if(inf()){const B=Math.max(P.v0[1],X)*3;for(let k=1;k<=1500;k++){const x=X+(B-X)*k/1500;const y=F({x});if(!(Math.abs(y-q.A)<eps))bad.push([x,y]);}
      if(q.both)for(let k=1;k<=1500;k++){const x=-X-(B-X)*k/1500;const y=F({x});if(!(Math.abs(y-q.A)<eps))bad.push([x,y]);}}
    else{const d=+fe(ld);for(let k=1;k<1500;k++){const h=d*k/1500;[q.a-h,q.a+h].forEach(x=>{const y=F({x});if(!(Math.abs(y-q.A)<eps))bad.push([x,y]);});}}
    ok=!bad.length;}
  function best(){const q=cfg.fns[i];const eps=+fe(le);
    if(inf()){let b=0;const B=1e6;for(let k=4000;k>=1;k--){const x=Math.pow(B,k/4000);const y1=F({x}),y2=q.both?F({x:-x}):q.A;if(!(Math.abs(y1-q.A)<eps)||!(Math.abs(y2-q.A)<eps)){b=x;break;}}return b;}
    const H=(P.v0[1]-P.v0[0]);let b=H;for(let k=1;k<=6000;k++){const h=H*Math.pow(10,-4+4*k/6000);const y1=F({x:q.a-h}),y2=F({x:q.a+h});if(!(Math.abs(y1-q.A)<eps)||!(Math.abs(y2-q.A)<eps)){b=H*Math.pow(10,-4+4*(k-1)/6000);break;}}return b;}
  P.layers.push((ctx,P)=>{const q=cfg.fns[i];const eps=+fe(le);const c=col(3),c2=col(5);
    ctx.globalAlpha=.13;ctx.fillStyle=c;const y1=P.Y(q.A+eps),y2=P.Y(q.A-eps);ctx.fillRect(0,y1,9999,y2-y1);
    ctx.fillStyle=c2;if(inf()){const x1=P.X(X);ctx.fillRect(x1,0,9999,9999);if(q.both)ctx.fillRect(-9999,0,P.X(-X)+9999,9999);}else{const d=+fe(ld);const a1=P.X(q.a-d),a2=P.X(q.a+d);ctx.fillRect(a1,0,a2-a1,9999);}
    ctx.globalAlpha=1;
    P.line(P.v[0],q.A+eps,P.v[1],q.A+eps,c,1.2,true);P.line(P.v[0],q.A-eps,P.v[1],q.A-eps,c,1.2,true);P.line(P.v[0],q.A,P.v[1],q.A,c,1);
    P.fn(x=>F({x}),col(1),2.6);
    if(!inf()){P.dot(q.a,q.A,col(1),true);P.text(q.a,P.v[3],'x₀',col(4),4,22);}
    else{P.text(X,P.v[2],'X',col(4),4,-4);if(q.both)P.text(-X,P.v[2],'−X',col(4),4,-4);}
    bad.forEach(p=>{if(Number.isFinite(p[1])&&p[0]>=P.v[0]&&p[0]<=P.v[1])P.dot(p[0],Math.max(P.v[2],Math.min(P.v[3],p[1])),'#bf3232',false,2.2);});
  });
  const ch=chips(host,cfg.fns.map(q=>({lbl:tx(q.t)})),0,k=>{i=k;if(cfg.fns[i].view){P.v=cfg.fns[i].view.slice();P.v0=P.v.slice();}build();u();});host.insertBefore(ch,pv);
  const rw=el('div','wrow');host.appendChild(rw);host.appendChild(info);
  let s2=null;
  function build(){rw.innerHTML='';slider(rw,'ε',-2,0.3,0.02,le,fe,v=>{le=v;u();});
    if(inf())s2=slider(rw,'X',0,cfg.fns[i].Xmax||30,0.1,Math.min(X,cfg.fns[i].Xmax||30),v=>fmt(v,2),v=>{X=v;u();});
    else s2=slider(rw,'δ',-3,0.3,0.02,ld,fe,v=>{ld=v;u();});}
  function u(){const q=cfg.fns[i];F=comp(q.e,['x']);
    pv.innerHTML=tx('\\displaystyle '+(inf()?'\\lim_{x\\to'+(q.both?'\\infty':'+\\infty')+'}':'\\lim_{x\\to '+q.at+'}')+q.t+'='+q.At);
    check();const b=best();
    info.innerHTML=(inf()?(ok?S.xOk:S.xBad)+'<br>'+S.xBest(fmt(b,3)):(ok?S.dOk:S.dBad)+'<br>'+S.dBest(fmt(b,4)));P.draw();}
  build();u();return P.destroy;
};

/* ---------- bisect: bisection method for a root in [a,b] ---------- */
CW.bisect=function(host,cfg,lang){
  const S=T[lang];let i=0,k=0;
  const pv=el('div','wform');host.appendChild(pv);
  const P=Plot(host,cfg.fns[0].view||[-0.2,1.2,-1.5,1.5]);const info=el('div','winfo');let F=null,steps=[];
  function run(){const q=cfg.fns[i];let a=q.a,b=q.b;steps=[[a,b]];for(let j=0;j<20;j++){const m=(a+b)/2;const fm=F({x:m});if(F({x:a})*fm<=0)b=m;else a=m;steps.push([a,b]);}}
  P.layers.push((ctx,P)=>{const q=cfg.fns[i];const [a,b]=steps[k];
    ctx.globalAlpha=.14;ctx.fillStyle=col(3);ctx.fillRect(P.X(a),0,Math.max(2,P.X(b)-P.X(a)),9999);ctx.globalAlpha=1;
    P.fn(x=>F({x}),col(1),2.6);P.line(P.v[0],0,P.v[1],0,'#9aa0ac',1);
    for(let j=0;j<k;j++){const m=(steps[j][0]+steps[j][1])/2;P.dot(m,F({x:m}),col(4),false,3.5);}
    P.dot(a,F({x:a}),col(2),false,5);P.dot(b,F({x:b}),col(3),false,5);});
  const ch=chips(host,cfg.fns.map(q=>({lbl:tx(q.t)})),0,j=>{i=j;if(cfg.fns[i].view){P.v=cfg.fns[i].view.slice();P.v0=P.v.slice();}u();});host.insertBefore(ch,pv);
  const rw=el('div','wrow');host.appendChild(rw);host.appendChild(info);
  slider(rw,'k',0,15,1,0,v=>String(v),v=>{k=v;u();});
  function u(){const q=cfg.fns[i];F=comp(q.e,['x']);run();const [a,b]=steps[k];const m=(a+b)/2;
    pv.innerHTML=tx('f(x)='+q.t+',\\quad ['+q.a+','+q.b+']');
    info.innerHTML='<span dir="ltr">k = '+k+' : ['+fmt(a,6)+' , '+fmt(b,6)+']</span><br>'+S.bis(fmt(m,6),fmt((b-a)/2,6),fmt(F({x:m}),6));P.draw();}
  u();return P.destroy;
};
/* ---------- numerical derivative used by the derivative widgets ---------- */
function nd(F,x){const h=1e-4*Math.max(1,Math.abs(x));return (F({x:x+h})-F({x:x-h}))/(2*h);}

/* ---------- secant: secant lines through M0 and M approach the tangent as Δx → 0 ---------- */
CW.secant=function(host,cfg,lang){
  const S=T[lang];let i=0,lh=0,sg=1;
  const pv=el('div','wform');host.appendChild(pv);
  const P=Plot(host,cfg.fns[0].view||[-1,4,-1,6]);const info=el('div','winfo');let F=null;
  const fa=q=>q.v!=null?q.v:F({x:q.a});
  P.layers.push((ctx,P)=>{const q=cfg.fns[i];const a=q.a,h=sg*(+fe(lh)),ya=fa(q),yb=F({x:a+h});
    P.fn(x=>F({x}),col(1),2.8,false,null,a-1e-9);P.fn(x=>F({x}),col(1),2.8,false,a+1e-9,null);
    if(Number.isFinite(yb)){const k=(yb-ya)/h;const x1=P.v[0],x2=P.v[1];P.line(x1,ya+k*(x1-a),x2,ya+k*(x2-a),col(2),2);
      P.line(a,ya,a+h,ya,col(4),1.3,true);P.line(a+h,ya,a+h,yb,col(4),1.3,true);P.dot(a+h,yb,col(2),false,6);
      if(Math.abs(P.X(a+h)-P.X(a))>34){P.text(a+h/2,ya,'Δx',col(4),-8,16);P.text(a+h,(ya+yb)/2,'Δy',col(4),6,6);P.text(a+h,yb,'M',col(2));}}
    if(!q.nd){const k0=nd(F,a);if(Number.isFinite(k0)){const x1=P.v[0],x2=P.v[1];P.line(x1,ya+k0*(x1-a),x2,ya+k0*(x2-a),col(3),1.8,true);}}
    P.dot(a,ya,col(1),false,6);P.text(a,ya,'M₀',col(1),-26,-6);});
  const ch=chips(host,cfg.fns.map(q=>({lbl:tx(q.t)})),0,k=>{i=k;if(cfg.fns[i].view){P.v=cfg.fns[i].view.slice();P.v0=P.v.slice();}u();});host.insertBefore(ch,pv);
  const rw=el('div','wrow');host.appendChild(rw);
  const sd=chips(rw,[{lbl:S.fromR},{lbl:S.fromL}],0,k=>{sg=k===0?1:-1;u();});
  host.appendChild(info);
  slider(rw,'|Δx|',-3,0.2,0.05,lh,fe,v=>{lh=v;u();});
  function u(){const q=cfg.fns[i];F=comp(q.e,['x']);const a=q.a,h=sg*(+fe(lh));
    pv.innerHTML=tx('f(x)='+q.t+',\\qquad x_0='+q.at);
    const k=(F({x:a+h})-fa(q))/h;
    let s='<span dir="ltr">Δx = '+fmt(h,4)+' , Δy/Δx = '+fmt(k,5)+'</span> ('+S.sec+')';
    if(!q.nd){s+='<br><span dir="ltr">f′(x₀) = '+fmt(nd(F,a),5)+'</span> ('+S.tan+(lang==='ar'?'، الخط المتقطع':', dashed line')+')';
      if(Math.abs(h)<0.0021)s+='<br><b>'+S.secTo(fmt(nd(F,a),4))+'</b>';}
    else{const kl=(F({x:a-1e-4})-fa(q))/(-1e-4),kr=(F({x:a+1e-4})-fa(q))/1e-4;
      if(Math.abs(h)<0.0021){s+=(q.nd==='osc'?'':'<br>'+S.sideSlopes(q.L!=null?q.L:fmt(kl,3),q.R!=null?q.R:fmt(kr,3)))+'<br><b>'+(q.nd==='inf'?S.sideInf:q.nd==='osc'?S.sideOsc:S.sideDiff)+'</b>';}}
    info.innerHTML=s;P.draw();}
  u();return P.destroy;
};

/* ---------- dgraph: a function, its tangent at a movable point, and the graph of f′ ---------- */
CW.dgraph=function(host,cfg,lang){
  const S=T[lang];let i=0,x0=cfg.fns[0].x0!=null?cfg.fns[0].x0:0.5;
  const pv=el('div','wform');host.appendChild(pv);
  const P=Plot(host,cfg.fns[0].view||[-3,3,-3,3]);const info=el('div','winfo');let F=null;
  P.layers.push((ctx,P)=>{const y=F({x:x0}),k=nd(F,x0);
    P.fn(x=>nd(F,x),col(2),2.2);P.fn(x=>F({x}),col(1),2.8);
    if(Number.isFinite(k)&&Number.isFinite(y)){P.line(P.v[0],y+k*(P.v[0]-x0),P.v[1],y+k*(P.v[1]-x0),col(3),1.8,true);
      P.line(x0,y,x0,k,'#9aa0ac',1,true);P.dot(x0,k,col(2),false,5.5);}
    P.dot(x0,y,col(1),false,6);});
  const ch=chips(host,cfg.fns.map(q=>({lbl:tx(q.t)})),0,k=>{i=k;const q=cfg.fns[i];if(q.view){P.v=q.view.slice();P.v0=P.v.slice();}if(q.x0!=null){x0=q.x0;sl.set(x0);}u();});host.insertBefore(ch,pv);
  const lg=el('div','lgd');lg.innerHTML='<span><i style="background:'+col(1)+'"></i>f(x)</span><span><i style="background:'+col(2)+'"></i>f′(x)</span><span><i style="background:'+col(3)+'"></i>'+(lang==='ar'?'المماس':'tangent')+'</span>';host.appendChild(lg);
  const rw=el('div','wrow');host.appendChild(rw);host.appendChild(info);
  const q0=cfg.fns[0];const sl=slider(rw,'x',(q0.xr||[-2.5,2.5])[0],(q0.xr||[-2.5,2.5])[1],0.01,x0,v=>fmt(v,2),v=>{x0=v;u();});
  function u(){const q=cfg.fns[i];F=comp(q.e,['x']);const k=nd(F,x0);
    pv.innerHTML=tx('f(x)='+q.t+(q.dt?',\\qquad f\'(x)='+q.dt:''));
    info.innerHTML='<span dir="ltr">x = '+fmt(x0,3)+' , f(x) = '+fmt(F({x:x0}),4)+' , f′(x) = '+fmt(k,4)+'</span><br><b>'+(Math.abs(k)<0.02?S.dzero:k>0?S.dpos:S.dneg)+'</b>';P.draw();}
  u();return P.destroy;
};

/* ---------- dydx: the increment Δy (along the curve) and the differential dy (along the tangent) ---------- */
CW.dydx=function(host,cfg,lang){
  const S=T[lang];let i=0,lh=-0.3;
  const pv=el('div','wform');host.appendChild(pv);
  const P=Plot(host,cfg.fns[0].view||[-1,4,-1,6]);const info=el('div','winfo');let F=null;
  P.layers.push((ctx,P)=>{const q=cfg.fns[i];const a=q.a,h=+fe(lh),ya=F({x:a}),yb=F({x:a+h}),k=nd(F,a);
    P.fn(x=>F({x}),col(1),2.8);P.line(P.v[0],ya+k*(P.v[0]-a),P.v[1],ya+k*(P.v[1]-a),col(3),1.8,true);
    P.line(a,ya,a+h,ya,'#9aa0ac',1.2,true);
    P.line(a+h,ya,a+h,ya+k*h,col(3),4);P.line(a+h+0.0001,ya+k*h,a+h,yb,col(2),4);
    if(Math.abs(P.X(a+h)-P.X(a))>40){P.text(a+h,ya+k*h/2,'dy',col(3),8,6);if(Math.abs(P.Y(yb)-P.Y(ya+k*h))>14)P.text(a+h,(ya+k*h+yb)/2,'Δy−dy',col(2),8,6);}
    P.dot(a,ya,col(1),false,6);P.dot(a+h,yb,col(1),false,5);});
  const ch=chips(host,cfg.fns.map(q=>({lbl:tx(q.t)})),0,k=>{i=k;if(cfg.fns[i].view){P.v=cfg.fns[i].view.slice();P.v0=P.v.slice();}u();});host.insertBefore(ch,pv);
  const rw=el('div','wrow');host.appendChild(rw);host.appendChild(info);
  slider(rw,'Δx',-3,0.2,0.05,lh,fe,v=>{lh=v;u();});
  function u(){const q=cfg.fns[i];F=comp(q.e,['x']);const a=q.a,h=+fe(lh);const dY=F({x:a+h})-F({x:a}),dy=nd(F,a)*h;
    pv.innerHTML=tx('f(x)='+q.t+',\\qquad x_0='+q.at);
    info.innerHTML='<span dir="ltr">'+S.dyIs(fmt(dY,6),fmt(dy,6),fmt(dY-dy,6))+'</span><br>'+S.dyRatio(fmt((dY-dy)/h,5));P.draw();}
  u();return P.destroy;
};
/* ---------- mvt: chord AB and the points xi where the tangent is parallel to it (Rolle / Lagrange) ---------- */
CW.mvt=function(host,cfg,lang){
  const AR=lang==='ar';let i=0,q=cfg.fns[0],a=q.a,b=q.b;let F=null;
  const pv=el('div','wform');host.appendChild(pv);
  const P=Plot(host,q.view||[-3,3,-3,3]);const info=el('div','winfo');
  function xis(){const k=(F({x:b})-F({x:a}))/(b-a);const N=1200,out=[];let pg=null,px=null;
    for(let j=1;j<N;j++){const x=a+(b-a)*j/N;const g=nd(F,x)-k;
      if(pg!==null&&Number.isFinite(g)&&Number.isFinite(pg)&&(g===0||(pg<0)!==(g<0))){let lo=px,hi=x;for(let t=0;t<50;t++){const m=(lo+hi)/2;const gm=nd(F,m)-k;if((gm<0)===(pg<0))lo=m;else hi=m;}const z=(lo+hi)/2;const hh=1e-5*Math.max(1,Math.abs(z)),fz=F({x:z}),dr=(F({x:z+hh})-fz)/hh,dl=(fz-F({x:z-hh}))/hh,tol=1e-2*Math.max(1,Math.abs(k));if(Math.abs(dr-k)<tol&&Math.abs(dl-k)<tol)out.push(z);}
      pg=g;px=x;}
    return {k,out};}
  P.layers.push((ctx,P)=>{const ya=F({x:a}),yb=F({x:b});const r=xis();
    P.fn(x=>F({x}),col(1),2.8);P.line(a,ya,b,yb,col(2),2.2);
    P.line(a,P.v[2],a,ya,'#9aa0ac',1,true);P.line(b,P.v[2],b,yb,'#9aa0ac',1,true);
    r.out.forEach(x=>{const y=F({x});P.line(P.v[0],y+r.k*(P.v[0]-x),P.v[1],y+r.k*(P.v[1]-x),col(3),1.8,true);P.dot(x,y,col(3),false,5.5);P.text(x,y,'ξ',col(3));});
    P.dot(a,ya,col(2),false,6);P.dot(b,yb,col(2),false,6);P.text(a,ya,'A',col(2),-16);P.text(b,yb,'B',col(2));});
  const ch=chips(host,cfg.fns.map(z=>({lbl:tx(z.t)})),0,k=>{i=k;q=cfg.fns[i];if(q.view){P.v=q.view.slice();P.v0=P.v.slice();}a=q.a;b=q.b;sa.set(a);sb.set(b);u();});host.insertBefore(ch,pv);
  const lg=el('div','lgd');lg.innerHTML='<span><i style="background:'+col(1)+'"></i>y = f(x)</span><span><i style="background:'+col(2)+'"></i>'+(AR?'الوتر AB':'chord AB')+'</span><span><i style="background:'+col(3)+'"></i>'+(AR?'مماس يوازي الوتر':'tangent parallel to AB')+'</span>';host.appendChild(lg);
  const rw=el('div','wrow');host.appendChild(rw);host.appendChild(info);
  const xr=q.xr||[P.v[0],P.v[1]];
  const sa=slider(rw,'a',xr[0],xr[1],0.01,a,v=>fmt(v,2),v=>{if(v<b-0.05){a=v;}else sa.set(a);u();});
  const sb=slider(rw,'b',xr[0],xr[1],0.01,b,v=>fmt(v,2),v=>{if(v>a+0.05){b=v;}else sb.set(b);u();});
  function u(){F=comp(q.e,['x']);const r=xis();
    pv.innerHTML=tx('f(x)='+q.t);
    const xs=r.out.map(x=>fmt(x,4)).join(' , ');
    info.innerHTML=(AR?'ميل الوتر':'Chord slope')+': <span dir="ltr">'+fmt(r.k,4)+'</span>'+(r.out.length?(AR?' ، ':' ; ')+'<span dir="ltr">ξ = '+xs+'</span>':'')+'<br><b>'+(r.out.length?(AR?'عند كل ξ ميل المماس يساوي ميل الوتر: f′(ξ) = (f(b) − f(a))/(b − a)':'at each ξ the tangent slope equals the chord slope: f′(ξ) = (f(b) − f(a))/(b − a)'):(AR?'لا توجد ξ: تحقق من شروط النظرية على [a, b]':'no ξ: check the hypotheses of the theorem on [a, b]'))+'</b>';P.draw();}
  u();return P.destroy;
};

/* ---------- taylor: f and its Taylor polynomial P_n about x0 (coefficients supplied by the build, verified there) ---------- */
CW.taylor=function(host,cfg,lang){
  const AR=lang==='ar';let i=0,n=1;let F=null;
  const pv=el('div','wform');host.appendChild(pv);
  const q0=cfg.fns[0];const P=Plot(host,q0.view||[-4,4,-3,3]);const info=el('div','winfo');
  const Pn=(q,x)=>{let s=0,p=1;for(let k=0;k<=n&&k<q.c.length;k++){s+=q.c[k]*p;p*=(x-q.x0);}return s;};
  P.layers.push((ctx,P)=>{const q=cfg.fns[i];P.fn(x=>F({x}),col(1),3);P.fn(x=>Pn(q,x),col(2),2.2);P.dot(q.x0,F({x:q.x0}),col(3),false,5.5);});
  const ch=chips(host,cfg.fns.map(z=>({lbl:tx(z.t)})),0,k=>{i=k;const q=cfg.fns[i];if(q.view){P.v=q.view.slice();P.v0=P.v.slice();}u();});host.insertBefore(ch,pv);
  const lg=el('div','lgd');lg.innerHTML='<span><i style="background:'+col(1)+'"></i>f(x)</span><span><i style="background:'+col(2)+'"></i>'+(AR?'كثيرة حدود تايلور':'Taylor polynomial')+' Pₙ(x)</span>';host.appendChild(lg);
  const rw=el('div','wrow');host.appendChild(rw);host.appendChild(info);
  const sn=slider(rw,'n',0,cfg.nmax||12,1,n,v=>String(v),v=>{n=v;u();});
  function u(){const q=cfg.fns[i];F=comp(q.e,['x']);
    pv.innerHTML=tx('f(x)='+q.t+',\\qquad x_0='+q.at);
    const xt=q.xt!=null?q.xt:q.x0+1;const e=Math.abs(F({x:xt})-Pn(q,xt));
    info.innerHTML='<span dir="ltr">n = '+n+' ; x = '+fmt(xt,3)+' : |f(x) − Pₙ(x)| = '+(e<1e-12?'< 10⁻¹²':fmt(e,6))+'</span><br><b>'+(AR?'كلما زادت n اقتربت كثيرة الحدود من f على مسافة أبعد عن x₀':'as n grows the polynomial follows f farther away from x₀')+'</b>';P.draw();}
  u();return P.destroy;
};

/* ---------- curv: curvature k, radius R = 1/k and the osculating circle at a moving point ---------- */
CW.curv=function(host,cfg,lang){
  const AR=lang==='ar';let i=0,x0=cfg.fns[0].x0!=null?cfg.fns[0].x0:0.5;let F=null;
  const pv=el('div','wform');host.appendChild(pv);
  const P=Plot(host,cfg.fns[0].view||[-3,3,-2,4],{square:true});const info=el('div','winfo');
  const d2=x=>{const h=1e-3*Math.max(1,Math.abs(x));return (F({x:x+h})-2*F({x})+F({x:x-h}))/(h*h);};
  P.layers.push((ctx,P)=>{const y=F({x:x0}),y1=nd(F,x0),y2=d2(x0);
    P.fn(x=>F({x}),col(1),2.8);
    if(Math.abs(y2)>1e-6){const R=Math.pow(1+y1*y1,1.5)/Math.abs(y2);const cx=x0-y1*(1+y1*y1)/y2,cy=y+(1+y1*y1)/y2;
      P.par(t=>cx+R*Math.cos(t),t=>cy+R*Math.sin(t),0,2*Math.PI,col(2),2);P.line(x0,y,cx,cy,col(2),1.2,true);P.dot(cx,cy,col(2),false,4.5);P.text(cx,cy,'D',col(2));}
    else P.line(P.v[0],y+y1*(P.v[0]-x0),P.v[1],y+y1*(P.v[1]-x0),col(2),2);
    P.dot(x0,y,col(3),false,6);P.text(x0,y,'M',col(3));});
  const ch=chips(host,cfg.fns.map(z=>({lbl:tx(z.t)})),0,k=>{i=k;const q=cfg.fns[i];if(q.view){P.v=q.view.slice();P.v0=P.v.slice();}if(q.x0!=null){x0=q.x0;sl.set(x0);}u();});host.insertBefore(ch,pv);
  const lg=el('div','lgd');lg.innerHTML='<span><i style="background:'+col(1)+'"></i>y = f(x)</span><span><i style="background:'+col(2)+'"></i>'+(AR?'دائرة الانحناء':'osculating circle')+'</span>';host.appendChild(lg);
  const rw=el('div','wrow');host.appendChild(rw);host.appendChild(info);
  const q0=cfg.fns[0];const sl=slider(rw,'x',(q0.xr||[-2,2])[0],(q0.xr||[-2,2])[1],0.01,x0,v=>fmt(v,2),v=>{x0=v;u();});
  function u(){const q=cfg.fns[i];F=comp(q.e,['x']);const y1=nd(F,x0),y2=d2(x0);const k=Math.abs(y2)/Math.pow(1+y1*y1,1.5);
    pv.innerHTML=tx('y='+q.t+',\\qquad k=\\dfrac{|y\'\'|}{(1+y\'^2)^{3/2}}');
    info.innerHTML='<span dir="ltr">x = '+fmt(x0,3)+' ; k = '+fmt(k,4)+(k>1e-6?' ; R = 1/k = '+fmt(1/k,4):'')+'</span><br><b>'+(k<1e-4?(AR?'k ≈ 0: المنحنى هنا يكاد يكون مستقيماً':'k ≈ 0: the curve is almost straight here'):(AR?'كلما صغرت الدائرة زاد الانحناء':'the smaller the circle, the sharper the bend'))+'</b>';P.draw();}
  u();return P.destroy;
};

/* ---------- shared numeric helpers for chapters 6-7 ---------- */
function simp(F,a,b,n){n=n||2000;if(n%2)n++;const h=(b-a)/n;let s=F(a)+F(b);for(let k=1;k<n;k++)s+=(k%2?4:2)*F(a+k*h);return s*h/3;}
function rgba(hex,al){const h=hex.replace('#','');const v=parseInt(h,16);return 'rgba('+((v>>16)&255)+','+((v>>8)&255)+','+(v&255)+','+al+')';}

/* ---------- riemann: rectangles f(xi_i)Δx on n equal parts, the sum and the exact integral (verified at build time) ---------- */
CW.riemann=function(host,cfg,lang){
  const AR=lang==='ar';let i=0,n=6,mode=1;let F=null;
  const pv=el('div','wform');host.appendChild(pv);
  const q0=cfg.fns[0];const P=Plot(host,q0.view||[-1,4,-1,4]);const info=el('div','winfo');
  const xi=(x0,h)=>mode===0?x0:mode===1?x0+h/2:x0+h;
  P.layers.push((ctx,P)=>{const q=cfg.fns[i];const h=(q.b-q.a)/n;
    for(let k=0;k<n;k++){const x0=q.a+k*h,y=F({x:xi(x0,h)});if(!Number.isFinite(y))continue;const c=y>=0?col(1):col(2);
      const X0=P.X(x0),X1=P.X(x0+h),Y0=P.Y(0),Y1=P.Y(y);ctx.fillStyle=rgba(c,0.22);ctx.fillRect(X0,Math.min(Y0,Y1),X1-X0,Math.abs(Y1-Y0));
      ctx.strokeStyle=c;ctx.lineWidth=1.2;ctx.strokeRect(X0,Math.min(Y0,Y1),X1-X0,Math.abs(Y1-Y0));P.dot(xi(x0,h),y,col(3),false,n>40?2:3.5);}
    P.fn(x=>F({x}),col(1),2.8);P.line(q.a,P.v[2],q.a,P.v[3],'#9aa0ac',1,true);P.line(q.b,P.v[2],q.b,P.v[3],'#9aa0ac',1,true);});
  const ch=chips(host,cfg.fns.map(z=>({lbl:tx(z.t)})),0,k=>{i=k;const q=cfg.fns[i];if(q.view){P.v=q.view.slice();P.v0=P.v.slice();}u();});host.insertBefore(ch,pv);
  const ms=chips(host,(AR?['الطرف الأيسر','المنتصف','الطرف الأيمن']:['left endpoint','midpoint','right endpoint']).map(z=>({lbl:z})),1,k=>{mode=k;u();});
  const rw=el('div','wrow');host.appendChild(rw);host.appendChild(info);
  slider(rw,'n',1,cfg.nmax||100,1,n,v=>String(v),v=>{n=v;u();});
  function u(){const q=cfg.fns[i];F=comp(q.e,['x']);const h=(q.b-q.a)/n;let s=0;for(let k=0;k<n;k++)s+=F({x:xi(q.a+k*h,h)})*h;
    pv.innerHTML=tx('\\int_{'+q.at+'}^{'+q.bt+'}'+q.t+'\\,\\mathrm dx');
    info.innerHTML='<span dir="ltr">n = '+n+' ; Δx = '+fmt(h,4)+' ; Σ f(ξᵢ)Δx = '+fmt(s,6)+' ; '+(AR?'القيمة الدقيقة':'exact value')+' = '+fmt(q.exact,6)+' ; '+(AR?'الفرق':'difference')+' = '+fmt(Math.abs(s-q.exact),6)+'</span><br><b>'+(AR?'كلما زادت n اقترب المجموع من التكامل، أيّاً كانت نقاط الاختيار ξᵢ':'as n grows the sum approaches the integral, whatever sample points ξᵢ you choose')+'</b>';P.draw();}
  u();return P.destroy;
};

/* ---------- accum: the area function Φ(x)=∫_a^x f(t)dt and its slope Φ'(x)=f(x) ---------- */
CW.accum=function(host,cfg,lang){
  const AR=lang==='ar';let i=0;let F=null;const q0=cfg.fns[0];let x=q0.x0!=null?q0.x0:q0.a+1;
  const pv=el('div','wform');host.appendChild(pv);
  const P=Plot(host,q0.view||[-1,5,-2,4]);const info=el('div','winfo');
  let tab=null,cur=-1;/* Φ on a fine grid: cumulative Simpson from a in both directions, linear interpolation in between */
  function build(){const q=cfg.fns[i];const lo=q.lo!=null?q.lo:(q.view||q0.view||[-1,5])[0]-2,hi=(q.view||q0.view||[-1,5])[1]+2;const N=3000,h=(hi-lo)/N;
    const xs=[],fx=[];for(let k=0;k<=N;k++){xs.push(lo+k*h);fx.push(F({x:lo+k*h}));}
    const cum=[0];for(let k=1;k<=N;k++){const m=F({x:lo+(k-0.5)*h});cum.push(cum[k-1]+h/6*(fx[k-1]+4*m+fx[k]));}
    const ia=(q.a-lo)/h;const k0=Math.floor(ia),fr=ia-k0;const ca=cum[k0]+fr*(cum[Math.min(k0+1,N)]-cum[k0]);tab={lo,h,N,cum,ca};}
  const Phi=t=>{if(!tab)return NaN;const p=(t-tab.lo)/tab.h;if(p<0||p>tab.N)return NaN;const k0=Math.min(Math.floor(p),tab.N-1),fr=p-k0;return tab.cum[k0]+fr*(tab.cum[k0+1]-tab.cum[k0])-tab.ca;};
  P.layers.push((ctx,P)=>{const q=cfg.fns[i];const lo=Math.min(q.a,x),hi=Math.max(q.a,x);const N=160;
    ctx.beginPath();ctx.moveTo(P.X(lo),P.Y(0));for(let k=0;k<=N;k++){const s=lo+(hi-lo)*k/N;ctx.lineTo(P.X(s),P.Y(F({x:s})));}ctx.lineTo(P.X(hi),P.Y(0));ctx.closePath();ctx.fillStyle=rgba(col(1),0.2);ctx.fill();
    P.fn(s=>F({x:s}),col(1),2.8);
    P.fn(s=>Phi(s),col(2),2.2,true,Math.max(P.v[0],q.lo!=null?q.lo:P.v[0]),P.v[1]);
    const y=Phi(x),d=F({x});P.line(x-0.6,y-0.6*d,x+0.6,y+0.6*d,col(3),2);P.dot(x,y,col(2),false,5.5);P.dot(x,F({x}),col(1),false,5);
    P.line(x,0,x,F({x}),'#9aa0ac',1,true);});
  const ch=chips(host,cfg.fns.map(z=>({lbl:tx(z.t)})),0,k=>{i=k;const q=cfg.fns[i];if(q.view){P.v=q.view.slice();P.v0=P.v.slice();}x=q.x0!=null?q.x0:q.a+1;sl.set(x);u();});host.insertBefore(ch,pv);
  const lg=el('div','lgd');lg.innerHTML='<span><i style="background:'+col(1)+'"></i>y = f(t)</span><span><i style="background:'+col(2)+'"></i>Φ(x) = ∫ₐˣ f(t) dt</span><span><i style="background:'+col(3)+'"></i>'+(AR?'مماس Φ':'tangent to Φ')+'</span>';host.appendChild(lg);
  const rw=el('div','wrow');host.appendChild(rw);host.appendChild(info);
  const xr=q0.xr||[q0.a,q0.a+4];const sl=slider(rw,'x',xr[0],xr[1],0.01,x,v=>fmt(v,2),v=>{x=v;u();});
  function u(){const q=cfg.fns[i];if(cur!==i){cur=i;F=comp(q.e,['x']);build();}const y=Phi(x);const h=1e-3;const sd=simp(s=>F({x:s}),x-h,x+h,20)/(2*h);
    pv.innerHTML=tx('f(t)='+q.t+',\\qquad \\Phi(x)=\\int_{'+q.at+'}^{x}f(t)\\,\\mathrm dt');
    info.innerHTML='<span dir="ltr">x = '+fmt(x,3)+' ; Φ(x) = '+fmt(y,5)+' ; '+(AR?'ميل Φ':'slope of Φ')+' ≈ '+fmt(sd,5)+' ; f(x) = '+fmt(F({x}),5)+'</span><br><b>'+(AR?'ميل دالة المساحة عند x يساوي ارتفاع المنحنى عند x: <span dir="ltr">Φ′(x) = f(x)</span>':'the slope of the area function at x equals the height of the curve at x: Φ′(x) = f(x)')+'</b>';P.draw();}
  u();return P.destroy;
};

/* ---------- between: area between two curves and the moving strip [f(x) - g(x)]dx ---------- */
CW.between=function(host,cfg,lang){
  const AR=lang==='ar';let i=0;let F=null,G=null;const q0=cfg.items[0];let x=(q0.a+q0.b)/2;
  const pv=el('div','wform');host.appendChild(pv);
  const P=Plot(host,q0.view||[-1,3,-1,3],{square:!!cfg.square});const info=el('div','winfo');
  P.layers.push((ctx,P)=>{const q=cfg.items[i];const N=200;ctx.beginPath();
    for(let k=0;k<=N;k++){const s=q.a+(q.b-q.a)*k/N;const X=P.X(s),Y=P.Y(F({x:s}));if(k)ctx.lineTo(X,Y);else ctx.moveTo(X,Y);}
    for(let k=N;k>=0;k--){const s=q.a+(q.b-q.a)*k/N;ctx.lineTo(P.X(s),P.Y(G({x:s})));}ctx.closePath();ctx.fillStyle=rgba(col(3),0.18);ctx.fill();
    P.fn(s=>F({x:s}),col(1),2.8);P.fn(s=>G({x:s}),col(2),2.8);
    const dx=(q.b-q.a)/40;const X0=P.X(x-dx/2),X1=P.X(x+dx/2),Ya=P.Y(F({x})),Yb=P.Y(G({x}));ctx.fillStyle=rgba(col(4),0.55);ctx.fillRect(X0,Math.min(Ya,Yb),X1-X0,Math.abs(Ya-Yb));});
  const ch=chips(host,cfg.items.map(z=>({lbl:tx(z.lbl)})),0,k=>{i=k;const q=cfg.items[i];if(q.view){P.v=q.view.slice();P.v0=P.v.slice();}x=(q.a+q.b)/2;sl.set(x);u();});host.insertBefore(ch,pv);
  const lg=el('div','lgd');host.appendChild(lg);
  const rw=el('div','wrow');host.appendChild(rw);host.appendChild(info);
  const sl=slider(rw,'x',q0.a,q0.b,0.005,x,v=>fmt(v,2),v=>{x=v;u();});
  function u(){const q=cfg.items[i];F=comp(q.f,['x']);G=comp(q.g,['x']);sl.el.min=q.a;sl.el.max=q.b;
    lg.innerHTML='<span><i style="background:'+col(1)+'"></i>'+tx('y='+q.ft)+'</span><span><i style="background:'+col(2)+'"></i>'+tx('y='+q.gt)+'</span><span><i style="background:'+col(4)+'"></i>'+(AR?'الشريحة':'the strip')+'</span>';
    const S=simp(s=>F({x:s})-G({x:s}),q.a,q.b,4000);
    pv.innerHTML=tx('S=\\int_{'+q.at+'}^{'+q.bt+'}\\left['+q.ft+'-\\left('+q.gt+'\\right)\\right]\\mathrm dx');
    info.innerHTML='<span dir="ltr">x = '+fmt(x,3)+' ; '+(AR?'ارتفاع الشريحة':'strip height')+' f − g = '+fmt(F({x})-G({x}),4)+' ; S ≈ '+fmt(S,6)+' ; '+(AR?'القيمة الدقيقة':'exact')+' = '+fmt(q.exact,6)+'</span><br><b>'+(AR?'عنصر المساحة <span dir="ltr">dS = [f(x) − g(x)] dx</span>؛ وجمع الشرائح من a إلى b يعطي المساحة':'area element dS = [f(x) − g(x)] dx; adding the strips from a to b gives the area')+'</b>';P.draw();}
  u();return P.destroy;
};

/* ---------- volrev: solid of revolution about the x-axis; the disk of radius f(x) at a moving x ---------- */
CW.volrev=function(host,cfg,lang){
  const AR=lang==='ar';let i=0;let F=null;const q0=cfg.fns[0];let x=(q0.a+q0.b)/2;
  const pv=el('div','wform');host.appendChild(pv);
  const P=Plot(host,q0.view||[-1,4,-3,3],{square:true});const info=el('div','winfo');
  const ell=(ctx,P,cx,r,c,fill)=>{const R=Math.abs(P.Y(r)-P.Y(0));const rx=Math.max(3,R*0.28);ctx.beginPath();ctx.ellipse(P.X(cx),P.Y(0),rx,R,0,0,2*Math.PI);if(fill){ctx.fillStyle=rgba(c,0.35);ctx.fill();}ctx.strokeStyle=c;ctx.lineWidth=fill?2:1;ctx.stroke();};
  P.layers.push((ctx,P)=>{const q=cfg.fns[i];const N=10;
    for(let k=0;k<=N;k++){const s=q.a+(q.b-q.a)*k/N;ell(ctx,P,s,F({x:s}),'#9aa0ac',false);}
    P.fn(s=>F({x:s}),col(1),2.8,false,q.a,q.b);P.fn(s=>-F({x:s}),col(1),1.6,true,q.a,q.b);ell(ctx,P,x,F({x}),col(2),true);});
  const ch=chips(host,cfg.fns.map(z=>({lbl:tx(z.t)})),0,k=>{i=k;const q=cfg.fns[i];if(q.view){P.v=q.view.slice();P.v0=P.v.slice();}x=(q.a+q.b)/2;sl.set(x);u();});host.insertBefore(ch,pv);
  const rw=el('div','wrow');host.appendChild(rw);host.appendChild(info);
  const sl=slider(rw,'x',q0.a,q0.b,0.005,x,v=>fmt(v,2),v=>{x=v;u();});
  function u(){const q=cfg.fns[i];F=comp(q.e,['x']);sl.el.min=q.a;sl.el.max=q.b;const r=F({x});const V=Math.PI*simp(s=>Math.pow(F({x:s}),2),q.a,q.b,4000);
    pv.innerHTML=tx('y='+q.t+',\\quad V=\\pi\\int_{'+q.at+'}^{'+q.bt+'}y^2\\,\\mathrm dx');
    info.innerHTML='<span dir="ltr">x = '+fmt(x,3)+' ; r = f(x) = '+fmt(r,4)+' ; '+(AR?'مساحة القرص':'disk area')+' πr² = '+fmt(Math.PI*r*r,4)+' ; V ≈ '+fmt(V,6)+' ; '+(AR?'القيمة الدقيقة':'exact')+' = '+fmt(q.exact,6)+'</span><br><b>'+(AR?'عنصر الحجم <span dir="ltr">dV = π f²(x) dx</span>: قرص رقيق سمكه dx':'volume element dV = π f²(x) dx: a thin disk of thickness dx')+'</b>';P.draw();}
  u();return P.destroy;
};

/* ---------- slope: direction field of y' = F(x, y) and the integral curve through a chosen point (Runge-Kutta) ---------- */
CW.slope=function(host,cfg,lang){
  const AR=lang==='ar';let i=0;let F=null;const q0=cfg.items[0];let p0=q0.p0?q0.p0.slice():[0,1];
  const pv=el('div','wform');host.appendChild(pv);
  const P=Plot(host,q0.view||[-3,3,-3,3]);const info=el('div','winfo');
  const f=(x,y)=>{const v=F({x,y});return v;};
  function curve(dir){const pts=[];let x=p0[0],y=p0[1];const h=dir*(P.v[1]-P.v[0])/600;
    for(let k=0;k<1200;k++){pts.push([x,y]);const k1=f(x,y),k2=f(x+h/2,y+h/2*k1),k3=f(x+h/2,y+h/2*k2),k4=f(x+h,y+h*k3);
      const ny=y+h/6*(k1+2*k2+2*k3+k4);if(!Number.isFinite(ny)||Math.abs(ny)>1e4)break;x+=h;y=ny;if(x<P.v[0]-1||x>P.v[1]+1||y<P.v[2]-2||y>P.v[3]+2)break;}
    return pts;}
  P.layers.push((ctx,P)=>{const nx=22,ny=15;const dxs=(P.v[1]-P.v[0])/nx,dys=(P.v[3]-P.v[2])/ny;ctx.strokeStyle=document.documentElement.dataset.theme==='dark'?'#6b7183':'#9aa0ac';ctx.lineWidth=1.3;
    const L=Math.min(Math.abs(P.X(dxs)-P.X(0)),Math.abs(P.Y(dys)-P.Y(0)))*0.36;
    for(let a=0;a<=nx;a++)for(let b=0;b<=ny;b++){const x=P.v[0]+(a+0.5)*dxs,y=P.v[2]+(b+0.5)*dys;const s=f(x,y);if(!Number.isFinite(s))continue;
      const vx=P.X(x+1)-P.X(x),vy=P.Y(y+s)-P.Y(y);const nr=Math.hypot(vx,vy);const ux=vx/nr*L,uy=vy/nr*L;ctx.beginPath();ctx.moveTo(P.X(x)-ux,P.Y(y)-uy);ctx.lineTo(P.X(x)+ux,P.Y(y)+uy);ctx.stroke();}
    [1,-1].forEach(d=>{const pts=curve(d);ctx.strokeStyle=col(1);ctx.lineWidth=2.8;ctx.beginPath();pts.forEach((p,k)=>{const X=P.X(p[0]),Y=P.Y(p[1]);if(k)ctx.lineTo(X,Y);else ctx.moveTo(X,Y);});ctx.stroke();});
    P.dot(p0[0],p0[1],col(2),false,6);});
  P.onDown=(x,y)=>{p0=[x,y];u();return true;};P.onMove=(x,y)=>{p0=[x,y];u();};
  const ch=chips(host,cfg.items.map(z=>({lbl:tx(z.t)})),0,k=>{i=k;const q=cfg.items[i];if(q.view){P.v=q.view.slice();P.v0=P.v.slice();}p0=q.p0?q.p0.slice():[0,1];u();});host.insertBefore(ch,pv);
  host.appendChild(info);
  function u(){const q=cfg.items[i];F=comp(q.e,['x','y']);
    pv.innerHTML=tx("y'="+q.t);
    info.innerHTML='<span dir="ltr">(x₀, y₀) = ('+fmt(p0[0],2)+', '+fmt(p0[1],2)+') ; '+(AR?'الميل هناك':'slope there')+' = '+fmt(f(p0[0],p0[1]),4)+'</span><br><b>'+(AR?'اضغط أو اسحب على الرسم لتختار الشرط الابتدائي: المنحنى التكاملي يمس كل الأسهم التي يمر بها':'tap or drag on the plot to choose the initial condition: the integral curve is tangent to every segment it passes')+'</b>';P.draw();}
  u();return P.destroy;
};

/* ---------- oscill: x'' + 2n x' + k² x = h sin ωt (Runge-Kutta), with the damping regime ---------- */
CW.oscill=function(host,cfg,lang){
  const AR=lang==='ar';let n=cfg.n!=null?cfg.n:0.2,k=cfg.k!=null?cfg.k:2,h=0,w=cfg.w||1.5;const x0=cfg.x0!=null?cfg.x0:1,v0=cfg.v0||0;const T=cfg.T||20;
  const pv=el('div','wform');host.appendChild(pv);
  const P=Plot(host,cfg.view||[0,T,-2.2,2.2]);const info=el('div','winfo');
  function sol(){const N=2000,dt=T/N;let x=x0,v=v0,t=0;const pts=[[0,x]];const F=(t,x,v)=>[v,-2*n*v-k*k*x+h*Math.sin(w*t)];
    for(let j=0;j<N;j++){const a=F(t,x,v),b=F(t+dt/2,x+dt/2*a[0],v+dt/2*a[1]),c=F(t+dt/2,x+dt/2*b[0],v+dt/2*b[1]),d=F(t+dt,x+dt*c[0],v+dt*c[1]);
      x+=dt/6*(a[0]+2*b[0]+2*c[0]+d[0]);v+=dt/6*(a[1]+2*b[1]+2*c[1]+d[1]);t+=dt;pts.push([t,x]);}return pts;}
  P.layers.push((ctx,P)=>{const pts=sol();ctx.strokeStyle=col(1);ctx.lineWidth=2.6;ctx.beginPath();pts.forEach((p,j)=>{const X=P.X(p[0]),Y=P.Y(p[1]);if(j)ctx.lineTo(X,Y);else ctx.moveTo(X,Y);});ctx.stroke();
    if(n>0&&n<k&&h===0){const lam=Math.sqrt(k*k-n*n),A=Math.sqrt(x0*x0+Math.pow((v0+n*x0)/lam,2));P.fn(t=>A*Math.exp(-n*t),col(2),1.4,true,0,T);P.fn(t=>-A*Math.exp(-n*t),col(2),1.4,true,0,T);}});
  const ch=chips(host,(AR?['اهتزاز حر','اهتزاز قسري']:['free vibration','forced vibration']).map(z=>({lbl:z})),0,j=>{h=j?(cfg.h||1):0;u();});
  const rw=el('div','wrow');host.appendChild(rw);host.appendChild(info);
  slider(rw,'n',0,3,0.01,n,v=>fmt(v,2),v=>{n=v;u();});slider(rw,'k',0.5,3,0.01,k,v=>fmt(v,2),v=>{k=v;u();});slider(rw,'ω',0.2,4,0.01,w,v=>fmt(v,2),v=>{w=v;u();});
  function u(){pv.innerHTML=tx("x''+2n\\,x'+k^2x="+(h?(cfg.ht||'h')+'\\sin\\omega t':'0')+",\\qquad x(0)="+x0+",\\ x'(0)="+v0);
    let reg;if(n===0)reg=AR?'بلا تخميد (n = 0): اهتزاز توافقي بسعة ثابتة':'undamped (n = 0): simple harmonic motion with constant amplitude';
    else if(n<k)reg=AR?'تخميد ناقص (n < k): اهتزاز تتناقص سعته أُسّياً (المتقطع: '+'<span dir="ltr">±A e^(−nt)</span>'+')':'underdamped (n < k): oscillation with exponentially decaying amplitude (dashed: ±A e^(−nt))';
    else if(Math.abs(n-k)<0.005)reg=AR?'تخميد حرج (n = k): لا اهتزاز، أسرع عودة إلى الاتزان':'critically damped (n = k): no oscillation, the fastest return to equilibrium';
    else reg=AR?'تخميد زائد (n > k): لا اهتزاز، عودة بطيئة إلى الاتزان':'overdamped (n > k): no oscillation, a slow return to equilibrium';
    let extra='';if(h){const B=h/Math.sqrt(Math.pow(k*k-w*w,2)+4*n*n*w*w);extra='<br><span dir="ltr">B = h/√((k²−ω²)²+4n²ω²) = '+fmt(B,4)+'</span><br>'+(AR?'(سعة الاهتزاز المستقر؛ تكبر كثيراً حين ω قريبة من '+'<span dir="ltr">√(k²−n²)</span>'+' والتخميد صغير: الرنين)':'(steady amplitude; it becomes large when ω is near √(k²−n²) and the damping is small: resonance)');}
    info.innerHTML='<b>'+reg+'</b>'+extra;P.draw();}
  u();return P.destroy;
};
window.CW=CW;
})();

(function(){
'use strict';
/* ================= i18n ================= */
const CHN={
 '0':['التمهيد','Foundations'],'1':['دوال المتغير الواحد','Functions of One Variable'],'2':['النهايات والاستمرارية','Limits & Continuity'],
 '3':['المشتقات والتفاضلات','Derivatives & Differentials'],'4':['تطبيقات الاشتقاق','Applications of Differentiation'],'5':['التكامل غير المحدد','Indefinite Integrals'],
 '6':['التكامل المحدد وتطبيقاته','Definite Integrals'],'7':['المعادلات التفاضلية','Differential Equations'],'R':['مراجعة القوانين','Formula Review']};
const arCount=(n,few,many)=>n+' '+(n>=3&&n<=10?few:many);
const STR={
 ar:{brand:'التفاضل والتكامل من الصفر',brandSub:'شرح تفاعلي خطوة بخطوة',search:'ابحث عن أي درس…',filter:'تصفية الدروس: مجال، دالة عكسية، قطبية…',palPh:'اكتب كلمة: مجال، دورية، arcsin…',
  palHelp:'<span><kbd>↑</kbd> <kbd>↓</kbd> للتنقّل</span><span><kbd>Enter</kbd> للفتح</span><span><kbd>Esc</kbd> للإغلاق</span>',noRes:'لا توجد نتائج مطابقة',
  menu:'القائمة',theme:'الوضع الداكن / الفاتح',lang:'اللغة',prog:'نسبة الدروس المنجزة',
  revealNext:'اكشف الخطوة التالية',revealAll:'اكشف الحل كاملاً',hide:'أخفِ الحل',think:'فكّر في الحل أولاً، ثم اكشف الخطوات واحدة واحدة.',allShown:'ظهر الحل كاملاً.',
  partial:(d,t)=>'ظهرت '+d+' من '+t+' خطوات',stepN:k=>'الخطوة '+k,rule:'القاعدة',ruleOpen:'افتح صفحة القوانين',ansL:'النتيجة',chkL:'التحقق',
  doneL:'أنهيت هذا الدرس',markDone:'علّم الدرس كمنجز',saved:'تقدّمك يُحفظ في هذا المتصفح فقط.',prevL:'→ الدرس السابق',nextL:'الدرس التالي ←',
  chapter:n=>'الفصل '+n,appendix:'ملحق',lessons:n=>arCount(n,'دروس','درساً'),doneOf:d=>'أنجزت '+d,
  mSec:n=>'الأقسام: '+n,mX:n=>'أمثلة محلولة: '+n,mT:n=>'تمارين تُصحَّح تلقائياً: '+n,mF:n=>'رسومات: '+n,mI:n=>'عناصر تفاعلية: '+n,mZ:n=>'أسئلة الاختبار: '+n,toc:'في هذا الدرس',
  badge:'<b>جديد</b> رسومات تتحرك بيدك وتمارين تُصحَّح فوراً',
  h1:'افهم <span class="grad">التفاضل والتكامل</span> خطوة بخطوة',
  lead:'منهج الجامعة كاملاً بالعربي والإنجليزي: كل مثال محلول بخطوات تنكشف واحدة واحدة مع سبب كل خطوة واسم القاعدة، ورسومات تتفاعل معها، وتمارين تُصحَّح داخل المتصفح.',
  start:'ابدأ من الدرس الأول',cont:'أكمل من حيث توقفت',quick:'بحث سريع',
  sLessons:'درساً',sX:'مثالاً محلولاً',sF:'رسماً',sI:'عنصراً تفاعلياً',sT:'تمريناً يُصحَّح تلقائياً',
  howT:'كيف تتعلّم هنا',howS:'ثلاث خطوات تتكرّر في كل درس',
  how:[['اقرأ الفكرة','شرح قصير وواضح، والمصطلح الإنجليزي بجانب العربي أول مرة.'],['حرّك الرسم','غيّر القيم بيدك وشاهد كيف يتغيّر المنحنى.'],['حلّ بنفسك','حاول أولاً، ثم اكشف خطوات الحل واحدة واحدة، أو اكتب إجابتك ليصحّحها الموقع.']],
  chT:'الفصول',chS:'تقدّمك يظهر على كل بطاقة',foot:'كل ناتج رياضي وكل خطوة حسابية في الحلول فُحصت بالكود وقت البناء.',
  home:'الرئيسية',docTitle:'التفاضل والتكامل من الصفر · شرح تفاعلي',by:'إعداد',author:'م. خالد حامد الزهراني',
  loadFail:'تعذّر تحميل الدرس. تحقّق من اتصالك ثم أعد المحاولة.',loadFailAll:'تعذّر تحميل الموقع. تحقّق من اتصالك ثم أعد المحاولة.',retry:'إعادة المحاولة',
  inText:'في نص الدرس',inHead:'في عنوان قسم',searching:'جارٍ تحميل البحث في محتوى الدروس…',langFail:'تعذّر تغيير اللغة: ',skip:'انتقل إلى المحتوى',
  task:'تمرين',taskTag:'يُصحَّح تلقائياً',check:'تحقّق من إجابتي',hint:'تلميح',hintN:(i,n)=>'تلميح '+i+' من '+n,noHints:'لا توجد تلميحات أخرى',showSol:'الحل خطوة بخطوة',solWarn:'حاول بنفسك أولاً.',restartT:'امسح',taskDone:'محلول ✓',
  ansPh:'اكتب إجابتك هنا',yourAns:'فهمتُ إجابتك هكذا:',typing:'',
  okMsg:'إجابة صحيحة. أحسنت!',empty:'اكتب إجابة أولاً.',
  fbSign:'إجابتك تساوي سالب الإجابة الصحيحة. راجع الإشارات.',fbShift:c=>'إجابتك تختلف عن الصحيحة بمقدار ثابت يساوي '+c+'. راجع الحد الثابت.',fbPartial:x=>'إجابتك صحيحة لبعض القيم فقط، وتختلف مثلاً عند x = '+x+'. راجع القيمة المطلقة أو الفرع أو الإشارة.',
  fbDiff:x=>'إجابتك لا تساوي الإجابة الصحيحة؛ جرّب التعويض بـ x = '+x+' في إجابتك وفي السؤال وقارن.',fbUndef:'إجابتك غير معرّفة عند قيم يجب أن تكون معرّفة عندها.',
  fbNum:'القيمة غير صحيحة. راجع الحساب خطوة خطوة.',fbNumSign:'القيمة صحيحة في مقدارها لكن إشارتها خاطئة.',
  fbInc:x=>'العدد '+x+' يجب أن يكون داخل المجموعة (استعمل قوساً مربعاً عنده).',fbExc:x=>'العدد '+x+' يجب أن يُستبعد (استعمل قوساً دائرياً عنده) — هل يجعل مقاماً صفراً أو مدخل لوغاريتم صفراً؟',
  fbMiss:x=>'إجابتك تُسقط قيماً يجب أن تكون داخلها، مثل x = '+x+'.',fbExtra:x=>'إجابتك تضم قيماً يجب استبعادها، مثل x = '+x+'. اختبرها في الشروط.',
  fbMcq:'اختيار غير صحيح.',pick:'اختر إجابة أولاً.',
  perr:{name:'اسم غير معروف',char:'رمز غير معروف',paren:'الأقواس غير متوازنة',abs:'علامة القيمة المطلقة | غير مغلقة',unexp:'رمز في غير مكانه',end:'الإجابة ناقصة',empty:'اكتب إجابة أولاً',num:'رقم غير صحيح',bracket:'كل فترة تبدأ بـ ( أو [ وتنتهي بـ ) أو ]',two:'الفترة تحتاج طرفين بينهما فاصلة',ends:'طرف غير صحيح',order:'الطرف الأيسر يجب أن يكون أصغر',set:'صيغة المجموعة غير صحيحة',args:'عدد المدخلات غير صحيح',var:'متغيّر غير متوقع'},
  setHelp:'اكتب بالأزرار أو من لوحة المفاتيح، مثال: <code dir="ltr">[-1,3)∪(3,∞)</code> أو <code dir="ltr">ℝ∖{0}</code>. الرموز: <code>∪</code> اتحاد و <code>∩</code> تقاطع و <code>∖</code> فرق و <code>∞</code> لانهاية و <code dir="ltr">{1}</code> نقطة منفردة و <code>∅</code> المجموعة الخالية. ويُقبل أيضاً <code>U</code> بدل ∪ و <code>inf</code> بدل ∞.',exprHelp:'أمثلة: <code dir="ltr">(x-3)/2</code> و <code dir="ltr">√(x+1)</code> و <code dir="ltr">x²</code> و <code dir="ltr">2^x</code> و <code dir="ltr">ln(x)</code> و <code dir="ltr">|x-1|</code> و <code dir="ltr">arcsin(x)</code> و <code>π</code>. ويُقبل أيضاً <code>sqrt</code> و <code>pi</code> و <code>*</code>.',numHelp:'يمكنك كتابة كسر أو جذر: <code dir="ltr">2/3</code> أو <code dir="ltr">√2/2</code> أو <code dir="ltr">π/3</code> أو <code dir="ltr">∛4</code>.',kname:{union:'اتحاد',inter:'تقاطع',minus:'فرق مجموعتين',inf:'لانهاية',ninf:'سالب لانهاية',pts:'مجموعة نقاط',empty:'المجموعة الخالية',reals:'الأعداد الحقيقية',sqrt:'جذر تربيعي',cbrt:'جذر تكعيبي',pi:'باي',e:'العدد e',pow:'أُس',sq:'تربيع',cube:'تكعيب',recip:'مقلوب',times:'ضرب',abs:'قيمة مطلقة'},
  quizH:'اختبار الفصل',quizS:(n)=>arCount(n,'أسئلة','سؤالاً')+' · اختر إجابة واحدة لكل سؤال',grade:'صحّح الاختبار',retake:'أعد الاختبار',score:(s,n)=>'نتيجتك: '+s+' من '+n,best:(s,n)=>'أفضل نتيجة: '+s+' / '+n,unans:n=>'بقي '+arCount(n,'أسئلة','سؤالاً')+' بلا إجابة.',weak:'راجع هذه الدروس:',allRight:'ممتاز! أجبت عن كل الأسئلة بشكل صحيح.',right:'صحيح',wrong:'خطأ',review:'راجع: ',quizCard:(s,n)=>'الاختبار '+s+'/'+n,
  interactive:'تفاعلي'},
 en:{brand:'Calculus from Zero',brandSub:'Interactive, step by step',search:'Search any lesson…',filter:'Filter lessons: domain, inverse, polar…',palPh:'Type a keyword: domain, period, arcsin…',
  palHelp:'<span><kbd>↑</kbd> <kbd>↓</kbd> to move</span><span><kbd>Enter</kbd> to open</span><span><kbd>Esc</kbd> to close</span>',noRes:'No matching lessons',
  menu:'Menu',theme:'Dark / light mode',lang:'Language',prog:'Lessons completed',
  revealNext:'Reveal next step',revealAll:'Reveal full solution',hide:'Hide solution',think:'Think it through first, then reveal the steps one at a time.',allShown:'Full solution shown.',
  partial:(d,t)=>d+' of '+t+' steps shown',stepN:k=>'Step '+k,rule:'Rule',ruleOpen:'Open the formula page',ansL:'Result',chkL:'Check',
  doneL:'Lesson completed',markDone:'Mark lesson as done',saved:'Progress is saved in this browser only.',prevL:'← Previous lesson',nextL:'Next lesson →',
  chapter:n=>'Chapter '+n,appendix:'Appendix',lessons:n=>n+(n===1?' lesson':' lessons'),doneOf:d=>d+' done',
  mSec:n=>n+(n===1?' section':' sections'),mX:n=>n+' worked '+(n===1?'example':'examples'),mT:n=>n+' auto-graded '+(n===1?'exercise':'exercises'),mF:n=>n+(n===1?' figure':' figures'),mI:n=>n+' interactive',mZ:n=>n+' quiz questions',toc:'On this page',
  badge:'<b>New</b> Graphs you can move and instantly graded exercises',
  h1:'Understand <span class="grad">calculus</span> step by step',
  lead:'The full university course in Arabic and English: every worked example reveals its steps one at a time with the reason and the rule, graphs you can play with, and exercises graded right in your browser.',
  start:'Start with lesson 1',cont:'Continue where you left off',quick:'Quick search',
  sLessons:'lessons',sX:'worked examples',sF:'figures',sI:'interactive tools',sT:'auto-graded exercises',
  howT:'How it works',howS:'Three steps, in every lesson',
  how:[['Read the idea','Short, clear explanations with the key terms highlighted.'],['Move the graph','Change the values yourself and watch the curve respond.'],['Solve it yourself','Try first, then reveal the solution step by step, or type your answer and let the site grade it.']],
  chT:'Chapters',chS:'Your progress shows on each card',foot:'Every mathematical result and every computational step in the solutions was checked by code at build time.',
  home:'Home',docTitle:'Calculus from Zero · Interactive',by:'Prepared by',author:'Eng. ALZAHRANI KHALID HAMED',
  loadFail:'Could not load this lesson. Check your connection and try again.',loadFailAll:'Could not load the site. Check your connection and try again.',retry:'Try again',
  inText:'in lesson text',inHead:'in a section title',searching:'Loading full-text search…',langFail:'Could not change the language: ',skip:'Skip to content',
  task:'Exercise',taskTag:'auto-graded',check:'Check my answer',hint:'Hint',hintN:(i,n)=>'Hint '+i+' of '+n,noHints:'No more hints',showSol:'Step-by-step solution',solWarn:'Try it yourself first.',restartT:'Clear',taskDone:'Solved ✓',
  ansPh:'Type your answer here',yourAns:'I read your answer as:',typing:'',
  okMsg:'Correct. Well done!',empty:'Type an answer first.',
  fbSign:'Your answer is the negative of the correct one. Check the signs.',fbShift:c=>'Your answer differs from the correct one by the constant '+c+'. Check the constant term.',fbPartial:x=>'Your answer is right for some inputs only; it differs at x = '+x+', for example. Check an absolute value, a branch or a sign.',
  fbDiff:x=>'Your answer is not equal to the correct one; substitute x = '+x+' in your answer and in the question and compare.',fbUndef:'Your answer is undefined at inputs where it should be defined.',
  fbNum:'The value is not correct. Recheck the computation step by step.',fbNumSign:'The size is right but the sign is wrong.',
  fbInc:x=>'The number '+x+' should be included (use a square bracket there).',fbExc:x=>'The number '+x+' should be excluded (use a round bracket there). Does it make a denominator zero or a logarithm input zero?',
  fbMiss:x=>'Your answer leaves out values that belong, such as x = '+x+'.',fbExtra:x=>'Your answer includes values that must be excluded, such as x = '+x+'. Test it in the conditions.',
  fbMcq:'Not the right choice.',pick:'Pick an answer first.',
  perr:{name:'unknown name',char:'unknown symbol',paren:'unbalanced parentheses',abs:'the absolute value bar | is not closed',unexp:'symbol out of place',end:'the answer is incomplete',empty:'type an answer first',num:'invalid number',bracket:'each interval starts with ( or [ and ends with ) or ]',two:'an interval needs two ends separated by a comma',ends:'invalid endpoint',order:'the left end must be smaller',set:'invalid set format',args:'wrong number of inputs',var:'unexpected variable'},
  setHelp:'Use the buttons or your keyboard, e.g. <code>[-1,3)∪(3,∞)</code> or <code>ℝ∖{0}</code>. Symbols: <code>∪</code> union, <code>∩</code> intersection, <code>∖</code> difference, <code>∞</code> infinity, <code>{1}</code> a single point, <code>∅</code> the empty set. You can also type <code>U</code> for ∪ and <code>inf</code> for ∞.',exprHelp:'Examples: <code>(x-3)/2</code>, <code>√(x+1)</code>, <code>x²</code>, <code>2^x</code>, <code>ln(x)</code>, <code>|x-1|</code>, <code>arcsin(x)</code>, <code>π</code>. You can also type <code>sqrt</code>, <code>pi</code> and <code>*</code>.',numHelp:'You can type a fraction or a root: <code>2/3</code>, <code>√2/2</code>, <code>π/3</code> or <code>∛4</code>.',kname:{union:'union',inter:'intersection',minus:'set difference',inf:'infinity',ninf:'minus infinity',pts:'set of points',empty:'empty set',reals:'real numbers',sqrt:'square root',cbrt:'cube root',pi:'pi',e:'the number e',pow:'power',sq:'square',cube:'cube',recip:'reciprocal',times:'times',abs:'absolute value'},
  quizH:'Chapter quiz',quizS:n=>n+' questions · pick one answer for each',grade:'Grade my quiz',retake:'Retake the quiz',score:(s,n)=>'Your score: '+s+' of '+n,best:(s,n)=>'Best score: '+s+' / '+n,unans:n=>n+(n===1?' question is':' questions are')+' unanswered.',weak:'Review these lessons:',allRight:'Excellent! Every answer is correct.',right:'Correct',wrong:'Wrong',review:'Review: ',quizCard:(s,n)=>'Quiz '+s+'/'+n,
  interactive:'Interactive'}
};
const KEY='cc_';
const store={get(k,d){try{const v=localStorage.getItem(KEY+k);return v?JSON.parse(v):d;}catch(e){return d;}},set(k,v){try{localStorage.setItem(KEY+k,JSON.stringify(v));}catch(e){}}};
const VERSION='0.6.2';
const DOC=document.documentElement;
let LANG=DOC.lang==='en'?'en':'ar';
const S=k=>STR[LANG][k];
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const el=(tag,cls,html)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e;};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const RM=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
let INDEX=[],FLAT=[],CACHE={},TIMERS=[];
let DONE=new Set(store.get('done',[]));
function chNum(key){const m=/^Chapter (\d+)/.exec(key);return m?m[1]:'R';}
function chName(key){const c=CHN[chNum(key)];return c?c[LANG==='en'?1:0]:key;}
function chLabel(key){const n=chNum(key);return n==='R'?S('appendix'):S('chapter')(n);}
const pad=n=>n==='R'?'R':(n.length<2?'0'+n:n);
const ICON={
 sec:'<svg class="ui" viewBox="0 0 24 24"><path d="M4 6h16M4 12h10M4 18h13"/></svg>',
 q:'<svg class="ui" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.3a2.6 2.6 0 0 1 5 .9c0 1.7-2.5 2.3-2.5 3.8M12 17.2v.1"/></svg>',
 fig:'<svg class="ui" viewBox="0 0 24 24"><path d="M4 20h16M4 20V4"/><path d="M6 16c3-9 6-9 8-4s4 4 6-4"/></svg>',
 wand:'<svg class="ui" viewBox="0 0 24 24"><path d="M5 19 15 9"/><path d="M15 3v3M18.5 4.5l-2 2M21 9h-3M12 6l1 1"/></svg>',
 check:'<svg class="ui" viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
 chev:'<svg class="ui chev" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>',
 search:'<svg class="ui" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>',
 edit:'<svg class="ui" viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>',
 arrow:'<svg class="ui" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
};

/* ================= bidi (Arabic only): isolate Latin runs ================= */
const AR=/[؀-ۿ]/;
const LAT=/(?:[#."'](?=[A-Za-z0-9_]))?[A-Za-z0-9_\\&*][A-Za-z0-9_ .,;:()\[\]*&+\-=<>\/%'"{}\\^|!?#−×÷≤≥≈≠]*/g;
const SKIP='PRE,CODE,SVG,MATH,.kq,.katex,.mi,.mb,.wg,.en,.num,.big,.stats b,.chgrid .n,.cr,.pn,bdi,kbd,.ttl-en,.exin,.expv,.fig,input,textarea';
function bidi(root){
  if(LANG!=='ar')return;
  const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);const nodes=[];
  while(w.nextNode())nodes.push(w.currentNode);
  for(const n of nodes){
    const s=n.nodeValue;if(!/[A-Za-z0-9]/.test(s))continue;
    const pe=n.parentElement;if(!pe||pe.closest(SKIP))continue;
    if(!AR.test(s)&&pe.closest('[dir="ltr"]'))continue;
    const frag=document.createDocumentFragment();let pos=0,any=false,m;LAT.lastIndex=0;
    while((m=LAT.exec(s))){
      let r=m[0],tail='';
      while(r.length&&' .,:('.includes(r[r.length-1])){tail=r[r.length-1]+tail;r=r.slice(0,-1);}
      while(r.endsWith(')')&&(r.split(')').length-1)>(r.split('(').length-1)){tail=')'+tail;r=r.slice(0,-1);}
      if(!r)continue;
      frag.appendChild(document.createTextNode(s.slice(pos,m.index)));
      const sp=document.createElement('span');sp.className='en';sp.dir='ltr';sp.textContent=r;frag.appendChild(sp);
      frag.appendChild(document.createTextNode(tail));pos=m.index+m[0].length;any=true;
    }
    if(!any)continue;
    frag.appendChild(document.createTextNode(s.slice(pos)));
    n.parentNode.replaceChild(frag,n);
  }
}
/* KaTeX at run time (previews, live formulas); falls back to plain text */
function tex(t,disp){try{if(window.katex)return '<span class="mi">'+katex.renderToString(t,{throwOnError:false,displayMode:!!disp,output:'html'})+'</span>';}catch(e){}return '<span dir="ltr">'+esc(t)+'</span>';}
window.CCtex=tex;
/* formulas arrive as TeX (<span class="kq">) and are rendered here, as soon as they enter the page */
const KMAC={'\\R':'\\mathbb{R}','\\N':'\\mathbb{N}','\\Z':'\\mathbb{Z}','\\Q':'\\mathbb{Q}','\\C':'\\mathbb{C}'};
function kx(root){if(!window.katex||!root.querySelectorAll)return;
  const els=root.matches&&root.matches('span.kq')?[root]:root.querySelectorAll('span.kq');
  for(const el of els){if(!el.isConnected)continue;let h;
    try{h=katex.renderToString(el.textContent,{displayMode:el.classList.contains('kd'),throwOnError:false,output:'htmlAndMathml',strict:'ignore',macros:KMAC});}
    catch(e){el.className='';el.dir='ltr';continue;}
    el.outerHTML=h;}}
new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes)if(n.nodeType===1&&(n.classList.contains('kq')||n.querySelector('span.kq')))kx(n);})
  .observe(document.documentElement,{childList:true,subtree:true});

/* ================= worked example with progressive reveal ================= */
function ruleChip(r){
  const w=el('div','rule');
  const b=el('button','rchip');b.type='button';b.setAttribute('aria-expanded','false');b.innerHTML='<span class="rk">'+S('rule')+'</span>'+r.name;
  const box=el('div','rbox');box.hidden=true;box.innerHTML=r.tex+'<a href="#r-'+((/^c(\d+)-/.exec(r.lesson||'')||[0,1])[1])+'">'+S('ruleOpen')+'</a>';
  b.onclick=()=>{box.hidden=!box.hidden;b.setAttribute('aria-expanded',box.hidden?'false':'true');};
  w.append(b,box);return w;
}
function stepList(steps,cls){
  const ol=el('ol','wsteps'+(cls?' '+cls:''));
  steps.forEach((s,k)=>{const li=el('li','ws');
    li.innerHTML='<span class="sn">'+(k+1)+'</span><div class="sb">'+(s.m?'<div class="sm">'+s.m+'</div>':'')+(s.w?'<div class="sw">'+s.w+'</div>':'')+'</div>';
    if(s.r)$('.sb',li).appendChild(ruleChip(s.r));ol.appendChild(li);});
  return ol;
}
function wxBox(b){
  const W=el('section','wx k-'+b.kind);
  W.innerHTML='<div class="wxh"><span class="wxtag">'+b.tag+'</span>'+(b.title?'<span class="wxt">'+b.title+'</span>':'')+'</div><div class="wxq">'+b.q+'</div>'+(b.fig||'');
  const ol=stepList(b.steps);W.appendChild(ol);
  const items=[...ol.children];
  const fin=el('div','wxfin');
  if(b.ans)fin.appendChild(el('div','ans','<b>'+S('ansL')+':</b> '+b.ans));
  if(b.chk)fin.appendChild(el('div','ver','<b>'+S('chkL')+':</b> '+b.chk));
  if(b.after)fin.appendChild(el('div','after',b.after));
  W.appendChild(fin);
  if(!items.length){fin.classList.add('shown');return W;}
  const ctl=el('div','qctl');
  const bN=el('button','btn pri',S('revealNext'));const bA=el('button','btn',S('revealAll'));const bH=el('button','btn',S('hide'));
  [bN,bA,bH].forEach(x=>x.type='button');
  const pr=el('div','qprog','<i></i>');const hint=el('span','hint');hint.setAttribute('aria-live','polite');
  ctl.append(bN,bA,bH,pr,hint);W.appendChild(ctl);
  let k=0;
  const upd=(focus)=>{items.forEach((s,i)=>s.classList.toggle('shown',i<k));fin.classList.toggle('shown',k>=items.length);
    bN.disabled=k>=items.length;bA.disabled=k>=items.length;bH.disabled=k===0;
    $('i',pr).style.width=(100*k/items.length)+'%';
    hint.textContent=k===0?S('think'):(k>=items.length?S('allShown'):S('partial')(k,items.length));
    if(focus&&k>0&&k<=items.length){const t=items[k-1];if(t.getBoundingClientRect().bottom>innerHeight-80)t.scrollIntoView({block:'nearest',behavior:RM?'auto':'smooth'});}};
  bN.onclick=()=>{k++;upd(true);};bA.onclick=()=>{k=items.length;upd();};bH.onclick=()=>{k=0;upd();};
  upd();return W;
}

/* ================= auto-graded exercise ================= */
let TASKS=store.get('tasks',{});
function fmt(v){if(!Number.isFinite(v))return String(v);const r=Math.round(v*1000)/1000;return String(r);}
function perrMsg(e){const P=S('perr');return (P[e.code]||P.set)+(e.extra&&e.code==='name'?' «'+esc(e.extra)+'»':'');}
function exBox(b,num){
  const T=el('div','task ex-'+b.kind+(TASKS[b.id]?' solved':''));T.id=b.id;
  T.innerHTML='<div class="tkh"><span class="tkn">'+S('task')+' '+num+'</span><span class="tkt">'+(b.title||'')+'</span><span class="tktag">'+S('taskTag')+'</span><span class="tkok">'+S('taskDone')+'</span></div><div class="tkq">'+b.q+'</div>';
  const body=el('div','exbody');T.appendChild(body);
  let read;      /* returns {ok, msg} */
  const st=el('div','tk-st');st.setAttribute('role','status');st.setAttribute('aria-live','polite');
  if(b.kind==='mcq'){
    const ops=el('div','qzo');const nm=b.id+'-o';
    b.opts.forEach((o,k)=>{const lb=el('label','qzop');lb.innerHTML='<input type="radio" name="'+nm+'" value="'+k+'"><span class="qzot">'+o+'</span>';ops.appendChild(lb);});
    body.appendChild(ops);
    read=()=>{const r=$('input:checked',ops);if(!r)return {ok:false,msg:S('pick'),soft:1};const k=+r.value;
      $$('.qzop',ops).forEach((l,i)=>{l.classList.toggle('right',i===b.a&&k===b.a);l.classList.toggle('picked',i===k&&k!==b.a);});
      if(k===b.a)return {ok:true,msg:S('okMsg')+(b.why&&b.why[k]?' '+b.why[k]:'')};
      return {ok:false,msg:(b.why&&b.why[k])?b.why[k]:S('fbMcq')};};
  }else{
    const fields=b.kind==='multi'?b.fields:[{l:'',a:b.a}];const ins=[];
    fields.forEach((f,k)=>{
      const w=el('label','exin');
      w.innerHTML=(f.l?'<span class="exl">'+f.l+'</span>':'')+'<input type="text" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="text">';
      const inp=$('input',w);inp.setAttribute('aria-label',S('ansPh')+(f.l?' '+w.textContent:''));inp.placeholder=b.ph||S('ansPh');
      const key=KEY+'ans_'+b.id+'_'+k;try{const s=localStorage.getItem(key);if(s)inp.value=s;}catch(e){}
      inp.addEventListener('input',()=>{try{localStorage.setItem(key,inp.value);}catch(e){}preview();});
      inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();go();}});
      body.appendChild(w);ins.push(inp);});
    const kb=el('div','kbd');
    /* keypad: each key = [label, text to insert, caret offset back from the end, name key] */
    const KS={'(':['(','('],')':[')',')'],'[':['[','['],']':[']',']'],',':[',',','],
      '∪':['∪','∪',0,'union'],'∩':['∩','∩',0,'inter'],'∖':['∖','∖',0,'minus'],'∞':['∞','∞',0,'inf'],'-∞':['−∞','-∞',0,'ninf'],
      '{}':['{ }','{}',1,'pts'],'∅':['∅','∅',0,'empty'],'ℝ':['ℝ','ℝ',0,'reals'],
      '√':['√','√()',1,'sqrt'],'∛':['∛','∛()',1,'cbrt'],'π':['π','π',0,'pi'],'e':['e','e',0,'e'],
      '^':['xⁿ','^',0,'pow'],'²':['x²','²',0,'sq'],'³':['x³','³',0,'cube'],'⁻¹':['x⁻¹','⁻¹',0,'recip'],
      '·':['·','·',0,'times'],'|':['|x|','||',1,'abs'],
      ln:['ln','ln()',1],log:['log','log()',1],sin:['sin','sin()',1],cos:['cos','cos()',1],tan:['tan','tan()',1],
      arcsin:['arcsin','arcsin()',1],arccos:['arccos','arccos()',1],arctan:['arctan','arctan()',1]};
    const keys=b.kind==='set'?['(',')','[',']',',','∪','∩','∖','∞','-∞','{}','∅','ℝ','√','π']
      :b.kind==='expr'?['(',')','^','²','³','⁻¹','√','∛','·','|','π','e','ln','log','sin','cos','tan','arcsin','arccos','arctan']
      :['(',')','^','²','√','∛','π','e','∞','-∞','ln','sin','cos','tan'];
    keys.forEach(k=>{const [lab,txt,back,nk]=KS[k];const bt=el('button','kk',esc(lab));bt.type='button';
      const nm=nk&&S('kname')[nk];if(nm){bt.title=nm;bt.setAttribute('aria-label',nm);}
      bt.onclick=()=>{const inp=document.activeElement&&ins.includes(document.activeElement)?document.activeElement:(kb._last||ins[ins.length-1]);
      const s=inp.selectionStart??inp.value.length,e2=inp.selectionEnd??inp.value.length;inp.setRangeText(txt,s,e2,'end');
      if(back){const c=inp.selectionEnd-back;inp.setSelectionRange(c,c);}inp.focus();inp.dispatchEvent(new Event('input'));};
      bt.addEventListener('mousedown',e=>e.preventDefault());kb.appendChild(bt);});
    ins.forEach(i=>i.addEventListener('focus',()=>{kb._last=i;}));
    if(b.kind!=='multi'||true)body.appendChild(kb);
    const help=el('div','exhelp',b.kind==='set'?S('setHelp'):(b.kind==='expr'?S('exprHelp'):S('numHelp')));body.appendChild(help);
    const pv=el('div','expv');pv.setAttribute('aria-live','polite');body.appendChild(pv);
    function preview(){
      const parts=[];
      for(let k=0;k<ins.length;k++){const v=ins[k].value.trim();if(!v)continue;
        try{if(b.kind==='set'){const P=MC.parseSet(v);parts.push(setTeX(P));}
          else{const vars=[b.v||'x'].concat(b.params||[]);const ast=MC.parse(v,{vars:b.kind==='expr'?vars:[]});parts.push(MC.toTeX(ast));}}
        catch(e){pv.innerHTML='<span class="pe">'+perrMsg(e)+'</span>';return;}}
      pv.innerHTML=parts.length?'<span class="pl">'+S('yourAns')+'</span> '+parts.map(t=>tex(t)).join(' , '):'';
    }
    preview();
    read=()=>{
      const vals=ins.map(i=>i.value.trim());if(vals.some(v=>!v))return {ok:false,msg:S('empty'),soft:1};
      try{
        for(const w of b.wrong||[]){ /* known wrong answers get a tailored message */
          let hit=false;
          if(b.kind==='set')hit=!MC.cmpSets(MC.parseSet(vals[0]),MC.parseSet(w.a));
          else if(b.kind==='expr')hit=MC.cmpExpr(vals[0],w.a,{v:b.v||'x',dom:b.dom?MC.parseSet(b.dom):null,params:b.params,pv:b.pv}).ok;
          else if(b.kind==='num')hit=MC.cmpNum(vals[0],MC.num(w.a),b.tol).ok;
          if(hit)return {ok:false,msg:w.msg};}
        if(b.kind==='set'){const d=MC.cmpSets(MC.parseSet(vals[0]),MC.parseSet(b.a));if(!d)return {ok:true,msg:S('okMsg')};
          const x=fmt(d.x);return {ok:false,msg:d.kind==='include'?S('fbInc')(x):d.kind==='exclude'?S('fbExc')(x):d.kind==='missing'?S('fbMiss')(x):S('fbExtra')(x)};}
        if(b.kind==='expr'){const r=MC.cmpExpr(vals[0],b.a,{v:b.v||'x',dom:b.dom?MC.parseSet(b.dom):null,params:b.params,pv:b.pv});if(r.ok)return {ok:true,msg:S('okMsg')};
          return {ok:false,msg:r.why==='sign'?S('fbSign'):r.why==='shift'?S('fbShift')(fmt(r.c)):r.why==='partial'?S('fbPartial')(fmt(r.x)):r.why==='undef'?S('fbUndef'):S('fbDiff')(fmt(r.x))};}
        if(b.kind==='num'){const r=MC.cmpNum(vals[0],MC.num(b.a),b.tol);return r.ok?{ok:true,msg:S('okMsg')}:{ok:false,msg:r.why==='sign'?S('fbNumSign'):S('fbNum')};}
        if(b.kind==='multi'){const bad=[];b.fields.forEach((f,k)=>{const r=MC.cmpNum(vals[k],MC.num(f.a),b.tol);if(!r.ok)bad.push(k);});
          ins.forEach((inp,k)=>inp.classList.toggle('bad',bad.includes(k)));
          return bad.length?{ok:false,msg:S('fbNum')}:{ok:true,msg:S('okMsg')};}
      }catch(e){return {ok:false,msg:perrMsg(e),soft:1};}
      return {ok:false,msg:S('fbNum')};
    };
    T._clear=()=>{ins.forEach(i=>{i.value='';i.classList.remove('bad');i.dispatchEvent(new Event('input'));});};
  }
  const btns=el('div','ed-btns');
  btns.innerHTML='<button class="btn pri" type="button" data-k="check">'+ICON.check+'<span>'+S('check')+'</span></button>'+(b.hints&&b.hints.length?'<button class="btn" type="button" data-k="hint">'+S('hint')+'</button>':'')+(b.kind!=='mcq'?'<button class="btn" type="button" data-k="reset">'+S('restartT')+'</button>':'');
  T.appendChild(btns);
  const hints=el('div','tk-hints');T.appendChild(hints);T.appendChild(st);
  if(b.sol&&b.sol.length){const d=el('details','tk-sol');d.innerHTML='<summary>'+S('showSol')+'</summary>';d.appendChild(stepList(b.sol,'all'));T.appendChild(d);}
  let hk=0;
  function go(){const r=read();st.className='tk-st '+(r.ok?'ok':(r.soft?'':'bad'));st.innerHTML=r.msg;bidi(st);
    if(r.ok){T.classList.add('solved');if(!TASKS[b.id]){TASKS[b.id]=1;store.set('tasks',TASKS);burst($('[data-k=check]',T));}}}
  T.addEventListener('click',e=>{const t=e.target.closest('[data-k]');if(!t)return;const a=t.dataset.k;
    if(a==='check')go();
    else if(a==='reset'){if(T._clear)T._clear();st.textContent='';st.className='tk-st';}
    else if(a==='hint'){if(hk<b.hints.length){const h=el('div','tk-hint','<b>'+S('hintN')(hk+1,b.hints.length)+':</b> '+b.hints[hk]);hints.appendChild(h);bidi(h);hk++;}
      if(hk>=b.hints.length){t.disabled=true;t.textContent=S('noHints');}}});
  return T;
}
function setTeX(P){
  if(!P.length)return '\\varnothing';
  const v=x=>x===Infinity?'\\infty':x===-Infinity?'-\\infty':fmt(x);
  return P.map(p=>p.a===p.b?'\\{'+v(p.a)+'\\}':(p.ca?'[':'(')+v(p.a)+','+v(p.b)+(p.cb?']':')')).join('\\cup ');
}

/* ================= chapter quiz ================= */
let QUIZ=store.get('quiz',{});
function quizBox(b){
  const Z=el('div','quiz');const n=b.items.length;
  const head=el('div','qzh','<b>'+S('quizH')+'</b><span>'+S('quizS')(n)+'</span><span class="qzbest"></span>');Z.appendChild(head);
  const paintBest=()=>{const q=QUIZ[b.id];$('.qzbest',head).textContent=q?S('best')(q.b,q.n):'';};paintBest();
  const titleOf=id=>{const f=FLAT.find(x=>x.id===id);return f?(f.ar||f.en):id;};
  const qs=b.items.map((it,i)=>{
    const Q=el('fieldset','qzq');Q.appendChild(el('legend','qzt','<span class="qzn">'+(i+1)+'</span><span>'+it.q+'</span>'));
    const ops=el('div','qzo');
    it.opts.forEach((o,k)=>{const lb=el('label','qzop');const r=el('input','');r.type='radio';r.name=b.id+'-'+i;r.value=k;lb.appendChild(r);
      const t=el('span','qzot');t.innerHTML=o;lb.appendChild(t);ops.appendChild(lb);});
    Q.appendChild(ops);
    const fb=el('div','qzfb');Q.appendChild(fb);Z.appendChild(Q);return {Q,fb,it};});
  const ctl=el('div','qzctl');const bG=el('button','btn pri',S('grade'));const bR=el('button','btn',S('retake'));bR.hidden=true;bG.type=bR.type='button';
  const msg=el('div','qzmsg');msg.setAttribute('role','status');msg.setAttribute('aria-live','polite');ctl.append(bG,bR);Z.appendChild(ctl);Z.appendChild(msg);
  bG.onclick=()=>{
    const ans=qs.map(x=>{const r=$('input:checked',x.Q);return r?+r.value:-1;});
    const un=ans.filter(a=>a<0).length;
    if(un){msg.className='qzmsg bad';msg.textContent=S('unans')(un);const f=qs[ans.indexOf(-1)];f.Q.scrollIntoView({behavior:RM?'auto':'smooth',block:'center'});return;}
    let sc=0;const weak=new Map();
    qs.forEach((x,i)=>{const ok=ans[i]===x.it.a;if(ok)sc++;else if(x.it.ref)weak.set(x.it.ref,titleOf(x.it.ref));
      x.Q.classList.add(ok?'ok':'bad');x.Q.disabled=true;
      $$('.qzop',x.Q).forEach((l,k)=>{l.classList.toggle('right',k===x.it.a);l.classList.toggle('picked',k===ans[i]);});
      x.fb.innerHTML='<b>'+(ok?'✓ '+S('right'):'✗ '+S('wrong'))+'.</b> '+x.it.why+(!ok&&x.it.ref?' <a class="qzref" href="#'+x.it.ref+'">'+S('review')+esc(titleOf(x.it.ref))+'</a>':'');bidi(x.fb);});
    const prev=QUIZ[b.id];if(!prev||sc>prev.b){QUIZ[b.id]={b:sc,n};store.set('quiz',QUIZ);}paintBest();
    msg.className='qzmsg '+(sc===n?'ok':'bad');
    msg.innerHTML='<div class="qzsc">'+S('score')(sc,n)+'</div>'+(sc===n?S('allRight'):'<div>'+S('weak')+'</div><ul>'+[...weak].map(([id,t])=>'<li><a href="#'+id+'">'+esc(t)+'</a></li>').join('')+'</ul>');
    bidi(msg);if(sc===n)burst(bG);bG.hidden=true;bR.hidden=false;msg.scrollIntoView({behavior:RM?'auto':'smooth',block:'nearest'});};
  bR.onclick=()=>{qs.forEach(x=>{x.Q.disabled=false;x.Q.classList.remove('ok','bad');x.fb.innerHTML='';$$('input',x.Q).forEach(r=>{r.checked=false;});$$('.qzop',x.Q).forEach(l=>l.classList.remove('right','picked'));});
    msg.innerHTML='';msg.className='qzmsg';bG.hidden=false;bR.hidden=true;Z.scrollIntoView({behavior:RM?'auto':'smooth',block:'start'});};
  return Z;}

/* ================= widgets ================= */
function widgetBox(b){
  const F=el('figure','wg wg-'+b.w);
  const head=el('div','wgh','<span class="wgtag">'+ICON.wand+S('interactive')+'</span>');F.appendChild(head);
  const host=el('div','wgb');F.appendChild(host);
  if(b.cap){const c=el('figcaption','fc',b.cap);F.appendChild(c);}
  try{const stop=window.CW[b.w](host,b.cfg,LANG);if(typeof stop==='function')TIMERS.push(stop);}catch(e){host.textContent='—';console.error(e);}
  return F;
}

function errorBox(msg,retry){const w=el('div','wrap');const b=el('div','errbox','<div class="ei">!</div><p>'+esc(msg)+'</p>');const r=el('button','btn pri',S('retry'));r.type='button';r.onclick=retry;b.appendChild(r);w.appendChild(b);return w;}
let NAV=0;
function renderBlocks(blocks,root){let tn=0;
  for(const b of blocks){
    if(b.t==='wx'){root.appendChild(wxBox(b));continue;}
    if(b.t==='ex'){root.appendChild(exBox(b,++tn));continue;}
    if(b.t==='quiz'){root.appendChild(quizBox(b));continue;}
    if(b.t==='w'){root.appendChild(widgetBox(b));continue;}
    const d=el('div','');d.innerHTML=b.html;
    d.querySelectorAll('table.tb').forEach(t=>{const w=el('div','tbw');t.replaceWith(w);w.appendChild(t);});
    while(d.firstChild)root.appendChild(d.firstChild);
  }
}

/* ================= data ================= */
const dataDir=()=>LANG==='en'?'data_en/':'data/';
async function getJSON(url){const r=await fetch(url+(url.indexOf('?')<0?'?v='+VERSION:''));if(!r.ok)throw new Error('HTTP '+r.status);return r.json();}
async function loadTopic(id,lang){lang=lang||LANG;const key=lang+':'+id;if(!CACHE[key])CACHE[key]=await getJSON((lang==='en'?'data_en/':'data/')+'t/'+id+'.json');return CACHE[key];}
function authorHtml(cls){return '<div class="'+cls+'"><span class="klogo" role="img" aria-label="K"><i class="kmark"></i></span><span class="an"><small>'+S('by')+'</small><b>'+S('author')+'</b></span></div>';}

/* ================= page chrome ================= */
function stopTimers(){TIMERS.forEach(f=>{try{f();}catch(e){}});TIMERS=[];}
function setCur(id){
  $$('#nav a').forEach(a=>a.classList.toggle('cur',a.dataset.id===id));
  $$('#nav .chap').forEach(c=>c.classList.toggle('has-cur',!!(id&&c.querySelector('a[data-id="'+id+'"]'))));
  const a=$('#nav a[data-id="'+id+'"]');if(!$('#search').value)$$('#nav .chap').forEach(c=>{if(!a||!c.contains(a))c.classList.remove('open');});if(a){a.closest('.chap').classList.add('open');a.scrollIntoView({block:'nearest'});}
}
let tocLinks=[],tocTargets=[];
function buildToc(root){
  const toc=$('#toc');toc.innerHTML='';tocLinks=[];tocTargets=[];
  const hs=$$('.sh',root);
  if(hs.length<2){toc.classList.remove('has');return;}
  toc.appendChild(el('h5','',S('toc')));
  hs.forEach((h,i)=>{h.id='s'+i;const num=$('.num',h),t=$('.sar',h);
    const a=el('a','','<span class="tn">'+esc(num?num.textContent:'')+'</span>'+esc(t?t.textContent:''));a.href='#'+location.hash.slice(1);
    a.onclick=e=>{e.preventDefault();h.scrollIntoView({behavior:RM?'auto':'smooth',block:'start'});};
    toc.appendChild(a);tocLinks.push(a);tocTargets.push(h);});
  toc.classList.add('has');
}
function onScroll(){
  const h=document.documentElement;const max=h.scrollHeight-h.clientHeight;
  $('#readbar').style.width=(max>0?100*h.scrollTop/max:0)+'%';
  if(tocTargets.length){let k=0;const y=innerHeight*0.3;tocTargets.forEach((t,i)=>{if(t.getBoundingClientRect().top<y)k=i;});tocLinks.forEach((a,i)=>a.classList.toggle('on',i===k));}
}
let raf=0;addEventListener('scroll',()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;onScroll();});},{passive:true});

async function showTopic(id){
  const pos=FLAT.findIndex(x=>x.id===id);if(pos<0)return home();
  const my=++NAV;const f=FLAT[pos];let t;
  try{t=await loadTopic(id);}
  catch(e){if(my!==NAV)return;stopTimers();const main=$('#main');main.innerHTML='';main.appendChild(errorBox(S('loadFail'),()=>showTopic(id)));setCur(id);return;}
  if(my!==NAV)return;
  stopTimers();
  const main=$('#main');main.innerHTML='';const w=el('div','wrap');main.appendChild(w);
  const n=chNum(f.key);
  const hd=el('header','thead');
  hd.innerHTML='<div class="big">'+pad(n)+'</div>';
  const cr=el('div','crumb');const chip=el('a','chip',esc(chLabel(f.key))+' · '+esc(chName(f.key)));
  chip.href='#'+INDEX[f.ci].topics[0].id;cr.appendChild(chip);
  if(t.section&&t.section!==chName(f.key))cr.appendChild(el('span','',esc(t.section)));
  hd.appendChild(cr);
  hd.appendChild(el('h1','ttl',esc(LANG==='ar'?t.ar:t.en)));
  if(LANG==='ar'&&t.ar&&t.en)hd.appendChild(el('div','ttl-en',esc(t.en)));
  const meta=el('div','meta');
  if(f.nh)meta.appendChild(el('span','',ICON.sec+S('mSec')(f.nh)));
  if(f.nx)meta.appendChild(el('span','',ICON.edit+S('mX')(f.nx)));
  if(f.nf)meta.appendChild(el('span','',ICON.fig+S('mF')(f.nf)));
  if(f.ni)meta.appendChild(el('span','',ICON.wand+S('mI')(f.ni)));
  if(f.nt)meta.appendChild(el('span','',ICON.check+S('mT')(f.nt)));
  if(f.nz)meta.appendChild(el('span','',ICON.q+S('mZ')(f.nz)));
  if(meta.children.length)hd.appendChild(meta);
  w.appendChild(hd);
  const body=el('div','content');w.appendChild(body);
  renderBlocks(t.blocks,body);
  [...body.children].forEach((c,i)=>{c.style.animationDelay=Math.min(i,10)*35+'ms';});
  const db=el('div','donebar');const bd=el('button','btn');bd.type='button';
  const paint=()=>{const d=DONE.has(id);bd.className='btn'+(d?' ok':' pri');bd.innerHTML=(d?ICON.check:'')+'<span>'+(d?S('doneL'):S('markDone'))+'</span>';};
  paint();db.appendChild(bd);db.appendChild(el('span','',S('saved')));
  bd.onclick=()=>{if(DONE.has(id))DONE.delete(id);else{DONE.add(id);burst(bd);}store.set('done',[...DONE]);paint();refreshDone();};
  w.appendChild(db);
  const pg=el('nav','pager');
  const nm=x=>LANG==='ar'?(x.ar||x.en):x.en;
  if(pos>0){const p=FLAT[pos-1];const a=el('a','pv','<small>'+S('prevL')+'</small>'+esc(nm(p)));a.href='#'+p.id;pg.appendChild(a);}
  if(pos<FLAT.length-1){const nx=FLAT[pos+1];const a=el('a','nx','<small>'+S('nextL')+'</small>'+esc(nm(nx)));a.href='#'+nx.id;pg.appendChild(a);}
  w.appendChild(pg);
  w.insertAdjacentHTML('beforeend',authorHtml('byline'));
  bidi(w);buildToc(body);
  setCur(id);window.scrollTo(0,0);onScroll();fitMathSoon();
  store.set('last',id);$('#main').dataset.topic=id;
  document.title=(LANG==='ar'?t.ar:t.en)+' · '+S('brand');
}

function ring(p,r){const c=2*Math.PI*r;return '<svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="'+r+'" class="rb"/><circle cx="22" cy="22" r="'+r+'" class="rf" style="stroke-dashoffset:'+(c*(1-p)).toFixed(1)+'"/></svg>';}
function home(){
  NAV++;stopTimers();delete $('#main').dataset.topic;
  const main=$('#main');main.innerHTML='';const w=el('div','wrap wide');main.appendChild(w);
  const tot=k=>FLAT.reduce((a,f)=>a+(f[k]||0),0);
  const last=store.get('last',null);const lastT=FLAT.find(f=>f.id===last);
  const hero=el('section','hero');
  hero.innerHTML='<div><span class="badge">'+S('badge')+'</span><h1>'+S('h1')+'</h1><p>'+S('lead')+'</p><div class="cta"></div>'+
    '<div class="stats"><div><b>'+FLAT.length+'</b><span>'+S('sLessons')+'</span></div><div><b>'+tot('nx')+'</b><span>'+S('sX')+'</span></div><div><b>'+tot('nf')+'</b><span>'+S('sF')+'</span></div><div><b>'+tot('ni')+'</b><span>'+S('sI')+'</span></div><div><b>'+tot('nt')+'</b><span>'+S('sT')+'</span></div></div>'+authorHtml('heroby')+'</div>';
  const cta=$('.cta',hero);
  const a1=el('a','btn pri',ICON.arrow+'<span>'+(lastT?S('cont'):S('start'))+'</span>');a1.href='#'+(lastT?lastT.id:FLAT[0].id);cta.appendChild(a1);
  if(lastT){const a0=el('a','btn','<span>'+S('start')+'</span>');a0.href='#'+FLAT[0].id;cta.appendChild(a0);}
  const a2=el('button','btn',ICON.search+'<span>'+S('quick')+'</span><kbd>Ctrl K</kbd>');a2.type='button';a2.onclick=openPal;cta.appendChild(a2);
  const demo=el('div','demo');demo.appendChild(widgetBox({w:'unit',cfg:{demo:true},cap:''}));
  hero.appendChild(demo);w.appendChild(hero);
  w.appendChild(el('div','sec-t','<h2>'+S('howT')+'</h2><span>'+S('howS')+'</span>'));
  const how=el('div','how');S('how').forEach((h,i)=>how.appendChild(el('div','','<i>0'+(i+1)+'</i><b>'+h[0]+'</b>'+h[1])));w.appendChild(how);
  w.appendChild(el('div','sec-t','<h2>'+S('chT')+'</h2><span>'+S('chS')+'</span>'));
  const g=el('div','chgrid');
  INDEX.forEach(c=>{const n=chNum(c.key);const done=c.topics.filter(t=>DONE.has(t.id)).length;const p=done/c.topics.length;const qz=c.topics.map(t=>QUIZ[t.id]).find(Boolean);
    const a=el('a','','<div class="cr">'+ring(p,18)+'<span>'+Math.round(100*p)+'%</span></div><div class="n">'+pad(n)+'</div><div class="t">'+esc(chName(c.key))+'</div><div class="m">'+S('lessons')(c.topics.length)+' · '+S('doneOf')(done)+(qz?' · '+S('quizCard')(qz.b,qz.n):'')+'</div>');
    a.href='#'+c.topics[0].id;
    a.addEventListener('pointermove',e=>{const r=a.getBoundingClientRect();a.style.setProperty('--mx',(e.clientX-r.left)+'px');a.style.setProperty('--my',(e.clientY-r.top)+'px');});
    g.appendChild(a);});
  w.appendChild(g);
  w.appendChild(el('footer','foot','<span>'+S('foot')+' <span class="ver" dir="ltr">v'+VERSION+'</span></span>'+authorHtml('footby')));
  bidi(w);setCur('');$('#toc').classList.remove('has');$('#toc').innerHTML='';tocTargets=[];tocLinks=[];
  document.title=S('docTitle');window.scrollTo(0,0);onScroll();
}
function refreshDone(){
  $$('#nav a').forEach(a=>a.classList.toggle('done',DONE.has(a.dataset.id)));
  const p=FLAT.length?FLAT.filter(f=>DONE.has(f.id)).length/FLAT.length:0;
  $('#ringf').style.strokeDashoffset=(97.4*(1-p)).toFixed(1);$('#ptext').textContent=Math.round(100*p)+'%';
}
function buildNav(){
  const nav=$('#nav');nav.innerHTML='';
  INDEX.forEach(c=>{
    const n=chNum(c.key);const d=el('div','chap');
    const b=el('button','','<span class="n">'+(n==='R'?'R':n)+'</span><span>'+esc(chName(c.key))+'</span><span class="cnt">'+c.topics.length+'</span>'+ICON.chev);
    b.type='button';b.onclick=()=>d.classList.toggle('open');d.appendChild(b);
    const ul=el('ul','');
    c.topics.forEach(t=>{const li=el('li','');const a=el('a','','<span class="dot"></span><span>'+esc(LANG==='ar'?t.ar:t.en)+'</span>');a.href='#'+t.id;a.dataset.id=t.id;
      a.dataset.s=norm((t.ar||'')+' '+(t.en||'')+' '+(t.section||''));li.appendChild(a);ul.appendChild(li);});
    d.appendChild(ul);nav.appendChild(d);
  });
  bidi(nav);refreshDone();
}

/* ================= search & command palette ================= */
function norm(s){return String(s).toLowerCase().replace(/[ً-ْـ]/g,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي');}
$('#search').addEventListener('input',e=>{
  const q=norm(e.target.value.trim());
  $$('.chap').forEach(c=>{let any=false;c.querySelectorAll('li').forEach(li=>{const ok=!q||li.firstChild.dataset.s.includes(q);li.style.display=ok?'':'none';if(ok)any=true;});
    c.style.display=any?'':'none';if(q)c.classList.toggle('open',any);});
});
let palSel=0,palItems=[],SEARCH=null,SEARCHP=null,palReturn=null;
function nmap(s){let n='',m=[];for(let i=0;i<s.length;i++){const c=s[i];if(/[ً-ْـ]/.test(c))continue;n+=norm(c);m.push(i);}return {n,m};}
function snippet(text,q){const {n,m}=nmap(text);const i=n.indexOf(q);if(i<0)return '';const a=m[i],b=m[i+q.length-1]+1;const s0=Math.max(0,a-40),e0=Math.min(text.length,b+60);
  return (s0>0?'…':'')+esc(text.slice(s0,a))+'<mark>'+esc(text.slice(a,b))+'</mark>'+esc(text.slice(b,e0))+(e0<text.length?'…':'');}
function loadSearch(){if(SEARCH)return Promise.resolve(SEARCH);if(!SEARCHP){const l=LANG;SEARCHP=getJSON(dataDir()+'search.json').then(d=>{const m={};d.forEach(x=>{m[x.id]={h:x.h,x:x.x,hn:x.h.map(norm),xn:norm(x.x)};});if(l===LANG)SEARCH=m;SEARCHP=null;return m;}).catch(()=>{SEARCHP=null;return null;});}return SEARCHP;}
function hlm(text,q){if(!q)return esc(text);const {n,m}=nmap(text);const i=n.indexOf(q);if(i<0)return esc(text);const a=m[i],b=m[i+q.length-1]+1;return esc(text.slice(0,a))+'<mark>'+esc(text.slice(a,b))+'</mark>'+esc(text.slice(b));}
function palRender(){
  const q=norm($('#palq').value.trim());const res=$('#palres');res.innerHTML='';
  const SX=q.length>=2?SEARCH:null;
  if(q.length>=2&&!SEARCH){loadSearch().then(d=>{if(d&&!$('#pal').hidden)palRender();});}
  const nm=f=>LANG==='ar'?(f.ar||f.en):f.en;
  palItems=FLAT.map(f=>{const hay=norm((f.ar||'')+' '+(f.en||'')+' '+(f.section||'')+' '+chName(f.key));const t=norm(nm(f));
    let sc=!q?1:(t.startsWith(q)?6:t.includes(q)?5:hay.includes(q)?4:0),sn='';
    if(q&&!sc&&SX&&SX[f.id]){const z=SX[f.id];const hi=z.hn.findIndex(h=>h.includes(q));
      if(hi>=0){sc=2;sn='<i>'+S('inHead')+':</i> '+hlm(z.h[hi],q);}else if(z.xn.includes(q)){sc=1;sn='<i>'+S('inText')+':</i> '+snippet(z.x,q);}}
    return {f,sc,sn};}).filter(x=>x.sc>0);
  if(q)palItems.sort((a,b)=>b.sc-a.sc);
  palItems=palItems.slice(0,q?40:12);
  if(!palItems.length){res.appendChild(el('div','none',(q.length>=2&&!SEARCH)?S('searching'):S('noRes')));return;}
  palSel=Math.min(palSel,palItems.length-1);
  palItems.forEach((x,i)=>{const f=x.f;const n=chNum(f.key);
    const a=el('a',i===palSel?'sel':'','<span class="pn">'+(n==='R'?'R':n)+'</span><span class="pt"><b>'+hlm(nm(f),q)+'</b><small>'+esc(chName(f.key))+(LANG==='ar'&&f.en?' · '+esc(f.en):'')+'</small>'+(x.sn?'<span class="snip">'+x.sn+'</span>':'')+'</span>');
    a.href='#'+f.id;a.onclick=()=>closePal();a.onmousemove=()=>{if(palSel!==i){palSel=i;palMark();}};res.appendChild(a);});
  bidi(res);
}
function palMark(){$$('#palres a').forEach((a,i)=>a.classList.toggle('sel',i===palSel));const s=$$('#palres a')[palSel];if(s)s.scrollIntoView({block:'nearest'});}
function openPal(){const p=$('#pal');if(!p.hidden)return;palReturn=document.activeElement;p.hidden=false;$('#palq').value='';palSel=0;palRender();loadSearch();setTimeout(()=>$('#palq').focus(),10);}
function closePal(){const p=$('#pal');if(p.hidden)return;p.hidden=true;if(palReturn&&palReturn.focus&&palReturn.isConnected){try{palReturn.focus({preventScroll:true});}catch(e){}}palReturn=null;}
$('#palq').addEventListener('input',()=>{palSel=0;palRender();});
$('#palq').addEventListener('keydown',e=>{
  if(e.key==='ArrowDown'){palSel=Math.min(palItems.length-1,palSel+1);palMark();e.preventDefault();}
  else if(e.key==='ArrowUp'){palSel=Math.max(0,palSel-1);palMark();e.preventDefault();}
  else if(e.key==='Enter'){const x=palItems[palSel];if(x){closePal();location.hash='#'+x.f.id;}e.preventDefault();}
  else if(e.key==='Escape')closePal();
});
$('#pal').addEventListener('mousedown',e=>{if(e.target.id==='pal')closePal();});
$('#openPal').onclick=openPal;
addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key&&e.key.toLowerCase()==='k'){e.preventDefault();if($('#pal').hidden)openPal();else closePal();}
  else if(e.key==='/'&&!/INPUT|TEXTAREA/.test(document.activeElement.tagName)){e.preventDefault();openPal();}
  else if(e.key==='Escape'&&!$('#pal').hidden)closePal();
  else if(e.key==='Escape'&&$('#side').classList.contains('open'))closeSide();
  else if(e.key==='Tab'&&!$('#pal').hidden){const f=$$('#palq,#palres a');if(!f.length)return;const i=f.indexOf(document.activeElement);
    if(e.shiftKey&&i<=0){f[f.length-1].focus();e.preventDefault();}else if(!e.shiftKey&&i===f.length-1){f[0].focus();e.preventDefault();}}
});

/* ================= confetti ================= */
function burst(from){
  if(RM||!from)return;const cv=$('#fx');const ctx=cv.getContext('2d');const dpr=devicePixelRatio||1;
  cv.width=innerWidth*dpr;cv.height=innerHeight*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);
  const r=from.getBoundingClientRect();const x0=r.left+r.width/2,y0=r.top+r.height/2;
  const cs=getComputedStyle(DOC);const cols=['--a1','--a2','--a3','--ok'].map(v=>cs.getPropertyValue(v).trim()).concat(['#ffd166']);
  const P=[...Array(90)].map(()=>{const a=Math.random()*Math.PI*2,v=4+Math.random()*7;return {x:x0,y:y0,vx:Math.cos(a)*v,vy:Math.sin(a)*v-5,s:4+Math.random()*5,r:Math.random()*6,vr:(Math.random()-.5)*.4,c:cols[(Math.random()*cols.length)|0],l:1};});
  let t=0;(function f(){ctx.clearRect(0,0,innerWidth,innerHeight);t++;
    P.forEach(p=>{p.vy+=.28;p.vx*=.985;p.x+=p.vx;p.y+=p.vy;p.r+=p.vr;p.l-=.012;ctx.save();ctx.globalAlpha=Math.max(0,p.l);ctx.translate(p.x,p.y);ctx.rotate(p.r);ctx.fillStyle=p.c;ctx.fillRect(-p.s/2,-p.s/4,p.s,p.s/2);ctx.restore();});
    if(t<90)requestAnimationFrame(f);else ctx.clearRect(0,0,innerWidth,innerHeight);})();
}

/* ================= language & theme ================= */
function applyStatic(){
  $$('[data-i]').forEach(e=>{e.innerHTML=S(e.dataset.i);});
  $('#search').placeholder=S('filter');$('#search').setAttribute('aria-label',S('filter'));$('#palq').placeholder=S('palPh');
  $('#openPal span').textContent=S('search');
  $('#menu').setAttribute('aria-label',S('menu'));$('#theme').setAttribute('aria-label',S('theme'));$('#theme').title=S('theme');
  $('#ring').title=S('prog');$('#lang').setAttribute('aria-label',S('lang'));
  $$('#lang button').forEach(b=>{b.classList.toggle('on',b.dataset.l===LANG);b.setAttribute('aria-pressed',b.dataset.l===LANG?'true':'false');});
  $('#author').innerHTML=authorHtml('sideby');
}
function setIndex(idx){INDEX=idx;FLAT=[];idx.forEach((c,ci)=>c.topics.forEach(t=>FLAT.push({...t,ci,key:c.key})));}
async function loadIndex(){setIndex(await getJSON(dataDir()+'index.json'));}
function toast(msg){let t=$('#toast');if(!t){t=el('div','toast');t.id='toast';document.body.appendChild(t);}t.textContent=msg;t.classList.add('on');clearTimeout(toast._t);toast._t=setTimeout(()=>t.classList.remove('on'),6000);}
let LANGBUSY=false;
async function setLang(l){
  if(l===LANG||LANGBUSY)return;LANGBUSY=true;
  try{
    const idx=await getJSON((l==='en'?'data_en/':'data/')+'index.json');
    const h=curHash();if(h&&h!=='home')await loadTopic(h,l).catch(()=>{});
    LANG=l;try{localStorage.setItem(KEY+'lang',l);}catch(e){}
    if(/[?&]lang=/.test(location.search)){try{history.replaceState(null,'',location.pathname+location.hash);}catch(e){}}
    DOC.lang=l;DOC.dir=l==='en'?'ltr':'rtl';SEARCH=null;
    setIndex(idx);applyStatic();buildNav();await route();
  }catch(e){toast(STR[l].langFail+(e&&e.message||e));}
  finally{LANGBUSY=false;}
}
$$('#lang button').forEach(b=>{b.onclick=()=>setLang(b.dataset.l);});
$('#theme').onclick=()=>{const t=DOC.dataset.theme==='dark'?'light':'dark';DOC.dataset.theme=t;try{localStorage.setItem(KEY+'theme',t);}catch(e){}document.dispatchEvent(new Event('cc-theme'));};

/* ================= routing ================= */
function curHash(){const r=location.hash.slice(1);try{return decodeURIComponent(r);}catch(e){return r;}}
/* long display formulas: shrink (down to 60%) when they are wider than the column, instead of scrolling */
function fitMath(){
  /* a formula with a line-broken twin: use the twin whenever the one-line form would need shrinking below 85% */
  document.querySelectorAll('main .mbp').forEach(p=>{p.classList.remove('nar');const w=p.querySelector('.mbw');if(!w||!w.offsetParent)return;
    const d=w.querySelector('.katex-display')||w;d.style.fontSize='';if(d.scrollWidth>d.clientWidth/0.85+2)p.classList.add('nar');});
document.querySelectorAll('main .katex-display').forEach(d=>{if(!d.offsetParent)return;d.style.fontSize='';
  let k=1;for(let it=0;it<3;it++){const over=d.scrollWidth-d.clientWidth;if(over<=1)break;k=Math.max(0.6,k*d.clientWidth/d.scrollWidth*0.98);d.style.fontSize=(k*100).toFixed(1)+'%';if(k<=0.6)break;}});
  fitTables();
  /* an inline formula wider than its line: allow it to break, then shrink a little (not below 75%) */
  document.querySelectorAll('main .mi').forEach(mi=>{const k=mi.firstElementChild;if(!k||!mi.offsetParent)return;mi.style.fontSize='';mi.classList.remove('nwoff');
    let c=mi.parentElement;while(c&&getComputedStyle(c).display.startsWith('inline'))c=c.parentElement;if(!c)return;
    const over=()=>{const r=k.getBoundingClientRect(),q=c.getBoundingClientRect();return Math.max(r.right-q.right,q.left-r.left);};
    if(over()>1){mi.classList.add('nwoff');const o=over();if(o>1){const w=k.getBoundingClientRect().width;mi.style.fontSize=(Math.max(0.75,(w-o)/w*0.97)*100).toFixed(1)+'%';}}});
  /* a scroll bar only where content really is wider (>2px): sub-pixel rounding must not draw a bar under every formula */
  document.querySelectorAll('main .mb,main .tbw,main .fig,main .winfo,main .sw').forEach(m=>{if(!m.offsetParent)return;m.classList.remove('scr');
    if(m.scrollWidth-m.clientWidth>2)m.classList.add('scr');});}
/* how far a cell's content pokes out of its padding box (RTL overflow goes left, which scrollWidth misses) */
function cellOver(c){const cr=c.getBoundingClientRect(),cs=getComputedStyle(c);const L=cr.left+parseFloat(cs.paddingLeft)-1,R=cr.right-parseFloat(cs.paddingRight)+1;
  let o=c.scrollWidth-c.clientWidth;c.querySelectorAll('.katex').forEach(k=>{const r=k.getBoundingClientRect();if(r.width)o=Math.max(o,L-r.left,r.right-R);});return o;}
/* a table wider than the screen becomes a stack of cards (one card per row, each cell labelled by its column header) */
function fitTables(){document.querySelectorAll('main table.tb').forEach(t=>{if(!t.offsetParent||t.classList.contains('sgn'))return;
  const rows=[...t.rows];if(rows.length<2)return;const head=[...rows[0].cells];const hasHead=head.length>1&&head.every(c=>c.tagName==='TH');
  if(!t.dataset.hd){t.dataset.hd='1';if(hasHead)rows.slice(1).forEach(r=>[...r.cells].forEach((c,i)=>{if(!c.textContent.trim()&&!c.querySelector('svg,img'))c.classList.add('emp');else if(head[i]&&head[i].textContent.trim()){c.setAttribute('data-h','');const lb=document.createElement('span');lb.className='sth';lb.setAttribute('aria-hidden','true');lb.innerHTML=head[i].innerHTML;c.insertBefore(lb,c.firstChild);}}));}
  t.classList.remove('stk','stkr');const box=t.parentElement;const avail=(box&&box.clientWidth)||t.clientWidth;
  t.querySelectorAll('td,th').forEach(c=>{c.style.fontSize='';c.classList.remove('wrapm');});
  if(t.scrollWidth>avail+2){t.classList.add(hasHead?'stk':'stkr');
    /* a single formula still wider than the card: shrink that cell a little (not below 70%) */
    t.querySelectorAll('td,th').forEach(c=>{const o=cellOver(c);if(o>1){const cw=c.clientWidth;c.style.fontSize=(Math.max(0.7,cw/(cw+o)*0.97)*100).toFixed(1)+'%';if(cellOver(c)>1)c.classList.add('wrapm');}});}});}
let fitT=0,fitT2=0;function fitMathSoon(){clearTimeout(fitT);clearTimeout(fitT2);fitT=setTimeout(fitMath,60);fitT2=setTimeout(fitMath,450);/* again after reveal animations settle */}
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fitMathSoon);addEventListener('resize',fitMathSoon);document.addEventListener('click',fitMathSoon,true);document.addEventListener('input',fitMathSoon,true);
function route(){const h=curHash();closeSide();closePal();if(!h||h==='home')return home();return showTopic(h);}
function closeSide(){$('#side').classList.remove('open');$('#shade').hidden=true;$('#menu').setAttribute('aria-expanded','false');}
$('#skip').onclick=e=>{e.preventDefault();const m=$('#main');m.focus({preventScroll:true});m.scrollIntoView({block:'start'});};
$('#menu').onclick=()=>{const o=$('#side').classList.toggle('open');$('#shade').hidden=!o;$('#menu').setAttribute('aria-expanded',o?'true':'false');};
$('#shade').onclick=closeSide;
applyStatic();
let routed=false;
function boot(){loadIndex().then(()=>{buildNav();route();if(!routed){routed=true;addEventListener('hashchange',route);}})
  .catch(()=>{const m=$('#main');m.innerHTML='';m.appendChild(errorBox(S('loadFailAll'),boot));});}
boot();
})();
