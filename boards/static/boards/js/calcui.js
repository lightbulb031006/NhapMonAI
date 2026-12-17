// Máy tính cầm tay — giao diện: bảng nổi kéo được, bàn phím kiểu máy tính học sinh, màn hình hiển thị tự nhiên (KaTeX),
// MENU các chế độ (Tính toán, Bảng giá trị, Phương trình bậc 2–4, Hệ phương trình bậc nhất 2–4 ẩn, Bất phương trình,
// Thống kê), SETUP, "⇦ Lấy đề" (chữ đang chọn trên bảng / bôi đen), "⤓" chèn phép tính + kết quả vào bảng,
// "▶" xem lại cách bấm phím (diễn lần lượt từng phím), "🔍" phóng to dãy phím cho màn lớn, −/+ đổi cỡ máy.
// Chuyển từ HinhHocTHCS (tác giả cho phép): phần giao diện của khối "calcjs". Giữ logic của họ; đổi phần đọc/ghi bảng
// sang smart-board (main.js truyền vào `boardText()` và `insert(tex)` — chèn đi qua mutate nên Hoàn tác được),
// khóa localStorage đổi sang `bangve.calc*`, bật/tắt diễn hoạt chuyển vào SETUP (không dùng chuột phải).
// Phần tính toán thuần ở calc.js.
/* eslint-disable */
import { V, CFG, setBlink, stat1, analyzeAll, planKeysAll, ANGU, ATOMV, CAPT, CONSTS, CONVS, CURS, ESC, FN, LT, MATH, OPT, POSTF, SUPN, SYN, TEMPL, TK, TKA, TKS, VARS, WL, analyze, cleanText, cxT, decT, dmsPass, dmsT, ev, evalToks, exactT, fLR, fact, factT, fmt, fnX, frac, fracT, fromR, full, gcd, gtx, ineqSolve, isInt, isOpen, keysOf, latexPlain, lcm, match, newton, numRoots, numToks, owner, parseList, plainTex, planKeys, polyFrom, polyHead, polyRoots, powR, quadExact, readGrp, rndDisp, rootsTex, simpson, slot, slotP, snapR, solveLin, splitStmts, splitTop, sqf, surdT, textToks, toR, toksTex, tree, trig, trimN, tx, varMap } from './calc.js';

const API = {};
let DEPS = {};
let built = false;
let BLINK_ = true;
/** Mở máy tính (tạo giao diện ở lần đầu). deps: { boardText(): string, insert(tex) }. */
export function openCalculator(deps) { if (deps) DEPS = deps; if (!built) { built = true; build(); } API.open(); }
export function toggleCalculator(deps) { if (deps) DEPS = deps; if (!built) { built = true; build(); API.open(); return; } API.toggle(); }
/** Đưa một đề bài (chữ / LaTeX) vào máy tính để giải — dùng cho "Lấy đề". */
export function calcSolveText(text, deps) { openCalculator(deps); return API.solve(text); }

