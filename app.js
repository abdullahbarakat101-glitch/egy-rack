'use strict';
const $=s=>document.querySelector(s),E=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const DEF={workdays:[6,0,1,2,3,4],holidays:[],roundStep:1,roundMode:'nearest',grace:0};
const DN=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
let S={...DEF},EMP=[],ATT=[],tab='dash',idle,fails=0,lockUntil=0,clockMsg='',rep={emp:'all',type:'month',ref:'',from:'',to:'',detail:null},attDate='',admin=false;
const DB=(()=>{let db;const tx=(s,m,f)=>new Promise((ok,no)=>{const t=db.transaction(s,m),r=f(t.objectStore(s));t.oncomplete=()=>ok(r&&r.result);t.onerror=()=>no(t.error)});
return{open:()=>new Promise((ok,no)=>{const q=indexedDB.open('egyrack',2);q.onupgradeneeded=()=>{const d=q.result,mk=(n,o)=>{if(!d.objectStoreNames.contains(n))d.createObjectStore(n,o)};mk('emp',{keyPath:'id',autoIncrement:true});mk('att',{keyPath:'key'});mk('audit',{keyPath:'id',autoIncrement:true});mk('meta',{keyPath:'k'});mk('photo',{keyPath:'key'})};q.onsuccess=()=>{db=q.result;ok()};q.onerror=()=>no(q.error)}),
all:s=>tx(s,'readonly',o=>o.getAll()),get:(s,k)=>tx(s,'readonly',o=>o.get(k)),put:(s,v)=>tx(s,'readwrite',o=>o.put(v)),del:(s,k)=>tx(s,'readwrite',o=>o.delete(k)),clear:s=>tx(s,'readwrite',o=>o.clear())}})();
const gm=async k=>(await DB.get('meta',k))?.v,sm=(k,v)=>DB.put('meta',{k,v});
const sha=async s=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(x=>x.toString(16).padStart(2,'0')).join('');
const fD=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo'}),today=()=>fD.format(new Date());
const wall=ts=>new Date(ts).toLocaleString('sv-SE',{timeZone:'Africa/Cairo'});
const hm=ts=>ts?wall(ts).slice(11,16):'—',toLocal=ts=>ts?wall(ts).slice(0,16).replace(' ','T'):'';
const toTs=s=>{if(!s)return null;const g=Date.parse(s+':00Z');return g-(Date.parse(wall(g).replace(' ','T')+'Z')-g)};
const fm=n=>Number(n||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}),fh=h=>String(Math.round((h||0)*100)/100);
const aud=(action,old,nw,reason)=>DB.put('audit',{ts:Date.now(),action,old:old==null?'':JSON.stringify(old),nw:nw==null?'':JSON.stringify(nw),reason:reason||''});
const toast=(m,c='ok')=>{const t=$('#t');t.className=c;t.textContent=m;t.style.display='block';clearTimeout(toast.h);toast.h=setTimeout(()=>t.style.display='none',3500)};
const modal=h=>$('#m').innerHTML=h?`<div class="mb" onclick="if(event.target===this)A.close()"><div class="md">${h}</div></div>`:'';
const v=id=>$('#'+id).value;
async function load(){EMP=await DB.all('emp');ATT=await DB.all('att');S={...DEF,...(await gm('settings')||{})}}
async function clockCheck(){const now=Date.now(),last=await gm('lastSeen');
 if(last&&now<last-120000){clockMsg='⚠ ساعة الجهاز رجعت للخلف عن آخر استخدام. راجع الوقت قبل الاعتماد على التسجيلات.';await aud('clock_back',{last:wall(last)},{now:wall(now)},'تغيير مشبوه في توقيت الجهاز')}
 else if(last&&now-last>10*864e5){clockMsg='⚠ قفزة كبيرة في ساعة الجهاز للأمام ('+Math.round((now-last)/864e5)+' يوم).';await aud('clock_jump',{last:wall(last)},{now:wall(now)},'قفزة مشبوهة')}
 else if(!last||now>=last)clockMsg='';
 if(!last||now>last)await sm('lastSeen',now)}
