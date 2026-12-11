(function(g){
const r2=n=>Math.round((n+Number.EPSILON)*100)/100;
const addDays=(s,n)=>{const d=new Date(s+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const dow=s=>new Date(s+'T00:00:00Z').getUTCDay();
function dayCalc(e,rec,S){
 const fn={up:Math.ceil,down:Math.floor,nearest:Math.round}[S.roundMode||'nearest'],st=S.roundStep||1;
 const m=fn(((rec.out-rec.in)/60000)/st)*st,bm=e.baseHours*60,hr=e.daily/e.baseHours;
 let ot=Math.max(0,m-bm),df=Math.max(0,bm-m);
 if(df<=(S.grace||0))df=0;
 return{mins:m,ot:ot/60,def:df/60,daily:r2(e.daily),otPay:r2(ot/60*hr*e.otF),defPay:r2(df/60*hr*e.lateF)};
}
function period(e,from,to,rm,S,today){
 const rows=[],T={exp:0,pres:0,abs:0,leave:0,inc:0,mins:0,ot:0,def:0,daily:0,otPay:0,defPay:0,absUnpaid:0,absPen:0};
 const hol=new Set((S.holidays||[]).map(h=>h.d));
 for(let d=from;d<=to;d=addDays(d,1)){
  if(d>today)break; if(e.start&&d<e.start)continue;
  const r=rm[d],wd=S.workdays.includes(dow(d))&&!hol.has(d),row={date:d,dow:dow(d),status:''};
  if(wd)T.exp++;
  if(r){row.in=r.in;row.out=r.out;
   if(!r.out){row.status='بانتظار الانصراف';T.inc++}
   else{const c=dayCalc(e,r,S);Object.assign(row,c);row.status=wd?'حضور':'حضور في إجازة';T.pres++;
    T.mins+=c.mins;T.ot+=c.ot;T.def+=c.def;T.daily+=c.daily;T.otPay+=c.otPay;T.defPay+=c.defPay}
  }else if(wd){
   if(d===today)row.status='لم يسجل بعد';
   else{row.status='غياب';T.abs++;row.absUnpaid=r2(e.daily);row.absPen=r2(e.daily*Math.max(0,e.absF-1));T.absUnpaid+=row.absUnpaid;T.absPen+=row.absPen}
  }else{row.status=hol.has(d)?'إجازة رسمية':'إجازة أسبوعية';T.leave++}
  rows.push(row);
 }
 T.hours=T.mins/60;T.absTotal=r2(T.absUnpaid+T.absPen);
 ['daily','otPay','defPay','absUnpaid','absPen'].forEach(k=>T[k]=r2(T[k]));
 T.net=r2(T.daily+T.otPay-T.defPay-T.absPen);
 return{rows,T};
}
const api={r2,addDays,dow,dayCalc,period};
if(typeof module!=='undefined')module.exports=api;else g.Calc=api;
})(typeof window!=='undefined'?window:globalThis);