function build() {
const $$=id=>document.getElementById(id);
const KT=t=>{try{return window.katex?window.katex.renderToString(t,{throwOnError:false}):plainTex(t)}catch(e){return plainTex(t)}};
const ST={mode:'calc',scr:'edit',toks:[],cur:0,res:null,sd:false,dms:false,shift:false,alpha:false,sto:false,rcl:false,hist:[],hi:-1,cf:null,lines:null,oi:0,list:null,back:null,tb:null,ask:null,err:null,fresh:true,caption:''};
try{Object.assign(V,JSON.parse(localStorage.getItem('bangve.calcv')||'{}'))}catch(e){}
const saveV=()=>{try{localStorage.setItem('bangve.calcv',JSON.stringify(V))}catch(e){}};
try{const o=JSON.parse(localStorage.getItem('bangve.calcset')||'{}');if(o.ang)CFG.ang=o.ang;if(o.out)CFG.out=o.out;if(o.fix!=null)CFG.fix=o.fix;if(o.sci)CFG.sci=o.sci;CFG.mixed=!!o.mixed}catch(e){}
const saveSet=()=>{try{localStorage.setItem('bangve.calcset',JSON.stringify({ang:CFG.ang,out:CFG.out,fix:CFG.fix,sci:CFG.sci,mixed:CFG.mixed}))}catch(e){}};
/* ================= BÀN PHÍM ================= */
/* [id, nhãn, tác vụ, nhãn SHIFT, tác vụ SHIFT, nhãn ALPHA, tác vụ ALPHA, lớp] */
const FR='<svg viewBox="0 0 14 16" width="12" height="14"><rect x="3" y="1" width="8" height="5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M1 8h12" stroke="currentColor" stroke-width="1.4"/><rect x="3" y="10" width="8" height="5" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>';
const KD=[
 ['SHIFT','SHIFT','SHIFT',0,0,0,0,'S'],['ALPHA','ALPHA','ALPHA',0,0,0,0,'A'],['MENU','MENU','MENU','SETUP','SETUP'],['ON','ON','ON'],
 ['OPTN','OPTN','OPTN'],['CALC','CALC','CALC','SOLVE','SOLVE','=','i:='],['INT','∫<sub>▭</sub><sup>▭</sup>▭','t:int(','d/dx','t:der(',':','NOP'],['X','<i>x</i>','i:X','Σ','t:sum(','Π','t:prod('],
 ['FRAC',FR,'t:frac(','▭<sup>▭</sup>⁄<sub>▭</sub>','t:mixed(','÷R','i:÷R'],['SQRT','√▭','t:sqrt(','∛▭','t:cbrt('],['SQ','<i>x</i>²','i:²','<i>x</i>³','i:³'],['POW','<i>x</i><sup>▭</sup>','t:^(','<sup>▭</sup>√▭','t:root('],['LOGB','log<sub>▭</sub>▭','t:logb(','10<sup>▭</sup>','t:10^('],['LN','ln','i:ln(','e<sup>▭</sup>','t:e^('],
 ['NEG','(−)','i:neg','log','i:log(','A','i:A'],['DMS',"°'\"",'DMS','FACT','FACT','B','i:B'],['INV','<i>x</i>⁻¹','i:⁻¹','<i>x</i>!','i:!','C','i:C'],['SIN','sin','i:sin(','sin⁻¹','i:asin(','D','i:D'],['COS','cos','i:cos(','cos⁻¹','i:acos(','E','i:E'],['TAN','tan','i:tan(','tan⁻¹','i:atan(','F','i:F'],
 ['STO','STO','STO','RECALL','RECALL'],['ENG','ENG','ENG','←','ENGL'],['LP','(','i:(','Abs','t:abs(','<i>x</i>','i:X'],['RP',')','i:)',',','i:,','<i>y</i>','i:Y'],['SD','S⇔D','SD','a<sup>b</sup>⁄<sub>c</sub>⇔<sup>d</sup>⁄<sub>c</sub>','MIXT','<i>z</i>','i:Z'],['MP','M+','M+','M−','M-','M','i:M'],
 ['K7','7','i:7','CONST','CONST',0,0,'n'],['K8','8','i:8','CONV','CONV',0,0,'n'],['K9','9','i:9','RESET','RESET',0,0,'n'],['DEL','DEL','DEL','INS','INS','UNDO','UNDO','d'],['AC','AC','AC','OFF','OFF',0,0,'d'],
 ['K4','4','i:4',0,0,0,0,'n'],['K5','5','i:5',0,0,0,0,'n'],['K6','6','i:6',0,0,0,0,'n'],['MUL','×','i:*','nPr','i:nPr','GCD','i:GCD(','n'],['DIV','÷','i:/','nCr','i:nCr','LCM','i:LCM(','n'],
 ['K1','1','i:1',0,0,0,0,'n'],['K2','2','i:2',0,0,0,0,'n'],['K3','3','i:3',0,0,0,0,'n'],['ADD','+','i:+','Pol','i:Pol(','Int','i:Int(','n'],['SUB','−','i:-','Rec','i:Rec(','Intg','i:Intg(','n'],
 ['K0','0','i:0','Rnd','i:Rnd(',0,0,'n'],['DOT','•','i:.','Ran#','i:Ran#','RanInt','i:RanInt(','n'],['EXP','×10<sup><i>x</i></sup>','i:ᴇ','π','i:π','e','i:e','n'],['ANS','Ans','i:Ans','%','i:%','PreAns','i:PreAns','n'],['EQ','=','EQ','≈','APPROX',0,0,'n'],
 ['UP','▲','UP'],['DOWN','▼','DOWN'],['LEFT','◀','LEFT'],['RIGHT','▶','RIGHT']];
const ROUND=new Set(['SHIFT','ALPHA','MENU','ON']);
const K={};KD.forEach(d=>K[d[0]]={id:d[0],l:d[1],a:d[2],sl:d[3],sa:d[4],al:d[5],aa:d[6],c:d[7]||''});
const plain=h=>String(h).replace(/<sup>(.*?)<\/sup>/g,'^$1').replace(/<sub>(.*?)<\/sub>/g,'$1').replace(/<[^>]+>/g,'')||'▭/▭';

/* ================= GIAO DIỆN ================= */
const css=document.createElement('style');css.textContent=`
#calc{position:fixed;z-index:9000;right:22px;top:86px;width:318px;user-select:none;-webkit-user-select:none;font-family:system-ui,'Segoe UI',Arial,sans-serif;filter:drop-shadow(0 16px 26px #0007)}#calc.hide,#calcBig.hide,#calcPb.hide{display:none}
#calc .zcb{background:linear-gradient(165deg,#434b5e 0%,#2a303d 45%,#1d212b 100%);border-radius:24px 24px 34px 34px;padding:8px 13px 16px;border:1px solid #0e1118;box-shadow:inset 0 1px 0 #ffffff2a,inset 0 -3px 0 #0005}
#calc .zct{display:flex;align-items:center;gap:3px;height:34px;touch-action:none;cursor:move;color:#cfd6e6}#calc .zct b{font-size:11.5px;letter-spacing:.4px;color:#e9edf5;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#calc .zct button{border:0;background:#ffffff14;color:#e9edf5;border-radius:7px;height:30px;min-width:30px;padding:0 6px;font-size:13px;cursor:pointer}#calc .zct button:hover{background:#ffffff2e}#calc .zct button.zon{background:#e8b64c;color:#2a1d00}
#calc .zlw{background:#12151c;border-radius:11px;padding:7px;margin:5px 0 9px;box-shadow:inset 0 2px 7px #000c}
.zclcd{background:linear-gradient(180deg,#cfdac6,#b9c8ae);border-radius:4px;height:7.6em;color:#141d16;font-size:15px;position:relative;overflow:hidden;padding:.1em .45em;box-shadow:inset 0 1px 3px #0004;line-height:1.25}
.zclcd .zst{height:1em;font-size:.62em;display:flex;gap:.6em;font-weight:800;letter-spacing:.03em;opacity:.85;align-items:center}.zclcd .zst .zmd{margin-left:auto;font-weight:600}
.zclcd .zin{white-space:nowrap;overflow:hidden;min-height:2.3em;font-size:1.05em;padding-top:.15em}.zclcd .zrs{text-align:right;font-size:1.32em;white-space:nowrap;overflow:hidden;margin-top:.2em}
.zclcd .zmsg{font-size:.92em;line-height:1.5}.zclcd .zls{display:grid;grid-template-columns:1fr 1fr;gap:.05em .6em;font-size:.86em}.zclcd .zls.zone{grid-template-columns:1fr}.zclcd .zttl{font-size:.75em;font-weight:700;margin-bottom:.1em}
.zclcd .zln{white-space:nowrap;overflow:hidden;font-size:.98em;padding:.05em 0}.zclcd .zln.zsel{background:#141d1622}.zclcd .zsm{font-size:.72em;opacity:.8}
.zclcd table{border-collapse:collapse;font-size:.8em;width:100%}.zclcd td{border:1px solid #141d1655;padding:0 .3em;text-align:right;white-space:nowrap;height:1.35em}.zclcd td.zh{background:#141d161a;text-align:center;font-weight:700}.zclcd td.zon{background:#141d16;color:#cfdac6}.zclcd td.zed{outline:2px solid #141d16;outline-offset:-2px}
.zclcd .zsc{position:absolute;right:.3em;font-size:.6em}.zclcd .katex{font-size:1em}
#calc .zkf{display:grid;grid-template-columns:repeat(6,1fr);gap:4px 6px;margin-bottom:8px}#calc .zkn{display:grid;grid-template-columns:repeat(5,1fr);gap:6px 8px}
#calc .zkw{display:flex;flex-direction:column;align-items:stretch;min-width:0}#calc .zkw .zl{height:12px;font-size:8.6px;display:flex;gap:4px;justify-content:center;white-space:nowrap;line-height:12px}#calc .zl .zs{color:#f0c060}#calc .zl .za{color:#ff8080}
#calc .zk{height:23px;border-radius:7px;border:0;background:linear-gradient(#4f5669,#363c4b);color:#f2f4f8;font:600 11.5px system-ui,'Segoe UI',Arial,sans-serif;box-shadow:0 2px 0 #090b10,inset 0 1px 0 #ffffff2b;cursor:pointer;padding:0;display:flex;align-items:center;justify-content:center;white-space:nowrap}
#calc .zk sup{font-size:.7em;margin-top:-.6em}#calc .zk sub{font-size:.7em;margin-bottom:-.5em}
#calc .zkn .zk{height:31px;font-size:16px;background:linear-gradient(#f7f8fa,#d8dbe3);color:#1b1f29;border-radius:8px;box-shadow:0 2px 0 #7d828f,inset 0 1px 0 #fff}
#calc .zk.zd{background:linear-gradient(#f3ad55,#d9822b)!important;color:#fff!important;box-shadow:0 2px 0 #8a4f12!important}
#calc .zk.zS{background:linear-gradient(#f3c866,#d8a43c);color:#2a1d00}#calc .zk.zA{background:linear-gradient(#ff8080,#d94b4b);color:#fff}
#calc .zk:active,#calc .zk.zhit{transform:translateY(2px);box-shadow:0 0 0 #000,inset 0 1px 0 #ffffff26;filter:brightness(1.12)}#calc .zk.zhit{outline:3px solid #ffd43b;outline-offset:1px}
#calc .znav{grid-column:3/5;grid-row:1/3;position:relative;justify-self:center;align-self:center;width:96px;height:58px;border-radius:50%;background:radial-gradient(circle at 50% 40%,#5a6276,#2c313e);box-shadow:0 2px 0 #090b10,inset 0 1px 0 #ffffff30}
#calc .znav button{position:absolute;border:0;background:transparent;color:#e9edf5;font-size:10px;cursor:pointer;width:30px;height:20px;border-radius:8px;padding:0}#calc .znav button:hover,#calc .znav button.zhit{background:#ffffff26}
#calc .znav [data-k=UP]{left:33px;top:2px}#calc .znav [data-k=DOWN]{left:33px;bottom:2px}#calc .znav [data-k=LEFT]{left:3px;top:19px}#calc .znav [data-k=RIGHT]{right:3px;top:19px}
#calc .zbrand{display:flex;justify-content:space-between;color:#aeb6c8;font-size:9.5px;margin:-2px 2px 4px;letter-spacing:.3px}
#calcPb{margin-top:6px;background:#fff;border-radius:12px;padding:8px;box-shadow:0 6px 18px #0004;font-size:12.5px;color:#1f2a44}
#calcPb textarea{width:100%;box-sizing:border-box;height:58px;border:1px solid #c9d1e6;border-radius:7px;padding:5px 7px;font:inherit;resize:vertical}
#calcPb .zr{display:flex;gap:6px;margin-top:5px;align-items:center}#calcPb button{border:1px solid #c9d1e6;background:#fff;border-radius:7px;padding:4px 10px;font:inherit;cursor:pointer}#calcPb button.zp{background:#3d5afe;color:#fff;border-color:#3d5afe}
#calcPb .zm{flex:1;color:#5b6582;font-size:12px}#calcPb .zm.zbad{color:#c92a2a}
#calcBig{position:fixed;z-index:8990;left:50%;bottom:26px;transform:translateX(-50%);background:linear-gradient(160deg,#2c3242f5,#1b1f29f5);border-radius:18px;padding:12px 16px 14px;color:#fff;box-shadow:0 22px 50px #0008;width:min(760px,92vw);cursor:move;user-select:none}
#calcBig .zbh{display:flex;align-items:center;gap:8px;font-size:13px;color:#aeb6c8;margin-bottom:6px}#calcBig .zbh span{flex:1}#calcBig .zbh button{border:0;background:#ffffff1a;color:#fff;border-radius:7px;padding:3px 9px;cursor:pointer}
#calcBig .zcap{font-size:17px;color:#ffe08a;margin-bottom:8px;min-height:0}
#calcBig .zkeys{display:flex;flex-wrap:wrap;gap:8px 7px;align-items:flex-end;min-height:62px;padding:4px 0}
#calcBig .zchip{display:flex;flex-direction:column;align-items:center;gap:3px}#calcBig .zchip b{min-width:44px;padding:7px 11px;border-radius:10px;background:linear-gradient(#4f5669,#363c4b);font:700 21px system-ui,'Segoe UI',Arial,sans-serif;box-shadow:0 3px 0 #090b10,inset 0 1px 0 #ffffff30;text-align:center;white-space:nowrap}
#calcBig .zchip.zn b{background:linear-gradient(#f7f8fa,#d8dbe3);color:#1b1f29;box-shadow:0 3px 0 #7d828f}#calcBig .zchip.zS b{background:linear-gradient(#f3c866,#d8a43c);color:#2a1d00}#calcBig .zchip.zA b{background:linear-gradient(#ff8080,#d94b4b)}#calcBig .zchip.zd b{background:linear-gradient(#f3ad55,#d9822b)}
#calcBig .zchip i{font-style:normal;font-size:12.5px;color:#ffd38a;min-height:15px}#calcBig .zchip.znew b{animation:cpop .4s}@keyframes cpop{0%{transform:scale(1.35);filter:brightness(1.4)}100%{transform:none}}
#calcBig .zchip sup{font-size:.6em}#calcBig .zchip sub{font-size:.6em}#calcBig .zclcd{font-size:30px;height:7.6em;margin-top:8px}

#calc{width:330px}#calc .zcb{background:linear-gradient(180deg,#45484e,#34373c 40%,#2c2f33);border-radius:30px 30px 44px 44px;border:6px solid #e9eaec;box-shadow:0 0 0 1px #9c9fa5,inset 0 0 0 1px #00000060,inset 0 2px 8px #ffffff18;padding:10px 14px 20px}
#calc .zct b{color:#f1f2f4}#calc .zbrand{color:#c9ccd2;font-size:10px;margin:2px 4px 6px}#calc .zbrand span:first-child{font-weight:800;letter-spacing:1.5px;color:#fff;font-size:12px}#calc .zbrand span:last-child{color:#ff8a8a;letter-spacing:2px}
#calc .zlw{background:#17181b;border-radius:16px;padding:10px 11px;margin:4px 2px 12px;box-shadow:inset 0 2px 6px #000}
#calc .zclcd{background:#d6ded3;border-radius:6px;box-shadow:inset 0 1px 4px #0005}
#calc .zkf{gap:3px 8px;margin-bottom:10px}#calc .zkn{gap:7px 9px}
#calc .zkw .zl{font-size:9px;height:13px;line-height:13px;font-weight:600}#calc .zl .zs{color:#f4c54f}#calc .zl .za{color:#ff6f86}#calc .zl .zw{color:#f1f2f4}
#calc .zk{height:25px;border-radius:8px;background:linear-gradient(#2b2d31,#1b1c1f);color:#fff;font:600 12.5px 'Segoe UI',system-ui,Arial,sans-serif;box-shadow:0 2px 0 #0a0a0b,inset 0 1px 0 #ffffff1f}
#calc .zk i{font-family:'Times New Roman',serif;font-size:1.12em}
#calc .zk.zr{width:34px;height:34px;border-radius:50%;justify-self:center;align-self:center;margin:0 auto;background:radial-gradient(circle at 40% 35%,#a7aaaf,#7d8086);box-shadow:0 2px 0 #1b1c1f,inset 0 1px 0 #ffffff55}
#calc .zk.zr.zS,#calc .zk.zr.zA{background:radial-gradient(circle at 40% 35%,#a7aaaf,#7d8086);color:transparent}
#calc .zkn .zk{height:33px;font-size:19px;font-weight:500;background:linear-gradient(#fbfbfc,#e3e5e9);color:#202226;border-radius:9px;box-shadow:0 2px 0 #8d9097,inset 0 1px 0 #fff}
#calc .zkn .zk.zd{background:linear-gradient(#3f7cf0,#2559c7)!important;color:#fff!important;box-shadow:0 2px 0 #15357a!important;font-weight:700}
#calc .znav{width:104px;height:66px;border-radius:46%/50%;background:linear-gradient(#8e9197,#6f7278);box-shadow:0 2px 0 #1b1c1f,inset 0 1px 0 #ffffff50}
#calc .znav:after{content:'';position:absolute;left:39px;top:22px;width:26px;height:22px;border-radius:40%;background:#2a2c30}
#calc .znav button{color:#1d1f22;font-size:11px}#calc .znav [data-k=UP]{left:37px;top:1px}#calc .znav [data-k=DOWN]{left:37px;bottom:1px}#calc .znav [data-k=LEFT]{left:5px;top:23px}#calc .znav [data-k=RIGHT]{right:5px;top:23px}
#calc .zkw .zl span sup,#calc .zkw .zl span sub{font-size:.8em}
/* S4-7: mọi phím ≥ 40 px trên màn hình ở cỡ mặc định (zoom 1,15 → 35 px CSS ≈ 40 px; màn cảm ứng zoom 1,4) */
#calc .zct{height:40px}#calc .zct button{height:35px;min-width:35px}
#calc .zk{height:35px}#calc .zkn .zk{height:36px}#calc .zk.zr{width:35px;height:35px}
#calc .znav{width:122px;height:82px}#calc .znav:after{left:46px;top:29px}
#calc .znav button{width:35px;height:35px}#calc .znav [data-k=UP]{left:43px;top:1px}#calc .znav [data-k=DOWN]{left:43px;bottom:1px}#calc .znav [data-k=LEFT]{left:3px;top:23px}#calc .znav [data-k=RIGHT]{right:3px;top:23px}
#calcBig .zchip b i{font-family:'Times New Roman',serif}#calcBig .zchip.zd b{background:linear-gradient(#3f7cf0,#2559c7)}
`;document.head.appendChild(css);

const C=document.createElement('div');C.id='calc';C.className='hide';C.tabIndex=0;
const lab=(d,x)=>x?`<span class="${d}">${x}</span>`:'';
const kbtn=id=>{const k=K[id];if(ROUND.has(id))return`<div class="zkw"><div class="zl"><span class="${id=='SHIFT'?'zs':id=='ALPHA'?'za':'zw'}">${k.l}</span>${k.sl?lab('zs',k.sl):''}</div><button class="zk zr z${k.c||'g'}" data-k="${id}" title="${k.l}"></button></div>`;return`<div class="zkw"><div class="zl">${lab('zs',k.sl)}${lab('za',k.al)}</div><button class="zk ${k.c?'z'+k.c:''}${ROUND.has(id)?' zr':''}" data-k="${id}">${k.l}</button></div>`};
C.innerHTML=`<div class="zcb"><div class="zct" id="cHd"><b>Máy tính</b><button id="cGet" title="Lấy nội dung đang bôi đen/chọn trên bảng để máy tính tự giải">⇦ Lấy đề</button><button id="cIns" title="Chèn phép tính và kết quả vào bảng vẽ">⤓</button><button id="cBig" title="Phóng to thao tác bấm lên màn hình">🔍</button><button id="cRep" title="Xem lại cách bấm phím (bật/tắt diễn hoạt trong SHIFT → SETUP)">▶</button><button id="cZm" title="Thu nhỏ">−</button><button id="cZp" title="Phóng to máy tính">+</button><button id="cX" title="Đóng">×</button></div>
<div class="zbrand"><span>BẢNG DẠY HỌC AI</span><span>MÁY TÍNH</span></div>
<div class="zlw"><div class="zclcd" id="cLcd"></div></div>
<div class="zkf"><div class="znav">${['UP','DOWN','LEFT','RIGHT'].map(i=>`<button data-k="${i}">${K[i].l}</button>`).join('')}</div>${['SHIFT','ALPHA','MENU','ON','OPTN','CALC','INT','X','FRAC','SQRT','SQ','POW','LOGB','LN','NEG','DMS','INV','SIN','COS','TAN','STO','ENG','LP','RP','SD','MP'].map(kbtn).join('')}</div>
<div class="zkn">${['K7','K8','K9','DEL','AC','K4','K5','K6','MUL','DIV','K1','K2','K3','ADD','SUB','K0','DOT','EXP','ANS','EQ'].map(kbtn).join('')}</div></div>
<div id="calcPb" class="hide"><div style="font-weight:600;margin-bottom:4px">Đề bài cho máy tính giải</div><textarea id="cPt" placeholder="Ví dụ: 2x² − 3x + 1 = 0   ·   x + 2y = 5; 3x − y = 1   ·   x² − 4 > 0   ·   (3/4 + 1/2)·√16   ·   y = x² − 2x"></textarea><div class="zr"><span class="zm" id="cPm">Bôi đen nội dung trên bảng rồi bấm “⇦ Lấy đề”, hoặc gõ/dán đề vào đây.</span><button id="cPc">Đóng</button><button class="zp" id="cPs">Giải</button></div></div>`;
document.body.appendChild(C);
const B=document.createElement('div');B.id='calcBig';B.className='hide';
B.innerHTML='<div class="zbh"><span>Thao tác bấm máy (kéo để di chuyển)</span><button id="cbClr" title="Xóa dãy phím">Xóa phím</button><button id="cbX" title="Tắt phóng to">×</button></div><div class="zcap" id="cbCap"></div><div class="zkeys" id="cbKeys"></div><div class="zclcd" id="cbLcd"></div>';
document.body.appendChild(B);
['keydown','keyup','keypress','paste','copy'].forEach(ev=>{C.addEventListener(ev,e=>{if(ev!='keydown'||!/^(TEXTAREA)$/.test(e.target.tagName))e.stopPropagation()})});
C.style.zoom=matchMedia('(pointer: coarse)').matches?1.4:1.15;
try{const p=JSON.parse(localStorage.getItem('bangve.calcpos')||'null');if(p){C.style.left=p.x+'px';C.style.top=p.y+'px';C.style.right='auto';C.style.zoom=Math.max(+C.style.zoom||1.15,p.z||1)}}catch(e){}
const savePos=()=>{try{const r=C.getBoundingClientRect(),z=+(C.style.zoom||1);localStorage.setItem('bangve.calcpos',JSON.stringify({x:r.left/z,y:r.top/z,z}))}catch(e){}};
function drag(h,el,onEnd){h.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;e.preventDefault();const z=+(el.style.zoom||1),r=el.getBoundingClientRect(),ox=e.clientX-r.left,oy=e.clientY-r.top;
 el.style.transform='none';el.style.right='auto';el.style.bottom='auto';const mv=ev=>{el.style.left=Math.max(-r.width/2,Math.min(innerWidth-40,(ev.clientX-ox)))/z+'px';el.style.top=Math.max(0,Math.min(innerHeight-30,(ev.clientY-oy)))/z+'px'};
 const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);onEnd&&onEnd()};addEventListener('pointermove',mv);addEventListener('pointerup',up)})}
