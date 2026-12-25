// Hareket animasyonları: tek bir çizim motoru, hareket başına yalnız duruş tanımı.
// Kullanım: <ex-anim n="squat"></ex-anim>  (still: tek kare, yazısız küçük görsel)
// n, HAREKETLER (exercise-info.js) kaydındaki "a" anahtarıdır.
(function(root){
'use strict';
const UA=52, FA=52, TH=76, SH=74, TO=88, D=Math.PI/180;
const lerp=(a,b,p)=>a+(b-a)*p;
const ease=p=>p<.5?2*p*p:1-(2-2*p)**2/2;
const loc=(h,t,x,y)=>[h[0]+x*Math.cos(t*D)-y*Math.sin(t*D), h[1]+x*Math.sin(t*D)+y*Math.cos(t*D)];
const down=(a,b)=>Math.atan2(-(b[0]-a[0]),b[1]-a[1])/D;
const fk=(a,r,l)=>[a[0]-Math.sin(r*D)*l, a[1]+Math.cos(r*D)*l];
const mid=(a,b,p)=>[lerp(a[0],b[0],p),lerp(a[1],b[1],p)];
// İki kemikli ters kinematik; side dirseğin/dizin hangi yana büküleceğini söyler
function ik(a,c,l1,l2,side){
  let dx=c[0]-a[0], dy=c[1]-a[1]; const d=Math.hypot(dx,dy)||.001;
  const m=Math.max(Math.min(d,l1+l2-.01),Math.abs(l1-l2)+.01), x=(l1*l1-l2*l2+m*m)/(2*m), h=Math.sqrt(Math.max(0,l1*l1-x*x));
  dx/=d; dy/=d;
  return {j:[a[0]+dx*x+dy*h*side,a[1]+dy*x-dx*h*side], e:[a[0]+dx*m,a[1]+dy*m]};
}
const shOf=(hip,t)=>loc(hip,t,0,-TO+6);
const hipOf=(sh,t)=>[sh[0]-82*Math.sin(t*D), sh[1]+82*Math.cos(t*D)];

// ── YANDAN DURUŞLAR ── p=0 başlangıç, p=1 hareketin diğer ucu.
// Dönen alanlar: hip,tor,head; ank/ank2 ya da leg/leg2:[uyluk,baldır] açısı;
// hand/hand2 ya da arm/arm2:[üst kol,ön kol] açısı; ft/ft2 ayak, wr bilek açısı; load: yükün yeri.
const POSE={
  squat(p,o){
    const deep=o.deep||0, hip=[lerp(170,121,p),lerp(144,226+deep,p**1.05)];
    const at={back:[-13,-86],smith:[-13,-86],front:[15,-82],goblet:[27,-62],belt:[8,-20],none:[-2,-86]}[o.bar], lim={back:176,smith:176,front:181,goblet:180,belt:168,none:166}[o.bar];
    let lo=-15,hi=75; for(let i=0;i<24;i++){const t=(lo+hi)/2;loc(hip,t,at[0],at[1])[0]<lim?lo=t:hi=t;}
    if(o.bar==='belt') lo=lerp(2,24,p);
    const b=loc(hip,lo,at[0],at[1]), s=shOf(hip,lo);
    const q={hip,tor:lo,head:lo*.35,ank:[168,292],side:1,ua:.8,fa:.72,hand:b,load:b};
    if(o.bar==='front'){q.side=-1;q.hand=[b[0]+4,b[1]-3];}
    if(o.bar==='goblet'){q.side=-1;q.ua=.75;q.fa=.75;}
    if(o.bar==='none'){q.hand=[s[0]+lerp(6,99,p),s[1]+lerp(99,2,p)];q.side=-1;q.ua=q.fa=1;}
    if(o.bar==='belt'){q.hand=[232,176];q.side=-1;q.ua=q.fa=1;q.load=[hip[0]+22,hip[1]+lerp(52,38,p)];}
    return q;
  },
  hack(p){const hip=[lerp(128,163,p),lerp(140,206,p)],tor=-28;return {hip,tor,head:-22,ank:[212,262],ft:-22,hand:loc(hip,tor,20,-88),side:-1,ua:.7,fa:.6,pads:[[...loc(hip,tor,-26,-40),tor,12,112],[...loc(hip,tor,4,-100),tor,34,12]]};},
  sissy(p){const a=lerp(4,56,p),b=lerp(2,40,p),k=[166+SH*Math.sin(a*D),lerp(290,280,p)-SH*Math.cos(a*D)],hip=[k[0]-TH*Math.sin(b*D),k[1]-TH*Math.cos(b*D)];return {hip,tor:-b*.95,head:-b*.5,ank:[166,lerp(290,280,p)],ft:lerp(5,34,p),hand:[262,150],side:-1};},
  lunge(p){const hip=[lerp(150,145,p),lerp(158,217,p)],t=lerp(0,6,p),s=shOf(hip,t);return {hip,tor:t,head:0,ank:[206,292],ank2:[86,278],ft2:44,hand:[s[0]+2,s[1]+102],side:-1};},
  walk(p){const hip=[lerp(118,162,p),lerp(145,216,p)],t=lerp(0,5,p),s=shOf(hip,t);return {hip,tor:t,head:0,ank:[lerp(122,218,p),292-24*Math.sin(Math.PI*p)],ank2:[lerp(118,102,p),lerp(292,279,p)],ft2:lerp(0,44,p),hand:[s[0]+2,s[1]+102],side:-1};},
  back(p,o){const hip=[lerp(186,150,p),lerp(145,216,p)],t=lerp(0,8,p),s=shOf(hip,t);return {hip,tor:t,head:0,ank:[190,292],ank2:[lerp(186,90,p),lerp(292,279,p)-18*Math.sin(Math.PI*p)],ft2:lerp(0,44,p),hand:[s[0]+2,s[1]+102],side:-1};},
  smithLunge(p){const hip=[lerp(150,150,p),lerp(158,217,p)],b=loc(hip,2,-12,-86);return {hip,tor:2,head:0,ank:[206,292],ank2:[86,278],ft2:44,hand:b,load:b,side:1,ua:.8,fa:.72};},
  split(p){const hip=[lerp(158,146,p),lerp(158,222,p)],t=lerp(6,18,p),s=shOf(hip,t);return {hip,tor:t,head:t*.3,ank:[196,292],ank2:[70,228],ft2:128,hand:[s[0]+2,s[1]+102],side:-1};},
  step(p){const hip=[lerp(166,226,p),lerp(148,107,p)],t=lerp(14,2,p),s=shOf(hip,t);return {hip,tor:t,head:0,ank:[230,254],ank2:[lerp(140,222,p),lerp(290,254,p)-10*Math.sin(Math.PI*p)],ft2:lerp(12,0,p),hand:[s[0]+2,s[1]+102],side:-1};},
  hinge(p,o){const deep=o.deep||0,hip=[lerp(160,116+deep,p),lerp(147,160-deep*.6,p)],tor=lerp(2,72+deep,p),s=shOf(hip,tor),x=lerp(180,184,p),y=s[1]+Math.sqrt(Math.max(0,102*102-(x-s[0])**2));return {hip,tor,head:tor*.72,ank:[160,292],hand:[x,y],side:-1,load:[x,y]};},
  dead(p,o){const d=1-p,t=lerp(2,o.rack?42:70,d),x=186,y=lerp(158,o.rack?214:268,d),sx=lerp(168,184,d),sy=y-Math.sqrt(101*101-(x-sx)**2),hip=hipOf([sx,sy],t);return {hip,tor:t,head:t*.6,ank:[164,292],hand:[x,y],load:[x,y],side:-1};},
  morning(p){const hip=[lerp(164,116,p),lerp(145,160,p)],t=lerp(4,70,p),b=loc(hip,t,-13,-85);return {hip,tor:t,head:t*.75,ank:[160,292],hand:b,load:b,side:1,ua:.8,fa:.72};},
  pullthru(p){const hip=[lerp(172,128,p),lerp(147,164,p)],t=lerp(-2,64,p);return {hip,tor:t,head:t*.7,ank:[172,292],hand:[lerp(182,140,p),lerp(166,238,p)],side:-1,load:[lerp(182,140,p),lerp(166,238,p)]};},
  slrdl(p){const hip=[lerp(166,150,p),lerp(145,152,p)],t=lerp(2,76,p),s=shOf(hip,t),h=[lerp(s[0]+4,186,p),s[1]+99];return {hip,tor:t,head:t*.75,ank:[166,292],leg2:[lerp(6,84,p),lerp(16,88,p)],ft2:lerp(16,88,p),hand:h,load:h,side:-1};},
  thrust(p,o){const floor=o.floor,sh=floor?[86,286]:[98,210],t=floor?lerp(-93,-114,p):lerp(-60,-90,p),hip=hipOf(sh,t),b=loc(hip,t,24,-2),q={hip,tor:t,head:floor?-94:lerp(-52,-70,p),ank:[floor?228:256,292],load:b,hand:floor?[187,294]:[b[0]-4,b[1]-6],side:floor?-1:-1,ua:1,fa:1};if(o.one){q.leg2=[lerp(-120,-112,p),lerp(-108,-108,p)];q.ft2=-108;}return q;},
  kickback(p,o){const hip=[150,150],t=26;return {hip,tor:t,head:14,ank2:[150,292],leg:[lerp(-14,46,p),lerp(6,o.pad?70:52,p)],hand:[238,120],side:-1,ft:lerp(6,o.pad?72:56,p)};},
  roman(p){const t=lerp(46,128,p),hip=[168,176];return {hip,tor:t,head:t*.95,ank:[72,284],ft:30,arm:[t-140,t+100],ua:.6,fa:.6};},
  legpress(p,o){const u=[.7,-.714],r=o.calf?147:lerp(147,84,p),hip=[112,232],a=[hip[0]+u[0]*r,hip[1]+u[1]*r];let c=a,ft=-135,pad=[hip[0]+u[0]*(r+18),hip[1]+u[1]*(r+18)];
    if(o.calf){const T=loc(a,-103,18,11);ft=lerp(-154,-103,p);const d=loc([0,0],ft,18,11);c=[T[0]-d[0],T[1]-d[1]];pad=[T[0]+u[0]*6,T[1]+u[1]*6];}
    return {hip,tor:-50,head:-22,ank:c,ft,hand:[128,262],side:-1,pads:[[...pad,-45,o.calf?60:86,10]]};},
  legext(p){const hip=[120,204],k=fk(hip,-88,TH),r=lerp(8,-80,p);return {hip,tor:-10,head:-4,leg:[-88,r],ft:r,hand:[132,216],side:-1,pads:[[...loc(fk(k,r,60),r,13,0),r,13,13,1]]};},
  seatcurl(p){const hip=[120,204],k=fk(hip,-88,TH),r=lerp(-76,20,p);return {hip,tor:lerp(-8,4,p),head:0,leg:[-88,r],ft:r,hand:[196,176],side:-1,pads:[[...loc(fk(k,r,62),r,-13,0),r,13,13,1],[178,182,2,36,10]]};},
  liecurl(p){const hip=[166,212],k=fk(hip,92,TH),r=lerp(86,196,p);return {hip,tor:94,head:80,leg:[92,r],ft:r,hand:[262,262],side:1,pads:[[...loc(fk(k,r,60),r,-13,0),r,13,13,1]]};},
  nordic(p,o){const y=o.up?222:290,k=[118,y],a=lerp(3,o.up?84:66,p),hip=[k[0]+TH*Math.sin(a*D),k[1]-TH*Math.cos(a*D)];return {hip,tor:a,head:a*.85,ank:[46,y],ft:o.up?95:92,hand:loc(hip,a,lerp(30,46,p),lerp(-60,-84,p)),side:-1,ua:.9,fa:.9,ks:1,pads:o.up?[[128,y+18,0,64,16,1]]:[]};},
  calf(p,o){const T=[190,294],f=lerp(-17,30,p),ank=[T[0]-loc([0,0],f,18,11)[0],T[1]-loc([0,0],f,18,11)[1]],lean=o.donkey?lerp(74,90,p):0,hip=o.donkey?[ank[0]-12,ank[1]-147]:[ank[0]+2,ank[1]-149],s=shOf(hip,lean);const q={hip,tor:lean,head:lean*.8,ank,ft:f,side:-1,hand:o.donkey?[262,222]:o.pad?loc(hip,0,26,-88):o.one?[252,128]:[s[0]+2,s[1]+102]};if(o.pad){q.ua=.7;q.fa=.62;q.pads=[[...loc(hip,0,2,-100),0,44,12]];}if(o.one){q.leg2=[4,66];q.ft2=76;}return q;},
  seatcalf(p){const T=[192,292],f=lerp(-14,28,p),d=loc([0,0],f,18,11),ank=[T[0]-d[0],T[1]-d[1]],hip=[102,216],k=ik(hip,ank,TH,SH,1).j;return {hip,tor:2,head:0,ank,ft:f,hand:[k[0]-6,k[1]-26],side:-1,pads:[[k[0]-8,k[1]-19,2,46,12,1]]};},
  bench(p,o){const k=o.k||'flat',hip=k==='flat'?[204,204]:k==='inc'?[178,220]:[196,186],t=k==='flat'?-90:k==='inc'?-52:-106,s=shOf(hip,t);
    const top=k==='inc'?[s[0]+10,s[1]-100]:k==='dec'?[s[0]+16,s[1]-99]:[s[0]-2,s[1]-102];
    const low=o.jm?[s[0]+6,s[1]-38]:k==='inc'?loc(hip,t,27,-72):k==='dec'?loc(hip,t,26,-54):o.close?[s[0]+36,s[1]-26]:[s[0]+24,s[1]-24];
    const h=mid(top,o.db?[low[0]-8,low[1]+6]:low,p),n=o.close||o.jm;
    return {hip,tor:t,head:k==='inc'?-44:k==='dec'?-104:-88,ank:k==='dec'?[270,234]:[k==='inc'?250:262,292],ft:k==='dec'?40:0,hand:h,load:h,side:-1,ua:n?1:lerp(1,.84,p)};},
  skull(p){const hip=[204,204],h=null;return {hip,tor:-90,head:-88,ank:[262,292],arm:[lerp(176,168,p),lerp(180,64,p)]};},
  pullover(p){const hip=[204,204];return {hip,tor:-90,head:-88,ank:[262,292],arm:[lerp(178,106,p),lerp(186,92,p)]};},
  chestpress(p){const hip=[118,218],s=shOf(hip,-6);const h=[s[0]+lerp(40,100,p),s[1]+lerp(26,14,p)];return {hip,tor:-6,head:-2,ank:[206,292],hand:h,side:-1,ua:lerp(.8,1,p),load:h};},
  landmine(p){const hip=[150,146],t=lerp(2,10,p),s=shOf(hip,t),h=[lerp(s[0]+30,s[0]+78,p),lerp(s[1]+6,s[1]-62,p)];return {hip,tor:t,head:0,ank:[172,292],ank2:[120,290],ft2:14,hand:h,load:h,side:-1,hand2:[s[0]+20,s[1]+82]};},
  svend(p){const hip=[160,146],s=shOf(hip,0),h=[s[0]+lerp(30,98,p),s[1]+lerp(24,8,p)];return {hip,tor:0,head:0,ank:[160,292],hand:h,load:h,side:-1,ua:lerp(.85,1,p),fa:lerp(.8,1,p)};},
  pushup(p,o){const kn=o.knee,A=kn?[112,284]:[48,283],L=kn?158:232,sy=lerp(o.fore?241:196,o.fore?240:264,p),e=Math.asin((A[1]-sy)/L),sh=[A[0]+L*Math.cos(e),sy],t=90-e/D,hip=hipOf(sh,t),hx=A[0]+L*Math.cos(Math.asin((A[1]-196)/L))-(o.close?12:4);
    const q={hip,tor:t,head:t*.86,hand:o.fore?[sh[0]+50,292]:[hx,297],side:-1,ua:1,fa:1,flat:!o.fore};
    if(o.fore) q.arm=[0,-90];
    if(kn){q.leg=[90-e/D-0,0];q.leg=[down(hip,A),128];q.ft=140;}else{q.ank=A;q.ft=78;}
    if(o.row){q.hand2=[hx,297];const w=1;q.hand=mid([hx,290],loc(hip,t,34,-40),p);sh[1]=196;const t2=90-Math.asin((A[1]-196)/L)/D;q.tor=t2;q.hip=hipOf([hx+4,196],t2);q.head=t2*.86;q.hand=mid([hx,288],loc(q.hip,t2,22,-34),p);q.flat=0;}
    if(o.load) q.load=loc(q.hip,q.tor,-24,-56);
    return q;},
  pike(p){const hip=[lerp(150,162,p),lerp(158,170,p)],t=lerp(132,140,p);return {hip,tor:t,head:t+12,ank:[72,288],ft:30,hand:[256,298],side:-1,flat:1};},
  dip(p){const t=lerp(8,30,p),sh=[lerp(170,184,p),lerp(76,128,p)],hip=hipOf(sh,t);return {hip,tor:t,head:t*.6,leg:[lerp(-6,0,p),lerp(66,76,p)],ft:lerp(80,96,p),hand:[166,178],side:-1};},
  benchdip(p){const sh=[lerp(108,122,p),lerp(114,166,p)],hip=[lerp(136,140,p),lerp(192,246,p)],t=down(hip,sh)-180;return {hip,tor:-Math.atan2(hip[0]-sh[0],hip[1]-sh[1])/D,head:0,ank:[270,290],ft:-24,hand:[104,214],side:-1};},
  pullup(p,o){const sh=[lerp(164,160,p),lerp(112,58,p)],t=lerp(-3,-13,p),hip=hipOf(sh,t);return {hip,tor:t,head:lerp(-14,-20,p),leg:[-10,78],ft:92,hand:[170,12],side:-1,ua:o.chin?1:lerp(1,.8,p),fa:lerp(1,.94,p),load:[hip[0]+8,hip[1]+46]};},
  invrow(p){const sh=[lerp(104,112,p),lerp(249,186,p)],t=lerp(-88,-68,p);return {hip:hipOf(sh,t),tor:t,head:t+6,ank:[262,290],ft:-14,hand:[106,146],side:-1,ua:lerp(1,.8,p),fa:lerp(1,.9,p)};},
  pulldown(p,o){const hip=[146,208],tor=lerp(-3,-14,p),h=[lerp(168,163,p),lerp(26,120,p)],q={hip,tor,head:lerp(-10,-6,p),ank:[214,292],hand:h,side:-1,ua:lerp(1,.88,p),fa:lerp(1,.95,p),load:h};if(o.one)q.hand2=[190,196];if(o.neutral){q.ua=1;}return q;},
  straightarm(p){const hip=[132,150],t=lerp(26,12,p);return {hip,tor:t,head:t*.4,ank:[138,292],arm:[lerp(-118,-14,p),lerp(-126,-20,p)]};},
  cablerow(p){const hip=[108,228],t=lerp(10,-6,p),s=shOf(hip,t),h=mid([s[0]+99,s[1]+24],[hip[0]+34,hip[1]-46],p);return {hip,tor:t,head:0,ank:[238,250],ft:-52,hand:h,load:h,side:-1};},
  // Dirsekler açık çekiş: üst kol yana açıldığı için yandan kısalmış görünür
  flarerow(p){const hip=[108,228],t=lerp(8,-8,p),s=shOf(hip,t),h=mid([s[0]+88,s[1]+48],[s[0]+32,s[1]-12],p);return {hip,tor:t,head:-2,ank:[238,250],ft:-52,hand:h,load:h,side:-1,ua:lerp(1,.66,p),fa:lerp(1,.9,p)};},
  wraise(p){return {hip:[104,220],tor:lerp(42,38,p),head:lerp(30,22,p),ank:[176,292],arm:[lerp(-8,56,p),lerp(-10,-110,p)],ua:lerp(1,.78,p),fa:lerp(1,.94,p)};},
  // Kollar öndeyken uzun, yana açılınca izleyene doğru kısalır
  yanaac(p,o){const hip=o.sit?[122,220]:[140,146],t=o.sit?6:3,s=shOf(hip,t);return {hip,tor:t,head:0,ank:o.sit?[196,292]:[158,292],...(o.sit?{}:{ank2:[126,290]}),hand:mid([s[0]+101,s[1]+4],[s[0]-6,s[1]+20],p),load:mid([s[0]+101,s[1]+4],[s[0]-6,s[1]+20],p),side:-1,ua:lerp(1,.3,p**1.5),fa:lerp(1,.34,p**1.5)};},
  yanshrug(p){return {hip:[150,146],tor:0,head:0,ank:[150,292],arm:[2,-6],shUp:lerp(0,10,p)};},
  csrow(p){const hip=[128,176],t=48,s=shOf(hip,t),h=mid([s[0]+6,s[1]+101],[s[0]-22,s[1]+56],p);return {hip,tor:t,head:40,ank:[86,290],ft:14,ank2:[72,290],ft2:14,hand:h,load:h,side:-1,ua:lerp(1,.9,p)};},
  bentrow(p,o){const hip=[o.land?118:122,o.land?172:164],t=o.t||54,s=shOf(hip,t),h=mid([s[0]+4,s[1]+101],o.one?[s[0]-34,s[1]+44]:[s[0]-20,s[1]+52],p),q={hip,tor:t,head:t*.65,ank:[o.land?146:152,292],hand:h,load:h,side:-1,ua:lerp(1,.92,p)};if(o.one)q.hand2=o.bench?[s[0]+30,226]:[178,206];if(o.bench){q.ank2=[60,224];q.ft2=100;q.leg2=[24,92];}return q;},
  facepull(p){const hip=[118,148],t=lerp(-2,-7,p),s=shOf(hip,t),h=mid([s[0]+100,s[1]-22],[s[0]+34,s[1]-30],p);return {hip,tor:t,head:0,ank:[136,292],ank2:[96,290],hand:h,load:h,side:-1,ua:lerp(1,.62,p),fa:lerp(1,.8,p)};},
  ohp(p,o){const st=!o.seat,hip=st?[168,146]:[150,218],t=st?lerp(-3,2,p):-4,s=shOf(hip,t),h=mid([s[0]+(o.db?14:24),s[1]-(o.db?22:8)],[s[0]+3,s[1]-101],p);return {hip,tor:t,head:0,ank:st?[168,292]:[226,292],hand:h,load:h,side:-1,ua:lerp(.72,1,p),fa:lerp(o.db?.9:.8,1,p)};},
  frontraise(p){return {hip:[160,146],tor:lerp(0,-3,p),head:0,ank:[160,292],arm:[lerp(-4,-88,p),lerp(-12,-94,p)],arm2:[-3,-10]};},
  curl(p,o){
    const u=o.u||[0,-10],f=o.f||[-8,-142],arm=[lerp(u[0],u[1],p),lerp(f[0],f[1],p)];
    const b={stand:{hip:[160,146],tor:lerp(1,-2,p),ank:[160,292]},inc:{hip:[172,222],tor:-42,head:-30,ank:[244,292]},preach:{hip:[108,222],tor:16,ank:[190,292]},spider:{hip:[128,176],tor:48,head:40,ank:[86,290],ft:14},conc:{hip:[112,222],tor:38,head:34,ank:[196,292]}}[o.pos||'stand'];
    const q={head:0,...b,arm}; if(o.one)q.arm2=o.pos==='conc'?[-46,-62]:[0,-8]; return q;},
  press(p,o){const t=o.t===undefined?10:o.t,h=o.hip||[150,148],q={hip:h,tor:t,head:t*.4,ank:o.seat?[h[0]+82,292]:[h[0]+4,292],arm:[lerp(o.u[0],o.u[1],p),lerp(o.f[0],o.f[1],p)]};if(o.split){q.ank=[h[0]+34,292];q.ank2=[h[0]-34,290];q.ft2=14;}if(o.one)q.arm2=o.arm2||[4,-60];return q;},
  wrist(p,o){const hip=[104,220],t=34,e=1;return {hip,tor:t,head:24,ank:[184,292],arm:[-2,-88],wr:o.rev?lerp(46,-42,p):lerp(-48+90-88,-60-0,p)*0+lerp(44,-50,p)};},
  wtwist(p){return {hip:[160,146],tor:0,head:0,ank:[160,292],arm:[2,-88],turn:Math.cos(p*Math.PI)};},
  roller(p){return {hip:[150,146],tor:-3,head:0,ank:[150,292],arm:[-84,-88],wr:Math.sin(p*Math.PI*6)*24,drop:lerp(150,40,p)};},
  carry(p){const s=Math.cos(p*Math.PI),hip=[168,146+2*Math.abs(s)];const f=x=>[168+x*42,292-(Math.abs(x)<.95?6*(1-Math.abs(x)):0)];return {hip,tor:2,head:0,ank:f(s),ank2:f(-s),ft:s<0?-s*26:0,ft2:s>0?s*26:0,arm:[0,-4],arm2:[0,-4]};},
  hang(p){const sh=[170,118+3*p],hip=hipOf(sh,0);return {hip,tor:0,head:-6,leg:[-6,84],ft:96,hand:[172,14],side:-1};},
  cablecrunch(p){const hip=[136,220],t=lerp(16,78,p),s=shOf(hip,t);return {hip,tor:t,head:t+14,leg:[-6,96],ft:110,hand:loc(hip,t,18,-104),load:loc(hip,t,18,-104),side:-1,ua:.62,fa:.7};},
  machcrunch(p){const hip=[134,218],t=lerp(-8,40,p);return {hip,tor:t,head:t*1.1,ank:[214,290],hand:loc(hip,t,14,-112),side:-1,ua:.6,fa:.66,pads:[[...loc(hip,t,24,-66),t,14,38,1]]};},
  crunch(p,o){const hip=o.dec?[182,206]:[176,288],t=o.dec?lerp(-112,-30,p):lerp(-92,-58,p),s=shOf(hip,t);return {hip,tor:t,head:t+(o.dec?6:lerp(0,16,p)),ank:o.dec?[276,254]:[250,292],ft:o.dec?30:0,hand:o.dec?loc(hip,t,22,-62):loc(hip,t,4,-108),load:loc(hip,t,26,-62),side:o.dec?-1:-1,ua:o.dec?.7:.6,fa:o.dec?.55:.6};},
  legraise(p,o){const sh=[164,112],t=lerp(0,o.t||-10,p),hip=hipOf(sh,t);return {hip,tor:t,head:-4,leg:[lerp(-2,-o.a,p),lerp(6,o.knee?-8:-o.a-4,p)],ft:lerp(30,o.knee?10:-o.a,p),hand:[170,10],side:-1};},
  dragon(p){const e=lerp(72,8,p),sh=[112,216],hip=[sh[0]+82*Math.cos(e*D),sh[1]-82*Math.sin(e*D)];return {hip,tor:-90-e,head:-92,leg:[-90-e,-90-e],ft:-60-e,hand:[70,214],side:1,ua:.62,fa:.62};},
  rollout(p){const hip=[lerp(112,150,p),lerp(218,250,p)],t=lerp(58,84,p);return {hip,tor:t,head:t*.8,leg:[down(hip,[96,290]),94],ft:110,hand:[lerp(204,322,p),284],load:[lerp(204,322,p),288],side:-1};},
  deadbug(p){return {hip:[176,286],tor:-91,head:-92,leg:[-172,-90],leg2:[lerp(-172,-98,p),lerp(-90,-96,p)],ft:-90,ft2:-96,arm:[lerp(180,98,p),lerp(180,96,p)],arm2:[180,180]};},
  superman(p){const t=lerp(90,74,p);return {hip:[156,286],tor:t,head:lerp(86,66,p),leg:[lerp(90,102,p),lerp(90,106,p)],ft:150,arm:[lerp(-90,-106,p),lerp(-90,-110,p)]};},
  neck(p,o){return o.ext?{hip:[182,204],tor:92,head:lerp(134,78,p),leg:[88,92],ft:134,hand:[238,284],side:1}:{hip:[212,204],tor:-90,head:lerp(-122,-66,p),ank:[268,292],hand:[196,190],side:-1,ua:.8,fa:.8};},
};

// ── ÖNDEN / ARKADAN DURUŞLAR ── arm: sağ kolun açısı (negatif dışa), öbür kol aynası.
// hand: omuz hizasından [dx,dy], gövde ortasına göre.
const FRONT={
  raise(p,o){const a=lerp(o.from===undefined?-8:o.from,-86,p),q={arm:[a,a-6]};if(o.one)q.arm2=o.lean?[-96,-96]:[-4,-26];if(o.lean)q.tilt=12;return q;},
  // Kollar yatay düzlemde açılıp kapanır: ph yana göre öne açı, yh elin başta/sonda dikey kayması
  fly(p,o){const y={mid:[0,6],low:[62,-34],high:[-48,62]}[o.d||'mid'],q={ph:lerp(4,92,p),yh:lerp(y[0],y[1],p)};if(o.rev)q.ph=lerp(92,4,p);if(o.one){q.ph=lerp(4,112,p);q.hand2=[34,84];}return {...q,...(o.sit?SIT:{}),...(o.lie?LIE:{})};},
  reardelt(p,o){return {ph:lerp(o.cross?106:90,2,p),yh:0};},
  bentraise(p){const a=lerp(-4,-82,p);return {arm:[a,a-6],sc:.46,headDy:20,hipY:158,over:1};},
  // egik: gövde izleyene doğru eğik, baş gövdenin önünde çizilir
  wraise(p){return {...SIT,egik:1,sc:lerp(.74,.78,p),headDy:12,arm:[lerp(-9,-52,p),lerp(-5,-166,p)],us:lerp(1,.96,p)};},
  // Eller barda sabit aralıkta; bar bel hizasından boyun altına çıkar, dirsekler yana açılır
  flarerow(p){return {...SIT,hipY:224,kneeDx:38,ankS:[36,290],el:[lerp(-24,-70,p),lerp(.72,1,p)],hand:[60,lerp(66,-5,p)]};},
  upright(p){return {el:[lerp(-10,-98,p),lerp(1,.8,p)],hand:mid([22,101],[28,24],p)};},
  sumo(p){return {hipY:lerp(158,214,p),ankDx:66,ths:lerp(1,.92,p),hand:[4,lerp(97,97,p)],fs:1,es:1};},
  abduct(p){const k=lerp(16,64,p);return {...SIT,kneeDx:k,ankS:[lerp(16,52,p),292],arm:[-14,8],pads:1};},
  curtsy(p){return {hipY:lerp(150,204,p),hipDx:lerp(0,-4,p),ankDx:20,ths:lerp(1,.9,p),cross:[lerp(-20,64,p),lerp(292,280,p)],hand:[14,34],fs:.62,es:1};},
  arnold(p){return {...SIT,arm:[lerp(8,-172,p),lerp(-186,-184,p)],us:lerp(.7,1,p)};},
  shrug(p){return {arm:[-5,-3],shUp:lerp(0,15,p)};},
  pinch(p){return {arm:[-7,-4],shUp:lerp(0,2,p)};},
  twist(p){const s=lerp(-1,1,p),y=62-8*Math.cos(p*Math.PI*2);return {...SIT,hipY:276,kneeUp:1,hand:[s*46+4,y],hand2w:[s*46-4,y],twist:s,fs:.86,es:1,sc:.92};},
  neckside(p){return {...SIT,headTilt:lerp(-24,24,p),arm:[-10,6]};},
};
const SIT={hipY:214,seat:1}, LIE={hipY:204,seat:1,ankS:[30,262],lie:1};

// ── ANİMASYON LİSTESİ ──
// [görünüş, duruş, ayar, yük, aksesuar, kaslar(1 ana, .5 yardımcı), önce kalkış mı, iki aşamanın yazısı]
// yük: plate, small, db (uçtan), dbn (boydan), cable:[x,y], rod:[x,y], disc, kb, chain, wheel, roll
const S='s',F='f',B='b';
const PRESS={chest:1,tri:.55,delt:.55}, SQ={quad:1,glute:1,ham:.45,erec:.45}, HINGE={ham:1,glute:1,erec:.5,lats:.3}, ROW={mid:1,lats:1,bi:.5,rd:.5}, PULL={lats:1,bi:.55,mid:.4}, OHP={delt:1,tri:.55,side:.6};
const cSQ=['Kalçanı geriye al, kontrollü in','Topuktan iterek kalk'], cHI=['Kalçanı geriye it, sırt düz','Kalçanı öne iterek kalk'], cPR=['Göğsüne kontrollü indir','Nefes vererek yukarı it'], cCU=['Dirsek sabit, ağırlığı kaldır','Yavaşça indir'], cTR=['Dirsek sabit, kolunu uzat','Yavaşça geri dön'], cRO=['Dirseğini geriye çek','Kollarını yavaşça uzat'], cLU=['Dik gövdeyle aşağı in','Ön topuktan iterek kalk'], cRA=['Dirsekten yana kaldır','Yavaşça indir'], cFL=['Kollarını önde birleştir','Göğsün gerilene kadar aç'];
const LIST={
  squat:[S,'squat',{bar:'back'},'plate','',SQ,0,cSQ],
  frontsquat:[S,'squat',{bar:'front'},'plate','',{quad:1,glute:.6,erec:.45,abs:.4},0,['Dirsekler yukarıda, dik in','Topuktan iterek kalk']],
  goblet:[S,'squat',{bar:'goblet'},'dbn','',{quad:1,glute:.7,abs:.4},0,['Ağırlık göğüste, dik in','Topuktan iterek kalk']],
  bwsquat:[S,'squat',{bar:'none'},'','',{quad:1,glute:.8},0,cSQ],
  beltsquat:[S,'squat',{bar:'belt'},'disc','belt',{quad:1,glute:.6},0,['Dik gövdeyle in','Topuktan iterek kalk']],
  smithsquat:[S,'squat',{bar:'smith'},'plate','smith',SQ,0,cSQ],
  hack:[S,'hack',{},'','hack',{quad:1,glute:.5},0,['Sırtın pedde, tam aşağı in','Platformu iterek kalk']],
  sissy:[S,'sissy',{},'','post',{quad:1},0,['Dizler öne, gövde geriye','Uylukla kendini geri çek']],
  splitsquat:[S,'split',{},'db','benchback',{glute:1,quad:.8,ham:.3},0,cLU],
  lunge:[S,'walk',{},'db','',{glute:1,quad:1,ham:.3},0,['Uzun adım at ve in','Ön topuktan it, diğer adıma geç']],
  revlunge:[S,'back',{},'db','',{glute:1,quad:.8,ham:.3},0,['Geriye adım at ve in','Ön topuktan iterek kalk']],
  smithlunge:[S,'smithLunge',{},'plate','smithl',{glute:1,quad:.7,ham:.3},0,cLU],
  stepup:[S,'step',{},'db','box',{glute:1,quad:.7},1,['Üstteki topuktan iterek çık','Kontrollü in']],
  rdl:[S,'hinge',{},'plate','',HINGE,0,cHI],
  dbrdl:[S,'hinge',{},'db','',HINGE,0,cHI],
  stiff:[S,'hinge',{deep:9},'plate','',{ham:1,glute:.6,erec:.5},0,['Dizler hafif bükük, kalçadan katlan','Kalçanı öne iterek kalk']],
  deadlift:[S,'dead',{},'plate','',{glute:1,ham:1,erec:.7,quad:.4,lats:.4,traps:.4},1,['Yeri it, bar bacağa yakın kalk','Kalçanı geriye alıp barı indir']],
  rackpull:[S,'dead',{rack:1},'plate','pins',{erec:1,glute:.8,traps:.6,lats:.5},1,['Kalçanı öne iterek kalk','Barı pimlere kontrollü indir']],
  goodmorning:[S,'morning',{},'plate','',{ham:1,glute:.7,erec:.7},0,cHI],
  pullthrough:[S,'pullthru',{},'cable:16,272','',{glute:1,ham:.8,erec:.3},0,['Kalçanı kabloya doğru geriye it','Kalçanı öne it ve sık']],
  slrdl:[S,'slrdl',{},'db','',{ham:1,glute:.8,erec:.4},0,['Arka bacağın gövdenle birlikte uzansın','Kalçanı öne iterek dön']],
  hipthrust:[S,'thrust',{},'plate','thrustbench',{glute:1,ham:.45},1,['Kalçanı kaldır, tepede sık','Kontrollü indir']],
  slhipthrust:[S,'thrust',{one:1},'','thrustbench',{glute:1,ham:.45},1,['Tek bacakla kalçanı kaldır','Kontrollü indir']],
  bridge:[S,'thrust',{floor:1},'','mat',{glute:1,ham:.4},1,['Topuktan it, kalçanı kaldır','Yavaşça indir']],
  slbridge:[S,'thrust',{floor:1,one:1},'','mat',{glute:1,ham:.45},1,['Tek topuktan it, kalçanı kaldır','Yavaşça indir']],
  kickback:[S,'kickback',{},'legcable:300,286','post2',{glute:1,ham:.35},1,['Bacağını geriye it ve sık','Kontrollü öne getir']],
  mkickback:[S,'kickback',{pad:1},'','kickmach',{glute:1,ham:.35},1,['Platformu topukla geriye it','Kontrollü geri dön']],
  roman:[S,'roman',{},'','roman',{glute:1,erec:.8,ham:.6},0,['Sırt düz, kalçadan in','Gövden bacaklarınla hizalanınca dur']],
  legpress:[S,'legpress',{},'','legpress',{quad:1,glute:.8},0,['Dizlerini göğsüne doğru indir','Topuktan iterek uzat']],
  lpcalf:[S,'legpress',{calf:1},'','legpress',{calf:1},1,['Parmak ucuyla platformu it','Topuğunu geriye bırak, gerin']],
  legext:[S,'legext',{},'','legmach',{quad:1},1,['Dizini uzat, tepede sık','Yavaşça indir']],
  seatcurl:[S,'seatcurl',{},'','legmach',{ham:1,calf:.3},1,['Topuğunu altına doğru çek','Yavaşça uzat']],
  liecurl:[S,'liecurl',{},'','flatlong',{ham:1,calf:.3},1,['Topuğunu kalçana çek','Yavaşça uzat']],
  nordic:[S,'nordic',{},'','nordic',{ham:1,glute:.4},0,['Düz gövdeyle yavaşça öne in','Ellerinle hafif it, geri çek']],
  ghr:[S,'nordic',{up:1},'','ghr',{ham:1,glute:.7},0,['Düz gövdeyle öne in','Arka bacağınla kendini kaldır']],
  calf:[S,'calf',{},'db','block',{calf:1},1,['Parmak ucuna yüksel, sık','Topuğunu basamağın altına indir']],
  calfm:[S,'calf',{pad:1},'','block',{calf:1},1,['Parmak ucuna yüksel, sık','Topuğunu basamağın altına indir']],
  slcalf:[S,'calf',{one:1},'','blockwall',{calf:1},1,['Tek ayakla yüksel, sık','Topuğunu yavaşça indir']],
  donkey:[S,'calf',{donkey:1},'','blockbench',{calf:1},1,['Parmak ucuna yüksel, sık','Topuğunu yavaşça indir']],
  seatcalf:[S,'seatcalf',{},'','seatcalf',{calf:1},1,['Dizlerini topuktan yükselt','Topuğunu yavaşça indir']],
  bench:[S,'bench',{},'plate','flat',PRESS,0,cPR],
  dbbench:[S,'bench',{db:1},'db','flat',PRESS,0,cPR],
  smithbench:[S,'bench',{},'plate','flatsmith',PRESS,0,cPR],
  incline:[S,'bench',{k:'inc'},'plate','inc',{chest:1,delt:.7,tri:.5},0,['Üst göğsüne kontrollü indir','Nefes vererek yukarı it']],
  dbincline:[S,'bench',{k:'inc',db:1},'db','inc',{chest:1,delt:.7,tri:.5},0,['Üst göğsün yanına kontrollü indir','Yukarı it']],
  decline:[S,'bench',{k:'dec'},'plate','dec',PRESS,0,['Alt göğsüne kontrollü indir','Yukarı it']],
  dbdecline:[S,'bench',{k:'dec',db:1},'db','dec',PRESS,0,['Alt göğsün yanına kontrollü indir','Yukarı it']],
  closebench:[S,'bench',{close:1},'plate','flat',{tri:1,chest:.6,delt:.4},0,['Dirsekler gövdeye yakın, indir','Kolunu uzatarak it']],
  jm:[S,'bench',{jm:1},'plate','flat',{tri:1,chest:.3},0,['Barı boynuna doğru indir','Dirsekten iterek uzat']],
  skull:[S,'skull',{},'small','flat',{tri:1},0,['Üst kol sabit, alnına indir','Dirsekten uzat']],
  pullover:[S,'pullover',{},'dbn','flat',{lats:1,chest:.6,tri:.3},0,['Başının arkasına yavaşça indir','Göğsünün üstüne geri çek']],
  chestpress:[S,'chestpress',{},'lever:226,232','seatback',PRESS,1,['Kolları öne it','Göğsün gerilene kadar geri gel']],
  landmine:[S,'landmine',{},'rod:324,296','',{chest:1,delt:.8,tri:.5},1,['Öne ve yukarı it','Omzuna kontrollü indir']],
  svend:[S,'svend',{},'thin','',{chest:1,delt:.5},1,['Diski sıkarak öne uzat','Sıkmayı bırakmadan geri çek']],
  pushup:[S,'pushup',{},'','',{chest:1,tri:.6,delt:.5,abs:.3},0,['Düz gövdeyle göğsünü indir','Yeri iterek kalk']],
  wpushup:[S,'pushup',{load:1},'disc','',{chest:1,tri:.6,delt:.5,abs:.3},0,['Düz gövdeyle göğsünü indir','Yeri iterek kalk']],
  cgpushup:[S,'pushup',{close:1},'','',{tri:1,chest:.6,delt:.4},0,['Dirsekler gövdeye yakın, in','Yeri iterek kalk']],
  kneepushup:[S,'pushup',{knee:1},'','mat2',{chest:1,tri:.6,delt:.5},0,['Diz üstünde göğsünü indir','Yeri iterek kalk']],
  pike:[S,'pike',{},'','',{delt:1,tri:.6},0,['Başını ellerinin önüne indir','Yeri iterek kalk']],
  dip:[S,'dip',{},'','dipbars',{chest:1,tri:.8,delt:.5},0,['Hafif öne eğil, kontrollü in','Kollarını uzatarak kalk']],
  wdip:[S,'dip',{},'chain','dipbars',{chest:1,tri:.8,delt:.5},0,['Hafif öne eğil, kontrollü in','Kollarını uzatarak kalk']],
  benchdip:[S,'benchdip',{},'','benchleft',{tri:1,delt:.4,chest:.3},0,['Dirsekleri geriye bükerek in','Kollarını uzatarak kalk']],
  pullup:[S,'pullup',{},'','bar',PULL,1,['Göğsünü bara doğru çek','Kolların uzayana kadar in']],
  wpullup:[S,'pullup',{},'chain','bar',PULL,1,['Göğsünü bara doğru çek','Kolların uzayana kadar in']],
  chinup:[S,'pullup',{chin:1},'','bar',{lats:1,bi:.8,mid:.4},1,['Çenen barı geçene kadar çek','Kolların uzayana kadar in']],
  invrow:[S,'invrow',{},'','lowbar',ROW,1,['Göğsünü bara çek, gövde düz','Kollarını yavaşça uzat']],
  pulldown:[S,'pulldown',{},'cable:170,6','pulldown',PULL,1,['Barı üst göğsüne çek','Kollarını yavaşça uzat']],
  npulldown:[S,'pulldown',{neutral:1},'cable:170,6','pulldown',PULL,1,['Tutacağı üst göğsüne çek','Kollarını yavaşça uzat']],
  slpulldown:[S,'pulldown',{one:1,neutral:1},'cable:170,6','pulldown',PULL,1,['Dirseğini kalçana doğru çek','Kolunu yavaşça uzat']],
  straightarm:[S,'straightarm',{},'cable:300,14','tower',{lats:1,tri:.3},1,['Düz kolla barı uyluğuna çek','Yavaşça yukarı bırak']],
  cablerow:[S,'cablerow',{},'cable:322,196','rowmach',ROW,1,['Dirseğini geriye çek, göğüs dik','Kollarını yavaşça uzat']],
  csrow:[S,'csrow',{},'dbn','csbench',ROW,1,cRO],
  bbrow:[S,'bentrow',{},'plate','',{...ROW,erec:.5},1,['Barı karnına çek','Yavaşça indir']],
  dbrow:[S,'bentrow',{one:1,bench:1,t:74},'dbn','rowbench',{lats:1,mid:.8,bi:.5,rd:.4},1,['Dirseğini kalçana doğru çek','Yavaşça indir']],
  tbar:[S,'bentrow',{land:1,t:48},'rod:28,298','',{...ROW,erec:.4},1,['Tutacağı karnına çek','Yavaşça indir']],
  meadows:[S,'bentrow',{one:1,t:60},'rod:326,298','',{lats:1,mid:.8,bi:.4,rd:.5},1,['Dirseğini geniş tut, geriye çek','Yavaşça indir, gerin']],
  renegade:[S,'pushup',{row:1},'dbn','',{mid:1,lats:.7,abs:.7,bi:.4},1,['Kalça sabit, dirseğini çek','Kontrollü yere bırak']],
  flarerow:[S,'flarerow',{},'cable:322,262','rowmach',{rd:1,mid:.7,traps:.5,bi:.3},1,['Barı boynunun altına çek, dirsekler yanda','Kollarını yavaşça uzat']],
  wraise:[S,'wraise',{},'db','stool',{rd:1,mid:.6,traps:.4},1,['Dirseklerini yana aç, kollarınla W yap','Yavaşça indir']],
  facepull:[S,'facepull',{},'cable:322,40','tower',{rd:1,traps:.6,mid:.6},1,['İpi yüzüne çek, dirsekler geniş','Yavaşça uzat']],
  ohp:[S,'ohp',{},'plate','',OHP,1,['Barı başının üstüne it','Köprücük hizasına indir']],
  bbseatohp:[S,'ohp',{seat:1},'plate','seatback2',OHP,1,['Başının üstüne it','Çene hizasına indir']],
  dbohp:[S,'ohp',{seat:1,db:1},'db','seatback2',OHP,1,['Başının üstüne it','Kulak hizasına indir']],
  mohp:[S,'ohp',{seat:1,db:1},'lever:96,120','seatback2',OHP,1,['Kolları yukarı it','Kulak hizasına indir']],
  frontraise:[S,'frontraise',{},'db','',{delt:1},1,['Omuz hizasına kadar kaldır','Yavaşça indir']],
  curl:[S,'curl',{},'small','',{bi:1,fore:.4},1,cCU],
  dbcurl:[S,'curl',{},'db','',{bi:1,fore:.4},1,cCU],
  hammer:[S,'curl',{},'dbn','',{bi:.9,fore:1},1,['Avuçlar birbirine bakar, kaldır','Yavaşça indir']],
  revcurl:[S,'curl',{f:[-8,-128]},'small','',{fore:1,bi:.5},1,['Avuç aşağıda, dirsek sabit, kaldır','Yavaşça indir']],
  dragcurl:[S,'curl',{u:[2,40],f:[-6,-96]},'small','',{bi:1},1,['Dirsek geriye, barı gövdene sürt','Aynı yoldan indir']],
  cablecurl:[S,'curl',{},'cable:300,292','tower',{bi:1,fore:.4},1,cCU],
  bayesian:[S,'curl',{u:[34,16],f:[24,-122],one:1},'cable:20,284','towerl',{bi:1},1,['Dirsek geride, elini öne kıvır','Yavaşça geri bırak, gerin']],
  waiter:[S,'curl',{},'dbv','',{bi:1},1,cCU],
  inccurl:[S,'curl',{pos:'inc',u:[4,0],f:[-2,-134]},'db','inc',{bi:1},1,['Üst kol yere dik, kıvır','Tam uzayana kadar indir']],
  preacher:[S,'curl',{pos:'preach',u:[-52,-52],f:[-56,-158]},'small','preacher',{bi:1},1,['Kolun pedde, kıvır','Yavaşça uzat']],
  spider:[S,'curl',{pos:'spider',u:[0,0],f:[-4,-126]},'small','csbench',{bi:1},1,['Üst kol yere dik, kıvır','Yavaşça uzat']],
  concentration:[S,'curl',{pos:'conc',u:[-14,-14],f:[-10,-132],one:1},'db','stool',{bi:1},1,['Dirsek uylukta sabit, kıvır','Yavaşça uzat']],
  pushdown:[S,'press',{u:[2,-2],f:[-116,-8]},'cable:262,8','tower',{tri:1},1,cTR],
  onepushdown:[S,'press',{u:[2,-2],f:[-116,-8],one:1},'cable:262,8','tower',{tri:1},1,cTR],
  ohext:[S,'press',{u:[-172,-176],f:[-282,-180],t:0,seat:1,hip:[146,218]},'dbn','seatback2',{tri:1},1,['Dirsek sabit, yukarı uzat','Başının arkasına yavaşça indir']],
  ohcable:[S,'press',{u:[-142,-142],f:[-248,-146],t:26,split:1,hip:[158,152]},'cable:18,150','towerl',{tri:1},1,['Dirsek sabit, öne uzat','Başının arkasına yavaşça dön']],
  dbkick:[S,'press',{u:[74,78],f:[-10,82],t:68,hip:[132,166],one:1,arm2:[-10,-30]},'db','',{tri:1,rd:.3},1,['Üst kol gövdeye paralel, uzat','Yavaşça geri bük']],
  wristcurl:[S,'wrist',{},'small','stool',{fore:1},1,['Bileğini yukarı kıvır','Yavaşça indir']],
  revwrist:[S,'wrist',{rev:1},'small','stool',{fore:1},1,['Elinin sırtını yukarı kaldır','Yavaşça indir']],
  wristtwist:[S,'wtwist',{},'turn','',{fore:1},0,['Ön kolunu yavaşça içe çevir','Yavaşça dışa çevir']],
  roller:[S,'roller',{},'roll','',{fore:1,delt:.4},1,['Çubuğu çevirerek ağırlığı kaldır','Kontrollü geri sar']],
  carry:[S,'carry',{},'dbn','',{fore:1,traps:.7,abs:.4},2,['Omuzlar geride, kısa adımlarla yürü','Omuzlar geride, kısa adımlarla yürü']],
  hang:[S,'hang',{},'','bar',{fore:1,lats:.4},2,['Bara asıl, omuzlarını gevşet','Nefes al, tutuşunu koru']],
  cablecrunch:[S,'cablecrunch',{},'cable:246,6','towermat',{abs:1},1,['Göğsünü kalçana doğru kıvır','Yavaşça doğrul']],
  machcrunch:[S,'machcrunch',{},'','seatback',{abs:1},1,['Göğsünü kalçana doğru kıvır','Yavaşça geri dön']],
  crunch:[S,'crunch',{},'','mat',{abs:1},1,['Kürek kemiklerini yerden kaldır','Yavaşça indir']],
  declinesitup:[S,'crunch',{dec:1},'disc','decsit',{abs:1},1,['Karnını sıkarak doğrul','Yavaşça geri yat']],
  legraise:[S,'legraise',{a:92},'','bar',{abs:1,quad:.3},1,['Bacaklarını yere paralel kaldır','Sallanmadan indir']],
  kneeraise:[S,'legraise',{a:98,knee:1},'','bar',{abs:1,quad:.3},1,['Dizlerini göğsüne çek','Sallanmadan indir']],
  t2b:[S,'legraise',{a:158,t:-30},'','bar',{abs:1,lats:.4,quad:.3},1,['Ayaklarını bara değdir','Sallanmadan indir']],
  dragon:[S,'dragon',{},'','flatlong2',{abs:1,lats:.4},0,['Gövdeni düz tut, yavaşça indir','Tek parça halinde kaldır']],
  rollout:[S,'rollout',{},'wheel','mat2',{abs:1,lats:.5},0,['Bel düz, öne doğru uzan','Karnını sıkarak geri çek']],
  plank:[S,'pushup',{fore:1},'','',{abs:1,delt:.4,glute:.3},2,['Baş, kalça ve topuk aynı çizgide','Nefes al, karnını sıkı tut']],
  deadbug:[S,'deadbug',{},'','mat',{abs:1},0,['Zıt kol ve bacağı uzat, bel yerde','Ortaya dön, taraf değiştir']],
  superman:[S,'superman',{},'','mat',{erec:1,glute:.8,mid:.5},1,['Göğsünü ve bacaklarını kaldır','Yavaşça indir']],
  neckflex:[S,'neck',{},'','flat',{neck:1},1,['Çeneni göğsüne getir','Yavaşça indir']],
  neckext:[S,'neck',{ext:1},'','flatp',{neck:1,traps:.5},1,['Başını yukarı kaldır','Yavaşça indir']],
  latraise:[F,'raise',{},'db','',{side:1,traps:.3},1,cRA],
  leanraise:[F,'raise',{from:12,one:1,lean:1},'fcable:16,290','fpost',{side:1},1,cRA],
  cableraise:[F,'raise',{from:14,one:1},'fcable:16,290','ftower',{side:1,traps:.3},1,cRA],
  cablefly:[F,'fly',{},'fcable2:12,60','ftowers',{chest:1,delt:.4},1,cFL],
  lowfly:[F,'fly',{d:'low'},'fcable2:12,292','ftowers',{chest:1,delt:.6},1,['Aşağıdan çene hizasına çek','Göğsün gerilene kadar aç']],
  highfly:[F,'fly',{d:'high'},'fcable2:12,20','ftowers',{chest:1},1,['Yukarıdan kalça hizasına çek','Göğsün gerilene kadar aç']],
  onefly:[F,'fly',{one:1},'fcable:328,60','ftowerr',{chest:1,delt:.4},1,['Elini karşı göğsüne çapraz çek','Göğsün gerilene kadar aç']],
  pecdeck:[F,'fly',{sit:1},'fpads','fseat',{chest:1,delt:.3},1,cFL],
  dbfly:[F,'fly',{lie:1},'dbn','fbench',{chest:1,delt:.4},0,['Dirsek hafif bükük, kollarını aç','Kucaklar gibi yukarıda birleştir']],
  revpecdeck:[S,'yanaac',{sit:1},'grip','revpec',{rd:1,mid:.6,traps:.3},1,['Kollarını geriye aç','Yavaşça öne getir']],
  reardelt:[S,'yanaac',{},'cable:150,70','yandirek',{rd:1,mid:.6},1,['Kollarını çaprazdan geriye aç','Yavaşça öne getir']],
  bentraise:[F,'bentraise',{},'db','',{rd:1,mid:.5},1,['Gövde öne eğik, kollarını yana aç','Yavaşça indir']],
  upright:[F,'upright',{},'fbar','',{side:1,traps:.8,bi:.3},1,['Dirseklerini omuz hizasına kaldır','Yavaşça indir']],
  sumo:[F,'sumo',{},'kb','',{glute:1,quad:1,add:.8},0,['Dizler ayak ucu yönünde, in','Topuktan iterek kalk']],
  abduction:[F,'abduct',{},'','fseat',{gmed:1},1,['Dizlerini dışa doğru aç','Yavaşça kapat']],
  curtsy:[F,'curtsy',{},'','',{gmed:1,glute:1,quad:.7},0,['Bacağını arkadan çapraz at, in','Ön topuktan iterek kalk']],
  arnold:[F,'arnold',{},'db','fseat',{delt:1,side:.8,tri:.4},1,['Avuçlarını çevirerek yukarı it','Çevirerek göğüs önüne indir']],
  shrug:[S,'yanshrug',{},'dbn','',{traps:1,fore:.4},1,['Omuzlarını kulağına doğru kaldır','Yavaşça indir']],
  bbshrug:[F,'shrug',{},'fbar','',{traps:1,fore:.4},1,['Omuzlarını kulağına doğru kaldır','Yavaşça indir']],
  pinch:[F,'pinch',{},'fdisc','',{fore:1},2,['Diskleri parmaklarınla sıkıştır','Omuzlar geride, tutmaya devam et']],
  twist:[F,'twist',{},'disc','mat',{obl:1,abs:.8},3,['Gövdeni bir yana çevir','Diğer yana çevir']],
  neckside:[F,'neckside',{},'','fseat',{neck:1},3,['Kulağını omzuna yaklaştır','Diğer yana yavaşça geç']],
};
const KAS={quad:'Ön bacak',ham:'Arka bacak',calf:'Baldır',glute:'Kalça',gmed:'Yan kalça',add:'İç bacak',chest:'Göğüs',lats:'Kanat',mid:'Orta sırt',traps:'Trapez',erec:'Bel',abs:'Karın',obl:'Yan karın',delt:'Ön omuz',side:'Yan omuz',rd:'Arka omuz',bi:'Pazı',tri:'Arka kol',fore:'Ön kol',neck:'Boyun'};

// ── ÇİZİM ──
function blob(p){const n=p.length,g=i=>p[(i+n)%n],r=v=>Math.round(v*10)/10;let d=`M${g(0)}`;for(let i=0;i<n;i++){const a=g(i-1),b=g(i),c=g(i+1),e=g(i+2);d+=`C${r(b[0]+(c[0]-a[0])/6)} ${r(b[1]+(c[1]-a[1])/6)} ${r(c[0]-(e[0]-b[0])/6)} ${r(c[1]-(e[1]-b[1])/6)} ${c[0]} ${c[1]}`;}return d+'Z';}
const mir=a=>[...a,...a.slice().reverse().map(([x,y])=>[-x,y])], flip=a=>a.map(([x,y])=>[-x,y]);
const PARTS={
  thigh:{b:[[-13,-6],[0,-12],[13,-6],[17,14],[16,36],[11,60],[9,76],[0,84],[-8,77],[-10,60],[-14,36],[-16,14]],quad:[[7,2],[14,10],[16,30],[13,50],[8,66],[4,60],[3,38],[3,16]],ham:[[-10,10],[-3,16],[-2,40],[-4,62],[-8,68],[-11,54],[-14,34],[-14,18]]},
  shank:{b:[[-8,-4],[0,-9],[8,-3],[9,12],[7,36],[5,62],[4,76],[-4,77],[-6,60],[-11,38],[-14,20],[-12,6]],calf:[[-9,6],[-3,12],[-3,30],[-6,46],[-10,36],[-12,20]]},
  foot:{b:[[-11,1],[-6,-8],[5,-9],[14,-1],[27,4],[31,10],[27,13],[0,13],[-12,13],[-14,7]]},
  torso:{b:[[-13,6],[0,12],[12,6],[14,-10],[12,-30],[17,-52],[20,-68],[14,-84],[6,-94],[-6,-95],[-14,-86],[-19,-68],[-16,-46],[-10,-26],[-13,-10]],
    chest:[[4,-84],[13,-82],[18,-70],[16,-58],[7,-54],[1,-62],[0,-74]],lats:[[-6,-70],[-3,-54],[-5,-36],[-9,-28],[-13,-42],[-15,-54]],mid:[[-12,-84],[-7,-80],[-7,-68],[-13,-56],[-17,-62],[-17,-74]],
    traps:[[-5,-95],[3,-93],[0,-88],[-8,-84],[-13,-85]],erec:[[-9,-44],[-4,-40],[-3,-14],[-8,-6],[-11,-16],[-9,-28]],abs:[[6,-50],[13,-46],[11,-28],[11,-8],[5,-4],[4,-26]]},
  glute:{b:[[-17,-10],[-6,-16],[6,-10],[8,4],[0,15],[-13,13],[-20,2]],glute:[[-15,-8],[-6,-13],[2,-6],[3,5],[-3,12],[-12,10],[-18,2]]},
  upper:{b:[[-9,-4],[0,-11],[9,-5],[11,8],[9,26],[7,44],[4,56],[-4,57],[-7,46],[-10,28],[-11,10]],delt:[[1,-9],[8,-4],[9,8],[4,18],[1,14]],rd:[[-1,-9],[-1,14],[-4,17],[-9,8],[-8,-3]],bi:[[2,18],[8,16],[8,30],[5,44],[1,38]],tri:[[-3,18],[-9,14],[-9,30],[-6,46],[-2,38]]},
  fore:{b:[[-6,-3],[0,-7],[7,-2],[8,10],[5,30],[4,42],[-4,42],[-6,26],[-8,10]],fore:[[-4,0],[3,0],[6,10],[3,28],[0,36],[-3,26],[-6,10]]},
  hand:{b:[[-4,-3],[4,-3],[6,6],[5,14],[1,17],[-3,15],[-5,6]]},
  head:{b:[[-8,4],[-8,-6],[-13,-16],[-15,-28],[-9,-40],[3,-43],[13,-37],[15,-27],[18,-20],[15,-15],[14,-8],[6,-5],[6,4]],neck:[[-6,3],[-6,-7],[4,-6],[5,3]],hair:[[-13,-15],[-16,-28],[-9,-41],[4,-44],[14,-36],[4,-34],[-3,-27],[-6,-17]]},
  // önden
  ftorso:{b:mir([[0,-96],[9,-95],[24,-88],[31,-80],[31,-66],[27,-48],[21,-30],[22,-12],[26,2],[20,12],[0,14]]),
    chest:[[3,-80],[14,-82],[26,-76],[27,-66],[20,-58],[8,-56],[2,-60]],abs:mir([[0,-53],[7,-52],[9,-38],[8,-18],[4,-3],[0,0]]),obl:[[12,-50],[22,-50],[19,-32],[19,-14],[22,-4],[12,-10],[11,-30]],trapsf:[[6,-94],[24,-88],[14,-86],[5,-88]]},
  btorso:{b:mir([[0,-96],[9,-95],[24,-88],[31,-80],[31,-66],[27,-48],[21,-30],[22,-12],[26,2],[20,12],[0,14]]),
    traps:mir([[0,-95],[8,-93],[24,-87],[12,-80],[5,-62],[0,-50]]),mid:[[7,-76],[20,-80],[24,-70],[14,-62],[7,-60]],lats:[[10,-58],[25,-66],[26,-50],[19,-32],[9,-22],[5,-36]],erec:mir([[0,-42],[4,-34],[7,-16],[6,-4],[0,-2]]),glute:[[2,-2],[14,-6],[24,2],[20,12],[4,13]]},
  fhead:{b:mir([[0,-46],[9,-43],[14,-33],[13,-20],[7,-10],[7,4],[0,5]]),neck:mir([[0,-8],[5,-7],[6,3],[0,4]]),hair:mir([[0,-48],[10,-45],[15,-34],[14,-27],[9,-36],[0,-38]])},
  bhead:{b:mir([[0,-46],[9,-43],[14,-33],[13,-20],[7,-10],[7,4],[0,5]]),hair:mir([[0,-48],[10,-45],[15,-34],[13,-20],[7,-13],[0,-12]])},
  fupper:{b:[[-8,-4],[1,-11],[10,-6],[12,8],[9,28],[6,46],[4,56],[-4,56],[-6,44],[-8,26],[-9,8]],side:[[1,-10],[9,-5],[11,8],[7,20],[3,10]],delt:[[0,-9],[2,10],[-2,18],[-7,8],[-7,-3]],bi:[[-4,18],[4,18],[5,34],[1,46],[-4,34]]},
  bupper:{b:[[-8,-4],[1,-11],[10,-6],[12,8],[9,28],[6,46],[4,56],[-4,56],[-6,44],[-8,26],[-9,8]],rd:[[0,-9],[8,-5],[9,8],[3,18],[-5,8],[-7,-3]],tri:[[-5,16],[6,16],[6,34],[0,46],[-4,32]]},
  fthigh:{b:[[-13,0],[-4,-10],[8,-10],[15,4],[16,24],[11,56],[9,76],[0,82],[-9,76],[-10,56],[-14,28]],quad:[[-6,6],[6,2],[12,16],[10,44],[5,66],[-4,66],[-7,44],[-8,20]],add:[[-12,4],[-8,8],[-8,34],[-11,36],[-14,20]],gmed:[[6,-9],[14,2],[15,18],[10,12]]},
  fshank:{b:[[-9,-4],[0,-9],[9,-4],[11,14],[8,40],[5,74],[-5,74],[-7,42],[-10,14]],calf:[[-9,6],[-5,8],[-5,30],[-8,28]]},
  bfoot:{b:[[-6,-8],[6,-8],[8,4],[7,12],[-7,12],[-8,4]]},
  ffoot:{b:[[-7,-6],[7,-6],[12,8],[12,14],[-8,14],[-9,6]]},
};
const NS='http://www.w3.org/2000/svg';
function el(p,t,a){const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);if(p)p.append(e);return e;}
const rect=(g,x,y,w,h,r,f)=>el(g,'rect',{x,y,width:w,height:h,rx:r,fill:f||'var(--xa-pad)'});
const line=(g,d,w,c)=>el(g,'path',{d,fill:'none',stroke:c||'var(--xa-g2)','stroke-width':w||7,'stroke-linecap':'round','stroke-linejoin':'round'});
const slab=(g,x,y,a,w,h,f)=>{const e=rect(g,-w/2,-h/2,w,h,Math.min(w,h)/2.2,f);e.setAttribute('transform',`translate(${x} ${y}) rotate(${a})`);return e;};
const GEAR={
  belt:g=>{line(g,'M232 305V176H214');},smith:g=>{line(g,'M176 305V-4',5);},smithl:g=>{line(g,'M138 305V-4',5);},
  hack:g=>{line(g,'M70 96L196 305M196 305H286',7);slab(g,236,276,-22,74,12);},post:g=>line(g,'M262 305V120'),post2:g=>line(g,'M246 305V96M300 305V40'),
  kickmach:g=>{line(g,'M246 305V96M246 200H150');rect(g,150,194,40,10,5);},
  benchback:g=>{line(g,'M44 250V305M92 250V305');rect(g,30,238,78,13,6);},box:g=>rect(g,188,267,104,38,5),
  pins:g=>line(g,'M224 305V60M224 250H150',6),thrustbench:g=>{line(g,'M64 238V305M114 238V305');rect(g,48,226,80,13,6);},mat:g=>rect(g,24,299,300,7,3),mat2:g=>rect(g,30,299,130,7,3),
  roman:g=>{line(g,'M168 210V305M60 305H210M64 290L150 214',7);slab(g,152,208,-46,46,16);},
  legpress:g=>{line(g,'M96 262V305M60 305H250L300 60',7);slab(g,62,206,-50+90,96,13);slab(g,116,254,8,62,12);},
  legmach:g=>{line(g,'M130 222V305M100 305H200M196 206V250',7);rect(g,92,220,104,12,6);slab(g,96,166,-10,12,92);},
  flatlong:g=>{line(g,'M110 240V305M240 240V305');rect(g,86,226,196,13,6);},flatlong2:g=>{line(g,'M80 244V305M206 244V305');rect(g,56,230,180,13,6);},
  nordic:g=>{rect(g,30,299,150,7,3);line(g,'M34 305V268H58',7);slab(g,56,272,0,24,14);},ghr:g=>{line(g,'M128 244V305M40 305H190M40 305V200',7);slab(g,46,210,90,30,14);},
  block:g=>rect(g,178,296,74,10,3),blockwall:g=>{rect(g,178,296,74,10,3);line(g,'M262 305V60',8);},blockbench:g=>{rect(g,178,296,60,10,3);line(g,'M268 240V305');rect(g,244,228,66,13,6);},
  seatcalf:g=>{line(g,'M104 246V305M80 305H240M230 305V210',7);rect(g,70,232,80,12,6);rect(g,180,300,60,7,3);},
  flat:g=>{rect(g,62,219,158,13,6);line(g,'M84 232V305M200 232V305');},flatp:g=>{rect(g,40,220,186,13,6);line(g,'M70 233V305M200 233V305');},flatsmith:g=>{line(g,'M133 305V-4',5);GEAR.flat(g);},
  inc:g=>{line(g,'M140 214V305M190 246V305M110 305H214',7);slab(g,132,184,-52+90,130,13);rect(g,150,236,62,12,6);},
  dec:g=>{line(g,'M100 226V305M210 206V305M80 305H290M276 305V214',7);slab(g,152,210,-15,170,13);slab(g,276,222,0,20,16);},
  seatback:g=>{line(g,'M110 246V305M80 305H180',7);rect(g,78,232,84,12,6);slab(g,86,172,-6,13,116);},seatback2:g=>{line(g,'M140 246V305M110 305H200',7);rect(g,108,232,86,12,6);slab(g,120,176,-4,13,104);},
  dipbars:g=>{line(g,'M150 184H236M226 184V305',8);},benchleft:g=>{line(g,'M52 234V305M108 234V305');rect(g,36,220,84,13,6);},
  bar:g=>{line(g,'M250 305V12H160',7);},lowbar:g=>line(g,'M60 305V146H106',7),
  pulldown:g=>{line(g,'M282 305V6H170',9);line(g,'M150 226V305M120 303H180');rect(g,116,222,70,12,6);line(g,'M203 193H282',6);},
  revpec:g=>{line(g,'M122 240V305M80 305H290M282 305V60',7);rect(g,80,232,84,12,6);line(g,'M170 176H282',6);slab(g,164,168,4,14,78);},yandirek:g=>line(g,'M150 305V4',8),
  tower:g=>line(g,'M306 305V4M262 6H306',8),towerl:g=>line(g,'M18 305V4',8),towermat:g=>{line(g,'M296 305V4H246',8);rect(g,60,299,140,7,3);},
  rowmach:g=>{line(g,'M110 250V305M80 305H290M322 305V150',7);rect(g,68,242,92,12,6);slab(g,262,244,-62,64,10);},
  csbench:g=>{line(g,'M186 168V305M140 305H236',7);slab(g,184,163,-42,120,13);},rowbench:g=>{line(g,'M76 252V305M226 252V305');rect(g,52,238,200,13,6);},
  preacher:g=>{line(g,'M110 246V305M80 305H220M184 200V305',7);rect(g,76,234,70,12,6);slab(g,180,182,42,78,13);},stool:g=>{line(g,'M90 246V305M126 246V305');rect(g,64,234,84,12,6);},
  decsit:g=>{line(g,'M110 246V305M226 220V305M90 305H290M284 305V222',7);slab(g,166,232,-20,176,13);slab(g,278,240,0,22,14);},
  fpost:g=>line(g,'M16 305V4M60 305V20',8),ftower:g=>line(g,'M16 305V4',8),ftowerr:g=>line(g,'M328 305V4',8),ftowers:g=>line(g,'M12 305V4M328 305V4',8),
  fseat:g=>{line(g,'M170 240V305M130 305H210',8);rect(g,142,100,56,116,10);rect(g,128,226,84,16,8);},fseatb:g=>{line(g,'M170 240V305M130 305H210',8);rect(g,128,226,84,16,8);},
  fbench:g=>{rect(g,140,22,60,200,14);},
};
const FRONTGEAR={pulldown:g=>el(g,'circle',{cx:203,cy:193,r:11,fill:'var(--xa-pad)',stroke:'var(--xa-g2)','stroke-width':2}),bar:g=>el(g,'circle',{cx:170,cy:12,r:7,fill:'var(--xa-g2)',stroke:'var(--xa-e)','stroke-width':1.5}),lowbar:g=>el(g,'circle',{cx:106,cy:146,r:7,fill:'var(--xa-g2)',stroke:'var(--xa-e)','stroke-width':1.5}),dipbars:g=>el(g,'circle',{cx:166,cy:182,r:6,fill:'var(--xa-g2)',stroke:'var(--xa-e)','stroke-width':1.5})};
function drawLoad(g,k){
  const gr='var(--xa-g)',g2='var(--xa-g2)',e='var(--xa-e)';
  if(k==='plate'||k==='small'){const r=k==='plate'?36:22;el(g,'circle',{r,fill:gr});el(g,'circle',{r:r*.8,fill:'none',stroke:g2,'stroke-width':2});el(g,'circle',{r:r*.3,fill:g2});}
  else if(k==='db'){el(g,'path',{d:'M-13 -7L-7 -13H7L13 -7V7L7 13H-7L-13 7Z',fill:gr,stroke:g2,'stroke-width':1.5});el(g,'circle',{r:4,fill:g2});}
  else if(k==='dbn'||k==='dbv'||k==='turn'){rect(g,-12,-3,24,6,3,g2);rect(g,-24,-12,13,24,4,gr);rect(g,11,-12,13,24,4,gr);}
  else if(k==='disc'||k==='fdisc'){el(g,'circle',{r:19,fill:gr,stroke:g2,'stroke-width':2});el(g,'circle',{r:5,fill:g2});}
  else if(k==='thin'){rect(g,-4,-20,8,40,3,gr);}
  else if(k==='kb'){el(g,'path',{d:'M-9 6C-12 -10 12 -10 9 6',fill:'none',stroke:gr,'stroke-width':5});el(g,'circle',{cy:18,r:15,fill:gr});}
  else if(k==='chain'){line(g,'M0 -34V-8',2.5,g2);el(g,'circle',{cy:8,r:19,fill:gr,stroke:g2,'stroke-width':2});}
  else if(k==='wheel'){el(g,'circle',{r:16,fill:gr,stroke:g2,'stroke-width':3});el(g,'circle',{r:4,fill:g2});}
  else if(k==='grip'){el(g,'circle',{r:5,fill:g2,stroke:e,'stroke-width':1.5});}
}
let uid=0;
function defs(){
  if(document.getElementById('xaDefs')) return;
  const s=el(document.body,'svg',{id:'xaDefs',width:0,height:0,'aria-hidden':'true',style:'position:absolute'});
  s.innerHTML='<defs><linearGradient id="xan" x1="1" x2="0"><stop offset="0" stop-color="var(--xa-b1)"/><stop offset="1" stop-color="var(--xa-b2)"/></linearGradient><linearGradient id="xaf" x1="1" x2="0"><stop offset="0" stop-color="var(--xa-f1)"/><stop offset="1" stop-color="var(--xa-f2)"/></linearGradient></defs>';
}
function part(rootG,name,far,mus,hot){
  const g=el(rootG,'g',{}),q=PARTS[name];
  el(g,'path',{d:blob(q.b),fill:`url(#${far?'xaf':'xan'})`,stroke:'var(--xa-e)','stroke-width':.8});
  if(q.hair) el(g,'path',{d:blob(q.hair),fill:'var(--xa-e)'});
  if(name==='bhead') [-1,1].forEach(s=>el(g,'ellipse',{cx:s*14.5,cy:-25,rx:3,ry:5.5,fill:'var(--xa-b1)',stroke:'var(--xa-e)','stroke-width':.8}));
  for(const k in q) if(k!=='b'&&k!=='hair'){
    const key=k==='trapsf'?'traps':k, s=mus[key], both=name==='ftorso'||name==='btorso';
    const shapes=both&&!q[k].some(v=>v[0]<0)?[q[k],flip(q[k])]:[q[k]];
    shapes.forEach(sh=>{const e=el(g,'path',{d:blob(sh),fill:s?'var(--xa-a)':'var(--xa-b1)',opacity:s?1:far?.12:.28}); if(s) hot.push([e,far?s*.55:s]);});
  }
  // Sırt olduğu bir bakışta anlaşılsın: omurga ve kürek kemiği çizgileri
  if(name==='btorso') el(g,'path',{d:'M0 -88V4M-8 -78C-7 -66 -10 -58 -19 -52M8 -78C7 -66 10 -58 19 -52M-9 2C-6 7 -3 9 0 10C3 9 6 7 9 2',fill:'none',stroke:'var(--xa-e)','stroke-width':1.6,'stroke-linecap':'round',opacity:.75});
  return {g,at(x,y,a,sy=1,sx=1){g.setAttribute('transform',`translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${a.toFixed(2)}) scale(${sx} ${sy.toFixed(3)})`);}};
}
function buildSide(svg,x,hot){
  const [,pn,o,load='',gear,mus]=x, [kind,pt]=load.split(':'), P=(n,f)=>part(svg,n,f,mus,hot), from=pt?pt.split(',').map(Number):null;
  if(gear) GEAR[gear](el(svg,'g',{}));
  const isCable=kind==='cable'||kind==='legcable', rope=(isCable||kind==='rod'||kind==='lever')&&el(svg,'line',{x1:from[0],y1:from[1],stroke:kind==='cable'||kind==='legcable'?'var(--xa-g2)':'var(--xa-g)','stroke-width':isCable?2.5:8,'stroke-linecap':'round'});
  if(isCable) el(svg,'circle',{cx:from[0],cy:from[1],r:7,fill:'var(--xa-g)'});
  const lk=kind==='rod'?'small':isCable||kind==='lever'?'grip':kind==='roll'?'grip':kind;
  const behind=['plate','small','rod','disc','chain'].includes(kind), nPad=(POSE[pn](0,o).pads||[]);
  const padG=nPad.map(()=>null), mkPad=(i,g)=>{const [, , ,w,h]=nPad[i];padG[i]=rect(g,-w/2,-h/2,w,h,Math.min(w,h)/2.2);};
  nPad.forEach((q,i)=>{if(!q[5])mkPad(i,svg);});
  const two=['db','dbn','dbv'].includes(kind)&&!o.one&&o.bar!=='goblet'&&pn!=='pullover'&&pn!=='press'&&pn!=='slrdl'&&!o.row, l2=two&&el(svg,'g',{opacity:.75}); if(l2) drawLoad(l2,lk);
  const l1=lk&&el(null,'g',{}); if(l1){drawLoad(l1,lk); if(behind) svg.append(l1);}
  const string=kind==='roll'&&line(svg,'',2.5); const rollD=string&&el(svg,'g',{}); if(rollD) drawLoad(rollD,'disc');
  const Fr={up:P('upper',1),fo:P('fore',1),ha:P('hand',1),th:P('thigh',1),sh:P('shank',1),ft:P('foot',1)}, hd=P('head'), N={sh:P('shank'),ft:P('foot')}, to=P('torso'), gl=P('glute'); N.th=P('thigh');
  nPad.forEach((q,i)=>{if(q[5])mkPad(i,svg);});
  if(FRONTGEAR[gear]) FRONTGEAR[gear](el(svg,'g',{}));
  if(l1&&!behind&&!['db','dbn','dbv'].includes(kind)) svg.append(l1);
  N.up=P('upper');N.fo=P('fore');
  if(l1&&!behind&&['db','dbn','dbv','turn'].includes(kind)) svg.append(l1);
  N.ha=P('hand');
  const tip=behind&&kind!=='disc'&&kind!=='chain'?el(svg,'circle',{r:5.5,fill:'var(--xa-g2)',stroke:'var(--xa-e)','stroke-width':1.5}):null;
  return p=>{
    const q=POSE[pn](p,o), sh=shOf(q.hip,q.tor); if(q.shUp) sh[1]-=q.shUp; const ua=q.ua||1, fa=q.fa||1;
    const leg=(L,ang,ank,ft,off)=>{const h=[q.hip[0]+off*.4,q.hip[1]];let k,e;if(ang){k=fk(h,ang[0],TH);e=fk(k,ang[1],SH);}else{const r=ik(h,[ank[0]+off,ank[1]],TH,SH,q.ks||1);k=r.j;e=r.e;}L.th.at(...h,down(h,k));L.sh.at(...k,down(k,e));L.ft.at(...e,ft||0);return {k,e};};
    const has2=q.leg2||q.ank2;
    leg(Fr,q.leg2||(q.ank2?null:q.leg),q.ank2||q.ank,has2?q.ft2:q.ft,has2?3:8);
    const k=leg(N,q.leg,q.ank,q.ft,0);
    to.at(...q.hip,q.tor); gl.at(q.hip[0],q.hip[1],q.tor*.5+down(q.hip,k.k)*.5);
    const n=loc(q.hip,q.tor,0,-TO-3); hd.at(...n,q.head||0);
    const arm=(L,ang,hand,off)=>{const a=[sh[0]+off,sh[1]];let e,w;if(ang){e=fk(a,ang[0],UA*ua);w=fk(e,ang[1],FA*fa);}else{const r=ik(a,[hand[0]+off*.3,hand[1]],UA*ua,FA*fa,q.side);e=r.j;w=r.e;}const r2=down(e,w);L.up.at(...a,down(a,e),ua);L.fo.at(...e,r2,fa);const wa=fk(e,r2,FA*fa-9);L.ha.at(...wa,r2+(q.flat?-80:0)+(q.wr||0));return {w,r:r2+(q.wr||0),h:q.wr?fk(wa,r2+q.wr,10):w};};
    const f=arm(Fr,q.arm2||(q.hand2?null:q.arm),q.hand2||q.hand,q.arm2||q.hand2?1:4), a=arm(N,q.arm,q.hand,0);
    const L=q.load&&!['db','dbn','dbv'].includes(kind)||o.bar==='goblet'?q.load:a.h;
    if(kind==='chain'){const c=[q.hip[0]+10,q.hip[1]+44];l1.setAttribute('transform',`translate(${c})`);}
    else if(l1){const rot=kind==='dbn'?(o.bar==='goblet'?90:pn==='curl'?a.r:pn==='bentrow'||pn==='csrow'||o.row||pn==='carry'?0:pn==='pullover'||pn==='press'?a.r+90:0):kind==='dbv'?a.r+90:0;l1.setAttribute('transform',`translate(${L[0].toFixed(2)} ${L[1].toFixed(2)}) rotate(${rot.toFixed(1)})${kind==='turn'?` scale(${Math.max(.42,Math.abs(q.turn))} 1)`:''}`);}
    if(l2) l2.setAttribute('transform',`translate(${f.h[0].toFixed(2)} ${f.h[1].toFixed(2)}) rotate(${kind==='dbn'?(pn==='curl'?f.r:0):kind==='dbv'?f.r+90:0})`);
    if(rope){const T=kind==='legcable'?k.e:L;rope.setAttribute('x2',T[0]);rope.setAttribute('y2',T[1]);if(kind==='legcable')l1.setAttribute('transform',`translate(${T})`);}
    if(tip) tip.setAttribute('transform',`translate(${kind==='rod'||!q.load?a.h:q.load})`);
    if(string){string.setAttribute('d',`M${a.h[0]} ${a.h[1]}V${a.h[1]+q.drop}`);rollD.setAttribute('transform',`translate(${a.h[0]} ${a.h[1]+q.drop+16})`);}
    (q.pads||[]).forEach((d,i)=>padG[i].setAttribute('transform',`translate(${d[0].toFixed(2)} ${d[1].toFixed(2)}) rotate(${d[2]})`));
  };
}
function buildFront(svg,x,hot){
  const [view,pn,o,load='',gear,mus,, ,extra]=x, [kind,pt]=load.split(':'), back=view===B, P=(n,f)=>part(svg,n,f,mus,hot), from=pt?pt.split(',').map(Number):null, base=[170,150];
  const q0={...FRONT[pn](0,o),...extra}, legsFront=q0.seat, seatOver=back&&legsFront;
  if(gear&&!seatOver) GEAR[gear](el(svg,'g',{}));
  const T=back||q0.over?'btorso':'ftorso', U=back||q0.over?'bupper':'fupper';
  const cab=/^f(cable|cross)/.test(kind)?[0,1].map(()=>el(svg,'line',{stroke:'var(--xa-g2)','stroke-width':2.5})):[];
  const mkLeg=far=>({th:P('fthigh',far),sh:P('fshank',far),ft:P(back?'bfoot':'ffoot',far)}), mkArm=()=>({up:P(U),fo:P('fore'),ha:P('hand')});
  let LG=null, to, hd, over=q0.over, lg2=pn==='curtsy'?mkLeg(1):null;
  let AR=null; const itemG=el(null,'g',{}); const mkBar=()=>{const g=el(svg,'g',{});if(kind==='fcbar')rect(g,-92,-3.5,184,7,3.5,'var(--xa-g)');else{rect(g,-86,-3,172,6,3,'var(--xa-g2)');[-1,1].forEach(s=>rect(g,s*86-7,-26,14,52,5,'var(--xa-g)'));}return g;};
  let barG=null; if(back&&q0.ph!==undefined){AR=[mkArm(),mkArm()];svg.append(itemG);}
  if(back&&legsFront) LG=[mkLeg(1),mkLeg(1)];
  if(!legsFront) LG=[mkLeg(),lg2||mkLeg()];
  if(over){to=P(T);hd=P('bhead');}else{hd=back||q0.egik?null:P('fhead');to=P(T);if(!hd)hd=P(back?'bhead':'fhead');}
  if(!LG) LG=[mkLeg(),mkLeg()];
  if(seatOver) GEAR[gear](el(svg,'g',{}));
  if(kind==='fbar'||kind==='fcbar') barG=mkBar();
  if(!AR){AR=[mkArm(),mkArm()];svg.append(itemG);} const items=[];
  if(['db','dbn','kb','disc','fdisc','fpads'].includes(kind)||cab.length){const n=(kind==='kb'||kind==='disc')?1:2;for(let i=0;i<n;i++){const g=el(itemG,'g',{});if(kind==='fpads')rect(g,-7,-34,14,44,6);else drawLoad(g,cab.length?'grip':kind);items.push(g);}}
  const kp=q0.pads?[0,1].map(()=>rect(svg,-7,-16,14,32,6)):[];
  return p=>{
    const q={...FRONT[pn](p,o),...extra}, hip=[base[0]+(q.hipDx||0),q.hipY||base[1]], tl=q.tilt||0, sc=q.sc||1, up=q.shUp||0;
    to.at(...hip,tl,sc,1-.12*Math.abs(q.twist||0));
    const nk=loc(hip,tl,(q.twist||0)*3,-91*sc-up*.0); hd.at(nk[0],nk[1]+(q.headDy||0)*(1-0),(q.headTilt||0)+tl*.3);
    const tips=[];
    [1,-1].forEach((s,i)=>{
      const h=[hip[0]+s*14,hip[1]+2], A=LG[i]; let k,e,ts=1,ss=1;
      if(q.lie){A.th.g.style.display=A.sh.g.style.display=A.ft.g.style.display='';}
      if(q.seat){const kd=q.kneeDx||20,ky=q.kneeUp?hip[1]-4:hip[1]+16;k=[hip[0]+s*(q.kneeUp?24:kd),q.kneeUp?hip[1]-32:ky];e=q.ankS?[hip[0]+s*q.ankS[0],q.ankS[1]]:[hip[0]+s*(q.kneeUp?20:24),q.kneeUp?hip[1]+8:292];ts=Math.max(.34,Math.hypot(k[0]-h[0],k[1]-h[1])/TH);ss=Math.hypot(e[0]-k[0],e[1]-k[1])/SH;}
      else if(q.cross&&i===1){e=q.cross.slice();e[0]+=hip[0];const r=ik(h,e,TH*lerp(1,.95,p),SH*lerp(1,.8,p),-1);k=r.j;e=r.e;ts=lerp(1,.95,p);ss=lerp(1,.8,p);}
      else{const a=[base[0]+s*(q.ankDx||22),292],fit=Math.min(1,(Math.hypot(a[0]-h[0],a[1]-h[1])+.6)/(TH+SH)),th=q.ths||fit,sh=q.ths?1:fit,r=ik(h,a,TH*th,SH*sh,s);k=r.j;e=r.e;ts=th;ss=sh;}
      A.th.at(...h,down(h,k),ts,s);A.sh.at(...k,down(k,e),ss,s);A.ft.at(...e,0,1,s);
      if(kp[i]) kp[i].setAttribute('transform',`translate(${k[0]+s*14} ${k[1]+4})`);
      const S0=loc(hip,tl,s*30,-80*sc);S0[1]-=up;
      const useHand=s===1?q.hand:(q.hand2||q.hand2w||q.hand), useArm=s===1?q.arm:(q.arm2||q.arm), f=q.fs||1; let el1,w,fu=1,ff=1;
      if(q.ph!==undefined&&(s===1||!q.hand2)){const a=q.ph*D,b=(q.ph+24)*D,z=back?-.3:.34;el1=[S0[0]+s*UA*Math.cos(a),S0[1]+UA*Math.sin(a)*z+5+q.yh*.4];w=[el1[0]+s*FA*Math.cos(b),el1[1]+FA*Math.sin(b)*z+q.yh*.6];}
      else if(q.el){el1=fk(S0,q.el[0]*s,UA*q.el[1]);w=[hip[0]+s*q.hand[0],S0[1]+q.hand[1]];}
      else if(useArm&&(s===1||!q.hand2)){el1=fk(S0,useArm[0]*s,UA*(q.us||1));w=fk(el1,useArm[1]*s,FA);}
      else{const own=s===1||!(q.hand2w);const t=[hip[0]+(own?s:1)*useHand[0],hip[1]-80*sc+useHand[1]];const r=ik(S0,t,UA*f,FA*f,(q.es||1)*s);el1=r.j;w=r.e;}
      fu=Math.max(.34,Math.hypot(el1[0]-S0[0],el1[1]-S0[1])/UA);ff=Math.max(.34,Math.hypot(w[0]-el1[0],w[1]-el1[1])/FA);
      const r2=down(el1,w); AR[i].up.at(...S0,down(S0,el1),fu,s);AR[i].fo.at(...el1,r2,ff,s);AR[i].ha.at(...mid(el1,w,.84),r2,1,s);tips.push({w,r:r2});
    });
    if(items.length===1){const c=mid(tips[0].w,tips[1].w,.5);items[0].setAttribute('transform',`translate(${c[0]} ${c[1]})`);}
    else items.forEach((g,i)=>{const t=tips[i],one=(kind==='fcable'&&i===1);if(one){g.style.display='none';return;}g.setAttribute('transform',`translate(${t.w[0].toFixed(2)} ${(t.w[1]+(kind==='fdisc'?16:0)).toFixed(2)}) rotate(${kind==='dbn'?(pn==='shrug'?90:t.r+90):0})`);});
    if(barG) barG.setAttribute('transform',`translate(${hip[0]} ${tips[0].w[1]})`);
    cab.forEach((c,i)=>{if(kind==='fcable'&&i===1){c.style.display='none';return;}const s=i?-1:1,X=kind==='fcable'?from[0]:kind==='fcross'?170-s*158:170+s*158,Y=kind==='fcross'?70:from[1];c.setAttribute('x1',X);c.setAttribute('y1',Y);c.setAttribute('x2',tips[i].w[0]);c.setAttribute('y2',tips[i].w[1]);});
  };
}
// Tek açının yetmediği hareketler: yandan figürün yanına önden görünüm de çizilir.
// [önden kayıt, yandan figürün x kayması, önden figürün x kayması, viewBox]
const ONDEN={
  wraise:[[F,'wraise',{},'db','fseatb',{traps:.4}],-34,140,'0 62 440 250'],
  revpecdeck:[[F,'reardelt',{},'fpads','fseatb',{},1,[],SIT],-66,232,'0 42 552 270'],
  reardelt:[[F,'reardelt',{cross:1},'fcross','ftowers',{}],-60,218,'0 -28 560 340'],
  shrug:[[F,'shrug',{},'db','',{traps:1,fore:.4}],-40,90,'0 -28 380 340'],
  flarerow:[[F,'flarerow',{},'fcbar','fseatb',{traps:.5,bi:.3}],-56,222,'0 52 490 260'],
};
const VB={ohp:'-30 -80 400 394',stepup:'0 -44 340 358',legraise:'-10 -10 370 364',kneeraise:'-10 -10 370 364',t2b:'-10 -40 370 394',hang:'0 -6 340 320',bbseatohp:'0 -30 340 344',dbohp:'0 -20 340 334',mohp:'0 -20 340 334',arnold:'0 -20 340 334',ohext:'0 -20 340 334',ohcable:'0 -36 340 350',landmine:'0 -34 350 348',calf:'0 -26 340 340',calfm:'0 -26 340 340',slcalf:'0 -26 340 340',pullover:'-34 -6 340 320',slrdl:'-26 -6 350 320',superman:'-38 -6 400 320',deadbug:'-10 -6 360 320',rollout:'4 -6 350 320',dragon:'0 -26 356 340',twist:'20 20 300 294',liecurl:'-12 -6 340 320',neckext:'-6 -6 340 320'};
function mount(host,key,still){
  const x=LIST[key]; if(!x) return null;
  defs();
  const duo=!still&&ONDEN[key], svg=el(host,'svg',{viewBox:duo?duo[3]:VB[key]||'0 -6 340 320','aria-hidden':'true'}), hot=[];
  if(duo) svg.style.aspectRatio=duo[3].split(' ').slice(2).join('/');
  if(key!=='dbfly') rect(svg,-40,305,duo?580:440,3,1.5,'var(--xa-l)');
  const yazi=(x,y,t,o)=>{el(svg,'text',{x,y,'font-size':15,'font-weight':600,fill:'var(--xa-g2)',...o}).textContent=t;};
  if(x[0]===B&&!still) yazi(24,12,'Arkadan görünüm');
  const ciz=(e,dx)=>(e[0]===S?buildSide:buildFront)(dx?el(svg,'g',{transform:`translate(${dx})`}):svg,e,hot);
  let draw;
  if(duo){
    const a=ciz(x,duo[1]), b=ciz(duo[0],duo[2]);
    draw=p=>{a(p);b(p);};
    const y=+duo[3].split(' ')[1]+19; yazi(duo[1]+140,y,'Yandan',{'text-anchor':'middle','font-size':19}); yazi(duo[2]+170,y,'Önden',{'text-anchor':'middle','font-size':19});
  }else draw=ciz(x);
  const set=p=>{draw(p);hot.forEach(([e,v])=>e.setAttribute('opacity',(v*(still?1:.62+.38*(x[6]===2?1:p))).toFixed(2)));};
  const mode=x[6], up=mode===1, sym=mode>=2, A=sym?1500:up?1300:2000, H=mode===2?0:300, C=sym?1500:up?2000:1300, E=mode===2?0:mode===3?300:500, T=A+H+C+E;
  return {svg,set,cues:x[7],T,at(ms){const u=ms%T;set(u<A?ease(u/A):u<A+H?1:u<A+H+C?1-ease((u-A-H)/C):0);return u<A+H?0:1;}};
}
// Ana ve yardımcı kaslar, ekran okuyucu ve açıklama satırı için
function muscles(key){const m=LIST[key]?.[5]||{},n=f=>Object.keys(m).filter(k=>f(m[k])).map(k=>KAS[k]);return {ana:n(v=>v>=.8),yan:n(v=>v<.8)};}

if(typeof HTMLElement!=='undefined'){
  const quiet=matchMedia('(prefers-reduced-motion:reduce)');
  class ExAnim extends HTMLElement{
    connectedCallback(){
      if(this._o) return;
      const still=this.hasAttribute('still');
      this._o=new IntersectionObserver(es=>{const v=es[es.length-1].isIntersecting;if(v&&!this._m)this._build(still);if(!still&&this._m)v?this._vis=true:this._vis=false,this._run();},{rootMargin:still?'200px':'0px'});
      this._o.observe(this);
    }
    disconnectedCallback(){this._o?.disconnect();this._o=null;this._vis=false;cancelAnimationFrame(this._r);this._r=0;}
    _build(still){
      this.replaceChildren();
      const m=this._m=mount(this,this.getAttribute('n'),still); if(!m) return;
      if(still){m.set(.55);return;}
      this._t=0;this._on=!quiet.matches;
      const bar=document.createElement('div');bar.className='xa-bar';
      this._cue=document.createElement('span');this._cue.setAttribute('aria-hidden','true');
      this._btn=document.createElement('button');this._btn.type='button';
      this._btn.onclick=e=>{e.stopPropagation();this._on=!this._on;this._run();};
      bar.append(this._cue,this._btn);this.append(bar);
      const c=m.cues[m.at(0)];this._cue.textContent=c;
    }
    _run(){
      if(!this._btn) return;
      this._btn.textContent=this._on?'Durdur':'Oynat';
      this._btn.setAttribute('aria-label',this._on?'Animasyonu durdur':'Animasyonu oynat');
      cancelAnimationFrame(this._r);this._r=0;
      if(!this._on||!this._vis) return;
      let last=performance.now();
      const f=n=>{this._t+=Math.min(50,Math.max(0,n-last));last=n;const c=this._m.cues[this._m.at(this._t)];if(this._cue.textContent!==c)this._cue.textContent=c;this._r=requestAnimationFrame(f);};
      this._r=requestAnimationFrame(f);
    }
  }
  if(!customElements.get('ex-anim')) customElements.define('ex-anim',ExAnim);
}
root.ExAnim={LIST,POSE,FRONT,GEAR,mount,muscles};
if(typeof module!=='undefined'&&module.exports) module.exports=root.ExAnim;
})(typeof window!=='undefined'?window:globalThis);
