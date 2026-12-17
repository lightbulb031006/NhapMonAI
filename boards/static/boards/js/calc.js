// Máy tính cầm tay (kiểu máy tính khoa học của học sinh) — phần TÍNH TOÁN thuần, không phụ thuộc DOM.
// Chuyển từ HinhHocTHCS (tác giả cho phép): khối "calcjs" — dãy phím (token) → cây biểu thức → hiển thị tự nhiên (LaTeX),
// phân tích + tính giá trị, định dạng kết quả (phân số, căn, π), giải phương trình đa thức, hệ bậc nhất, bất phương trình,
// SOLVE (Newton + dò nghiệm), bảng giá trị, đọc đề bài từ chữ/công thức, lập dãy phím để "xem lại cách bấm phím".
// Giữ nguyên logic của họ; chỉ tách phần cài đặt (đơn vị góc, Math/Dec, Fix/Sci…) ra `CFG`, biến nhớ ra `V`
// (giao diện calcui.js lưu chúng vào localStorage), thêm chế độ Thống kê một biến (`stat1`, `statNumbers`).
// Có test trong tests/js/calc.test.mjs.
/* eslint-disable */
const ESC=t=>String(t==null?'':t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function plainTex(t){/* hiển thị dự phòng khi chưa có thư viện KaTeX */let s=String(t),g=0;
 s=s.replace(/\\textcolor\{transparent\}\{\\rule[^}]*\}\{[^}]*\}\{[^}]*\}\}/g,' ').replace(/\\textcolor\{#111\}\{\\rule[^}]*\}\{[^}]*\}\{[^}]*\}\}/g,'|');
 while(g++<30&&/\\frac\{([^{}]*)\}\{([^{}]*)\}/.test(s))s=s.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g,(m,a,b)=>(a.length>1?'('+a+')':a)+'/'+(b.length>1?'('+b+')':b));
 g=0;while(g++<30&&/\\sqrt(\[[^\]]*\])?\{([^{}]*)\}/.test(s))s=s.replace(/\\sqrt(\[([^\]]*)\])?\{([^{}]*)\}/g,(m,x,n,a)=>(n?(n=='3'?'∛':n+'√'):'√')+(a.length>1?'('+a+')':a));
 const SUP={'0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹','-':'⁻'},SUB={'0':'₀','1':'₁','2':'₂','3':'₃','4':'₄','5':'₅','6':'₆','7':'₇','8':'₈','9':'₉'};
 s=s.replace(/\^\{([-0-9]+)\}/g,(m,a)=>[...a].map(c=>SUP[c]).join('')).replace(/_\{([0-9]+)\}/g,(m,a)=>[...a].map(c=>SUB[c]).join('')).replace(/\^\{\\circ\}/g,'°');
 s=s.replace(/\\text\{([^}]*)\}/g,'$1').replace(/\\mathrm\{([^}]*)\}/g,'$1').replace(/\\times/g,'×').replace(/\\div/g,'÷').replace(/\\pi/g,'π').replace(/\\le\b/g,'≤').replace(/\\ge\b/g,'≥').replace(/\\ne\b/g,'≠')
  .replace(/\\Leftrightarrow/g,'⇔').replace(/\\Rightarrow/g,'⇒').replace(/\\approx/g,'≈').replace(/\\square/g,'▭').replace(/\\(sin|cos|tan|cot|log|ln|sinh|cosh|tanh)/g,'$1').replace(/\\,|\;|\\ /g,' ')
  .replace(/\\left|\\right/g,'').replace(/\\color\{[^}]*\}/g,'').replace(/\\[a-zA-Z]+/g,'').replace(/[{}]/g,'');
 return ESC(s)}
// K-33: lỗi là đối tượng Error thật (có .message, try/catch ở nơi khác in được), vẫn giữ .e như cũ cho calcui.js
const calcErr=m=>Object.assign(new Error(m),{e:m}),SYN=calcErr('Syntax ERROR'),MATH=calcErr('Math ERROR');
const gcd=(a,b)=>{a=Math.abs(a);b=Math.abs(b);while(b){[a,b]=[b,a%b]}return a};

/* ================= TOKENS / CẤU TRÚC ================= */
const TEMPL={'frac(':2,'sqrt(':1,'cbrt(':1,'root(':2,'^(':1,'10^(':1,'e^(':1,'abs(':1,'logb(':2,'int(':3,'der(':2,'sum(':3,'prod(':3,'mixed(':3};
const isOpen=t=>typeof t=='string'&&t.length>1&&t.endsWith('(');
const VARS=['A','B','C','D','E','F','M','X','Y','Z'];
const CONSTS={Kg:[9.80665,'g','Gia tốc trọng trường'],Kc:[299792458,'c_0','Tốc độ ánh sáng'],KG:[6.6743e-11,'G','Hằng số hấp dẫn'],KNA:[6.02214076e23,'N_A','Số Avogadro'],Ke:[1.602176634e-19,'\\mathbf{e}','Điện tích nguyên tố'],Kme:[9.1093837015e-31,'m_e','Khối lượng electron'],KR:[8.314462618,'R','Hằng số khí'],Katm:[101325,'\\mathrm{atm}','Áp suất khí quyển chuẩn']};
const CONVS={'cm▶in':[x=>x/2.54,'cm','in'],'in▶cm':[x=>x*2.54,'in','cm'],'km▶mile':[x=>x/1.609344,'km','mile'],'mile▶km':[x=>x*1.609344,'mile','km'],'km/h▶m/s':[x=>x/3.6,'km/h','m/s'],'m/s▶km/h':[x=>x*3.6,'m/s','km/h'],'kg▶lb':[x=>x/0.45359237,'kg','lb'],'lb▶kg':[x=>x*0.45359237,'lb','kg'],'°F▶°C':[x=>(x-32)*5/9,'^{\\circ}F','^{\\circ}C'],'°C▶°F':[x=>x*9/5+32,'^{\\circ}C','^{\\circ}F']};
const ANGU={'°u':'D','ʳ':'R','ᵍ':'G'};
const ATOMV=new Set(VARS.concat(['π','e','Ans','PreAns','Ran#'],Object.keys(CONSTS)));
const POSTF=['²','³','⁻¹','!','%'].concat(Object.keys(CONVS),Object.keys(ANGU));
function tree(toks){const root={open:null,slots:[[]]},st=[root];
 for(const t of toks){const f=st[st.length-1],cur=f.slots[f.slots.length-1];
  if(isOpen(t)||t=='('){const g={open:t,slots:[[]],closed:false};cur.push(g);st.push(g)}
  else if(t=='|'){if(st.length>1&&TEMPL[f.open]&&f.slots.length<TEMPL[f.open])f.slots.push([]);else if(t!='|')cur.push(t)}
  else if(t==')'){if(st.length>1){f.closed=true;st.pop()}}
  else cur.push(t)}
 return root.slots[0]}
function match(toks,i){let d=0;const seps=[];for(let j=i;j<toks.length;j++){const t=toks[j];if(isOpen(t)||t=='(')d++;else if(t==')'){d--;if(d==0)return{seps,close:j}}else if(t=='|'&&d==1)seps.push(j)}return{seps,close:-1}}
function owner(toks,i){/* chỉ số mở của nhóm chứa vị trí i (token i là ')' hoặc '|') */let d=0;for(let j=i-1;j>=0;j--){const t=toks[j];if(t==')')d++;else if(isOpen(t)||t=='('){if(d==0)return j;d--}}return -1}

/* ---------- hiển thị tự nhiên (LaTeX) ---------- */
const LT={'*':'\\times ','/':'\\div ','-':'-','+':'+','neg':'{-}','π':'\\pi ','e':'\\mathrm{e}','Ans':'\\mathrm{Ans}','²':'^{2}','³':'^{3}','⁻¹':'^{-1}','!':'!','%':'\\%','°':'^{\\circ}',',':',\\,','=':'=','ᴇ':'\\mathrm{E}','nCr':'\\mathrm{C}','nPr':'\\mathrm{P}','X':'x','Y':'y','Z':'z','<':'<','>':'>','≤':'\\le ','≥':'\\ge ','Ran#':'\\mathrm{Ran\\#}','÷R':'\\div\\mathrm{R}\\,','PreAns':'\\mathrm{PreAns}','°u':'^{\\circ}','ʳ':'^{\\mathrm{r}}','ᵍ':'^{\\mathrm{g}}'};
Object.keys(CONSTS).forEach(k=>LT[k]=CONSTS[k][1]+' ');Object.keys(CONVS).forEach(k=>LT[k]='\\,\\mathrm{'+CONVS[k][1]+'}{\\blacktriangleright}\\mathrm{'+CONVS[k][2]+'}');
const FN={'sin(':'\\sin','cos(':'\\cos','tan(':'\\tan','asin(':'\\sin^{-1}','acos(':'\\cos^{-1}','atan(':'\\tan^{-1}','sinh(':'\\sinh','cosh(':'\\cosh','tanh(':'\\tanh','log(':'\\log','ln(':'\\ln','GCD(':'\\mathrm{GCD}','LCM(':'\\mathrm{LCM}','Int(':'\\mathrm{Int}','Pol(':'\\mathrm{Pol}','Rec(':'\\mathrm{Rec}','RanInt(':'\\mathrm{RanInt}','cot(':'\\cot','Intg(':'\\mathrm{Intg}','Rnd(':'\\mathrm{Rnd}','asinh(':'\\sinh^{-1}','acosh(':'\\cosh^{-1}','atanh(':'\\tanh^{-1}'};
let BLINK=true;export const setBlink=b=>{BLINK=b};
const CURS=()=>`\\textcolor{${BLINK?'#111':'transparent'}}{\\rule[-0.18em]{0.08em}{1.06em}}`;
function tx(nodes){let s='';for(const n of nodes){if(typeof n=='string'){if(n=='CUR')s+=CURS();else if(LT[n]!=null)s+=LT[n];else if(/^[A-FM]$/.test(n))s+='\\mathrm{'+n+'}';else s+=n}else s+=gtx(n)}return s}
function slot(a){const only=a.filter(x=>x!=='CUR');if(!only.length)return(a.length?CURS():'')+'{\\color{#5b6b55}\\square}';return tx(a)}
function gtx(g){const S=g.slots,o=g.open,s=i=>slot(S[i]||[]);
 switch(o){case 'frac(':return`\\frac{${s(0)}}{${s(1)}}`;case 'sqrt(':return`\\sqrt{${s(0)}}`;case 'cbrt(':return`\\sqrt[3]{${s(0)}}`;case 'root(':return`\\sqrt[${s(0)}]{${s(1)}}`;
  case '^(':return`{}^{${s(0)}}`;case '10^(':return`10^{${s(0)}}`;case 'e^(':return`\\mathrm{e}^{${s(0)}}`;case 'abs(':return`\\left|${s(0)}\\right|`;
  case 'logb(':return`\\log_{${s(0)}}(${s(1)})`;case 'int(':return`\\int_{${s(1)}}^{${s(2)}}${s(0)}\\,dx`;case 'der(':return`\\frac{d}{dx}(${s(0)})\\Big|_{x=${s(1)}}`;
  case 'sum(':return`\\sum_{x=${s(1)}}^{${s(2)}}(${s(0)})`;case 'prod(':return`\\prod_{x=${s(1)}}^{${s(2)}}(${s(0)})`;case 'mixed(':return`${s(0)}\\frac{${s(1)}}{${s(2)}}`;case '(':return'('+tx(S[0])+(g.closed?')':'')}
 return(FN[o]||'\\mathrm{'+o.slice(0,-1)+'}')+'('+tx(S[0])+(g.closed?')':'')}