drag($$('cHd'),C,savePos);drag(B,B);

/* ---------- vẽ màn hình ---------- */
const MODEL={calc:'Tính toán',poly:'PT đa thức',sys:'Hệ PT',ineq:'Bất PT',table:'Bảng',stat:'Thống kê'};
function stat(){return`<div class="zst">${ST.shift?'<span>S</span>':''}${ST.alpha?'<span>A</span>':''}${V.M?'<span>M</span>':''}${ST.sto?'<span>STO</span>':''}${ST.rcl?'<span>RCL</span>':''}<span>${CFG.ang}</span>${CFG.fix!=null?'<span>FIX</span>':CFG.sci?'<span>SCI</span>':''}<span>${CFG.out=='math'?'Math':'Dec'}</span><span class="zmd">${MODEL[ST.mode]||''}</span></div>`}
function lcdHtml(){let h=stat();const s=ST.scr;
 if(s=='stat')return h+statHtml();
 const inL=(cur)=>`<div class="zin">${KT(toksTex(ST.toks,cur?ST.cur:null))}</div>`;
 if(s=='edit')h+=inL(true)+'<div class="zrs"></div>';
 else if(s=='res')h+=inL(false)+`<div class="zrs">${KT(ST.res.tex)}</div>${ST.res.sub?`<div class="zsm" style="text-align:right">${KT(ST.res.sub)}</div>`:''}`;
 else if(s=='err')h+=`<div class="zmsg"><b>${ESC(ST.err)}</b><br><span class="zsm">[AC]: Hủy &nbsp; [◀][▶]: Sửa lại</span>${ST.errNote?'<br><span class="zsm">'+ESC(ST.errNote)+'</span>':''}</div>`;
 else if(s=='list'){const L=ST.list,n=L.one?4:8,i0=Math.max(0,Math.min(L.sel-(n-1),L.items.length-n));h+=`<div class="zttl">${ESC(L.title)}</div><div class="zls${L.one?' zone':''}">${L.items.slice(i0,i0+n).map((x,j)=>`<div class="${i0+j==L.sel?'zon':''}">${x[0]}: ${ESC(x[1])}</div>`).join('')}</div>`+(L.items.length>n?`<span class="zsc" style="bottom:.2em">${i0+n<L.items.length?'▼':''}</span>`:'')}
 else if(s=='coef'){const c=ST.cf;h+=`<div class="zttl">${KT(c.head)}</div><table>`+c.rows.map((r,ri)=>'<tr>'+r.map((lb,ci)=>{const k=ri*r.length+ci,on=k==c.idx;return`<td class="zh">${KT(lb)}</td><td class="${on?'zon':''}">${on&&ST.toks.length?'':KT(c.vals[k]==null?'0':fmt(c.vals[k]))}</td>`}).join('')+'</tr>').join('')+'</table>'+`<div class="zin" style="min-height:1.4em">${ST.toks.length||1?KT(toksTex(ST.toks,ST.cur)):''}</div>`}
 else if(s=='out'){const L=ST.lines,l=L[Math.min(ST.oi,L.length-1)]||'',k=l.indexOf('=');const lab=k>0&&!/^\\text/.test(l)?l.slice(0,k+1):'',val=lab?l.slice(k+1):l;h+=`<div class="zin" style="min-height:1.4em">${lab?KT(lab):''}</div><div class="zrs">${KT(val)}</div>`+(L.length>1?`<span class="zsc" style="bottom:.25em;left:.4em;right:auto">${ST.oi+1}/${L.length}${ST.oi>0?' ▲':''}${ST.oi<L.length-1?' ▼':''}</span>`:'')}
 else if(s=='ask'){const a=ST.ask;h+=`<div class="zttl">${ESC(a.title||'')}</div><div class="zin">${KT(a.label+'?\\;'+(ST.toks.length?toksTex(ST.toks,ST.cur):CURS()))}</div><div class="zrs zsm">${a.hint?KT(a.hint):''}</div>`}
 else if(s=='tbl'){const T=ST.tb,n=4,i0=Math.max(0,Math.min(T.sel-1,T.rows.length-n));h+='<table><tr><td class="zh"></td><td class="zh">x</td><td class="zh">f(x)</td></tr>'+T.rows.slice(i0,i0+n).map((r,j)=>`<tr><td class="zh">${i0+j+1}</td><td class="${i0+j==T.sel?'zon':''}">${KT(fmt(r[0]))}</td><td>${r[1]==null?'ERROR':KT(fmt(r[1]))}</td></tr>`).join('')+'</table>'}
 return h}
