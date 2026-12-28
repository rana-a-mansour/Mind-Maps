'use strict';
(()=>{
const el=(t,p={},...k)=>{const e=Object.assign(document.createElement(t),p);e.append(...k);return e};
const btn=(t,f)=>el('button',{type:'button',textContent:t,onclick:f});
const col=(...k)=>el('div',{className:'fm-col'},...k);
const sel=(o,v)=>{const s=el('select',{},...o.map(([value,textContent])=>el('option',{value,textContent})));s.value=v;return s};
const auto=()=>localStorage.getItem('mm-auto')!=='0';
const cur=()=>entryOf(docId);
const linked=e=>!!(e&&e.src&&e.src!=='browser');
const isSaved=e=>!!(e&&(e.saved||e.rid));
document.head.append(el('style',{textContent:`
#otabs{display:flex;justify-content:flex-start;gap:2px;overflow-x:auto;padding:4px 6px 0;direction:ltr}
#otabs>div{display:flex;border:1px solid #8886;border-bottom:0;border-radius:8px 8px 0 0;white-space:nowrap;opacity:.65;flex:none}
#otabs>div.on{opacity:1;box-shadow:inset 0 3px #3b82f6}
#otabs button{border:0;background:none}
.fm{position:fixed;z-index:999;width:240px;max-height:80vh;overflow:auto;background:Canvas;color:CanvasText;border:1px solid #8886;border-radius:8px;padding:4px;direction:ltr;box-shadow:0 6px 20px #0004}
.fm .r{display:flex;align-items:center}
.fm button{display:flex;flex:1;align-items:center;justify-content:space-between;gap:12px;min-width:0;text-align:left;border:0;background:none;color:inherit;font:inherit;padding:7px 12px;cursor:pointer}
.fm button.x{flex:none}
.fm button:hover{background:#8883}
.fm hr{border:0;border-top:1px solid #8885;margin:3px 0}
.sw{width:34px;height:18px;border-radius:9px;background:#888;position:relative;transition:background .2s}
.sw::after{content:'';position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#fff;transition:left .2s}
.sw.on{background:#22c55e}.sw.on::after{left:18px}
.fm-col{display:flex;flex-direction:column;gap:8px;max-height:60vh;overflow:auto;font-size:14px}`}));

/* home, open maps bar, closing and forgetting */
const api=()=>window.mmApp.store;
let open=[],closed=localStorage.getItem('mm-closed');try{open=JSON.parse(localStorage.getItem('mm-tabs'))||[]}catch(x){}
const bar=el('div',{id:'otabs'});$('#bar').prepend(bar);
const atHome=()=>!$('#start').hidden;
function draw(){
  open=open.filter(entryOf);if(docId!==closed&&entryOf(docId)&&!open.includes(docId))open.push(docId);
  localStorage.setItem('mm-tabs',JSON.stringify(open));bar.textContent='';
  bar.append(el('div',{className:atHome()?'on':''},btn('⌂ Home',()=>showStart())));
  open.forEach(id=>bar.append(el('div',{className:id===docId&&!atHome()?'on':''},
    btn(entryOf(id).name,()=>{if(id!==docId)switchDoc(id);else{hideStart();draw()}}),
    btn('×',async()=>{if(id!==docId)await switchDoc(id);close()}))));
}
const oName=showName;showName=(...a)=>{oName(...a);draw()};
const oStart=showStart;showStart=()=>{oStart();$('#start').style.top=bar.getBoundingClientRect().bottom+'px';draw()};
const oHide=hideStart;hideStart=()=>{oHide();draw()};
const oSave=save;save=()=>docId===closed?true:oSave();
const oUse=useDoc;useDoc=(...a)=>{closed=null;localStorage.removeItem('mm-closed');oUse(...a)};
document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&atHome()&&docId===closed&&$('#dlg').hidden)ev.stopImmediatePropagation()},true);
const markClosed=id=>{if(id===docId){closed=id;localStorage.setItem('mm-closed',id)}open=open.filter(x=>x!==id)};
function drop(id){markClosed(id);idx.list=idx.list.filter(d=>d.id!==id);localStorage.removeItem('mm-d-'+id);persistIdx();draw()}
function forget(id,after){
  const e=entryOf(id);
  dialog('Remove from recent',col('Remove “'+e.name+'” from the list?'+(isSaved(e)&&!e.dirty?' The saved file is not deleted.':' It has unsaved changes that will be lost.')),'Remove',()=>{drop(id);if(atHome())showStart();after&&setTimeout(after)});
}
const recent=()=>[...idx.list].sort((a,b)=>b.t-a.t).slice(0,10);
function recentDialog(){
  const b=col(...recent().map(d=>el('div',{},btn(d.name,()=>{$('#dlg').hidden=true;switchDoc(d.id)}),btn('×',()=>forget(d.id,recentDialog)))));
  dialog('Recent maps',b,'Close',()=>{},true);
}
$('#stRecentBtn').onclick=recentDialog;