const toksTex=(toks,cur)=>{const t=toks.slice();if(cur!=null)t.splice(cur,0,'CUR');return tx(tree(t))};

/* ================= PHÂN TÍCH & TÍNH ================= */
function dmsPass(L){const o=[];for(let i=0;i<L.length;){if(typeof L[i]=='string'&&/^[0-9.]$/.test(L[i])){let j=i,s='';while(j<L.length&&typeof L[j]=='string'&&/^[0-9.]$/.test(L[j]))s+=L[j++];
   if(L[j]=='°'){let v=parseFloat(s),w=1/60,k=j+1;for(let r=0;r<2;r++){let m=k,t='';while(m<L.length&&typeof L[m]=='string'&&/^[0-9.]$/.test(L[m]))t+=L[m++];if(t&&L[m]=='°'){v+=parseFloat(t)*w;w/=60;k=m+1}else break}o.push({dms:v});i=k;continue}
   for(;i<j;i++)o.push(L[i]);continue}o.push(L[i++])}return o}
function splitTop(L,seps){const out=[[]],ops=[];for(const t of L){if(typeof t=='string'&&seps.includes(t)){out.push([]);ops.push(t)}else out[out.length-1].push(t)}return{parts:out,ops}}
function parseList(L0){const L=dmsPass(L0.filter(t=>t!=='CUR'));let i=0;const pk=()=>L[i],nx=()=>L[i++];
 const isD=t=>typeof t=='string'&&/^[0-9.]$/.test(t);
 const starts=t=>t!=null&&(typeof t=='object'?t.open!=='^(':isD(t)||ATOMV.has(t)||t=='neg'||t=='ᴇ');
 function add(){let a=mul();while(pk()=='+'||pk()=='-'){const op=nx();a={n:'b',op,a,b:mul()}}return a}
 function mul(){let a=un();for(;;){const t=pk();if(t=='*'||t=='/'||t=='nPr'||t=='nCr'||t=='÷R'){nx();a={n:'b',op:t,a,b:un()}}else if(starts(t))a={n:'b',op:'*',a,b:un()};else break}return a}
 function un(){const t=pk();if(t=='neg'||t=='-'){nx();return{n:'neg',a:un()}}if(t=='+'){nx();return un()}return pw()}
 function pw(){let a=post();const t=pk();if(t&&typeof t=='object'&&t.open=='^('){nx();const e=pw2(slotP(t.slots[0]));let r={n:'b',op:'^',a,b:e};while(POSTF.includes(pk()))r={n:'p',op:nx(),a:r};return r}return a}
 function pw2(e){const t=pk();if(t&&typeof t=='object'&&t.open=='^('){nx();return{n:'b',op:'^',a:e,b:pw2(slotP(t.slots[0]))}}return e}
 function post(){let a=atom();while(POSTF.includes(pk()))a={n:'p',op:nx(),a};return a}
 function atom(){const t=pk();if(t==null)throw SYN;
  if(typeof t=='object'){nx();if(t.dms!=null)return{n:'num',v:t.dms};const o=t.open;
   if(o=='(')return{n:'g',a:slotP(t.slots[0])};
   if(TEMPL[o]){if(t.slots.length!==TEMPL[o])throw SYN;return{n:'t',k:o,s:t.slots.map(slotP)}}
   return{n:'f',f:o.slice(0,-1),args:splitTop(t.slots[0],[',']).parts.map(slotP)}}
  if(isD(t)||t=='ᴇ'){let s='';while(isD(pk()))s+=nx();if(s.split('.').length>2||s=='.')throw SYN;let v=s===''?1:parseFloat(s);
   if(pk()=='ᴇ'){nx();let sg=1;if(pk()=='neg'||pk()=='-'){nx();sg=-1}else if(pk()=='+')nx();let e='';while(isD(pk()))e+=nx();if(!e)throw SYN;v*=Math.pow(10,sg*parseInt(e))}
   return{n:'num',v}}
  if(ATOMV.has(t)){nx();return{n:'v',name:t}}
  throw SYN}
 const r=add();if(i<L.length)throw SYN;return r}
function slotP(a){if(!a||!a.filter(t=>t!=='CUR').length)throw SYN;return parseList(a)}
export const V={A:0,B:0,C:0,D:0,E:0,F:0,M:0,X:0,Y:0,Z:0,Ans:0,PreAns:0};
export const CFG={ang:'D',out:'math',fix:null,sci:0,eng:0,mixed:false};

const toR=x=>CFG.ang=='D'?x*Math.PI/180:CFG.ang=='G'?x*Math.PI/200:x,fromR=x=>CFG.ang=='D'?x*180/Math.PI:CFG.ang=='G'?x*200/Math.PI:x;
const full=()=>CFG.ang=='D'?360:CFG.ang=='G'?400:2*Math.PI;
function trig(f,x){if(CFG.ang!='R'){const F=full(),q=F/4,r=((x%F)+F)%F;
  if(Math.abs(r/q-Math.round(r/q))<1e-12){const k=Math.round(r/q)%4;if(f=='sin')return[0,1,0,-1][k];if(f=='cos')return[1,0,-1,0][k];if(f=='tan'){if(k%2)throw MATH;return 0}}}
 const v=Math[f](toR(x));if(f=='tan'&&Math.abs(v)>1e15)throw MATH;return Math.abs(v)<1e-15?0:v}
function fact(n){if(n<0||n>170||Math.abs(n-Math.round(n))>1e-9)throw MATH;let r=1;for(let i=2;i<=Math.round(n);i++)r*=i;return r}
function isInt(v){return Math.abs(v-Math.round(v))<1e-9}
function powR(a,b){if(a===0&&b===0)throw MATH;/* K-33: 0^0 như Casio */if(a<0&&!isInt(b)){const f=frac(b,99);if(f&&f[1]%2==1){const r=Math.pow(-a,b);return f[0]%2?-r:r}throw MATH}const r=Math.pow(a,b);if(!isFinite(r))throw MATH;return r}
function simpson(f,a,b){const S=(a,b,fa,fm,fb)=>(b-a)/6*(fa+4*fm+fb);
 function rec(a,b,fa,fm,fb,whole,eps,d){const m=(a+b)/2,lm=(a+m)/2,rm=(m+b)/2,flm=f(lm),frm=f(rm),L=S(a,m,fa,flm,fm),R=S(m,b,fm,frm,fb);
  if(d<=0||Math.abs(L+R-whole)<=15*eps)return L+R+(L+R-whole)/15;return rec(a,m,fa,flm,fm,L,eps/2,d-1)+rec(m,b,fm,frm,fb,R,eps/2,d-1)}
 const fa=f(a),fb=f(b),fm=f((a+b)/2);return rec(a,b,fa,fm,fb,S(a,b,fa,fm,fb),1e-10,40)}