let lastH='';
function draw(){const h=lcdHtml();if(h!==lastH){lastH=h;$$('cLcd').innerHTML=h;if(!B.classList.contains('hide'))$$('cbLcd').innerHTML=h;
  const inn=$$('cLcd').querySelector('.zin');if(inn&&ST.toks.length){const f=ST.cur/Math.max(1,ST.toks.length);inn.scrollLeft=f>.85?9999:Math.max(0,(inn.scrollWidth-inn.clientWidth)*f)}}}
/* con trỏ nhấp nháy: chỉ chạy khi máy tính đang mở (S4-12: đóng máy tính thì dừng hẳn, mở lại thì chạy lại — openCalc) */
let blinkT=null;
const blinkTick=()=>{if(C.classList.contains('hide')){clearInterval(blinkT);blinkT=null;return}if(['edit','coef','ask','stat'].includes(ST.scr)){BLINK_=!BLINK_;setBlink(BLINK_);draw()}else if(!BLINK_){BLINK_=true;setBlink(true)}};
const blinkStart=()=>{if(!blinkT)blinkT=setInterval(blinkTick,530)};

/* ---------- phím được bấm hiện to trên màn hình ---------- */
let CH=[];
function chip(id,sh,al){if(ST.fresh){CH=[];ST.fresh=false}const k=K[id];let main=k.l,cap='',cls=k.c=='n'?'zn':k.c=='d'?'zd':'';if(id=='MENU'&&sh)main='SETUP';
 if(id=='SHIFT')cls='zS';else if(id=='ALPHA')cls='zA';
 if(sh&&k.sl)cap=plain(k.sl);else if(al&&k.al)cap=plain(k.al);
 CH.push({main,cap,cls});if(CH.length>22)CH=CH.slice(-22);if(B.classList.contains('hide'))return;
 $$('cbKeys').innerHTML=CH.map((c,i)=>`<div class="zchip ${c.cls}${i==CH.length-1?' znew':''}"><b>${c.main}</b><i>${ESC(c.cap)}</i></div>`).join('')}
function bigShow(on){B.classList.toggle('hide',!on);$$('cBig').classList.toggle('zon',on);if(on){lastH='';draw();$$('cbCap').textContent=ST.caption||'';$$('cbKeys').innerHTML=CH.map(c=>`<div class="zchip ${c.cls}"><b>${c.main}</b><i>${ESC(c.cap)}</i></div>`).join('')}}
$$('cbX').onclick=()=>bigShow(false);$$('cbClr').onclick=()=>{CH=[];$$('cbKeys').innerHTML=''};
function caption(t){ST.caption=t||'';const c=$$('cbCap');if(c)c.textContent=ST.caption}

/* ---------- xử lý phím ---------- */
function snap(){UNDO.push([ST.toks.slice(),ST.cur]);if(UNDO.length>30)UNDO.shift()}
function insTok(t){snap();if(ST.scr=='res'){const cont=['+','-','*','/','²','³','⁻¹','!','%','nPr','nCr','^('].includes(t);ST.toks=cont?['Ans']:[];ST.cur=ST.toks.length;ST.scr='edit'}
 if(ST.scr=='err')return;
 if(TEMPL[t]){const n=TEMPL[t],a=[t];for(let i=1;i<n;i++)a.push('|');a.push(')');ST.toks.splice(ST.cur,0,...a);ST.cur++}
 else{ST.toks.splice(ST.cur,0,t);ST.cur++}}
function del(){const T=ST.toks;if(ST.cur==0)return;snap();const t=T[ST.cur-1];
 if(t=='|'||(t==')'&&(()=>{const o=owner(T,ST.cur-1);return o>=0&&TEMPL[T[o]]})())){ST.cur--;return}
 if(TEMPL[t]){const m=match(T,ST.cur-1);const rm=[ST.cur-1].concat(m.seps,m.close>=0?[m.close]:[]).sort((a,b)=>b-a);rm.forEach(i=>T.splice(i,1));ST.cur--;return}
 T.splice(ST.cur-1,1);ST.cur--}
function slotNav(dir){/* ▲▼ trong phân số */const T=ST.toks;let d=0;for(let j=ST.cur-1;j>=0;j--){const t=T[j];if(t==')')d++;else if(isOpen(t)||t=='('){if(d==0){if(t=='frac('){const m=match(T,j);const s=m.seps[0];if(dir>0&&ST.cur<=s){ST.cur=s+1;return true}if(dir<0&&ST.cur>s){ST.cur=s;return true}}return false}d--}else if(t=='|'&&d==0){/* đang ở mẫu */const o=owner(T,j+1);if(o>=0&&T[o]=='frac('&&dir<0){ST.cur=j;return true}return false}}return false}
function setErr(e,note){ST.err=e&&e.e||'Math ERROR';ST.errNote=note||'';ST.prevScr=ST.scr;ST.scr='err'}
function showRes(v,sub){V.PreAns=V.Ans;V.Ans=v;ST.factV=false;ST.mixView=CFG.mixed;saveV();ST.resV=v;ST.sd=false;ST.dms=false;CFG.eng=0;ST.res={tex:fmt(v),sub};ST.scr='res'}
function equals(approx){const T=ST.toks;if(!T.length)return;
 const top=tree(T);const rel=top.filter(t=>['=','<','>','≤','≥'].includes(t));
 if(rel.length){smartFromToks(T);return}
 try{const ast=parseList(top);
  if(ast.n=='f'&&(ast.f=='Pol'||ast.f=='Rec')){const A=ast.args.map(a=>ev(a)),r=ast.f=='Pol'?[Math.hypot(A[0],A[1]),fromR(Math.atan2(A[1],A[0]))]:[A[0]*Math.cos(toR(A[1])),A[0]*Math.sin(toR(A[1]))];
   V.X=r[0];V.Y=r[1];V.Ans=r[0];saveV();ST.hist.push(T.slice());ST.hi=-1;ST.res={tex:(ast.f=='Pol'?'r=':'x=')+fmt(r[0]),sub:(ast.f=='Pol'?'\\theta=':'y=')+fmt(r[1])};ST.resV=r[0];ST.scr='res';return}
  if(ast.n=='b'&&ast.op=='÷R'){const a=ev(ast.a),b=ev(ast.b);if(!isInt(a)||!isInt(b)||b==0)throw MATH;const q=Math.trunc(a/b),r=Math.round(a-q*b);V.PreAns=V.Ans;V.Ans=q;saveV();ST.hist.push(T.slice());ST.res={tex:'Q='+q+',\\;R='+r};ST.resV=q;ST.scr='res';return}
  const v=ev(ast);ST.hist.push(T.slice());ST.hi=-1;showRes(v);if(approx){ST.sd=true;ST.res.tex=decT(v)}}
 catch(e){setErr(e)}}
function letterOf(id){const k=K[id];return k&&k.aa&&/^i:[A-FMXY]$/.test(k.aa)?k.aa.slice(2):null}
function curVal(){if(ST.scr=='res')return ST.resV;if(ST.scr=='edit'&&ST.toks.length){const v=evalToks(ST.toks);ST.hist.push(ST.toks.slice());return v}return V.Ans}
function press(id){const k=K[id];if(!k)return;const sh=ST.shift,al=ST.alpha;chip(id,sh,al);flash(id);
 if(id=='SHIFT'){ST.shift=!sh;ST.alpha=false;draw();return}
 if(id=='ALPHA'){ST.alpha=!al;ST.shift=false;draw();return}
 ST.shift=ST.alpha=false;
 if(ST.scr=='list'&&!sh&&!al&&id!='MENU'&&id!='ON'&&id!='AC'){listKey(id);fresh();draw();return}
 if(ST.sto||ST.rcl){const L=letterOf(id),w=ST.sto?'sto':'rcl';ST.sto=ST.rcl=false;if(L){try{if(w=='sto'&&ST.stoOut&&ST.scr=='out'){ST.stoOut=false;const v=ST.lineV&&ST.lineV[ST.oi];if(v!=null){V[L]=v;saveV()}fresh();draw();return}if(w=='sto'){const v=curVal();V[L]=v;saveV();ST.res={tex:fmt(v),sub:'\\to '+L};ST.resV=v;ST.scr='res'}else{const v=V[L]||0;ST.res={tex:fmt(v),sub:'\\mathrm{'+L+'}'};ST.resV=v;ST.scr='res'}}catch(e){setErr(e)}}fresh();draw();return}
 let a=sh&&k.sa?k.sa:al&&k.aa?k.aa:k.a;
 act(a);fresh();draw()}