/* saving */
const oSync=queueSync;
queueSync=()=>{const e=cur();if(skipSync||!linked(e))return;
  if(auto()&&isSaved(e))return oSync();
  e.dirty=true;persistIdx();refreshSyncLabel()};
function moveTo(src,rid,done){
  const e=cur();save();Object.assign(e,{src,rid,rev:null,saved:true,dirty:true});delete e.root;delete e.conflict;persistIdx();pushDoc(docId);done&&done();
}
async function toDevice(done){
  const p=await api().saveDialog(cur().name);if(p)moveTo('folder',p,done);
}
async function pickFolder(then){
  try{
    if(!(await api().info()).drive.connected){
      dialog('Google Drive is not connected',col('Connect Google Drive first, then choose a folder.'),'Connect now',()=>{setTimeout(()=>connect(()=>pickFolder(then)))});return;
    }
    const list=await api().driveFolders();
    const s=sel([...list.map(f=>[f.id,f.name]),['','+ New folder…']],list[0]?list[0].id:'');
    const n=el('input',{type:'text',placeholder:'New folder name'});n.hidden=!!s.value;s.onchange=()=>n.hidden=!!s.value;
    dialog('Save to Google Drive',col(el('label',{},'Folder ',s),n),'Save',()=>{
      if(!s.value&&!n.value.trim())return false;
      (async()=>{try{await then(s.value||await api().driveMakeFolder(n.value.trim()))}catch(x){toast(x.message)}})();
    });
  }catch(x){toast(x.message)}
}
const toDrive=done=>pickFolder(async id=>{await api().driveUseFolder(id);moveTo('drive',null,done)});