// K-03: cộng/trừ hai số gần bằng nhau chỉ còn sai số dấu phẩy động (0,1 + 0,2 − 0,3) → 0 như máy Casio;
// nhờ vậy phần định dạng không cần coi mọi số nhỏ hơn 1e-13 là 0 (số rất nhỏ thật như 1,6·10⁻¹⁹ vẫn giữ).
const cancel0=(r,x,y)=>r!==0&&Math.abs(r)<=2e-15*Math.max(Math.abs(x),Math.abs(y))?0:r;
function ev(a,env){const E=x=>ev(x,env);let r;
 switch(a.n){
 case 'num':return a.v;
 case 'v':{if(CONSTS[a.name])return CONSTS[a.name][0];if(a.name=='π')return Math.PI;if(a.name=='e')return Math.E;if(a.name=='Ran#')return Math.round(Math.random()*1000)/1000;const v=env&&env[a.name]!=null?env[a.name]:V[a.name];return v==null?0:v}
 case 'g':return E(a.a);
 case 'neg':return -E(a.a);
 case 'b':{const x=E(a.a),y=E(a.b);switch(a.op){case '+':r=x+y;r=cancel0(r,x,y);break;case '-':r=x-y;r=cancel0(r,x,y);break;case '*':r=x*y;break;case '/':if(y===0)throw MATH;r=x/y;break;case '^':r=powR(x,y);break;
  case 'nPr':if(!isInt(x)||!isInt(y)||y>x||y<0)throw MATH;r=fact(x)/fact(x-y);break;case 'nCr':if(!isInt(x)||!isInt(y)||y>x||y<0)throw MATH;r=Math.round(fact(x)/fact(y)/fact(x-y));break;case '÷R':throw MATH}break}
 case 'p':{const x=E(a.a);switch(a.op){case '²':r=x*x;break;case '³':r=x*x*x;break;case '⁻¹':if(x===0)throw MATH;r=1/x;break;case '!':r=fact(x);break;case '%':r=x/100;break;default:if(CONVS[a.op])r=CONVS[a.op][0](x);else if(ANGU[a.op]){const u=ANGU[a.op],rad=u=='D'?x*Math.PI/180:u=='G'?x*Math.PI/200:x;r=fromR(rad)}}break}
 case 't':{const s=a.s;switch(a.k){case 'frac(':{const d=E(s[1]);if(d===0)throw MATH;r=E(s[0])/d;break}case 'sqrt(':{const x=E(s[0]);if(x<0)throw MATH;r=Math.sqrt(x);break}
  case 'cbrt(':r=Math.cbrt(E(s[0]));break;case 'root(':{const n=E(s[0]),x=E(s[1]);if(n===0)throw MATH;if(x<0){if(isInt(n)&&Math.round(n)%2)r=-Math.pow(-x,1/n);else throw MATH}else r=Math.pow(x,1/n);break}
  case '^(':throw SYN;case '10^(':r=Math.pow(10,E(s[0]));break;case 'e^(':r=Math.exp(E(s[0]));break;case 'abs(':r=Math.abs(E(s[0]));break;
  case 'logb(':{const b=E(s[0]),x=E(s[1]);if(b<=0||b==1||x<=0)throw MATH;r=Math.log(x)/Math.log(b);break}
  case 'int(':{const lo=E(s[1]),hi=E(s[2]),f=x=>ev(s[0],Object.assign({},env,{X:x}));r=simpson(f,lo,hi);break}
  case 'der(':{const x0=E(s[1]),h=1e-3*Math.max(1,Math.abs(x0)),f=x=>ev(s[0],Object.assign({},env,{X:x}));r=(-f(x0+2*h)+8*f(x0+h)-8*f(x0-h)+f(x0-2*h))/(12*h);break}
  case 'mixed(':{const w=E(s[0]),d=E(s[2]);if(d===0)throw MATH;r=w+(w<0?-1:1)*E(s[1])/d;break}
  case 'prod(':{const lo=E(s[1]),hi=E(s[2]);if(!isInt(lo)||!isInt(hi)||hi-lo>100000)throw MATH;r=1;for(let k=Math.round(lo);k<=Math.round(hi);k++)r*=ev(s[0],Object.assign({},env,{X:k}));break}
  case 'sum(':{const lo=E(s[1]),hi=E(s[2]);if(!isInt(lo)||!isInt(hi)||hi-lo>100000)throw MATH;r=0;for(let k=Math.round(lo);k<=Math.round(hi);k++)r+=ev(s[0],Object.assign({},env,{X:k}));break}}break}
 case 'f':{const A=a.args.map(E),x=A[0];switch(a.f){
  case 'sin':case 'cos':case 'tan':r=trig(a.f,x);break;
  case 'cot':{const t=trig('tan',x);if(t===0)throw MATH;r=1/t;break}
  case 'asin':case 'acos':if(x<-1||x>1)throw MATH;r=fromR(Math[a.f](x));break;case 'atan':r=fromR(Math.atan(x));break;
  case 'sinh':case 'cosh':case 'tanh':r=Math[a.f](x);break;
  case 'log':if(A.length==2){if(x<=0||x==1||A[1]<=0)throw MATH;r=Math.log(A[1])/Math.log(x)}else{if(x<=0)throw MATH;r=Math.log10(x)}break;
  case 'ln':if(x<=0)throw MATH;r=Math.log(x);break;
  case 'GCD':case 'LCM':if(A.length<2||A.some(v=>!isInt(v)))throw MATH;r=A.map(Math.round).reduce((p,q)=>a.f=='GCD'?gcd(p,q):Math.abs(p*q)/gcd(p,q));break;
  case 'Int':r=Math.trunc(x);break;case 'Intg':r=Math.floor(x);break;case 'Rnd':r=rndDisp(x);break;
  case 'asinh':r=Math.asinh(x);break;case 'acosh':if(x<1)throw MATH;r=Math.acosh(x);break;case 'atanh':if(x<=-1||x>=1)throw MATH;r=Math.atanh(x);break;
  case 'RanInt':if(A.length!=2)throw SYN;r=Math.floor(A[0]+Math.random()*(A[1]-A[0]+1));break;
  case 'Pol':if(A.length!=2)throw SYN;r=Math.hypot(A[0],A[1]);break;
  case 'Rec':if(A.length!=2)throw SYN;r=A[0]*Math.cos(toR(A[1]));break;
  default:throw SYN}break}}
 if(r==null||!isFinite(r)||isNaN(r))throw MATH;return r}
function evalToks(toks,env){return ev(parseList(tree(toks)),env)}

/* ---------- định dạng kết quả ---------- */
function frac(v,maxD){if(!isFinite(v)||Math.abs(v)>1e10)return null;const s=v<0?-1:1;v=Math.abs(v);let h1=1,h0=0,k1=0,k0=1,x=v;
 // K-03: sai số TƯƠNG ĐỐI (trước đây tuyệt đối 1e-11 nên mọi số < 1e-11 thành 0/1)
 const tol=1e-11*v;
 for(let i=0;i<40;i++){const a=Math.floor(x);[h1,h0]=[a*h1+h0,h1];[k1,k0]=[a*k1+k0,k1];if(k1>maxD)return null;if(Math.abs(v-h1/k1)<=tol)return[s*h1,k1];const f=x-a;if(f<1e-14)break;x=1/f}
 return Math.abs(v-h1/k1)<=tol&&k1<=maxD?[s*h1,k1]:null}
function sqf(n){let k=1,m=n;for(let i=2;i*i<=m;i++)while(m%(i*i)==0){m/=i*i;k*=i}return[k,m]}
const trimN=x=>{let s=String(x);if(/e/.test(s))s=x.toFixed(12).replace(/0+$/,'').replace(/\.$/,'');return s};
function rndDisp(x){if(CFG.fix!=null)return+x.toFixed(CFG.fix);if(CFG.sci)return+x.toExponential(CFG.sci-1);return+x.toPrecision(10)}
function decT(v){if(CFG.fix!=null&&!CFG.eng&&Math.abs(v)<1e10){const t=v.toFixed(CFG.fix);return t=='-0'||/^-0\.0*$/.test(t)?t.slice(1):t}
 if(CFG.sci&&!CFG.eng&&v!==0){let[m,e]=v.toExponential(CFG.sci-1).split('e');return m+'\\times10^{'+(+e)+'}'}
 if(v===0||Math.abs(v)<1e-99)return'0';const a=Math.abs(v);
 if(CFG.eng){let e=Math.floor(Math.log10(a));e=Math.floor(e/3)*3+(CFG.eng>1?3*(CFG.eng-1):0);const m=+(v/Math.pow(10,e)).toPrecision(10);return trimN(m)+'\\times10^{'+e+'}'}
 if(a>=1e10||a<1e-9){let e=Math.floor(Math.log10(a)),m=+(v/Math.pow(10,e)).toPrecision(10);if(Math.abs(m)>=10){m/=10;e++}return trimN(m)+'\\times10^{'+e+'}'}
 return trimN(+v.toPrecision(10))}
function fracT(p,q,mix){const neg=p<0;p=Math.abs(p);if((mix!=null?mix:CFG.mixed)&&q>1&&p>q){const w=Math.floor(p/q);return(neg?'-':'')+w+`\\frac{${p-w*q}}{${q}}`}return(neg?'-':'')+(q==1?String(p):`\\frac{${p}}{${q}}`)}
function exactT(v){if(v===0)return'0';if(Math.abs(v)<1e-6)return null;/* K-03: số rất nhỏ → dạng thập phân/khoa học */const f=frac(v,9999);if(f)return fracT(f[0],f[1]);
 if(Math.abs(v)<1e6){const f2=frac(v*v,9999);if(f2&&f2[0]>0){const n=f2[0]*f2[1];if(n<1e12){let[k,m]=sqf(n),Q=f2[1];if(m>1){const g=gcd(k,Q);k/=g;Q/=g;const r=(k==1?'':k)+'\\sqrt{'+m+'}';return(v<0?'-':'')+(Q==1?r:`\\frac{${r}}{${Q}}`)}}}}
 if(Math.abs(v)<1e4){const f3=frac(v*v*v,9999);if(f3){let n=Math.abs(f3[0])*f3[1]*f3[1],k=1,m=n;if(n<1e12){for(let i=2;i*i*i<=m;i++)while(m%(i*i*i)==0){m/=i*i*i;k*=i}if(m>1){let Q=f3[1];const g=gcd(k,Q);k/=g;Q/=g;const r=(k==1?'':k)+'\\sqrt[3]{'+m+'}';return(v<0?'-':'')+(Q==1?r:`\\frac{${r}}{${Q}}`)}}}}
 const fp=frac(v/Math.PI,100);if(fp&&Math.abs(fp[0])<=300){const p=Math.abs(fp[0]),r=(p==1?'':p)+'\\pi';return(v<0?'-':'')+(fp[1]==1?r:`\\frac{${r}}{${fp[1]}}`)}
 return null}