function fresh(){ST.fresh=['res','err','out','tbl'].includes(ST.scr)}
function act(a){const s=ST.scr;
 if(a=='ON'){ST.mode='calc';ST.scr='edit';ST.toks=[];ST.cur=0;ST.cf=null;caption('');return}
 if(a=='OFF'){C.classList.add('hide');bigShow(false);return}
 if(a=='MENU'){openMenu();return}
 if(a=='SETUP'){openSetup();return}
 if(s=='list'){if(a=='AC'){backFromList();return}if(a=='OFF'){C.classList.add('hide');bigShow(false)}return}
 if(s=='err'){if(a=='AC'){ST.scr=ST.prevScr=='coef'||ST.prevScr=='stat'?ST.prevScr:'edit';if(ST.scr=='edit'&&ST.mode=='calc'){ST.toks=[];ST.cur=0}return}if(a=='LEFT'||a=='RIGHT'){ST.scr=ST.prevScr=='res'||ST.prevScr=='edit'?'edit':ST.prevScr;return}return}
 if(ST.mode=='stat'){if(statAct(a))return}
 if(ST.mode=='poly'||ST.mode=='sys'||ST.mode=='ineq'){if(coefAct(a))return}
 if(ST.mode=='table'){if(tableAct(a))return}
 if(s=='ask'){if(askAct(a))return}
 if(s=='out'){if(a=='UP'){if(ST.oi>0){ST.oi--;return}/* ▲ ở trang đầu: quay lại sửa đề */if(ST.outBack=='coef'&&ST.cf){ST.scr='coef'}else if(ST.outBack=='stat'){ST.scr='stat'}else{ST.scr='edit';ST.cur=ST.toks.length}return}if(a=='DOWN'||(a=='EQ'&&ST.oi<ST.lines.length-1)){ST.oi=Math.min(ST.lines.length-1,ST.oi+1);return}if(a=='STO'){ST.sto=true;ST.stoOut=true;return}if(a=='AC'||a=='EQ'){ST.scr=ST.outBack||'edit';if(ST.scr=='edit'&&a=='AC'){ST.toks=[];ST.cur=0}else ST.cur=ST.toks.length;return}if(a=='SD'){CFG.out=CFG.out=='math'?'dec':'math';redoOut();CFG.out=CFG.out=='math'?'dec':'math';return}return}
 // ---- chế độ tính toán ----
 if(a.startsWith('i:')||a.startsWith('t:')){insTok(a.slice(2));return}
 switch(a){
  case 'AC':ST.toks=[];ST.cur=0;ST.scr='edit';return;
  case 'DEL':if(s=='res'){ST.scr='edit';ST.cur=ST.toks.length;return}del();return;
  case 'LEFT':if(s=='res'){ST.scr='edit';ST.cur=ST.toks.length;return}ST.cur=ST.cur>0?ST.cur-1:ST.toks.length;return;
  case 'RIGHT':if(s=='res'){ST.scr='edit';ST.cur=0;return}ST.cur=ST.cur<ST.toks.length?ST.cur+1:0;return;
  case 'UP':case 'DOWN':if(s=='res'&&a=='UP'){ST.scr='edit';ST.cur=ST.toks.length;return}/* ▲: sửa lại phép tính vừa rồi */
   if(s=='edit'&&slotNav(a=='DOWN'?1:-1))return;if(s=='edit'&&a=='DOWN'){if(ST.toks.length)equals();return}/* ▼: tính lại, hiện kết quả mới */
   if(!ST.hist.length)return;
   if(a=='UP')ST.hi=ST.hi<0?ST.hist.length-1:Math.max(0,ST.hi-1);else ST.hi=ST.hi<0?-1:Math.min(ST.hist.length-1,ST.hi+1);if(ST.hi>=0){ST.toks=ST.hist[ST.hi].slice();ST.cur=ST.toks.length;ST.scr='edit'}return;
  case 'EQ':if(s=='res'&&ST.toks.length){equals();return}equals();return;
  case 'APPROX':equals(true);return;
  case 'SD':if(s=='res'&&ST.resV!=null){ST.sd=!ST.sd;ST.dms=false;ST.res.tex=ST.sd?(CFG.out=='math'&&exactT(ST.resV)?decT(ST.resV):(exactT(ST.resV)||decT(ST.resV))):fmt(ST.resV)}return;
  case 'DMS':if(s=='res'&&ST.resV!=null){ST.dms=!ST.dms;ST.res.tex=ST.dms?dmsT(ST.resV):fmt(ST.resV);return}insTok('°');return;
  case 'ENG':if(s=='res'&&ST.resV!=null){CFG.eng=CFG.eng?0:1;ST.res.tex=CFG.eng?decT(ST.resV):fmt(ST.resV)}return;
  case 'STO':ST.sto=true;return;case 'RCL':ST.rcl=true;return;
  case 'M+':case 'M-':try{const v=curVal();V.M=(V.M||0)+(a=='M+'?v:-v);saveV();ST.res={tex:fmt(v),sub:'M'+(a=='M+'?'+':'-')};ST.resV=v;V.Ans=v;ST.scr='res'}catch(e){setErr(e)}return;
  case 'OPTN':openOptn();return;
  case 'CONST':openConst();return;case 'CONV':openConv();return;case 'RESET':openReset();return;case 'RECALL':openRecall();return;
  case 'NOP':return;case 'INS':return;
  case 'UNDO':if(UNDO.length){const u=UNDO.pop();ST.toks=u[0];ST.cur=u[1];ST.scr='edit'}return;
  case 'ENGL':if(s=='res'&&ST.resV!=null){CFG.eng=(CFG.eng||1)+1;ST.res.tex=decT(ST.resV)}return;
  case 'MIXT':if(s=='res'&&ST.resV!=null){const f=frac(ST.resV,9999);if(f&&f[1]>1){ST.mixView=!ST.mixView;ST.res.tex=fracT(f[0],f[1],ST.mixView)}}return;
  case 'FACT':if(s=='res'&&ST.resV!=null){const v=ST.resV;if(!isInt(v)||v<1||v>=1e10){setErr(MATH,'FACT chỉ dùng cho số nguyên dương');return}ST.factV=!ST.factV;ST.res.tex=ST.factV?factT(Math.round(v)):fmt(v)}return;
  case 'CALC':startCalc();return;
  case 'SOLVE':startSolve();return;
 }}
let UNDO=[];
function flash(id){const b=C.querySelector(`[data-k="${id}"]`);if(!b)return;b.classList.add('zhit');setTimeout(()=>b.classList.remove('zhit'),PLAYING?Math.min(260,SPD-60):140)}

/* ---------- MENU / SETUP / OPTN ---------- */
const KEYOF=c=>({'1':'K1','2':'K2','3':'K3','4':'K4','5':'K5','6':'K6','7':'K7','8':'K8','9':'K9','0':'K0','A':'NEG','B':'DMS','C':'INV','D':'SIN','E':'COS','F':'TAN','x':'X','y':'RP','z':'SD','M':'MP'})[c];
function openList(title,items,back,one){ST.list={title,items,one,sel:0};ST.listBack=back||{scr:ST.scr,mode:ST.mode};ST.scr='list'}
function backFromList(){const b=ST.listBack||{};ST.scr=b.scr&&b.scr!='list'?b.scr:'edit';if(b.mode)ST.mode=b.mode}
function listKey(id){const L=ST.list;if(id=='UP'){L.sel=(L.sel-1+L.items.length)%L.items.length;return true}if(id=='DOWN'){L.sel=(L.sel+1)%L.items.length;return true}
 if(id=='EQ'){const it=L.items[L.sel];if(it)it[2]();return true}const it=L.items.find(x=>KEYOF(String(x[0]))==id);if(it){it[2]();return true}return false}
const NOTYET=n=>()=>{ST.err='Chưa hỗ trợ';ST.errNote='Chức năng “'+n+'” chưa có trong máy tính của app. Bấm AC để quay lại.';ST.prevScr='edit';ST.scr='err';ST.mode='calc'};
function openMenu(){openList('MENU',[
 [1,'Tính toán',()=>{ST.mode='calc';ST.scr='edit';ST.toks=[];ST.cur=0;caption('')}],[2,'Số phức',NOTYET('Số phức')],[3,'Cơ số N',NOTYET('Cơ số N')],[4,'Ma trận',NOTYET('Ma trận')],
 [5,'Vectơ',NOTYET('Vectơ')],[6,'Thống kê',()=>openList('Thống kê',[[1,'1 biến (x)',()=>startStat(false)],[2,'1 biến (x, tần số)',()=>startStat(true)]],null,true)],[7,'Phân phối',NOTYET('Phân phối')],[8,'Bảng',()=>startTable()],
 [9,'Phương trình/Hàm',()=>openList('Phương trình/Hàm',[[1,'Hệ phương trình',()=>openList('Số ẩn',[[2,'2 ẩn',()=>startCoef('sys',2)],[3,'3 ẩn',()=>startCoef('sys',3)],[4,'4 ẩn',()=>startCoef('sys',4)]],null,true)],[2,'Đa thức',()=>openList('Bậc',[[2,'ax²+bx+c',()=>startCoef('poly',2)],[3,'ax³+bx²+cx+d',()=>startCoef('poly',3)],[4,'ax⁴+bx³+cx²+dx+e',()=>startCoef('poly',4)]],null,true)]],null,true)],
 ['A','Bất phương trình',()=>openList('Bậc',[[2,'ax²+bx+c',()=>ineqRel(2)],[3,'ax³+bx²+cx+d',()=>ineqRel(3)],[4,'ax⁴+bx³+cx²+dx+e',()=>ineqRel(4)]],null,true)],['B','Kiểm tra',NOTYET('Kiểm tra')],['C','Tỉ lệ',NOTYET('Tỉ lệ')]])}
function ineqRel(n){const h=polyHead(n,'').replace(/0$/,'');const P=h.replace(/\^\{(\d)\}/g,(m,d)=>'⁰¹²³⁴'[d]).replace(/[{}]/g,'');openList('Dạng',[[1,P+'>0',()=>startCoef('ineq',n,'>')],[2,P+'<0',()=>startCoef('ineq',n,'<')],[3,P+'≥0',()=>startCoef('ineq',n,'≥')],[4,P+'≤0',()=>startCoef('ineq',n,'≤')]],null,true)}
function openSetup(){const set=f=>()=>{f();saveSet();backFromList()};openList('SETUP',[
 [1,'Nhập/Xuất',()=>openList('Nhập/Xuất',[[1,'MathI/MathO',set(()=>CFG.out='math')],[2,'MathI/DecimalO',set(()=>CFG.out='dec')]],ST.listBack,true)],
 [2,'Đơn vị góc',()=>openList('Đơn vị góc',[[1,'Độ',set(()=>CFG.ang='D')],[2,'Radian',set(()=>CFG.ang='R')],[3,'Gradian',set(()=>CFG.ang='G')]],ST.listBack,true)],
 [3,'Định dạng số',()=>openList('Định dạng số',[[1,'Fix (số chữ số thập phân)',()=>digitPick('Fix 0~9?',d=>{CFG.fix=d;CFG.sci=0})],[2,'Sci (chữ số có nghĩa)',()=>digitPick('Sci 0~9?',d=>{CFG.sci=d||10;CFG.fix=null})],[3,'Norm',set(()=>{CFG.fix=null;CFG.sci=0})]],ST.listBack,true)],
 [5,'Diễn hoạt bấm phím: '+(ANIM?'Bật':'Tắt'),()=>{ANIM=!ANIM;try{localStorage.setItem('bangve.calcanim',ANIM?'1':'0')}catch(e){}backFromList()}],
 [4,'Kết quả phân số',()=>openList('Kết quả phân số',[[1,'ab/c (hỗn số)',set(()=>CFG.mixed=true)],[2,'d/c (phân số)',set(()=>CFG.mixed=false)]],ST.listBack,true)]])}
function digitPick(title,f){const back=ST.listBack;openList(title,[0,1,2,3,4,5,6,7,8,9].map(d=>[d,String(d),()=>{f(d);saveSet();ST.listBack=back;backFromList()}]),back)}
function openOptn(){const f=t=>()=>{backFromList();if(ST.scr=='list')ST.scr='edit';insTok(t)};openList('OPTN',[
 [1,'Hàm hyperbolic',()=>openList('Hàm hyperbolic',[[1,'sinh',f('sinh(')],[2,'cosh',f('cosh(')],[3,'tanh',f('tanh(')],[4,'sinh⁻¹',f('asinh(')],[5,'cosh⁻¹',f('acosh(')],[6,'tanh⁻¹',f('atanh(')]],ST.listBack)],
 [2,'Đơn vị góc',()=>openList('Đơn vị góc',[[1,'° (độ)',f('°u')],[2,'r (radian)',f('ʳ')],[3,'g (gradian)',f('ᵍ')]],ST.listBack,true)]])}