// ---------- كاميرا الحضور ----------
function enc(src,sw,sh){const w=320,h=Math.round(sh*w/sw),c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.drawImage(src,0,0,w,h);x.font='bold 13px sans-serif';x.fillStyle='#fff';x.shadowColor='#000';x.shadowBlur=4;x.fillText(wall(Date.now()),6,h-8);return c.toDataURL('image/jpeg',.6)}
function takePhoto(name){return new Promise(async res=>{let stream;const done=r=>{stream&&stream.getTracks().forEach(t=>t.stop());modal('');res(r)};window.__ph=done;
 const box=h=>$('#m').innerHTML='<div class="mb"><div class="md"><h3>'+E(name)+' — صورة الحضور</h3>'+h+'<button class="btn rd" onclick="__ph(null)">إلغاء</button></div></div>';
 const fb=()=>{box('<p>اضغط لفتح الكاميرا والتقاط صورة</p><input id="fi" type="file" accept="image/*" capture="user">');$('#fi').onchange=e=>{const f=e.target.files[0];if(!f)return;const im=new Image();im.onload=()=>done(enc(im,im.width,im.height));im.onerror=()=>done(null);im.src=URL.createObjectURL(f)}};
 try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user'},audio:false})}catch(e){return fb()}
 box('<video id="cam" autoplay playsinline muted style="width:100%;border-radius:12px;background:#000;transform:scaleX(-1)"></video><button class="big g" onclick="A.snap()">📷 التقاط وتسجيل الحضور</button>');
 const vd=$('#cam');vd.srcObject=stream;A.snap=()=>{if(!vd.videoWidth)return toast('انتظر ظهور الكاميرا','err');done(enc(vd,vd.videoWidth,vd.videoHeight))}})}
// ---------- شاشة الموظفين ----------
function viewEmp(){admin=false;clearTimeout(idle);
 $('#app').innerHTML=`<div class="top"><div class="logo">EGY <b>RACK</b></div><div id="clk"></div></div>${clockMsg?`<div class="warn">${clockMsg}</div>`:''}
 <div class="card"><label>اسم الموظف</label><select id="sel" onchange="A.stat()"><option value="">— اختر اسمك —</option>${EMP.filter(e=>e.status==='active').map(e=>`<option value="${e.id}">${E(e.name)}</option>`).join('')}</select>
 <div id="st" class="st">اختر اسمك</div><button class="big g" onclick="A.punch('in')">تسجيل حضور</button><button class="big o" onclick="A.punch('out')">تسجيل انصراف</button></div>
 <a class="lnk" onclick="A.admin()">دخول المدير</a>`;tick()}