function fmt(v,forceDec){if(!forceDec&&CFG.out=='math'&&!CFG.eng){const e=exactT(v);if(e)return e}return decT(v)}
function dmsT(v){const s=v<0?'-':'';v=Math.abs(v);let d=Math.floor(v),m=Math.floor((v-d)*60),x=+((v-d-m/60)*3600).toFixed(2);if(x>=60){x-=60;m++}if(m>=60){m-=60;d++}return s+d+'^{\\circ}'+m+"'"+trimN(x)+"''"}
function cxT(re,im){const r=Math.abs(re)<1e-12?'':fmt(re),ia=Math.abs(im),it=fmt(ia),u=(it=='1'?'':it)+'\\,i';return(r?r+(im<0?'-':'+'):(im<0?'-':''))+u}

/* ================= GIẢI PHƯƠNG TRÌNH ================= */
function lcm(a,b){return a/gcd(a,b)*b}
function surdT(P,K,m,Q,sg){const num=(P!==0?String(P):'')+(sg>0?(P!==0?'+':''):'-')+(K==1?'':K)+'\\sqrt{'+m+'}';return Q==1?num:`\\frac{${num}}{${Q}}`}
function quadExact(a,b,c){/* trả về [{tex,re,im}] hoặc null nếu không làm chính xác được */
 const fa=frac(a,9999),fb=frac(b,9999),fc=frac(c,9999);if(!fa||!fb||!fc)return null;
 const D=b*b-4*a*c,r0=-b/(2*a),s2=Math.abs(D)/(4*a*a),f0=frac(r0,1e7),fs=frac(s2,1e8);if(!f0||!fs)return null;
 if(Math.abs(D)<1e-12*Math.max(1,b*b))return[{tex:fmt(r0),re:r0,im:0,dbl:true}];
 const n=fs[0]*fs[1];if(n>1e13)return null;let[k,m]=sqf(n),q=fs[1];const half=Math.sqrt(s2);
 if(D>0){if(m==1)return[r0+half,r0-half].map(v=>({tex:fmt(v),re:v,im:0}));
  const Q=lcm(f0[1],q),P=f0[0]*Q/f0[1],K=k*Q/q,g=gcd(gcd(Math.abs(P),K),Q);
  return[1,-1].map(sg=>({tex:surdT(P/g,K/g,m,Q/g,sg),re:r0+sg*half,im:0}))}
 const imT=m==1?fmt(half):(()=>{const g=gcd(k,q),K=k/g,Q=q/g,r=(K==1?'':K)+'\\sqrt{'+m+'}';return Q==1?r:`\\frac{${r}}{${Q}}`})();
 return[1,-1].map(sg=>({tex:(Math.abs(r0)<1e-13?'':fmt(r0))+(sg>0?(Math.abs(r0)<1e-13?'':'+'):'-')+(imT=='1'?'':imT)+'\\,i',re:r0,im:sg*half}))}
function polyRoots(c){/* c: hệ số từ bậc cao → thấp (số thực). Trả về [{re,im}] */
 while(c.length>1&&Math.abs(c[0])<1e-14)c=c.slice(1);const n=c.length-1;if(n<1)return[];const a=c.map(x=>x/c[0]);
 let z=[];for(let k=0;k<n;k++){const ang=2*Math.PI*k/n+.4;z.push([Math.cos(ang)*(1+Math.abs(a[n])**(1/n)),Math.sin(ang)*(1+Math.abs(a[n])**(1/n))])}
 const mul=(p,q)=>[p[0]*q[0]-p[1]*q[1],p[0]*q[1]+p[1]*q[0]],sub=(p,q)=>[p[0]-q[0],p[1]-q[1]],dv=(p,q)=>{const d=q[0]*q[0]+q[1]*q[1]||1e-300;return[(p[0]*q[0]+p[1]*q[1])/d,(p[1]*q[0]-p[0]*q[1])/d]};
 const P=x=>{let r=[1,0];for(let i=1;i<=n;i++)r=[r[0]*x[0]-r[1]*x[1]+a[i],r[0]*x[1]+r[1]*x[0]];return r};
 for(let it=0;it<2000;it++){let mx=0;z=z.map((zi,i)=>{let d=[1,0];z.forEach((zj,j)=>{if(i!=j)d=mul(d,sub(zi,zj))});const w=dv(P(zi),d);mx=Math.max(mx,Math.hypot(w[0],w[1]));return sub(zi,w)});if(mx<1e-15)break}
 const pr=x=>{let p=0,d=0;for(let i=0;i<=n;i++){d=d*x+p;p=p*x+a[i]}return[p,d]};
 return z.map(([re,im])=>{if(Math.abs(im)<1e-7*(1+Math.abs(re))){let x=re;for(let k=0;k<30;k++){const[p,d]=pr(x);if(!d)break;const nx=x-p/d;if(!isFinite(nx))break;if(Math.abs(nx-x)<1e-16*(1+Math.abs(x))){x=nx;break}x=nx}return{re:x,im:0}}return{re,im}})}
/* ---- Nghiệm bội (lỗi S2-1). Hệ số hữu tỉ: tìm nghiệm hữu tỉ CHÍNH XÁC trước (định lí nghiệm hữu tỉ, số nguyên BigInt),
   chia đa thức để đếm bội; phần còn lại bậc 2 giải đúng (căn/phức), bậc 4 là bình phương một tam thức (gcd(P,P′) bậc 2)
   thì nghiệm kép, còn lại dò số (nghiệm đơn). Hệ số không hữu tỉ: dò số, gom các nghiệm dò sát nhau thành nghiệm bội,
   làm tròn nghiệm gần hữu tỉ khi P(x) ≈ 0. Mỗi nghiệm có `mult` (bội), `dbl` = bội ≥ 2. ---- */
const bAbs=x=>x<0n?-x:x,bGcd=(a,b)=>{a=bAbs(a);b=bAbs(b);while(b){[a,b]=[b,a%b]}return a};
function intPoly(c){/* hệ số thực → hệ số nguyên (BigInt) cùng nghiệm; null nếu không hữu tỉ hoặc quá lớn để tính đúng */
 const F=c.map(v=>frac(v,99999));if(F.some(f=>!f))return null;let L=1n;F.forEach(f=>{const q=BigInt(f[1]);L=L/bGcd(L,q)*q});
 let A=F.map(f=>BigInt(f[0])*(L/BigInt(f[1])));const g=A.reduce((s,a)=>bGcd(s,a),0n);if(g>1n)A=A.map(a=>a/g);if(A[0]<0n)A=A.map(a=>-a);
 return A.every(a=>bAbs(a)<=10000000n)?A:null}
function divisorsN(n){const d=[];for(let i=1;i*i<=n;i++)if(n%i==0){d.push(i);if(i*i!=n)d.push(n/i)}return d}
function evalPQ(A,p,q){/* qⁿ·P(p/q), đúng tuyệt đối */const n=A.length-1;let s=0n,pp=1n;const Q=[1n];for(let i=1;i<=n;i++)Q.push(Q[i-1]*q);
 for(let i=n;i>=0;i--){s+=A[i]*pp*Q[i];pp*=p}return s}
function divPQ(A,p,q){/* A = (qx − p)·B → B (hệ số nguyên theo bổ đề Gauss) */const B=[A[0]/q];for(let k=1;k<A.length-1;k++)B.push((A[k]+p*B[k-1])/q);return B}
function ratRoots(c){/* → {roots:[{p,q,mult}], rest: hệ số (Number) phần không còn nghiệm hữu tỉ} hoặc null */
 let A=intPoly(c);if(!A)return null;const out=[];
 let z=0;while(A.length>1&&A[A.length-1]===0n){A=A.slice(0,-1);z++}if(z)out.push({p:0n,q:1n,mult:z});
 if(A.length>=2){const P=divisorsN(Number(bAbs(A[A.length-1]))),Q=divisorsN(Number(A[0]));
  for(const p0 of P)for(const q0 of Q){if(gcd(p0,q0)!=1)continue;for(const sp of[1,-1]){const p=BigInt(sp*p0),q=BigInt(q0);let m=0;
   while(A.length>1&&evalPQ(A,p,q)===0n){A=divPQ(A,p,q);m++}if(m)out.push({p,q,mult:m})}}}
 return{roots:out,rest:A.map(Number)}}