function openConst(){const ks=Object.keys(CONSTS),f=t=>()=>{backFromList();if(ST.scr=='list')ST.scr='edit';insTok(t)};openList('CONST – hằng số',ks.map((k,i)=>[i+1,CONSTS[k][2],f(k)]),null,true)}
function openConv(){const ks=Object.keys(CONVS),f=t=>()=>{backFromList();if(ST.scr=='list')ST.scr='edit';insTok(t)};openList('CONV – đổi đơn vị',ks.slice(0,9).map((k,i)=>[i+1,k.replace('▶',' ▶ '),f(k)]))}
function openReset(){openList('RESET',[[1,'Dữ liệu cài đặt',()=>{CFG.ang='D';CFG.out='math';CFG.fix=null;CFG.sci=0;CFG.mixed=false;saveSet();backFromList()}],[2,'Bộ nhớ biến',()=>{Object.keys(V).forEach(k=>V[k]=0);saveV();backFromList()}],[3,'Khởi tạo tất cả',()=>{Object.keys(V).forEach(k=>V[k]=0);saveV();CFG.ang='D';CFG.out='math';CFG.fix=null;CFG.sci=0;CFG.mixed=false;saveSet();ST.hist=[];ST.mode='calc';ST.scr='edit';ST.toks=[];ST.cur=0}]],null,true)}
function openRecall(){const f=n=>()=>{backFromList();if(ST.scr=='list')ST.scr='edit';insTok(n)};openList('RECALL – giá trị các biến',['A','B','C','D','E','F','M','x','y','z'].map(n=>{const k=n.length==1&&/[xyz]/.test(n)?n.toUpperCase():n;return[n,n+' = '+decT(V[k]||0),f(k)]}))}

/* ---------- nhập hệ số: phương trình, hệ, bất phương trình ---------- */
function startCoef(kind,n,rel){ST.mode=kind;ST.toks=[];ST.cur=0;ST.scr='coef';
 if(kind=='sys'){const vs=['a','b','c','d','e'].slice(0,n+1);
  const rows=[];for(let r=0;r<n;r++)rows.push(vs.map(v=>v+'_{'+(r+1)+'}'));
  const head=n==2?'a_nx+b_ny=c_n':n==3?'a_nx+b_ny+c_nz=d_n':'a_nx+b_ny+c_nz+d_nt=e_n';ST.cf={kind,n,rows,head,vals:new Array(n*(n+1)).fill(null),idx:0}}
 else{const rows=[[...'abcde'.slice(0,n+1)]];ST.cf={kind,n,rel,rows,head:polyHead(n,kind=='ineq'?({'>':'>','<':'<','≥':'\\ge ','≤':'\\le '}[rel]):'='),vals:new Array(n+1).fill(null),idx:0}}
 caption(kind=='sys'?'Hệ '+n+' phương trình bậc nhất '+n+' ẩn':kind=='ineq'?'Bất phương trình bậc '+n:'Phương trình bậc '+n)}
function commitCell(){const c=ST.cf;if(!ST.toks.length)return true;try{const v=evalToks(ST.toks);c.vals[c.idx]=v;ST.toks=[];ST.cur=0;return true}catch(e){setErr(e);return false}}
function coefAct(a){const s=ST.scr,c=ST.cf;if(!c)return false;
 if(s=='out')return false;
 if(s!='coef')return false;
 const N=c.vals.length,cols=c.rows[0].length;
 if(a.startsWith('i:')||a.startsWith('t:')){insTok(a.slice(2));return true}
 switch(a){case 'DEL':del();return true;case 'AC':if(ST.toks.length){ST.toks=[];ST.cur=0}else{c.vals=c.vals.map(()=>null);c.idx=0}return true;
  case 'LEFT':if(ST.toks.length){ST.cur=Math.max(0,ST.cur-1);return true}if(commitCell())c.idx=(c.idx-1+N)%N;return true;
  case 'RIGHT':if(ST.toks.length){if(ST.cur<ST.toks.length){ST.cur++;return true}}if(commitCell())c.idx=(c.idx+1)%N;return true;
  case 'UP':if(commitCell())c.idx=(c.idx-cols+N)%N;return true;case 'DOWN':if(commitCell()){if(c.idx+cols>=N)solveCoef();else c.idx+=cols}return true;
  case 'EQ':if(ST.toks.length){if(commitCell())c.idx=Math.min(N-1,c.idx+1)+(c.idx==N-1?0:0);if(c.idx==N-1&&c.vals[N-1]!=null&&c._last)return true;return true}solveCoef();return true}
 return true}
function solveCoef(){const c=ST.cf,v=c.vals.map(x=>x||0);let L=[],LV=[];
 if(c.kind=='poly'){if(Math.abs(v[0])<1e-15){setErr(MATH,'Hệ số a phải khác 0');ST.prevScr='coef';return}const R=rootsTex(v);
  const re=R.roots.filter(r=>r.im===0);
  R.roots.forEach((r,i)=>{L.push((R.roots.length==1?'x=':'x_{'+(i+1)+'}=')+r.tex);LV.push(r.im===0?r.re:null)});
  if(R.roots.length==1&&R.roots[0].dbl&&c.n==2){L=['x='+R.roots[0].tex];LV=[R.roots[0].re]}
  if(c.n==2){const a=v[0],b=v[1],cc=v[2],x0=-b/(2*a),y0=cc-b*b/(4*a),w=a>0?'nhỏ nhất':'lớn nhất';L.push('x\\;(\\text{khi }y\\text{ '+w+'})='+fmt(x0),'y\\;(\\text{'+w+'})='+fmt(y0));LV.push(x0,y0)}}
 else if(c.kind=='sys'){const n=c.n,M=[];for(let r=0;r<n;r++)M.push(v.slice(r*(n+1),(r+1)*(n+1)));const s=solveLin(M);
  if(s.sing){L=[s.sing=='none'?'\\text{Vô nghiệm}':'\\text{Vô số nghiệm}'];LV=[null]}else{s.x.forEach((x,i)=>{L.push('xyzt'[i]+'='+fmt(+x.toPrecision(13)));LV.push(x)})}}
 else{L=ineqSolve(v,c.rel);LV=L.map(()=>null)}
 ST.lines=L;ST.lineV=LV;ST.oi=0;ST.scr='out';ST.outBack='coef';ST.solLines=L}
function redoOut(){if(ST.cf&&ST.outBack=='coef'){solveCoef()}else if(ST.outBack=='stat'){const oi=ST.oi;statCalc();ST.oi=oi}}

/* ---------- CALC / SOLVE ---------- */
function varsIn(T){return[...new Set(T.filter(t=>VARS.includes(t)))]}
function startCalc(){const T=ST.scr=='res'||ST.scr=='edit'?ST.toks:[];if(!T.length)return;const vs=varsIn(T);if(!vs.length){equals();return}
 ST.ask={kind:'calc',vs,i:0,expr:T.slice(),label:'\\mathrm{'+vs[0]+'}',hint:'\\text{hiện tại: }'+fmt(V[vs[0]]||0),title:'CALC – nhập giá trị biến'};ST.saveToks=T.slice();ST.toks=[];ST.cur=0;ST.scr='ask'}
function startSolve(){const T=ST.toks;if(!T.length||!T.includes('X')){setErr(SYN,'SOLVE cần biểu thức/phương trình chứa x');return}
 ST.ask={kind:'solve',expr:T.slice(),label:'x_0',hint:'\\text{giá trị ban đầu, hiện tại }x='+fmt(V.X||0),title:'SOLVE – dò nghiệm gần giá trị'};ST.saveToks=T.slice();ST.toks=[];ST.cur=0;ST.scr='ask'}
function askAct(a){const A=ST.ask;
 if(a.startsWith('i:')||a.startsWith('t:')){insTok(a.slice(2));return true}
 if(a=='DEL'){del();return true}if(a=='LEFT'){ST.cur=Math.max(0,ST.cur-1);return true}if(a=='RIGHT'){ST.cur=Math.min(ST.toks.length,ST.cur+1);return true}
 if(a=='AC'){ST.toks=ST.saveToks||[];ST.cur=ST.toks.length;ST.scr='edit';return true}
 if(a!='EQ')return true;
 let val=null;if(ST.toks.length){try{val=evalToks(ST.toks)}catch(e){setErr(e);ST.prevScr='edit';ST.toks=ST.saveToks;return true}}
 if(A.kind=='calc'){const nm=A.vs[A.i];if(val!=null){V[nm]=val;saveV()}A.i++;
  if(A.i<A.vs.length){const n2=A.vs[A.i];A.label='\\mathrm{'+n2+'}';A.hint='\\text{hiện tại: }'+fmt(V[n2]||0);ST.toks=[];ST.cur=0;return true}
  ST.toks=A.expr;ST.cur=ST.toks.length;ST.scr='edit';const top=tree(ST.toks);
  if(top.includes('=')){const sp=splitTop(top,['=']);try{const v=ev(parseList(sp.parts[1]));if(sp.parts[0].length==1&&VARS.includes(sp.parts[0][0])){V[sp.parts[0][0]]=v;saveV()}showRes(v)}catch(e){setErr(e)}return true}
  try{showRes(ev(parseList(top)))}catch(e){setErr(e)}return true}
 if(A.kind=='solve'){const x0=val!=null?val:(V.X||0);ST.toks=A.expr;ST.cur=ST.toks.length;const f=fnX(A.expr);
  let r=newton(f,x0);if(r==null){const rs=numRoots(f,x0-200,x0+200,8000);if(rs.length)r=rs.reduce((p,q)=>Math.abs(q-x0)<Math.abs(p-x0)?q:p)}
  if(r==null){setErr(MATH,'Không tìm thấy nghiệm gần giá trị ban đầu');return true}
  r=snapR(f,r);V.X=r;V.Ans=r;saveV();let lr=0;try{lr=f(r)}catch(e){}
  const others=numRoots(f,-100,100,8000).map(z=>snapR(f,z)).filter(z=>Math.abs(z-r)>1e-6*(1+Math.abs(r))).slice(0,5);
  ST.lines=['x='+fmt(r),'\\mathrm{L-R}='+(Math.abs(lr)<1e-12?'0':decT(lr))].concat(others.length?['\\text{Nghiệm khác: }'+others.map(z=>fmt(+z.toPrecision(12))).join(';\\ ')]:[]);ST.oi=0;ST.scr='out';ST.outBack='edit';return true}
 return true}