function tick(){const c=$('#clk');if(!c)return;c.textContent=new Date().toLocaleString('ar-EG',{timeZone:'Africa/Cairo',dateStyle:'full',timeStyle:'medium'});setTimeout(tick,1000)}
const openRec=(id,d)=>ATT.find(a=>a.empId===id&&a.in&&!a.out&&a.date<d);
const A={
async stat(){ATT=await DB.all('att');const id=+v('sel'),d=today(),r=ATT.find(a=>a.key===id+'|'+d)||openRec(id,d);
 $('#st').textContent=!id?'اختر اسمك':!r?'لم تسجل حضوراً':!r.out?'سجلت حضوراً '+hm(r.in)+' ولم تسجل انصرافاً':'سجلت الحضور '+hm(r.in)+' والانصراف '+hm(r.out)},
async punch(k){const id=+v('sel');if(!id)return toast('اختر اسمك أولاً','err');await clockCheck();ATT=await DB.all('att');
 const now=Date.now(),d=today(),ex=ATT.find(a=>a.key===id+'|'+d),op=openRec(id,d);
 if(k==='in'){if(ex)return toast('⚠ سجلت حضورك اليوم بالفعل','err');if(op)return toast('يوجد انصراف غير مسجل من يوم سابق. راجع المدير','err');
  const ph=await takePhoto(EMP.find(e=>e.id===id)?.name);if(!ph)return toast('لم يُسجل الحضور: الصورة مطلوبة','err');if(await DB.get('att',id+'|'+d))return toast('⚠ سجلت حضورك اليوم بالفعل','err');const t=Date.now();await DB.put('photo',{key:id+'|'+d,img:ph});await DB.put('att',{key:id+'|'+d,empId:id,date:d,in:t,out:null,photo:true});toast('✔ تم تسجيل الحضور '+hm(t))}
 else{let r;if(ex){if(ex.out)return toast('⚠ سجلت انصرافك اليوم بالفعل','err');r=ex}else{r=ATT.find(a=>a.empId===id&&a.date===Calc.addDays(d,-1)&&!a.out);if(!r)return toast('⚠ لا يمكن الانصراف دون تسجيل حضور','err')}
  if(now<=r.in)return toast('وقت الجهاز أقدم من الحضور. راجع المدير','err');r.out=now;await DB.put('att',r);toast('✔ تم تسجيل الانصراف '+hm(now))}
 A.stat();if(clockMsg)viewEmp()},
close:()=>modal(''),
async photo(k){const p=await DB.get('photo',k);modal(p?`<img src="${p.img}" style="width:100%;border-radius:12px"><button class="btn rd" style="width:100%" onclick="A.close()">إغلاق</button>`:'<p>لا توجد صورة</p>')},
async admin(){const p=await gm('pin');modal(`<h3>${p?'دخول المدير':'تعيين رقم سري جديد (4 أرقام أو أكثر)'}</h3><input id="pin" type="password" inputmode="numeric" autofocus placeholder="الرقم السري"><button class="btn" style="width:100%" onclick="A.pinGo()">${p?'دخول':'حفظ ودخول'}</button>`)},
async pinGo(){const p=await gm('pin'),x=v('pin');if(Date.now()<lockUntil)return toast('محاولات كثيرة. انتظر دقيقة','err');
 if(!p){if(!/^\d{4,}$/.test(x))return toast('الرقم السري 4 أرقام على الأقل','err');await sm('pin',await sha('egy:'+x));await aud('pin_set',null,null,'تعيين أول رقم سري')}
 else if(await sha('egy:'+x)!==p){if(++fails>=5){lockUntil=Date.now()+60000;fails=0}return toast('رقم سري خاطئ','err')}
 fails=0;modal('');admin=true;await load();viewAdmin();bump()},
async setPin(){const o=v('p0'),n=v('p1');if(await sha('egy:'+o)!==await gm('pin'))return toast('الرقم الحالي خاطئ','err');if(!/^\d{4,}$/.test(n))return toast('4 أرقام على الأقل','err');await sm('pin',await sha('egy:'+n));await aud('pin_change',null,null,'تغيير الرقم السري');toast('تم تغيير الرقم السري')},
tab:t=>{tab=t;rep.detail=null;viewAdmin()},lock:()=>{admin=false;viewEmp()},
// ----- الموظفون -----
empForm(id){const e=EMP.find(x=>x.id===id)||{status:'active',daily:300,baseHours:9,otF:1.5,lateF:1.5,absF:1,start:today(),name:'',code:''};
 modal(`<h3>${id?'تعديل':'إضافة'} موظف</h3><label>الاسم الكامل</label><input id="f_name" value="${E(e.name)}"><div class="row"><div><label>الكود</label><input id="f_code" value="${E(e.code)}"></div><div><label>بدء العمل</label><input id="f_start" type="date" value="${e.start}"></div></div>
 <div class="row"><div><label>اليومية (ج.م)</label><input id="f_daily" type="number" step="any" value="${e.daily}"></div><div><label>ساعات العمل الأساسية</label><input id="f_base" type="number" step="any" value="${e.baseHours}"></div></div>
 <div class="row"><div><label>معامل الإضافي</label><input id="f_ot" type="number" step="any" value="${e.otF}"></div><div><label>معامل التأخير/العجز</label><input id="f_late" type="number" step="any" value="${e.lateF}"></div><div><label>معامل الغياب</label><input id="f_abs" type="number" step="any" value="${e.absF}"></div></div>
 <label>الحالة</label><select id="f_st"><option value="active" ${e.status==='active'?'selected':''}>نشط</option><option value="suspended" ${e.status!=='active'?'selected':''}>موقوف</option></select>
 <button class="btn bl" onclick="A.saveEmp(${id||0})">حفظ</button><button class="btn rd" onclick="A.close()">إلغاء</button>`)},
async saveEmp(id){const o={name:v('f_name').trim(),code:v('f_code').trim(),start:v('f_start'),daily:+v('f_daily'),baseHours:+v('f_base'),otF:+v('f_ot'),lateF:+v('f_late'),absF:+v('f_abs'),status:v('f_st')};
 if(!o.name||!o.code||!o.start)return toast('الاسم والكود وتاريخ البدء مطلوبة','err');if(!(o.baseHours>0)||!(o.daily>=0)||o.otF<0||o.lateF<0||o.absF<0)return toast('قيم غير صحيحة','err');
 if(EMP.some(x=>x.code===o.code&&x.id!==id))return toast('الكود مستخدم لموظف آخر','err');
 const old=EMP.find(x=>x.id===id);if(old){await DB.put('emp',{...old,...o});await aud('emp_edit',old,o,'تعديل موظف')}else{const nid=await DB.put('emp',o);await aud('emp_add',null,{id:nid,...o},'إضافة موظف')}
 modal('');await load();viewAdmin()},
async toggle(id){const e=EMP.find(x=>x.id===id),s=e.status==='active'?'suspended':'active';await DB.put('emp',{...e,status:s});await aud('emp_status',e.status,s,e.name);await load();viewAdmin()},
async delEmp(id){const e=EMP.find(x=>x.id===id);if(!confirm('⚠ حذف "'+e.name+'" سيحذف نهائياً كل سجلات حضوره التاريخية. الأفضل إيقافه بدلاً من الحذف. متابعة؟'))return;
 for(const a of ATT.filter(a=>a.empId===id)){await DB.del('att',a.key);await DB.del('photo',a.key)}await DB.del('emp',id);await aud('emp_delete',e,null,'حذف موظف مع سجلاته');await load();viewAdmin()},
// ----- الحضور -----
editAtt(id,d){const r=ATT.find(a=>a.key===id+'|'+d)||{};const e=EMP.find(x=>x.id===id);
 modal(`<h3>${E(e.name)} — ${d}</h3><label>الحضور</label><input id="a_in" type="datetime-local" value="${toLocal(r.in)}"><label>الانصراف</label><input id="a_out" type="datetime-local" value="${toLocal(r.out)}">
 <label>سبب التعديل (إلزامي)</label><input id="a_why"><button class="btn bl" onclick="A.saveAtt(${id},'${d}')">حفظ</button><button class="btn rd" onclick="A.saveAtt(${id},'${d}',1)">حذف السجل</button>`)},
async saveAtt(id,d,del){const why=v('a_why').trim();if(!why)return toast('اكتب سبب التعديل','err');const key=id+'|'+d,old=ATT.find(a=>a.key===key)||null;
 if(del){if(!old)return;await DB.del('att',key);await DB.del('photo',key);await aud('att_delete',old,null,why)}
 else{const i=toTs(v('a_in')),o=toTs(v('a_out'));if(!i)return toast('وقت الحضور مطلوب','err');if(o&&o<=i)return toast('الانصراف يجب أن يكون بعد الحضور','err');
  const n={key,empId:id,date:d,in:i,out:o,photo:old?.photo};await DB.put('att',n);await aud('att_edit',old,n,why)}
 modal('');await load();viewAdmin()},
// ----- الإعدادات -----
async saveSet(){const wd=[0,1,2,3,4,5,6].filter(i=>$('#wd'+i).checked);S={...S,workdays:wd,roundStep:+v('rs')||1,roundMode:v('rm'),grace:+v('gr')||0};await sm('settings',S);await aud('settings',null,S,'تعديل الإعدادات');toast('تم الحفظ')},
async addHol(){if(!v('h_d'))return;S.holidays=[...S.holidays,{d:v('h_d'),name:v('h_n')}];await sm('settings',S);viewAdmin()},
async delHol(d){S.holidays=S.holidays.filter(h=>h.d!==d);await sm('settings',S);viewAdmin()},
async backup(){const data={emp:await DB.all('emp'),att:await DB.all('att'),audit:await DB.all('audit'),meta:await DB.all('meta'),photo:await DB.all('photo')},js=JSON.stringify(data);
 dl('egyrack-backup-'+today()+'.json',JSON.stringify({app:'egyrack',v:1,created:Date.now(),sum:await sha(js),data}),'application/json');await sm('lastBackup',Date.now());toast('تم تنزيل النسخة الاحتياطية')},
async restore(f){if(!f)return;try{const b=JSON.parse(await f.text());if(b.app!=='egyrack'||!b.data||b.sum!==await sha(JSON.stringify(b.data)))throw 0;
 if(!confirm('سيتم استبدال كل البيانات الحالية بالنسخة ('+b.data.emp.length+' موظف، '+b.data.att.length+' سجل حضور). متابعة؟'))return;
 for(const s of ['emp','att','audit','meta','photo']){await DB.clear(s);for(const r of b.data[s]||[])await DB.put(s,r)}await aud('restore',null,null,'استعادة نسخة احتياطية');location.reload()}catch{toast('ملف النسخة تالف أو غير صالح','err')}},
async demo(){const d=today();const ids=[];for(const [n,c,dy] of [['أحمد محمود','D1',300],['محمد علي','D2',360],['سيد حسن','D3',270]])ids.push(await DB.put('emp',{name:n,code:c,start:Calc.addDays(d,-14),daily:dy,baseHours:9,otF:1.5,lateF:1.5,absF:1,status:'active',demo:true}));
 for(let k=1;k<=12;k++){const dd=Calc.addDays(d,-k);ids.forEach((id,j)=>{if(!S.workdays.includes(Calc.dow(dd))||(k+j)%7===0)return;const base=Date.parse(dd+'T05:00:00Z'),h=9+[0,1,-1,0.5][(k+j)%4];DB.put('att',{key:id+'|'+dd,empId:id,date:dd,demo:true,in:base,out:base+h*36e5})})}
 await new Promise(r=>setTimeout(r,300));await load();viewAdmin();toast('تم تحميل بيانات تجريبية')},
async clearDemo(){const ids=EMP.filter(e=>e.demo).map(e=>e.id);for(const a of ATT.filter(a=>ids.includes(a.empId)))await DB.del('att',a.key);for(const i of ids)await DB.del('emp',i);await load();viewAdmin();toast('تم حذف التجريبي')},
// ----- التقارير -----
rset(k,val){rep[k]=val;rep.detail=null;viewAdmin()},open(id){rep.detail=id;viewAdmin()},print:()=>window.print(),
csv(){const {list}=repData();const rows=[];if(list.length>1||rep.emp==='all'&&!rep.detail){rows.push(['الموظف','أيام الحضور','أيام الغياب','ساعات العمل','ساعات الإضافي','ساعات العجز','اليوميات','الإضافي','خصم العجز','خصم الغياب (يومية+جزاء)','صافي المستحق']);
  list.forEach(x=>rows.push([x.e.name,x.T.pres,x.T.abs,fh(x.T.hours),fh(x.T.ot),fh(x.T.def),x.T.daily,x.T.otPay,x.T.defPay,x.T.absTotal,x.T.net]))}
 else list.forEach(x=>{rows.push(['الموظف',x.e.name,'من',range().f,'إلى',range().t]);rows.push(['التاريخ','اليوم','حضور','انصراف','ساعات العمل','إضافي','عجز','اليومية','قيمة الإضافي','خصم العجز','يومية غير مستحقة','جزاء الغياب','الحالة']);
  x.rows.forEach(r=>rows.push([r.date,DN[r.dow],hm(r.in),hm(r.out),fh((r.mins||0)/60),fh(r.ot),fh(r.def),r.daily??'',r.otPay??'',r.defPay??'',r.absUnpaid??'',r.absPen??'',r.status]));
  const T=x.T;[['أيام العمل المتوقعة',T.exp],['أيام الحضور',T.pres],['أيام الغياب',T.abs],['أيام الإجازة',T.leave],['حضور غير مكتمل',T.inc],['إجمالي الساعات',fh(T.hours)],['إجمالي الإضافي (ساعة)',fh(T.ot)],['إجمالي العجز (ساعة)',fh(T.def)],['إجمالي اليوميات',T.daily],['إجمالي الإضافي',T.otPay],['خصومات العجز',T.defPay],['يومية غير مستحقة (غياب)',T.absUnpaid],['جزاء الغياب',T.absPen],['صافي المستحق',T.net]].forEach(z=>rows.push(z))});
 dl('egyrack-report-'+range().f+'_'+range().t+'.csv','\ufeff'+rows.map(r=>r.map(c=>'"'+String(c??'').replace(/"/g,'""')+'"').join(',')).join('\r\n'),'text/csv;charset=utf-8')}
};
function dl(n,c,t){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([c],{type:t}));a.download=n;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}
function bump(){clearTimeout(idle);if(admin)idle=setTimeout(A.lock,120000)}
['pointerdown','keydown'].forEach(ev=>addEventListener(ev,bump));
// ---------- الإدارة ----------
const TABS=[['dash','الرئيسية'],['emps','الموظفون'],['att','الحضور'],['rep','التقارير والرواتب'],['set','الإعدادات']];
async function viewAdmin(){await clockCheck();ATT=await DB.all('att');
 $('#app').innerHTML=`<div class="top nopr"><div class="logo">EGY <b>RACK</b> — الإدارة</div></div><div class="nav nopr">${TABS.map(t=>`<a class="${tab===t[0]?'on':''}" onclick="A.tab('${t[0]}')">${t[1]}</a>`).join('')}<a onclick="A.lock()">🔒 خروج</a></div><div id="body">${await ({dash:vDash,emps:vEmps,att:vAtt,rep:vRep,set:vSet})[tab]()}</div>`}
async function vDash(){const d=today(),act=EMP.filter(e=>e.status==='active'),rs=act.map(e=>ATT.find(a=>a.key===e.id+'|'+d)),lb=await gm('lastBackup');
 const old=!lb||Date.now()-lb>7*864e5;
 return `${clockMsg?`<div class="warn">${clockMsg}</div>`:''}${old?'<div class="warn">⚠ لم تؤخذ نسخة احتياطية منذ أكثر من أسبوع. البيانات محفوظة على هذا الجهاز فقط وتضيع إذا مُسحت بيانات المتصفح أو فُقد الجهاز. من الإعدادات ← نسخة احتياطية.</div>':''}
 <div class="cards"><div><b>${act.length}</b>موظف نشط</div><div><b>${rs.filter(r=>r).length}</b>حضروا اليوم</div><div><b>${rs.filter(r=>r&&!r.out).length}</b>بانتظار الانصراف</div><div><b>${rs.filter(r=>!r).length}</b>لم يسجلوا بعد</div></div>
 <div class="card"><b>ملاحظة:</b> الوقت يُؤخذ من ساعة الجهاز (توقيت القاهرة)، ويُسجل تنبيه في سجل التعديلات عند أي تغيير مشبوه فيها.</div>`}
async function vEmps(){return `<div class="card"><input placeholder="🔍 بحث بالاسم أو الكود" oninput="document.querySelectorAll('#et tr').forEach(r=>r.hidden=!r.textContent.includes(this.value))"><button class="btn bl" onclick="A.empForm()">+ إضافة موظف</button>
 <div class="tw"><table id="et"><tr><th>الاسم</th><th>الكود</th><th>اليومية</th><th>الساعات</th><th>إضافي</th><th>عجز</th><th>غياب</th><th>الحالة</th><th></th></tr>${EMP.map(e=>`<tr><td>${E(e.name)}</td><td>${E(e.code)}</td><td>${fm(e.daily)}</td><td>${e.baseHours}</td><td>${e.otF}</td><td>${e.lateF}</td><td>${e.absF}</td><td>${e.status==='active'?'نشط':'موقوف'}</td>
 <td><button class="btn" onclick="A.empForm(${e.id})">تعديل</button><button class="btn o" onclick="A.toggle(${e.id})">${e.status==='active'?'إيقاف':'تفعيل'}</button><button class="btn rd" onclick="A.delEmp(${e.id})">حذف</button></td></tr>`).join('')}</table></div></div>`}
async function vAtt(){attDate=attDate||today();return `<div class="card"><input type="date" value="${attDate}" onchange="attDate=this.value;viewAdmin()"><div class="tw"><table><tr><th>الموظف</th><th>حضور</th><th>انصراف</th><th>صورة</th><th></th></tr>${EMP.map(e=>{const r=ATT.find(a=>a.key===e.id+'|'+attDate);return `<tr><td>${E(e.name)}</td><td>${hm(r?.in)}</td><td>${hm(r?.out)}</td><td>${r?.photo?`<button class="btn o" onclick="A.photo('${e.id}|${attDate}')">عرض</button>`:'—'}</td><td><button class="btn" onclick="A.editAtt(${e.id},'${attDate}')">${r?'تعديل':'إضافة'}</button></td></tr>`}).join('')}</table></div></div>`}
function range(){const r=rep.ref||today();let f,t;if(rep.type==='day')f=t=r;else if(rep.type==='week'){f=Calc.addDays(r,-((Calc.dow(r)+1)%7));t=Calc.addDays(f,5)}
 else if(rep.type==='month'){f=r.slice(0,8)+'01';const d=new Date(r.slice(0,7)+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+1);d.setUTCDate(0);t=d.toISOString().slice(0,10)}else{f=rep.from||today();t=rep.to||today()}return{f,t}}
function repData(){const {f,t}=range(),ids=rep.detail||(rep.emp==='all'?null:+rep.emp),list=EMP.filter(e=>!ids||e.id===ids).map(e=>{const rm={};ATT.filter(a=>a.empId===e.id).forEach(a=>rm[a.date]=a);return{e,...Calc.period(e,f,t,rm,S,today())}});return{list}}
async function vRep(){const {list}=repData(),{f,t}=range(),one=list.length===1&&(rep.detail||rep.emp!=='all');
 let h=`<div class="card nopr"><label>الموظف</label><select onchange="A.rset('emp',this.value)"><option value="all">كل الموظفين</option>${EMP.map(e=>`<option value="${e.id}" ${rep.emp==e.id?'selected':''}>${E(e.name)}</option>`).join('')}</select>
 <label>الفترة</label><select onchange="A.rset('type',this.value)">${[['day','اليوم'],['week','أسبوعي (سبت–خميس)'],['month','شهري'],['custom','فترة مخصصة']].map(x=>`<option value="${x[0]}" ${rep.type===x[0]?'selected':''}>${x[1]}</option>`).join('')}</select>
 ${rep.type==='custom'?`<div class="row"><input type="date" value="${f}" onchange="A.rset('from',this.value)"><input type="date" value="${t}" onchange="A.rset('to',this.value)"></div>`:`<label>تاريخ مرجعي</label><input type="date" value="${rep.ref||today()}" onchange="A.rset('ref',this.value)">`}
 <button class="btn" onclick="A.csv()">تصدير CSV</button><button class="btn o" onclick="A.print()">طباعة</button>${rep.detail?'<button class="btn rd" onclick="A.open(null)">رجوع</button>':''}</div><div class="card"><h3>الفترة: ${f} → ${t}</h3>`;
 if(!one)h+=`<div class="tw"><table><tr><th>الموظف</th><th>حضور</th><th>غياب</th><th>ساعات</th><th>إضافي ساعة</th><th>عجز ساعة</th><th>اليوميات</th><th>الإضافي</th><th>خصم العجز</th><th>خصم الغياب</th><th>الصافي</th></tr>${list.map(x=>`<tr><td><a style="color:#1e5fd8;text-decoration:underline" onclick="A.open(${x.e.id})">${E(x.e.name)}</a></td><td>${x.T.pres}</td><td>${x.T.abs}</td><td>${fh(x.T.hours)}</td><td>${fh(x.T.ot)}</td><td>${fh(x.T.def)}</td><td>${fm(x.T.daily)}</td><td>${fm(x.T.otPay)}</td><td>${fm(x.T.defPay)}</td><td>${fm(x.T.absTotal)}</td><td><b>${fm(x.T.net)}</b></td></tr>`).join('')}</table></div>`;
 else{const x=list[0],T=x.T;h+=`<h3>${E(x.e.name)} (${E(x.e.code)})</h3><div class="tw"><table><tr><th>التاريخ</th><th>اليوم</th><th>حضور</th><th>انصراف</th><th>ساعات</th><th>إضافي</th><th>عجز</th><th>اليومية</th><th>قيمة الإضافي</th><th>خصم العجز</th><th>يومية غير مستحقة</th><th>جزاء الغياب</th><th>الحالة</th></tr>${x.rows.map(r=>`<tr class="${r.status==='غياب'?'ab':/إجازة/.test(r.status)?'lv':/بانتظار|لم يسجل/.test(r.status)?'in':''}"><td>${r.date}</td><td>${DN[r.dow]}</td><td>${hm(r.in)}</td><td>${hm(r.out)}</td><td>${r.mins!=null?fh(r.mins/60):'—'}</td><td>${fh(r.ot)}</td><td>${fh(r.def)}</td><td>${r.daily!=null?fm(r.daily):'—'}</td><td>${r.otPay!=null?fm(r.otPay):'—'}</td><td>${r.defPay!=null?fm(r.defPay):'—'}</td><td>${r.absUnpaid!=null?fm(r.absUnpaid):'—'}</td><td>${r.absPen?fm(r.absPen):'—'}</td><td>${r.status}</td></tr>`).join('')}</table></div>
 <h3>ملخص الفترة</h3><table class="sum">${[['أيام العمل المتوقعة',T.exp],['أيام الحضور',T.pres],['أيام الغياب',T.abs],['أيام الإجازة',T.leave],['حضور غير مكتمل (غير محسوب)',T.inc],['إجمالي ساعات العمل',fh(T.hours)],['إجمالي ساعات الإضافي',fh(T.ot)],['إجمالي ساعات العجز',fh(T.def)],['إجمالي اليوميات المستحقة',fm(T.daily)+' ج.م'],['+ قيمة الإضافي',fm(T.otPay)+' ج.م'],['− خصم العجز',fm(T.defPay)+' ج.م'],['− جزاء الغياب الإضافي',fm(T.absPen)+' ج.م'],['(يومية الغياب غير المستحقة، لا تُخصم مرتين)',fm(T.absUnpaid)+' ج.م'],['صافي المستحق',fm(T.net)+' ج.م']].map(z=>`<tr><td>${z[0]}</td><td>${z[1]}</td></tr>`).join('')}</table>${T.inc?'<div class="warn">يوجد حضور بدون انصراف؛ لم تُحسب أيامه حتى تصحيحه من تبويب الحضور.</div>':''}`}
 return h+'</div>'}
async function vSet(){const lb=await gm('lastBackup'),au=(await DB.all('audit')).reverse().slice(0,60);
 return `<div class="card"><h3>أيام العمل والحسابات</h3>${[6,0,1,2,3,4,5].map(i=>`<label><input type="checkbox" id="wd${i}" ${S.workdays.includes(i)?'checked':''} style="width:auto"> ${DN[i]}</label> `).join('')}
 <label>تقريب دقائق العمل (دقيقة)</label><input id="rs" type="number" value="${S.roundStep}"><label>اتجاه التقريب</label><select id="rm">${[['nearest','الأقرب'],['down','لأسفل'],['up','لأعلى']].map(x=>`<option value="${x[0]}" ${S.roundMode===x[0]?'selected':''}>${x[1]}</option>`).join('')}</select>
 <label>مدة السماح قبل احتساب العجز (دقيقة)</label><input id="gr" type="number" value="${S.grace}"><button class="btn bl" onclick="A.saveSet()">حفظ الإعدادات</button></div>
 <div class="card"><h3>الإجازات الرسمية</h3><div class="row"><input id="h_d" type="date"><input id="h_n" placeholder="الاسم"></div><button class="btn" onclick="A.addHol()">إضافة</button>${S.holidays.map(h=>`<div>${h.d} ${E(h.name)} <a onclick="A.delHol('${h.d}')">❌</a></div>`).join('')}</div>
 <div class="card"><h3>النسخ الاحتياطي</h3><p>آخر نسخة: ${lb?wall(lb):'لا يوجد'}. البيانات محلية وتضيع بمسح بيانات المتصفح أو فقد الجهاز.</p><button class="btn bl" onclick="A.backup()">تنزيل نسخة احتياطية</button><label>استعادة نسخة</label><input type="file" accept=".json" onchange="A.restore(this.files[0])"></div>
 <div class="card"><h3>تغيير الرقم السري</h3><input id="p0" type="password" inputmode="numeric" placeholder="الحالي"><input id="p1" type="password" inputmode="numeric" placeholder="الجديد"><button class="btn" onclick="A.setPin()">تغيير</button></div>
 <div class="card"><h3>بيانات تجريبية</h3><button class="btn" onclick="A.demo()">تحميل</button><button class="btn rd" onclick="A.clearDemo()">حذف التجريبي</button></div>
 <div class="card"><h3>سجل التعديلات (آخر 60)</h3><div class="tw"><table><tr><th>الوقت</th><th>الإجراء</th><th>قبل</th><th>بعد</th><th>السبب</th></tr>${au.map(a=>`<tr><td>${wall(a.ts)}</td><td>${a.action}</td><td style="white-space:normal;max-width:200px;font-size:11px">${E(a.old).slice(0,150)}</td><td style="white-space:normal;max-width:200px;font-size:11px">${E(a.nw).slice(0,150)}</td><td>${E(a.reason)}</td></tr>`).join('')}</table></div></div>`}
(async()=>{await DB.open();if(navigator.storage?.persist)navigator.storage.persist();await load();await clockCheck();viewEmp()})();