const polyV=(c,x)=>c.reduce((s,a)=>s*x+a,0),polyS=(c,x)=>c.reduce((s,a)=>s*Math.abs(x)+Math.abs(a),0);
function numRootsTex(c,simple){/* dò số; simple: biết chắc mọi nghiệm là nghiệm đơn */
 const R=polyRoots(c),dc=c.slice(0,-1).map((a,i)=>a*(c.length-1-i)),G=[],used=[];
 R.forEach((r,i)=>{if(used[i])return;used[i]=true;const g=[r];
  // K-33: nghiệm kép thật dò ra lệch nhau cỡ 3·10⁻⁸ (tương đối); ngưỡng cũ 1e-4 gộp cả 1 và 1,000001 thành nghiệm kép
  if(!simple)R.forEach((s,j)=>{if(!used[j]&&Math.hypot(s.re-r.re,s.im-r.im)<1e-7*(1+Math.hypot(r.re,r.im))){g.push(s);used[j]=true}});
  if(g.length>1){const re=g.reduce((t,z)=>t+z.re,0)/g.length,im=g.reduce((t,z)=>t+z.im,0)/g.length;const x=Math.hypot(re,im);
   // nghiệm bội thật thì P′ cũng gần 0 tại đó; không thì là các nghiệm đơn sát nhau
   if(Math.abs(im)<1e-6*(1+Math.abs(re))&&Math.abs(polyV(dc,re))<=1e-6*(polyS(dc,x)||1)){G.push({re,im:0,mult:g.length});return}
   g.forEach(z=>G.push({re:z.re,im:z.im,mult:1}));return}
  G.push({re:r.re,im:r.im,mult:1})});
 // làm tròn về phân số gần nhất (mẫu ≤ 100) rồi kiểm tra lại P(x) = 0
 G.forEach(r=>{if(r.im!==0)return;for(let q=1;q<=100;q++){const v=Math.round(r.re*q)/q;if(Math.abs(v-r.re)<1e-7*(1+Math.abs(r.re))&&Math.abs(polyV(c,v))<=1e-12*(polyS(c,v)||1)){r.re=v;break}}});
 const out=[];
 G.forEach((r,i)=>{
  if(r.im!==0){out.push({tex:cxT(+r.re.toPrecision(12),+r.im.toPrecision(12)),re:r.re,im:r.im,mult:r.mult});return}
  let t=exactT(r.re);
  if(!t){// tìm nghiệm “liên hợp” để viết dạng (P ± K√m)/Q
   G.forEach((s,j)=>{if(t||j==i||s.im!==0)return;const S=r.re+s.re,Pp=r.re*s.re;if(frac(S,999)&&frac(Pp,999)){const q=quadExact(1,-S,Pp);if(q&&q.length==2){const m=q.find(z=>Math.abs(z.re-r.re)<1e-6*(1+Math.abs(r.re)));if(m&&/sqrt/.test(m.tex))t=m.tex}}})}
  out.push({tex:CFG.out=='math'&&t?t:decT(r.re),re:r.re,im:0,dbl:r.mult>1,mult:r.mult})});
 return out}
function restRootsTex(A){/* A: hệ số nguyên (Number), không còn nghiệm hữu tỉ */const m=A.length-1;if(m<1)return[];
 if(m==2){const q=quadExact(A[0],A[1],A[2]);if(q)return q.map(r=>Object.assign(r,{mult:1}))}
 if(m==4){// P = a·(x² + px + q)²  ⇔  gcd(P, P′) bậc 2 (đã hết nghiệm hữu tỉ nên chỉ còn khả năng này cho nghiệm bội)
  const a=A[0],p=A[1]/(2*a),q=(A[2]/a-p*p)/2,tol=1e-9*Math.max(...A.map(Math.abs));
  if(Math.abs(2*a*p*q-A[3])<=tol&&Math.abs(a*q*q-A[4])<=tol){const r=quadExact(1,p,q)||numRootsTex([1,p,q],true);return r.map(x=>Object.assign(x,{dbl:true,mult:2}))}}
 return numRootsTex(A,true)}
/* K-33: bậc hai không làm chính xác được (hệ số không hữu tỉ / mẫu quá lớn): công thức nghiệm ổn định số.
   Chỉ coi là nghiệm kép khi Δ nằm trong sai số làm tròn của b² và 4ac (không gộp hai nghiệm gần nhau như 1 và 1,000001). */
function quadNum(a,b,c){const D=b*b-4*a*c,tol=1e-14*Math.max(b*b,Math.abs(4*a*c));
 const mk=(re,im,dbl)=>{const t=Math.abs(im)>0?cxT(re,im):(CFG.out=='math'&&exactT(re))||decT(re);return dbl?{tex:t,re,im:0,dbl:true,mult:2}:{tex:t,re,im,mult:1}};
 if(Math.abs(D)<=tol){const r=-b/(2*a);return[mk(r,0,true)]}
 if(D>0){const q=-(b+(b>=0?1:-1)*Math.sqrt(D))/2;let x1=q/a,x2=q!==0?c/q:-x1;if(x1<x2)[x1,x2]=[x2,x1];return[mk(x1,0),mk(x2,0)]}
 const re=-b/(2*a),im=Math.sqrt(-D)/(2*Math.abs(a));return[mk(re,im),mk(re,-im)]}
function rootsTex(c){/* c: hệ số bậc cao→thấp. Trả về {roots:[{tex,re,im,mult,dbl}]}; nghiệm bội chỉ ghi một lần */
 while(c.length>1&&Math.abs(c[0])<1e-14)c=c.slice(1);const n=c.length-1;
 if(n==0)return{none:Math.abs(c[0])<1e-14?'all':'none',roots:[]};
 if(n==1){const v=-c[1]/c[0];return{roots:[{tex:fmt(v),re:v,im:0}]}}
 if(n==2){const q=quadExact(c[0],c[1],c[2]);if(q)return{roots:q.map(r=>r.dbl?Object.assign(r,{mult:2}):r)}}
 const RR=ratRoots(c);let out;
 if(RR){out=RR.roots.map(r=>{const P=Number(r.p),Q=Number(r.q),v=P/Q;return{tex:CFG.out=='math'&&!CFG.eng?fracT(P,Q):decT(v),re:v,im:0,dbl:r.mult>1,mult:r.mult}});
  out=out.concat(restRootsTex(RR.rest))}
 else out=n==2?quadNum(c[0],c[1],c[2]):numRootsTex(c,false);
 out.sort((p,q)=>(Math.abs(p.im)>1e-9)-(Math.abs(q.im)>1e-9)||q.re-p.re||q.im-p.im);
 return{roots:out}}
function solveLin(M){/* M: n×(n+1) */const n=M.length,A=M.map(r=>r.slice());
 for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(A[r][c])>Math.abs(A[p][c]))p=r;
  if(Math.abs(A[p][c])<1e-12){/* suy biến */const rk=(B)=>{const X=B.map(r=>r.slice());let rank=0;const cols=B[0].length;for(let cc=0;cc<cols&&rank<n;cc++){let pp=rank;for(let r=rank;r<n;r++)if(Math.abs(X[r][cc])>Math.abs(X[pp][cc]))pp=r;if(Math.abs(X[pp][cc])<1e-10)continue;[X[rank],X[pp]]=[X[pp],X[rank]];for(let r=0;r<n;r++)if(r!=rank){const f=X[r][cc]/X[rank][cc];for(let k=cc;k<cols;k++)X[r][k]-=f*X[rank][k]}rank++}return rank};
   const r1=rk(M.map(r=>r.slice(0,n))),r2=rk(M);return{sing:r1<r2?'none':'inf'}}
  [A[c],A[p]]=[A[p],A[c]];for(let r=0;r<n;r++)if(r!=c){const f=A[r][c]/A[c][c];for(let k=c;k<=n;k++)A[r][k]-=f*A[c][k]}}
 return{x:A.map((r,i)=>r[n]/r[i])}}
function numRoots(f,lo,hi,N){lo=lo==null?-100:lo;hi=hi==null?100:hi;N=N||4000;const R=[],safe=x=>{try{const v=f(x);return isFinite(v)?v:NaN}catch(e){return NaN}};
 let px=lo,pv=safe(lo);for(let k=1;k<=N;k++){const x=lo+(hi-lo)*k/N,v=safe(x);
  if(!isNaN(pv)&&!isNaN(v)){if(pv===0)R.push(px);else if(pv*v<0){let a=px,b=x,fa=pv;for(let it=0;it<100;it++){const m=(a+b)/2,fm=safe(m);if(isNaN(fm))break;if(fa*fm<=0)b=m;else{a=m;fa=fm}}const r=(a+b)/2,fr=safe(r);if(Math.abs(fr)<1e-6*(1+Math.abs(pv)+Math.abs(v)))R.push(r)}}
  px=x;pv=v}
 if(!isNaN(pv)&&pv===0)R.push(hi);
 const out=[];R.sort((a,b)=>a-b).forEach(r=>{if(!out.length||Math.abs(out[out.length-1]-r)>1e-7*(1+Math.abs(r)))out.push(r)});return out}
function snapR(f,r){const fa=x=>{try{return Math.abs(f(x))}catch(e){return Infinity}};let best=+r.toPrecision(14),bv=fa(best);for(const d of[10,8,6]){const c=+r.toPrecision(d),v=fa(c);if(v<=bv*1.0001+1e-13){best=c;bv=v}}const q=frac(r,999);if(q){const c=q[0]/q[1];if(Math.abs(c-r)<1e-5*(1+Math.abs(r))&&fa(c)<=bv+1e-12){best=c}}return best}
function newton(f,x0){let x=x0;for(let i=0;i<200;i++){let v;try{v=f(x)}catch(e){return null}if(Math.abs(v)<1e-14)return x;const h=1e-7*(1+Math.abs(x));let d;try{d=(f(x+h)-f(x-h))/(2*h)}catch(e){return null}if(!d||!isFinite(d))return null;let nx=x-v/d;if(!isFinite(nx))return null;if(Math.abs(nx-x)<1e-15*(1+Math.abs(x)))return nx;x=nx}
 try{return Math.abs(f(x))<1e-8?x:null}catch(e){return null}}