function smartFromToks(T){const top=tree(T);let F;try{F=fLR(top)}catch(e){setErr(e);return}if(splitTop(top,['=','<','>','≤','≥']).ops.length!=1){setErr(SYN);return}
 ST.hist.push(T.slice());ST.hi=-1;let L=[];
 if(!T.includes('X')){try{const a=ev(F.L),b=ev(F.R),d=a-b,ok={'=':Math.abs(d)<1e-9*(1+Math.abs(a)),'<':d<0,'>':d>0,'≤':d<=1e-12,'≥':d>=-1e-12}[F.op];L=[(ok?'\\text{Đúng}':'\\text{Sai}'),'\\text{Vế trái}='+fmt(a),'\\text{Vế phải}='+fmt(b)]}catch(e){setErr(e);return}}
 else{const c=polyFrom(F.f,6);
  if(F.op=='='){if(c&&c.length>=2){const R=rootsTex(c);if(R.none)L=[R.none=='all'?'\\text{Vô số nghiệm}':'\\text{Vô nghiệm}'];else{L=R.roots.map((r,i)=>(R.roots.length>1?'x_{'+(i+1)+'}=':'x=')+r.tex);if(!R.roots.some(r=>r.im===0))L.unshift('\\text{Vô nghiệm thực}')}}
   else if(c&&c.length==1)L=[Math.abs(c[0])<1e-12?'\\text{Vô số nghiệm}':'\\text{Vô nghiệm}'];
   else{const rs=numRoots(F.f,-100,100,8000);L=rs.length?rs.slice(0,6).map((r,i)=>(rs.length>1?'x_{'+(i+1)+'}\\approx ':'x\\approx ')+fmt(+r.toPrecision(12))):['\\text{Không tìm thấy nghiệm trong }[-100;100]']}}
  else{if(!c){setErr(MATH,'Chỉ giải bất phương trình đa thức');return}L=ineqSolve(c,F.op)}}
 ST.lines=L;ST.oi=0;ST.scr='out';ST.outBack='edit'}

/* ---------- bảng giá trị ---------- */
function startTable(){ST.mode='table';ST.scr='ask';ST.toks=(ST.tbF||[]).slice();ST.cur=ST.toks.length;ST.ask={kind:'tf',label:'f(x)=',title:'Bảng giá trị – nhập hàm số (phím x)',hint:''};caption('Lập bảng giá trị của hàm số')}
function tableAct(a){if(ST.scr=='tbl'){const T=ST.tb;if(a=='UP'){if(T.sel==0){startTable();return true}T.sel--;return true}if(a=='DOWN'){T.sel=Math.min(T.rows.length-1,T.sel+1);return true}if(a=='AC'||a=='EQ'){startTable();return true}return true}
 if(ST.scr!='ask')return false;const A=ST.ask;
 if(a.startsWith('i:')||a.startsWith('t:')){insTok(a.slice(2));return true}
 if(a=='DEL'){del();return true}if(a=='LEFT'){ST.cur=Math.max(0,ST.cur-1);return true}if(a=='RIGHT'){ST.cur=Math.min(ST.toks.length,ST.cur+1);return true}if(a=='AC'){ST.toks=[];ST.cur=0;return true}
 if(a=='DOWN'&&A.kind=='tf'&&ST.tbP&&ST.toks.length){try{parseList(tree(ST.toks))}catch(e){setErr(e);ST.prevScr='ask';return true}ST.tbF=ST.toks.slice();mkTable();return true}
 if(a!='EQ')return true;
 if(A.kind=='tf'){if(!ST.toks.length)return true;try{parseList(tree(ST.toks))}catch(e){setErr(e);ST.prevScr='ask';return true}ST.tbF=ST.toks.slice();ST.tbP=ST.tbP||[1,5,1];ST.ask={kind:'tp',i:0,label:'\\text{Bắt đầu}',title:'Bảng giá trị',hint:'\\text{hiện tại: }'+fmt(ST.tbP[0])};ST.toks=[];ST.cur=0;return true}
 if(A.kind=='tp'){let v=null;if(ST.toks.length){try{v=evalToks(ST.toks)}catch(e){setErr(e);ST.prevScr='ask';return true}}if(v!=null)ST.tbP[A.i]=v;A.i++;ST.toks=[];ST.cur=0;
  if(A.i<3){A.label=['\\text{Bắt đầu}','\\text{Kết thúc}','\\text{Bước}'][A.i];A.hint='\\text{hiện tại: }'+fmt(ST.tbP[A.i]);return true}
  mkTable();return true}
 return true}
function mkTable(){{
  const[s,e,st]=ST.tbP;if(!(st>0)||e<s||(e-s)/st>44.0001){setErr(MATH,'Bảng tối đa 45 dòng; Bước phải > 0');ST.prevScr='ask';ST.ask={kind:'tp',i:0,label:'\\text{Bắt đầu}',title:'Bảng giá trị',hint:''};return true}
  const ast=parseList(tree(ST.tbF)),rows=[];for(let k=0;s+k*st<=e+1e-9;k++){const x=+(s+k*st).toPrecision(12);let y=null;try{y=ev(ast,{X:x})}catch(err){}rows.push([x,y])}
  ST.tb={rows,sel:0};ST.scr='tbl';return true}}

let PLAYING=false,PQ=[],PT=null,SPD=300,ANIM=true;try{ANIM=localStorage.getItem('bangve.calcanim')!=='0'}catch(e){}
function play(keys,instant){stopPlay(true);ST.fresh=true;CH=[];$$('cbKeys').innerHTML='';
 if(instant||!ANIM){keys.forEach(press);return}
 PLAYING=true;PQ=keys.slice();$$('cRep').textContent='⏭';$$('cRep').title='Bỏ qua diễn hoạt';
 const step=()=>{if(!PQ.length){stopPlay();return}press(PQ.shift());PT=setTimeout(step,SPD)};step()}
function stopPlay(silent){if(PT)clearTimeout(PT);PT=null;if(PQ.length&&!silent){PQ.forEach(press)}PQ=[];PLAYING=false;$$('cRep').textContent='▶';$$('cRep').title='Xem lại cách bấm phím'}
let LASTKEYS=null;
function solveText(raw,instant){const A=analyzeAll(raw);const pm=$$('cPm');
 if(A.k=='ineq1'){openCalc();stopPlay(true);ST.mode='calc';ST.toks=A.toks;ST.cur=A.toks.length;ST.lines=ineqSolve(A.c,A.rel);ST.lineV=ST.lines.map(()=>null);ST.oi=0;ST.scr='out';ST.outBack='edit';LASTKEYS=null;caption('Bất phương trình bậc nhất (máy tính cầm tay không có chế độ này – app giải trực tiếp): '+A.stmts.join('; '));pm.textContent='Đã nhận: '+A.stmts.join(';  ');pm.className='zm';draw();return true}
 if(A.err){openCalc();showPb(true);$$('cPt').value=String(raw||'').slice(0,400);pm.textContent=A.err;pm.className='zm zbad';return false}
 openCalc();const keys=planKeysAll(A,ST.mode!='calc'||!['edit','res','err'].includes(ST.scr));LASTKEYS=keys;
 caption((CAPT[A.k]||'')+(A.k=='poly'||A.k=='ineq'?A.n:'')+(A.k=='sys'?A.n+' ẩn':'')+':  '+A.stmts.join(';  '));
 pm.textContent='Đã nhận: '+A.stmts.join(';  ');pm.className='zm';ST.lastA=A;play(keys,instant);return true}

/* ---------- lấy nội dung đang chọn ---------- */
let LASTSEL={t:'',at:0};
function selText(){const s=getSelection&&getSelection();if(!s||s.isCollapsed||!s.rangeCount)return'';const r=s.getRangeAt(0);if(C.contains(r.commonAncestorContainer))return'';
 const anc=r.commonAncestorContainer.nodeType==1?r.commonAncestorContainer:r.commonAncestorContainer.parentElement;const kx=anc&&anc.closest&&anc.closest('.katex');
 if(kx){const an=kx.querySelector('annotation');if(an)return an.textContent}
 const fr=r.cloneContents(),ans=[...fr.querySelectorAll('annotation')];if(ans.length){fr.querySelectorAll('.katex').forEach(k=>{const a=k.querySelector('annotation');k.replaceWith(document.createTextNode(' $'+(a?a.textContent:'')+'$ '))});return fr.textContent.replace(/\$/g,'')}
 return s.toString()}
document.addEventListener('selectionchange',()=>{const t=selText();if(t&&t.trim())LASTSEL={t,at:Date.now()}});
function boardSel(){try{return DEPS.boardText?String(DEPS.boardText()||''):''}catch(e){return''}}
function getSel(){const ta=document.activeElement;if(ta&&/TEXTAREA|INPUT/.test(ta.tagName)&&!C.contains(ta)&&ta.selectionEnd>ta.selectionStart)return ta.value.slice(ta.selectionStart,ta.selectionEnd);
 const t=selText();if(t&&t.trim())return t;const b=boardSel();if(b.trim())return b;if(Date.now()-LASTSEL.at<60000&&LASTSEL.t.trim())return LASTSEL.t;return''}
function sendSel(){const t=getSel();LASTSEL={t:'',at:0};if(!t||!t.trim()){openCalc();showPb(true);const pm=$$('cPm');pm.textContent='Chưa có nội dung nào được chọn. Bôi đen chữ/công thức (hoặc chọn khung chữ, công thức trên bảng) rồi bấm lại, hoặc gõ đề vào ô này.';pm.className='zm zbad';$$('cPt').focus();return}
 try{getSelection().removeAllRanges()}catch(e){}solveText(t)}

