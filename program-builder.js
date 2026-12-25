// Başlangıç programı: hedef, seviye, gün sayısı, ekipman ve sakatlığa göre 7 günlük program üretir.
// Saf fonksiyondur; hareketleri exercise-info.js kataloğundan seçer.
(function(root){
'use strict';
const Info=root.ExInfo||(typeof require!=='undefined'?require('./exercise-info.js'):null);
const GUNLER=['Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi','Pazar'];
const HAFTA={
  2:['fullA','','','fullB','','',''],
  3:['fullA','','fullB','','fullC','',''],
  4:['upperA','lowerA','','upperB','lowerB','',''],
  5:['upperA','lowerA','','push','pull','legs',''],
  6:['push','pull','legs','push2','pull2','legs2',''],
};
const GUN_ADI={fullA:'Tüm Vücut A',fullB:'Tüm Vücut B',fullC:'Tüm Vücut C',upperA:'Üst Vücut A',upperB:'Üst Vücut B',lowerA:'Alt Vücut A',lowerB:'Alt Vücut B',push:'İtiş',pull:'Çekiş',legs:'Bacak',push2:'İtiş B',pull2:'Çekiş B',legs2:'Bacak B'};
const SABLON={
  fullA:['squat','hpress','hrow','thrust','side','core'],
  fullB:['hinge','vpress','vpull','lunge','bi','tri'],
  fullC:['squat','incpress','hrow','hamiso','rear','core'],
  upperA:['hpress','hrow','vpress','vpull','bi','tri'],
  upperB:['vpull','incpress','hrow','side','rear','tri','bi'],
  lowerA:['squat','hinge','quadiso','hamiso','calf','core'],
  lowerB:['thrust','lunge','hamiso','gluteiso','calf','core'],
  push:['hpress','vpress','fly','side','tri','core'],
  pull:['vpull','hrow','latiso','rear','bi','fore'],
  legs:['squat','hinge','lunge','hamiso','calf'],
  push2:['incpress','vpress','fly','side','tri'],
  pull2:['hrow','vpull','rear','bi','lowback'],
  legs2:['thrust','squat','quadiso','hamiso','calf','core'],
};
// Kalıp başına tercih sırası; listede olmayan hareket sona kalır.
const TERCIH={
  squat:['Back Squat','Leg Press','Hack Squat','Goblet Squat','Smith Machine Squat','Front Squat','Belt Squat','Sumo Squat','Bodyweight Squat'],
  lunge:['Bulgarian Split Squat','Walking Lunge','Step Up','Reverse Lunge'],
  hinge:['Romanian Deadlift','Dumbbell Romanian Deadlift','Cable Pull-Through','Conventional Deadlift','Single-Leg Romanian Deadlift'],
  thrust:['Hip Thrust','Glute Bridge','Single-Leg Glute Bridge','Single-Leg Hip Thrust'],
  gluteiso:['Hip Abduction','Cable Kickback','Machine Kick Back'],
  quadiso:['Leg Extension'],hamiso:['Seated Leg Curl','Lying Leg Curl'],
  calf:['Standing Calf Raise','Seated Calf Raise','Calf Raise','Leg Press Calf Raise','Single Leg Calf Raise'],
  hpress:['Flat Bench Press','Machine Chest Press','Flat Dumbbell Press','Push-Up','Knee Push-Up'],
  incpress:['Incline Bench Press','Incline Dumbbell Press','Landmine Press'],
  fly:['Cable Fly','Pec Deck','Dumbbell Fly','Svend Press'],
  vpull:['Lat Pulldown','Neutral Grip Pulldown','Pull-Up','Chin-Up'],latiso:['Straight Arm Pushdown','Dumbbell Pullover'],
  hrow:['Seated Row','Chest Supported Row','Barbell Row','One Arm Dumbbell Row','Inverted Row','T-Bar Row'],
  vpress:['Seated DB Shoulder Press','Overhead Press','Machine Shoulder Press','Shoulder Press','Pike Push-Up'],
  side:['Lateral Raise','Cable Lateral Raise'],rear:['Face Pull','Reverse Pec Deck','Bent-Over Dumbbell Rear Delt Raise'],
  bi:['Incline DB Curl','Barbell Curl','Dumbbell Curl','Cable Curl','Hammer Curl','Preacher Curl'],
  tri:['Tricep Pushdown','Overhead Triceps Extension','Triceps Rope Pushdown','Skull Crusher','Close-Grip Push-Up','Bench Dip'],
  fore:['Hammer Curl','Reverse Curl','Wrist Curl',"Farmer's Carry"],lowback:['Roman Chair Back Ext','Superman'],
  core:['Plank','Cable Crunch','Dead Bug','Hanging Knee Raise','Crunch'],
};
const ANA=new Set(['squat','hinge','hpress','incpress','vpress','vpull','hrow','lunge','thrust']);
const SURELI={'Plank':'30-45sn','Dead Hang':'20-30sn',"Farmer's Carry":'30-40sn','Plate Pinch':'20-30sn'};
// Hamilelikte sırtüstü/yüzüstü yatış, asılma ve ağır kaldırış içeren aileler seçilmez.
const GEBELIK_HARIC=new Set(['bench','thrust','crunch','legraise','nordic','dead','back','dip']);
const GEBELIK_AD=new Set(['Dead Bug','Dumbbell Pullover','Dumbbell Fly','Incline Dumbbell Fly','Skull Crusher','Lying Leg Curl','Dragon Flag','Dead Hang','Pull-Up','Chin-Up','Weighted Pull-Up','Leg Press','Hack Squat','Leg Press Calf Raise']);

function hacim(kalip,h,p,koru){
  const ad=h.ad;
  const lv=p.level, g=p.goal, ana=ANA.has(kalip), yeni=!lv||lv==='none'||lv==='beginner';
  let sets=yeni?(ana?3:2):lv==='advanced'?(ana?4:3):3;
  if(koru) sets=2;
  if(SURELI[ad]) return {sets,reps:SURELI[ad],restSec:45};
  if(kalip==='core') return {sets,reps:'10-15',restSec:45};
  if(!ana) return {sets,reps:koru?'12-15':'10-15',restSec:60};
  if(koru) return {sets,reps:'10-12',restSec:90};
  if(!h.ekipman.length) return {sets,reps:'10-20',restSec:75};
  // Düşük tekrar yalnız barla yapılan ana kaldırışlarda
  if(g==='strength') return !yeni&&h.ekipman.includes('bar')&&['squat','hinge','hpress','vpress'].includes(kalip)?{sets:sets+1,reps:'4-6',restSec:180}:{sets,reps:'6-8',restSec:120};
  if(g==='endurance') return {sets,reps:'12-15',restSec:60};
  if(g==='muscle_gain'||g==='recomp') return {sets,reps:yeni?'8-12':'6-10',restSec:120};
  return {sets,reps:'8-12',restSec:90};
}
// p: {goal,level,trainingDays,equipment[],injuries[],health_flags[],age}. kasOf(ad): kas etiketi.
function olustur(p,kasOf){
  p=p||{};
  const gun=Math.max(2,Math.min(6,parseInt(p.trainingDays)||3)), saglik=p.health_flags||[], gebe=saglik.includes('pregnancy');
  const koru=saglik.length>0, yeni=!p.level||p.level==='none'||p.level==='beginner', kucuk=p.age>0&&p.age<18;
  const enZor=kalip=>gebe?1:p.level==='advanced'&&!koru&&!kucuk?3:kalip==='vpull'&&!yeni&&!koru&&!kucuk?3:2;
  const k={equipment:p.equipment||[],injuries:p.injuries||[]}, hafta=new Set();
  const adaylar=kalip=>Info.LISTE.filter(h=>h.kalip===kalip&&h.seviye<=enZor(kalip)&&Info.uygun(h,k)&&!(gebe&&(GEBELIK_HARIC.has(h.aile)||GEBELIK_AD.has(h.ad))));
  const puan=(h,kalip)=>{const i=(TERCIH[kalip]||[]).indexOf(h.ad);return (i<0?40+h.seviye*5:i)+(yeni||koru||kucuk?(h.seviye-1)*6:0)+(hafta.has(h.ad)?14:0)+(!h.ekipman.length&&k.equipment.length?4:0);};
  const sec=(kalip,gunde)=>{
    for(const kk of [kalip,...(Info.YAKIN[kalip]||[]),...(kalip==='hrow'||kalip==='vpull'?['lowback']:[])]){
      const a=adaylar(kk).filter(h=>!gunde.has(h.ad)).sort((x,y)=>puan(x,kk)-puan(y,kk));
      if(a.length) return {h:a[0],kalip:kk};
    }
    return null;
  };
  // Ağırlık yoksa bölgesel gün dolmaz; bütün günler tüm vücut olur.
  const agirlik=k.equipment.some(e=>['salon','bar','db'].includes(e))||!k.equipment.length;let sira=0;
  return HAFTA[gun].map((t,i)=>{
    const tip=t&&!agirlik?['fullA','fullB','fullC'][sira++%3]:t;
    if(!tip) return {name:'Dinlenme',type:'rest',day:GUNLER[i],warmup:null,exercises:[]};
    const gunde=new Set(), exercises=[];
    const ekle=kalip=>{const s=sec(kalip,gunde);if(!s)return;gunde.add(s.h.ad);hafta.add(s.h.ad);exercises.push({name:s.h.ad,muscle:kasOf?kasOf(s.h.ad):'',...hacim(s.kalip,s.h,p,koru),tip:null});};
    const plan=SABLON[tip].slice(0,koru?5:yeni&&gun>=5?5:9);
    plan.forEach(ekle);
    // Kısıtlar günü boşalttıysa uygun ne varsa onunla en az dört harekete tamamla
    for(const kk of ['thrust','core','hinge','hrow','calf','lowback','hpress','rear','bi','tri','lunge']){if(exercises.length>=4)break;ekle(kk);}
    return {name:GUN_ADI[tip],type:'full',day:GUNLER[i],warmup:'5 dakika hafif tempo, sonra ilk hareketin yarı ağırlığıyla 1 ısınma seti',exercises};
  });
}
root.ProgramBuilder={olustur,HAFTA,SABLON,TERCIH};
if(typeof module!=='undefined'&&module.exports) module.exports=root.ProgramBuilder;
})(typeof window!=='undefined'?window:globalThis);