function polyFrom(f,maxDeg){/* lấy hệ số đa thức (bậc ≤ maxDeg) của f bằng nội suy; null nếu không phải đa thức */
 const xs=[];for(let k=0;k<=maxDeg;k++)xs.push(k-Math.floor(maxDeg/2));let ys;try{ys=xs.map(f)}catch(e){return null}
 const n=xs.length,M=xs.map((x,i)=>{const r=[];for(let p=n-1;p>=0;p--)r.push(Math.pow(x,p));r.push(ys[i]);return r});const s=solveLin(M);if(!s.x)return null;
 let c=s.x.map(v=>{const f2=frac(v,99999);return f2&&Math.abs(v-f2[0]/f2[1])<1e-9*(1+Math.abs(v))?f2[0]/f2[1]:Math.abs(v)<1e-11?0:v});
 const P=x=>c.reduce((a,b)=>a*x+b,0);for(const x of[3.7,-2.9,0.61,7.3,-5.1]){let v;try{v=f(x)}catch(e){return null}if(Math.abs(v-P(x))>1e-7*(1+Math.abs(v)))return null}
 while(c.length>1&&c[0]===0)c=c.slice(1);return c}

function factT(n){if(n==1)return'1';const f=[];let m=n;for(let p=2;p*p<=m;p++){let e=0;while(m%p==0){m/=p;e++}if(e)f.push(e>1?p+'^{'+e+'}':String(p))}if(m>1)f.push(String(m));return f.join('\\times ')}
const SUPN=['','','^{2}','^{3}','^{4}'];
function polyHead(n,rel){const L='abcde';let s='';for(let p=n;p>=0;p--){s+=(p<n?'+':'')+L[n-p]+(p>0?'x'+SUPN[p]:'')}return s+(rel||'=')+'0'}
function ineqSolve(c,rel){while(c.length>1&&Math.abs(c[0])<1e-15)c=c.slice(1);const P=x=>c.reduce((a,b)=>a*x+b,0),ok=x=>{const v=P(x);return rel=='>'?v>1e-12:rel=='<'?v<-1e-12:rel=='≥'?v>-1e-12:v<1e-12};
 if(c.length==1)return[ok(0)?'\\text{Mọi số thực}':'\\text{Vô nghiệm}'];
 const R=rootsTex(c).roots.filter(r=>r.im===0).sort((a,b)=>a.re-b.re);const rs=[];
 R.forEach(r=>{const k=r.mult||1;if(!rs.length||Math.abs(rs[rs.length-1].re-r.re)>1e-9)rs.push(Object.assign({},r,{mult:k}));else rs[rs.length-1].mult+=k});
 if(!rs.length)return[ok(0)?'\\text{Mọi số thực}':'\\text{Vô nghiệm}'];
 const incl=rel=='≥'||rel=='≤';
 // xét dấu (lỗi S2-1): khoảng ngoài cùng bên phải cùng dấu hệ số cao nhất; qua nghiệm bội lẻ đổi dấu, bội chẵn giữ dấu
 const sg=new Array(rs.length+1);sg[rs.length]=Math.sign(c[0]);for(let i=rs.length-1;i>=0;i--)sg[i]=rs[i].mult%2?-sg[i+1]:sg[i+1];
 const want=rel=='>'||rel=='≥'?1:-1,iv=sg.map(s=>s===want);
 // ghép khoảng
 const seg=[];let st=null;for(let i=0;i<iv.length;i++){const rootL=i>0?i-1:null;
  if(iv[i]){if(!st)st={a:i==0?null:rs[i-1],ai:incl};st.b=i==iv.length-1?null:rs[i];st.bi=incl}
  else if(st){seg.push(st);st=null}
  if(i<rs.length&&incl&&!iv[i]&&!iv[i+1])seg.push({a:rs[i],b:rs[i],pt:true});
  if(st&&i<rs.length&&!incl&&iv[i]&&iv[i+1]){seg.push(st);st={a:rs[i],ai:false}}}
 if(st)seg.push(st);
 if(!seg.length)return['\\text{Vô nghiệm}'];
 const lt=(i)=>i?'\\le ':'<';
 if(seg.length==1&&!seg[0].a&&!seg[0].b)return['\\text{Mọi số thực}'];
 if(seg.length==2&&!seg[0].a&&!seg[1].b&&seg[0].b&&seg[1].a&&seg[0].b.re==seg[1].a.re&&!incl)return['x\\ne '+seg[0].b.tex];
 return seg.map(s=>s.pt?'x='+s.a.tex:!s.a?'x'+lt(s.bi)+s.b.tex:!s.b?(s.a.tex+lt(s.ai)+'x'):(s.a.tex+lt(s.ai)+'x'+lt(s.bi)+s.b.tex))}