/* ---------- chèn vào bảng ---------- */
const boardTex=t=>t.replace(/(\d)\.(\d)/g,'$1{,}$2');
function polyTexC(c,vars){/* c theo bậc cao→thấp (1 biến) */const n=c.length-1;let s='';c.forEach((v,i)=>{const p=n-i;if(Math.abs(v)<1e-15)return;const A=fmt(Math.abs(v)),co=(p>0&&A=='1')?'':A;s+=(v<0?'-':s?'+':'')+co+(p>0?'x'+(p>1?'^{'+p+'}':''):'')});return s||'0'}
function linTex(row,n){let s='';for(let i=0;i<n;i++){const v=row[i];if(Math.abs(v)<1e-15)continue;const A=fmt(Math.abs(v));s+=(v<0?'-':s?'+':'')+(A=='1'?'':A)+'xyzt'[i]}return(s||'0')+'='+fmt(row[n])}
function insertBoard(){let t='';const sc=ST.scr;
 if(sc=='res')t=toksTex(ST.toks)+'='+ST.res.tex;
 else if(sc=='out'&&ST.outBack=='stat')t=ST.lines.join(';\\ ');
 else if(sc=='out'&&ST.outBack=='coef'&&ST.cf){const c=ST.cf,v=c.vals.map(x=>x||0);let head;
  if(c.kind=='sys'){const n=c.n,rows=[];for(let r=0;r<n;r++)rows.push(linTex(v.slice(r*(n+1),(r+1)*(n+1)),n));head='\\begin{cases}'+rows.join('\\\\')+'\\end{cases}'}
  else head=polyTexC(v)+({'>':'>','<':'<','≥':'\\ge ','≤':'\\le '}[c.rel]||'=')+'0';
  t=head+'\\;\\Leftrightarrow\\;'+ST.lines.filter(l=>!/nhỏ nhất|lớn nhất/.test(l)).join(';\\ ')}
 else if(sc=='out')t=toksTex(ST.toks)+'\\;\\Rightarrow\\;'+ST.lines.slice(0,1).join('');
 else if(sc=='tbl'){const R=ST.tb.rows.slice(0,12);t='\\begin{array}{|c|'+R.map(()=>'c').join('|')+'|}\\hline x&'+R.map(r=>fmt(r[0])).join('&')+'\\\\\\hline f(x)='+toksTex(ST.tbF)+'&'+R.map(r=>r[1]==null?'\\times':fmt(r[1])).join('&')+'\\\\\\hline\\end{array}'}
 else if(sc=='edit'&&ST.toks.length)t=toksTex(ST.toks);
 if(!t){flashMsg('Chưa có kết quả để chèn – hãy bấm = trước.');return}
 t=boardTex(t);
 try{DEPS.insert(t);flashMsg('Đã chèn vào bảng (Ctrl+Z để bỏ).')}catch(e){flashMsg('Không chèn được: '+e.message)}}
function flashMsg(t){showPb(true);const pm=$$('cPm');pm.textContent=t;pm.className='zm'}

/* ---------- sự kiện ---------- */
C.addEventListener('pointerdown',e=>{const b=e.target.closest('[data-k]');if(!b)return;e.preventDefault();try{C.focus({preventScroll:true})}catch(er){}if(PLAYING)stopPlay();press(b.dataset.k)});
const KB={'Enter':'EQ','=':'EQ','Backspace':'DEL','Delete':'AC','Escape':'AC','ArrowUp':'UP','ArrowDown':'DOWN','ArrowLeft':'LEFT','ArrowRight':'RIGHT','+':'ADD','-':'SUB','*':'MUL','/':'DIV','.':'DOT',',':'DOT','(':'LP',')':'RP','^':'POW','x':'X','X':'X'};
C.addEventListener('keydown',e=>{if(e.target.tagName=='TEXTAREA'){e.stopPropagation();if(e.key=='Enter'&&!e.shiftKey){e.preventDefault();$$('cPs').click()}return}
 if(e.ctrlKey||e.metaKey||e.altKey)return;let id=/^[0-9]$/.test(e.key)?'K'+e.key:KB[e.key];if(!id)return;e.preventDefault();e.stopPropagation();if(PLAYING)stopPlay();press(id)});
function showPb(on){$$('calcPb').classList.toggle('hide',!on);if(on)requestAnimationFrame(fitIn)}
/* máy tính (kể cả ô đề bài) luôn nằm gọn trong màn hình: đẩy lên, quá cao thì thu nhỏ */
/* G-03 (R4): không đè thanh tiêu đề (chỗ báo "Đã lưu", cao ~56 px): đỉnh máy tính ≥ TOPMIN, thiếu chỗ thì thu nhỏ */
const TOPMIN=()=>{const h=document.querySelector('.topbar,header');const b=h?h.getBoundingClientRect().bottom:0;return Math.max(56,Math.min(120,b+4))};
function fitIn(){let z=+(C.style.zoom||1),r=C.getBoundingClientRect();const T=TOPMIN(),room=innerHeight-T-6;if(r.height>room){z=Math.max(.7,z*room/r.height);C.style.zoom=z;r=C.getBoundingClientRect()}
 if(r.bottom>innerHeight-6)C.style.top=Math.max(T,innerHeight-6-r.height)/z+'px';else if(r.top<T&&r.right>innerWidth-360)C.style.top=T/z+'px'}
$$('cX').onclick=()=>{C.classList.add('hide');bigShow(false)};
$$('cBig').onclick=()=>bigShow(B.classList.contains('hide'));
$$('cGet').onmousedown=e=>e.preventDefault();
$$('cGet').onclick=()=>sendSel();
$$('cIns').onclick=insertBoard;
$$('cRep').onclick=()=>{if(PLAYING){stopPlay();return}if(LASTKEYS){play(LASTKEYS)}else if(ST.toks.length){const k=['AC',...keysOf(ST.toks),'EQ'];LASTKEYS=k;play(k)}};
const zoom=d=>{const z=Math.max(1.15,Math.min(2.2,(+(C.style.zoom||1))+d));/* S4-7: thu nhỏ tối đa tới cỡ mặc định (phím vẫn ≥ 40 px) */C.style.zoom=z;savePos()};$$('cZm').onclick=()=>zoom(-.1);$$('cZp').onclick=()=>zoom(.1);
$$('cPs').onclick=()=>{const t=$$('cPt').value;if(t.trim())solveText(t)};$$('cPc').onclick=()=>showPb(false);
API.open=openCalc;API.toggle=()=>{if(C.classList.contains('hide'))openCalc();else{C.classList.add('hide');bigShow(false)}};API.solve=solveText;
function openCalc(){C.classList.remove('hide');const r=C.getBoundingClientRect();if(r.right<60||r.left>innerWidth-60||r.top>innerHeight-60){C.style.left='auto';C.style.right='22px';C.style.top='86px'}lastH='';draw();fitIn();blinkStart();
 /* S4-10: nhận focus ngay khi mở → gõ "2" là phím 2 của máy tính, không đổi sang Bút 2 (trừ khi đang gõ trong ô chữ khác) */
 /* G-03 (R4): menu ☰ đóng lại SAU khi gọi mở máy tính và trả tiêu điểm về nút menu → lấy lại tiêu điểm ở khung hình kế tiếp */
 const grab=()=>{const ae=document.activeElement;if(C.classList.contains('hide')||C.contains(ae))return;if(!(ae&&/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName))){try{C.focus({preventScroll:true})}catch(e){}}};
 grab();setTimeout(grab,0);requestAnimationFrame(()=>requestAnimationFrame(grab))}
/* ---------- Thống kê một biến (thêm cho smart-board; HinhHocTHCS chưa có chế độ này) ---------- */
function startStat(freq){ST.mode='stat';ST.toks=[];ST.cur=0;ST.scr='stat';ST.sx={rows:[],freq:!!freq,sel:0,col:0};
 caption('Thống kê một biến: nhập từng giá trị rồi bấm =; bấm = ở dòng trống (hoặc AC) để tính các số đặc trưng')}
function statHtml(){const S=ST.sx,R=S.rows,n=4,i0=Math.max(0,Math.min(S.sel-2,R.length+1-n));let h='<table><tr><td class="zh"></td><td class="zh">x</td>'+(S.freq?'<td class="zh">Tần số</td>':'')+'</tr>';
 for(let i=i0;i<Math.min(R.length+1,i0+n);i++){const r=R[i]||[null,null];h+='<tr><td class="zh">'+(i+1)+'</td>';
  for(let c=0;c<(S.freq?2:1);c++){const on=i==S.sel&&c==S.col,ed=on&&ST.toks.length;h+=`<td class="${ed?'zed':on?'zon':''}">${ed?KT(toksTex(ST.toks,ST.cur)):r[c]==null?'':KT(fmt(r[c]))}</td>`}h+='</tr>'}
 return h+'</table>'}
function statAct(a){if(ST.scr!='stat')return false;const S=ST.sx,R=S.rows,cols=S.freq?2:1;
 if(a.startsWith('i:')||a.startsWith('t:')){insTok(a.slice(2));return true}
 const commit=()=>{if(!ST.toks.length)return true;try{const v=evalToks(ST.toks);if(S.sel>=R.length)R.push([S.col==0?v:null,S.col==1?v:1]);else R[S.sel][S.col]=v;ST.toks=[];ST.cur=0;return true}catch(e){setErr(e);ST.prevScr='stat';return false}};
 switch(a){
  case 'DEL':if(ST.toks.length)del();else if(S.sel<R.length)R.splice(S.sel,1);return true;
  case 'AC':if(ST.toks.length){ST.toks=[];ST.cur=0}else statCalc();return true;
  case 'LEFT':case 'RIGHT':if(ST.toks.length){ST.cur=a=='LEFT'?Math.max(0,ST.cur-1):Math.min(ST.toks.length,ST.cur+1);return true}if(cols>1&&commit())S.col=1-S.col;return true;
  case 'UP':if(commit())S.sel=Math.max(0,S.sel-1);return true;
  case 'DOWN':if(commit())S.sel=Math.min(R.length,S.sel+1);return true;
  case 'EQ':if(ST.toks.length){if(!commit())return true;if(S.col==0&&cols>1)S.col=1;else{S.col=0;S.sel=Math.min(R.length,S.sel+1)}return true}
   if(S.sel>=R.length){statCalc();return true}S.sel++;return true}
 return true}
function statCalc(){const S=ST.sx,r=stat1(S.rows.map(x=>x[0]),S.rows.map(x=>x[1]));
 if(!r){setErr(MATH,'Chưa có số liệu: nhập giá trị x rồi bấm =');ST.prevScr='stat';return}
 const L=[],LV=[],add=(t,v)=>{if(v==null)return;L.push(t+'='+fmt(v));LV.push(v)};
 add('\\bar{x}',r.mean);add('\\Sigma x',r.sum);add('\\Sigma x^{2}',r.sum2);add('\\sigma_x',r.sigma);add('s_x',r.s);add('n',r.n);
 add('\\min(x)',r.min);add('Q_1',r.q1);add('\\mathrm{Med}',r.med);add('Q_3',r.q3);add('\\max(x)',r.max);
 if(r.modes.length){L.push('\\text{Mốt: }'+r.modes.map(v=>fmt(v)).join(';\\ '));LV.push(r.modes.length==1?r.modes[0]:null)}
 ST.lines=L;ST.lineV=LV;ST.oi=0;ST.scr='out';ST.outBack='stat';ST.solLines=L}

draw();
}