/* other file formats */
const xe=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const tree=(n,f)=>f(n,n.children.map(c=>tree(c,f)).join(''));
function zip(files){
  const enc=new TextEncoder(),out=[],dir=[];let at=0;
  const crc=b=>{let c=~0;for(const x of b){c^=x;for(let k=0;k<8;k++)c=c>>>1^(0xEDB88320&-(c&1))}return ~c>>>0};
  const rec=a=>{const b=[];a.forEach(([v,n])=>{for(let i=0;i<n;i++)b.push(v>>>(8*i)&255)});return new Uint8Array(b)};
  for(const [name,text] of files){
    const n=enc.encode(name),d=enc.encode(text),mid=[[20,2],[0x800,2],[0,2],[0,2],[33,2],[crc(d),4],[d.length,4],[d.length,4],[n.length,2],[0,2]];
    const local=rec([[0x04034b50,4],...mid]);out.push(local,n,d);
    dir.push(rec([[0x02014b50,4],[20,2],...mid,[0,2],[0,2],[0,2],[0,4],[at,4]]),n);at+=local.length+n.length+d.length;
  }
  const size=dir.reduce((q,x)=>q+x.length,0);
  return new Uint8Array([...out,...dir,rec([[0x06054b50,4],[0,4],[files.length,2],[files.length,2],[size,4],[at,4],[0,2]])].flatMap(x=>[...x]));
}
const xm=n=>({id:n.id,title:n.text,children:{attached:n.children.map(xm)}});
const FORMATS=[
  ['json','JSON',()=>JSON.stringify({mm:1,name:docName,root:JSON.parse(ser(root))},null,2)],
  ['xmind','XMind',()=>zip([['content.json',JSON.stringify([{id:'sheet1',class:'sheet',title:docName,rootTopic:xm(root)}])],['metadata.json','{}'],['manifest.json','{"file-entries":{"content.json":{},"metadata.json":{}}}']])],
  ['mm','FreeMind',()=>'<map version="1.0.1">'+tree(root,(n,k)=>`<node TEXT="${xe(n.text)}">${k}</node>`)+'</map>'],
  ['opml','OPML',()=>'<?xml version="1.0" encoding="UTF-8"?><opml version="2.0"><body>'+tree(root,(n,k)=>`<outline text="${xe(n.text)}">${k}</outline>`)+'</body></opml>'],
  ['md','Markdown',()=>asText(root)],
  ['txt','Text',()=>asText(root).replace(/^( *)- /gm,'$1')],
  ['csv','CSV (Excel)',()=>{const rows=[['Level','Topic','Parent']],w=(n,d,p)=>{rows.push([d,n.text,p]);n.children.forEach(c=>w(c,d+1,n.text))};w(root,0,'');return '\ufeff'+rows.map(r=>r.map(v=>'"'+String(v).replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')+'"').join(',')).join('\r\n')}],
  ['html','Web page',()=>'<!DOCTYPE html><meta charset="utf-8"><ul dir="auto">'+tree(root,(n,k)=>`<li>${xe(n.text)}${k?'<ul>'+k+'</ul>':''}</li>`)+'</ul>']
];
const fileName=ext=>docName.replace(/[<>:"\/\\|?*\n]/g,'-')+'.'+ext;
function toFile([ext,,make]){el('a',{href:URL.createObjectURL(new Blob([make()])),download:fileName(ext)}).click()}
function toCloud([ext,,make]){
  if(!STORE_OK){toast('Google Drive works in the installed app.');return}
  pickFolder(async id=>{await api().driveUpload(fileName(ext),make(),id);toast('Saved to Google Drive')});
}
const pictures=()=>[['png','PNG image'],['svg','SVG image'],['pdf','PDF']].map(([fmt,t])=>({t,f:()=>exportDialog({fmt})}));

function saveAsTwo(done){
  if(!STORE_OK){toast('Saving files works in the installed app.');return}
  dialog('Save As',col(btn('Google Drive',()=>{$('#dlg').hidden=true;toDrive(done)}),btn('Folder on this device',()=>{$('#dlg').hidden=true;toDevice(done)})),'Cancel',()=>{},true);
}
saveAs=()=>saveAsTwo();
function save1(done){if(isSaved(cur())){doSave();done&&done()}else saveAsTwo(done)}
function close(){
  const id=docId,e=cur();if(!e||id===closed){showStart();return}
  const finish=()=>{markClosed(id);showStart()};
  if(isSaved(e)&&(!linked(e)||!e.dirty||auto())){doSave();finish();return}
  const no=btn("Don't save",()=>{
    $('#dlg').hidden=true;clearTimeout(syncT);
    if(isSaved(e)){e.dirty=false;e.rev=null;persistIdx();finish()}else{drop(id);showStart()}
  });
  dialog('Close map',col('Save changes to “'+e.name+'” before closing?',no),'Save',()=>{setTimeout(()=>save1(finish))});
}

/* sharing and Google Drive connection */
async function share(member){
  const e=cur();
  if(!(STORE_OK&&e.src==='drive'&&e.rid)){toast('Save this map to Google Drive first.');return}
  const mail=el('input',{type:'email',placeholder:'name@example.com'});
  const run=async m=>{try{await pushDoc(docId);const link=await api().share(e.rid,m);
    if(m)toast('Added '+m+' as editor');else{await navigator.clipboard.writeText(link);toast('Link copied (works for added members)')}}
    catch(x){toast(x.message)}};
  if(member)dialog('Add member (can edit)',col(mail),'Add',()=>{if(!mail.value||!mail.validity.valid)return false;run(mail.value)});
  else run('');
}
async function connect(then){
  if(!(await api().info()).drive.hasCreds){toast('Google sign-in is not set up in this version yet.');return}
  const name=el('input',{type:'text',value:'Mind Maps'});
  dialog('Connect Google Drive',col('Choose your Google account in the browser.',el('label',{},'Drive folder for your maps ',name)),'Sign in with Google',()=>{
    (async()=>{try{
      toast('Finish signing in in your browser…');await api().driveConnect();
      await api().driveUseFolder(await api().driveMakeFolder(name.value.trim()||'Mind Maps'));
      toast('Google Drive is connected');then&&then();
    }catch(x){toast(x.message)}})();
  });
}

/* options */
async function options(){
  const a=el('input',{type:'text',value:localStorage.getItem('mm-author')||'',placeholder:'Your name'});
  const b=col(el('label',{},'Author name ',a));
  if(STORE_OK){
    const i=await api().info(),path=el('small',{textContent:i.root});
    b.append(el('div',{},'Default save folder'),path,btn('Change folder…',async()=>{const p=await api().chooseFolder(true);if(p){path.textContent=p;stInfoC=await api().info()}}),
      el('div',{},'Google Drive: '+(i.drive.connected?'connected '+i.drive.email:'not connected')),
      btn(i.drive.connected?'Disconnect':'Connect Google Drive',async()=>{if(i.drive.connected){await api().driveDisconnect();options()}else connect(options)}));
  }
  b.append(btn('Check for updates',()=>$('#fUpd').click()));
  dialog('Options',b,'Apply',()=>{localStorage.setItem('mm-author',a.value)});
}
if(STORE_OK)api().info().then(async i=>{if(i.defaultSrc==='browser'){await api().setDefault('folder');stInfoC=await api().info()}});

/* import as floating topic */
const pick=el('input',{type:'file',accept:'.mindmap,.json,.txt,.md',hidden:true});document.body.append(pick);
pick.onchange=()=>readFile(pick,(f,t)=>{
  const r=fromText(t);if(!r){toast('That file is not a map or an outline.');return}
  const c=freshCopy(r.root||r);c.fl=1;c.fx=0;c.fy=250;
  snap();root.children.push(c);sel1(c.id);commit();fit();
});
const sel1=id=>{window.eval('sel='+JSON.stringify(id)+';ms=new Set([sel])')};

function properties(){
  const p=root.props||{},f={},b=col();
  [['title','Title',root.text],['author','Author',p.author||localStorage.getItem('mm-author')],['subject','Subject',p.subject],['keywords','Keywords',p.keywords],['comments','Comments',p.comments]].forEach(([k,l,v])=>{
    f[k]=el('input',{type:'text',value:v||'',dir:'auto'});b.append(el('label',{},l,el('br'),f[k]))});
  let t=0,n=0;all(root,x=>{t++;n+=(x.notes||[]).length});const e=cur();
  b.append(el('small',{textContent:`${t} topics, ${n} notes, ${Math.round(ser(root).length/1024)} KB. Modified ${new Date(e.t).toLocaleString()}. Location: ${SRC_LABEL[e.src||'browser']}`}));
  dialog('Properties',b,'Apply',()=>{const v=f.title.value.trim();if(!v)return false;snap();root.text=v;root.props={author:f.author.value,subject:f.subject.value,keywords:f.keywords.value,comments:f.comments.value};commit()});
}


/* help: collapsible shortcut groups */
const oKeys=showKeys;
showKeys=()=>{oKeys();const body=$('#dlg .db').children[1];[...body.children].forEach(g=>{const h=g.querySelector('strong');if(!h)return;const d=el('details',{},el('summary',{},h));d.append(...g.childNodes);g.replaceWith(d)})};
$('#bKeys').onclick=showKeys;$('#bKeys').closest('.g').hidden=true;

/* File menu with side submenus */
let panels=[];const hide=(n=0)=>{panels.splice(n).forEach(p=>p.remove())};
function panel(items,level,x,y,left){
  hide(level);
  const p=el('div',{className:'fm'});
  items.forEach(i=>{
    if(!i){p.append(el('hr'));return}
    const row=el('div',{className:'r'}),b=btn('',null);b.append(el('span',{textContent:i.t}));
    if(i.sub){b.append(el('span',{textContent:'›'}));
      const go=()=>{const r=row.getBoundingClientRect();panel(i.sub(),level+1,r.right,r.top-5,r.left)};b.onclick=go;b.onmouseenter=go}
    else{b.onmouseenter=()=>hide(level+1);
      if(i.sw){const s=el('span',{className:'sw'+(auto()?' on':'')});b.append(s);b.setAttribute('role','switch');b.onclick=()=>{i.f();s.classList.toggle('on',auto())}}
      else b.onclick=()=>{hide();i.f()}}
    row.append(b);
    if(i.x){const x=btn('×',()=>{hide();i.x()});x.className='x';x.title='Remove from recent';row.append(x)}
    p.append(row);
  });
  document.body.append(p);panels.push(p);
  if(x+p.offsetWidth>innerWidth&&left!=null)x=left-p.offsetWidth;
  p.style.left=Math.max(0,x)+'px';p.style.top=Math.max(0,Math.min(y,innerHeight-p.offsetHeight-4))+'px';
}
function show(at){
  if(panels.length)return hide();
  const it=(t,f,o)=>({t,f,...o}),sub=(t,s)=>({t,sub:s}),drive=()=>STORE_OK?openFrom('drive'):toast('Google Drive works in the installed app.');
  const r=at.getBoundingClientRect();
  panel([
    sub('New',()=>[it('Blank map',newMap),sub('Template',()=>TPL.map(x=>it(x.n,()=>{save();useDoc(uid(),x.n,fromTpl(x.t))})))]),
    sub('Open',()=>[it('From device',()=>$('#fo').click()),it('From Google Drive',drive),
      sub('Recent maps',()=>recent().map(d=>it(d.name,()=>switchDoc(d.id),{x:()=>forget(d.id)})))]),
    null,it('Save',()=>save1()),
    sub('Save As',()=>[
      sub('Google Drive',()=>[it('Mind Maps (.mindmap)',()=>STORE_OK?toDrive():drive()),...FORMATS.map(f=>it(f[1]+' (.'+f[0]+')',()=>toCloud(f)))]),
      sub('Folder on this device',()=>[it('Mind Maps (.mindmap)',()=>STORE_OK?toDevice():saveAsTwo()),...FORMATS.map(f=>it(f[1]+' (.'+f[0]+')',()=>toFile(f))),...pictures()])]),
    it('Auto save',()=>{localStorage.setItem('mm-auto',auto()?'0':'1');queueSync()},{sw:true}),
    null,it('Import From',()=>pick.click()),sub('Export As',()=>[...pictures(),...FORMATS.map(f=>it(f[1],()=>toFile(f)))]),it('Print',printMap),
    null,it('Share link',()=>share(false)),it('Add member',()=>share(true)),
    null,it('Options',options),it('Properties',properties),it('Help',showKeys),it('Close',close)
  ],0,r.left,r.bottom);
}
document.addEventListener('click',ev=>{
  const t=ev.target.closest&&ev.target.closest('.tab[data-t="file"],#fSave,#fSaveAs,#fClose');
  if(!t){if(!panels.some(p=>p.contains(ev.target)))hide();return}
  ev.stopImmediatePropagation();ev.preventDefault();
  if(t.id==='fSave')save1();else if(t.id==='fSaveAs')saveAs();else if(t.id==='fClose')close();else show(t);
},true);
draw();if(atHome())showStart();
})();