function fLR(top){const sp=splitTop(top,['=','<','>','≤','≥']);const L=parseList(sp.parts[0]),R=sp.parts[1]&&sp.parts[1].length?parseList(sp.parts[1]):{n:'num',v:0};return{f:x=>ev(L,{X:x})-ev(R,{X:x}),L,R,op:sp.ops[0]}}
function fnX(T){const top=tree(T),sp=splitTop(top,['=']);const L=parseList(sp.parts[0]),R=sp.parts.length>1?parseList(sp.parts[1]):{n:'num',v:0};return x=>ev(L,{X:x})-ev(R,{X:x})}
/* ================= CHUYỂN ĐỀ BÀI → MÁY TÍNH ================= */
function readGrp(s,i){/* s[i]=='{' → [nội dung, vị trí sau '}'] */let d=0;for(let j=i;j<s.length;j++){if(s[j]=='{')d++;else if(s[j]=='}'){d--;if(d==0)return[s.slice(i+1,j),j+1]}}return[s.slice(i+1),s.length]}
function latexPlain(t){t=t.replace(/\\(left|right|displaystyle|textstyle|limits|bigl?|bigr?|Big)\b\.?/g,'').replace(/\\[,;:! ]|\\quad|\\qquad|~/g,' ').replace(/\\text\{[^}]*\}|\\mbox\{[^}]*\}/g,' ').replace(/\\mathrm\{([^}]*)\}/g,'$1')
  .replace(/\\begin\{(cases|array|aligned|align\*?)\}(\{[^}]*\})?/g,'\n').replace(/\\end\{(cases|array|aligned|align\*?)\}/g,'\n').replace(/\\\\/g,'\n').replace(/&/g,'');
 for(let guard=0;guard<200;guard++){const m=/\\[dt]?frac\s*\{|\\sqrt\s*(\[[^\]]*\])?\s*\{|\^\{|\\log_\{?/.exec(t);if(!m)break;const i=m.index;
  if(/frac/.test(m[0])){const[a,j]=readGrp(t,i+m[0].length-1);let k=j;while(t[k]==' ')k++;let b,j2;if(t[k]=='{')[b,j2]=readGrp(t,k);else{b=t[k]||'';j2=k+1}t=t.slice(0,i)+'frac('+a+','+b+')'+t.slice(j2);continue}
  if(/sqrt/.test(m[0])){const[a,j]=readGrp(t,i+m[0].length-1);const n=m[1]?m[1].slice(1,-1).trim():'';t=t.slice(0,i)+(n?(n=='3'?'cbrt(':'root('+n+','):'sqrt(')+a+')'+t.slice(j);continue}
  if(m[0]=='^{'){const[a,j]=readGrp(t,i+1);t=t.slice(0,i)+'^('+a+')'+t.slice(j);continue}
  if(/log_/.test(m[0])){let b,j;if(m[0].endsWith('{'))[b,j]=readGrp(t,i+m[0].length-1);else{b=t[i+5];j=i+6}let k=j;while(t[k]==' ')k++;let x,j2;if(t[k]=='{')[x,j2]=readGrp(t,k);else if(t[k]=='('){let d=0,e=k;for(;e<t.length;e++){if(t[e]=='(')d++;else if(t[e]==')'){d--;if(!d)break}}x=t.slice(k+1,e);j2=e+1}else{const mm=/^[\w.]+/.exec(t.slice(k));x=mm?mm[0]:'';j2=k+x.length}t=t.slice(0,i)+'logb('+b+','+x+')'+t.slice(j2);continue}}
 return t.replace(/\\(cdot|times|ast)/g,'*').replace(/\\div/g,'/').replace(/\\pi/g,'π').replace(/\\(leqslant|leq|le)\b/g,'≤').replace(/\\(geqslant|geq|ge)\b/g,'≥').replace(/\\(neq|ne)\b/g,'≠')
  .replace(/\\circ/g,'°').replace(/\\%/g,'%').replace(/\\(arcsin|arccos|arctan|sin|cos|tan|cot|ln|log)\b/g,'$1').replace(/\\[a-zA-Z]+/g,' ').replace(/\{/g,'(').replace(/\}/g,')')}
const WL=new Set(['sin','cos','tan','cot','asin','acos','atan','arcsin','arccos','arctan','sinh','cosh','tanh','log','ln','sqrt','cbrt','root','frac','logb','abs','gcd','lcm','int','pol','rec','ranint','ans','pi']);
function cleanText(raw){let t=String(raw||'');
 t=t.replace(/\{,\}/g,'.').replace(/Ư?ƯCLN|UCLN/gi,'GCD').replace(/BCNN/gi,'LCM');
 if(!/GCD|LCM|Pol|Rec|RanInt|frac|root|logb/i.test(t))t=t.replace(/(\d),(\d)/g,'$1.$2');
 if(/\\[a-zA-Z]|[_^]\{/.test(t))t=latexPlain(t);
 t=t.replace(/[×·∙⋅]/g,'*').replace(/[−–—]/g,'-').replace(/<=|=</g,'≤').replace(/>=|=>/g,'≥').replace(/[\u00a0\u2009]/g,' ').replace(/\*\*/g,'^');
 t=t.replace(/√\s*\(/g,'sqrt(').replace(/∛\s*\(/g,'cbrt(').replace(/√\s*([\d.]+|[a-zA-Zπ])/g,'sqrt($1)').replace(/∛\s*([\d.]+|[a-zA-Zπ])/g,'cbrt($1)');
 return t}
function splitStmts(t){let P=t.split(/\n|;|\s+và\s+/);if(P.length==1&&(t.match(/[=<>≤≥]/g)||[]).length>1)P=t.split(/,\s+/);
 // Lỗi S2-2: số thứ tự đầu dòng "1." chỉ bỏ khi theo sau là chữ ("1. Tính…"); "2 . 3", "12 . 5" là phép nhân kiểu SGK.
 return P.map(s=>{s=s.replace(/^\s*(câu|bài|ví dụ)\s*\d*\s*[.:)]?/i,'').replace(/^\s*[a-hA-H]\s*[).]\s+/,'').replace(/^\s*\d+\s*\)\s+/,'').replace(/^\s*\d+\.\s+(?=[A-Za-zÀ-ỹĐđ])/,'');
  s=s.replace(/[A-Za-zÀ-ỹĐđ]{2,}/g,w=>WL.has(w.toLowerCase())?w:' ');
  s=s.replace(/([\d)a-zA-Zπ])(\s*)\.(\s*)(?=[\d(a-zA-Zπ])/g,(m,a,s1,s2)=>s1||s2?a+'*':m);
  s=s.replace(/[?!]\s*$/,'').replace(/^[\s:,.]+/,'').replace(/[\s,.;]+$/,'');
  s=s.replace(/:/g,'÷');s=s.replace(/\b(sin|cos|tan|cot|ln|log|sqrt|cbrt)\s*(-?[\d.]+°?|[a-zπ])(?![\w(])/g,'$1($2)');
  if(/^\s*[A-Z]\s*=/.test(s)&&!/=.*=/.test(s)&&!/[xyz]/.test(s.replace(/^\s*[A-Z]\s*=/,'')))s=s.replace(/^\s*[A-Z]\s*=/,'');
  return s.trim()}).filter(s=>/[\d)xyzπ]/.test(s))}
function textToks(s,map){const out=[],st=[];let i=0;
 const valEnd=()=>{const p=out[out.length-1];return p!=null&&(/^[0-9.]$/.test(p)||p==')'||ATOMV.has(p)||POSTF.includes(p)||p=='°')};
 const FNRE=/^(arcsin|arccos|arctan|asin|acos|atan|sinh|cosh|tanh|sin|cos|tan|cot|logb|log|ln|sqrt|cbrt|root|frac|abs|gcd|lcm|int|pol|rec|ranint)(?![a-zA-Z])\s*\(/i;
 const NM={arcsin:'asin',arccos:'acos',arctan:'atan',gcd:'GCD',lcm:'LCM',int:'Int',pol:'Pol',rec:'Rec',ranint:'RanInt'};
 while(i<s.length){const c=s[i],rest=s.slice(i);
  if(/\s/.test(c)){i++;continue}
  const m=FNRE.exec(rest);if(m&&m[1].toLowerCase()=='cot'){out.push('frac(','1','|','tan(');st.push('cot');i+=m[0].length;continue}
  if(m){let n=m[1].toLowerCase();n=NM[n]||n;const tok=n+'(';out.push(tok);st.push(TEMPL[tok]?tok:'f');i+=m[0].length;continue}
  if(/^pi(?![a-z])/i.test(rest)){out.push('π');i+=2;continue}
  if(/[0-9.]/.test(c)){out.push(c);i++;continue}
  if(c=='('||c=='['){out.push('(');st.push('(');i++;continue}
  if(c==')'||c==']'){if(st.pop()=='cot')out.push(')',')');else out.push(')');i++;continue}
  if(c==','){const top=st[st.length-1];out.push(top&&TEMPL[top]&&TEMPL[top]>1?'|':',');i++;continue}
  if(c=='^'){i++;while(s[i]==' ')i++;if(s[i]=='('){out.push('^(');st.push('^(');i++;continue}
   const mm=/^(-?[\d.]+|[a-zA-Zπ])/.exec(s.slice(i));if(mm){const e=mm[1];if(e=='2')out.push('²');else if(e=='3')out.push('³');else if(e=='-1')out.push('⁻¹');else{out.push('^(');for(const ch of e)out.push(ch=='-'?'neg':/[a-z]/i.test(ch)?(map[ch]||ch):ch);out.push(')')}i+=e.length;continue}continue}
  if(c=='²'||c=='³'){out.push(c);i++;continue}
  if(c=='π'){out.push('π');i++;continue}
  if(c=='-'){out.push(valEnd()?'-':'neg');i++;continue}
  if('+*/!%°÷'.includes(c)){out.push(c);i++;continue}
  if('=<>≤≥'.includes(c)){out.push(c);i++;continue}
  if(/[a-zA-Z]/.test(c)){out.push(map[c]||(/[A-FM]/.test(c)?c:c=='e'?'e':'X'));i++;continue}
  i++}
 // a/b với a, b là số nguyên → phân số
 for(let k=1;k<out.length-1;k++){if(out[k]!='/')continue;let a=k-1;while(a>=0&&/^[0-9]$/.test(out[a]))a--;let b=k+1;while(b<out.length&&/^[0-9]$/.test(out[b]))b++;
  if(a<k-1&&b>k+1&&!(a>=0&&(out[a]=='.'||out[a]=='/'||out[a]=='^('))&&out[b]!='.'&&out[b]!='^('&&out[b]!='²'&&out[b]!='³'){const L=out.slice(a+1,k),R=out.slice(k+1,b);out.splice(a+1,b-a-1,'frac(',...L,'|',...R,')');k=a+1+L.length+R.length+3}}
 return out.map(t=>t=='÷'?'/':t)}
function varMap(stmts){const m={x:'X',y:'Y',z:'Z',X:'X',Y:'Y',Z:'Z'};const all=stmts.join(' ').replace(/\b(sin|cos|tan|cot|asin|acos|atan|sinh|cosh|tanh|logb|log|ln|sqrt|cbrt|root|frac|abs|GCD|LCM|Int|Pol|Rec|RanInt|pi)\b/gi,' ');
 if(!/[xyz]/.test(all)){const L=[...new Set((all.match(/[a-df-wA-DF-W]/g)||[]).filter(ch=>!/[A-FM]/.test(ch)))];if(L[0])m[L[0]]='X';if(L[1])m[L[1]]='Y';if(L[2])m[L[2]]='Z'}
 return m}
function analyze(raw){const stmts=splitStmts(cleanText(raw));if(!stmts.length)return{err:'Không tìm thấy biểu thức hay phương trình trong nội dung đã chọn.'};
 const map=varMap(stmts),T=stmts.map(s=>textToks(s,map)),rels=t=>t.filter(x=>['=','<','>','≤','≥'].includes(x)),vs=t=>[...new Set(t.filter(x=>x=='X'||x=='Y'||x=='Z'))];
 const evF=(t,vars)=>{const top=tree(t),sp=splitTop(top,['=','<','>','≤','≥']);const L=parseList(sp.parts[0]),R=sp.parts[1]&&sp.parts[1].length?parseList(sp.parts[1]):{n:'num',v:0};return env=>ev(L,env)-ev(R,env)};
 const eqs=T.filter(t=>rels(t).length);
 if(eqs.length>=2){const allV=[...new Set(eqs.flatMap(vs))].sort();const n=eqs.length;
  if((n==2||n==3)&&allV.length==n&&eqs.every(t=>rels(t).length==1&&rels(t)[0]=='=')){
   const names=n==2?['X','Y']:['X','Y','Z'];const M=[];
   try{for(const t of eqs){const f=evF(t),z={X:0,Y:0,Z:0},c0=f(z),row=names.map(v=>f(Object.assign({},z,{[v]:1}))-c0);
     const tp={X:1.7,Y:-2.3,Z:.9},lin=c0+names.reduce((a,v,i)=>a+row[i]*tp[v],0);if(Math.abs(f(tp)-lin)>1e-7*(1+Math.abs(lin)))return{err:'Hệ phương trình không phải bậc nhất – máy tính chỉ giải hệ bậc nhất 2 hoặc 3 ẩn.'};M.push(row.concat([-c0]))}}
   catch(e){return{err:'Không đọc được hệ phương trình.'}}
   return{k:'sys',n,M,stmts}}
  return{err:'Nội dung có '+n+' phương trình với '+allV.length+' ẩn – chưa giải được dạng này.'}}
 const t=T[0],R=rels(t),Vs=vs(t);
 if(!R.length){if(!Vs.length)return{k:'expr',toks:t,stmts};if(Vs.length==1&&Vs[0]=='X')return{k:'calcx',toks:t,stmts};return{err:'Biểu thức có nhiều biến – hãy nhập giá trị bằng CALC.'}}
 if(R.length==1){const sp=splitTop(t,['=','<','>','≤','≥']);
  if(R[0]=='='&&Vs.includes('Y')&&sp.parts[0].length==1&&sp.parts[0][0]=='Y'&&!sp.parts[1].includes('Y'))return{k:'table',toks:sp.parts[1],stmts};
  if(!Vs.length&&R[0]=='=')return{k:'expr',toks:sp.parts[0],stmts,check:sp.parts[1]};
  if(Vs.length==1&&Vs[0]=='X'){let f;try{f=evF(t)}catch(e){return{err:'Không đọc được phương trình: '+stmts[0]}}
   const c=polyFrom(x=>f({X:x}),6);if(R[0]=='='){if(c&&c.length>=3&&c.length<=5)return{k:'poly',n:c.length-1,c,stmts,toks:t};return{k:'solve',toks:t,stmts}}
   if(c&&c.length>=3&&c.length<=5){let rel=R[0];return{k:'ineq',n:c.length-1,c,rel,stmts}}if(c&&c.length==2)return{k:'ineq1',c,rel:R[0],stmts,toks:t};
   return{err:'Bất phương trình không phải đa thức bậc 1–4.'}}}
 return{err:'Chưa nhận ra dạng bài: '+stmts[0]}}
/* ---------- dãy phím tương ứng ---------- */
const TK={'.':'DOT','ᴇ':'EXP','+':'ADD','-':'SUB','*':'MUL','/':'DIV','neg':'NEG','(':'LP','X':'X','²':'SQ','⁻¹':'INV','°':'DMS','Ans':'ANS','sin(':'SIN','cos(':'COS','tan(':'TAN','ln(':'LN','frac(':'FRAC','sqrt(':'SQRT','^(':'POW','logb(':'LOGB','int(':'INT'};
const TKS={'cbrt(':'SQRT','³':'SQ','root(':'POW','log(':'NEG','e^(':'LN','abs(':'LP','mixed(':'FRAC','Rnd(':'K0','!':'INV','asin(':'SIN','acos(':'COS','atan(':'TAN','%':'ANS',',':'RP','π':'EXP','10^(':'LOGB','der(':'INT','sum(':'X','nPr':'MUL','nCr':'DIV','Pol(':'ADD','Rec(':'SUB','Ran#':'DOT'};
const TKA={A:'NEG',B:'DMS',C:'INV',D:'SIN',E:'COS',F:'TAN',Y:'RP',Z:'SD',M:'MP','=':'CALC',e:'EXP','GCD(':'MUL','LCM(':'DIV','Int(':'ADD','Intg(':'SUB','RanInt(':'DOT','PreAns':'ANS','prod(':'X','÷R':'FRAC'};
const OPT={'sinh(':[1,1],'cosh(':[1,2],'tanh(':[1,3],'asinh(':[1,4],'acosh(':[1,5],'atanh(':[1,6]};
function keysOf(toks){const K2=[],st=[];
 for(const t of toks){if(/^[0-9]$/.test(t)){K2.push(['K'+t]);continue}
  if(isOpen(t)||t=='(')st.push(t);
  if(t=='|'){K2.push(['RIGHT']);continue}
  if(t==')'){const o=st.pop();K2.push(o&&TEMPL[o]?['RIGHT']:['RP']);continue}
  if(OPT[t]){K2.push(['OPTN'],['K'+OPT[t][0]],['K'+OPT[t][1]]);continue}
  if(TK[t])K2.push([TK[t]]);else if(TKS[t])K2.push(['SHIFT'],[TKS[t]]);else if(TKA[t])K2.push(['ALPHA'],[TKA[t]]);else if(t=='Z'){}}
 return K2.map(x=>x[0])}
function numToks(v){const f=frac(v,9999);let s;const neg=v<0;if(f){const p=Math.abs(f[0]),q=f[1];const T=q==1?[...String(p)]:['frac(',...String(p),'|',...String(q),')'];return neg?['neg',...T]:T}
 s=String(+Math.abs(v).toPrecision(12));if(/e/.test(s))s=Math.abs(v).toFixed(10).replace(/0+$/,'');return(neg?['neg']:[]).concat([...s])}
function planKeys(A,needMenu=true){const K2=[];const menu=(...d)=>{K2.push('MENU');d.forEach(x=>K2.push('K'+x))};
 if(A.k=='expr'||A.k=='calcx'||A.k=='solve'){if(needMenu)menu(1);K2.push('AC',...keysOf(A.toks));if(A.k=='expr')K2.push('EQ');else if(A.k=='calcx')K2.push('CALC');else K2.push('SHIFT','CALC','EQ');return K2}
 if(A.k=='poly'){menu(9,2,A.n);A.c.forEach(v=>{K2.push(...keysOf(numToks(v)),'EQ')});K2.push('EQ');return K2}
 if(A.k=='ineq'){K2.push('MENU','NEG','K'+A.n,'K'+{'>':1,'<':2,'≥':3,'≤':4}[A.rel]);A.c.forEach(v=>{K2.push(...keysOf(numToks(v)),'EQ')});K2.push('EQ');return K2}
 if(A.k=='sys'){menu(9,1,A.n);A.M.forEach(r=>r.forEach(v=>{K2.push(...keysOf(numToks(v)),'EQ')}));K2.push('EQ');return K2}
 if(A.k=='table'){menu(8);K2.push('AC',...keysOf(A.toks),'EQ');const xs=[-3,3,1];xs.forEach(v=>{K2.push(...keysOf(numToks(v)),'EQ')});return K2}
 return K2}
const CAPT={expr:'Tính giá trị biểu thức',calcx:'Biểu thức chứa x: nhập giá trị x rồi bấm =',solve:'Giải phương trình bằng SOLVE (dò nghiệm)',poly:'Giải phương trình bậc ',ineq:'Giải bất phương trình bậc ',sys:'Giải hệ phương trình bậc nhất ',table:'Lập bảng giá trị (x từ −3 đến 3)'};

/* ================= THỐNG KÊ MỘT BIẾN (thêm cho smart-board) ================= */
/** Các số đặc trưng của mẫu số liệu (x, tần số). Tứ phân vị theo SGK: Q1, Q3 là trung vị nửa dưới / nửa trên
 *  (n lẻ thì không kể trung vị). Trả null nếu không có dữ liệu. */
function stat1(xs,fs){const D=[];(xs||[]).forEach((x,i)=>{const f=fs&&fs[i]!=null?fs[i]:1;if(Number.isFinite(x)&&Number.isFinite(f)&&f>0)D.push([x,f])});
 const n=D.reduce((t,d)=>t+d[1],0);if(!D.length||!(n>0))return null;
 const sum=D.reduce((t,[x,f])=>t+f*x,0),sum2=D.reduce((t,[x,f])=>t+f*x*x,0),mean=sum/n,ss=D.reduce((t,[x,f])=>t+f*(x-mean)*(x-mean),0);
 const xsS=D.map(d=>d[0]),r={n,sum,sum2,mean,sigma:Math.sqrt(ss/n),s:n>1?Math.sqrt(ss/(n-1)):null,min:Math.min(...xsS),max:Math.max(...xsS),q1:null,med:null,q3:null,modes:[]};
 const med=a=>{const m=a.length;if(!m)return null;return m%2?a[(m-1)/2]:(a[m/2-1]+a[m/2])/2};
 if(D.every(d=>isInt(d[1]))&&n<=100000){const all=[];D.forEach(([x,f])=>{for(let k=0;k<Math.round(f);k++)all.push(x)});all.sort((a,b)=>a-b);const m=all.length;
  r.med=med(all);if(m>=2){r.q1=med(all.slice(0,Math.floor(m/2)));r.q3=med(all.slice(Math.ceil(m/2)))}}
 const agg=new Map();D.forEach(([x,f])=>agg.set(x,(agg.get(x)||0)+f));const top=Math.max(...agg.values());
 const best=[...agg].filter(([,f])=>Math.abs(f-top)<1e-12).map(([x])=>x).sort((a,b)=>a-b);if(best.length<agg.size)r.modes=best;
 return r}
/** Đề chỉ là một dãy số (≥ 3 số) → dữ liệu thống kê; dấu ";" hoặc xuống dòng ngăn cách thì dấu phẩy là phần thập phân. */
function statNumbers(raw){const tryOne=t=>{t=String(t||'').replace(/[−–]/g,'-').trim();if(!t||/[=<>≤≥a-zA-Zπ√()^*\/+]/.test(t.replace(/\b-/g,'')))return null;
  let P;if(/[;\n]/.test(t))P=t.split(/[;\n]+/).map(s=>s.trim().replace(',','.'));else if(/,\S/.test(t)&&/\s/.test(t))P=t.split(/\s+/).map(s=>s.replace(/,$/,'').replace(',','.'));/* K-34: "1,5, 2,5, 3" */else P=t.split(/[,\s]+/);
  P=P.map(s=>s.trim()).filter(Boolean);if(P.length<3||!P.every(s=>/^-?\d+(\.\d+)?$/.test(s)))return null;return P.map(Number)};
 const s=String(raw||'');return tryOne(s)||(s.includes(':')?tryOne(s.slice(s.indexOf(':')+1)):null)}
/** Như analyze() nhưng nhận thêm dãy số liệu thống kê. */
function analyzeAll(raw){const xs=statNumbers(raw);if(xs)return{k:'stat',xs,stmts:[xs.map(v=>String(v).replace('.',',')).join('; ')]};return analyze(raw)}
CAPT.stat='Thống kê một biến';
/** Dãy phím (cả chế độ Thống kê): MENU 6 1, nhập từng số rồi =, = trên dòng trống để tính. */
function planKeysAll(A,needMenu=true){if(A.k=='stat'){const K2=['MENU','K6','K1'];A.xs.forEach(v=>K2.push(...keysOf(numToks(v)),'EQ'));K2.push('EQ');return K2}return planKeys(A,needMenu)}

export {ANGU, ATOMV, CAPT, CONSTS, CONVS, CURS, ESC, FN, LT, MATH, OPT, POSTF, SUPN, SYN, TEMPL, TK, TKA, TKS, VARS, WL, analyze, analyzeAll, cleanText, cxT, decT, dmsPass, dmsT, ev, evalToks, exactT, fLR, fact, factT, fmt, fnX, frac, fracT, fromR, full, gcd, gtx, ineqSolve, isInt, isOpen, keysOf, latexPlain, lcm, match, newton, numRoots, numToks, owner, parseList, plainTex, planKeys, planKeysAll, polyFrom, polyHead, polyRoots, powR, quadExact, readGrp, rndDisp, rootsTex, simpson, slot, slotP, snapR, solveLin, splitStmts, splitTop, sqf, stat1, statNumbers, surdT, textToks, toR, toksTex, tree, trig, trimN, tx, varMap};
