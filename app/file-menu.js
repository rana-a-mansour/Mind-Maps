'use strict';
(()=>{
const el=(t,p={},...k)=>{const e=Object.assign(document.createElement(t),p);e.append(...k);return e};
const btn=(t,f)=>el('button',{type:'button',textContent:t,onclick:f});
const col=(...k)=>el('div',{className:'fm-col'},...k);
const sel=(o,v)=>{const s=el('select',{},...o.map(([value,textContent])=>el('option',{value,textContent})));s.value=v;return s};
const auto=()=>localStorage.getItem('mm-auto')!=='0';
const cur=()=>entryOf(docId);
const linked=e=>!!(e&&e.src&&e.src!=='browser');
const isSaved=e=>!!(e&&e.rid);
document.head.append(el('style',{textContent:`
#otabs{display:flex;justify-content:flex-start;align-items:flex-end;gap:3px;overflow-x:auto;padding:5px 8px 0;direction:ltr;background:#fff}
#otabs>div{display:flex;align-items:center;border:1px solid #cdd3dd;border-bottom:0;border-radius:7px 7px 0 0;white-space:nowrap;background:#e8ecf2;flex:none;height:30px}
#otabs>div.on{background:#fff;box-shadow:inset 0 2px #2563eb}
#otabs>div.home{border:0;background:none;padding:0 6px;box-shadow:none}
#otabs button{border:0;background:none;color:#2b3242;font:inherit;font-size:14px;cursor:pointer;padding:0 10px;height:100%}
#otabs>div.home button{padding:0 4px;color:#2b3242}
#otabs>div.home.on button{color:#2563eb}
#otabs>div button:last-child{color:#6b7385;padding:0 8px 0 2px}
.fm{position:fixed;z-index:999;width:240px;max-height:80vh;overflow:auto;background:Canvas;color:CanvasText;border:1px solid #8886;border-radius:8px;padding:4px;direction:ltr;box-shadow:0 6px 20px #0004}
.fm .r{display:flex;align-items:center}
.fm button{display:flex;flex:1;align-items:center;justify-content:space-between;gap:12px;min-width:0;text-align:left;border:0;background:none;color:inherit;font:inherit;padding:7px 12px;cursor:pointer}
.fm button.x{flex:none}
.fm button:hover{background:#8883}
.fm hr{border:0;border-top:1px solid #8885;margin:3px 0}
.tgl{width:34px;height:18px;border-radius:9px;background:#888;position:relative;flex:none;transition:background .2s}
.tgl::after{content:'';position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#fff;transition:left .2s}
.tgl.on{background:#22c55e}.tgl.on::after{left:18px}
.fm-col{display:flex;flex-direction:column;gap:8px;max-height:60vh;overflow:auto;font-size:14px}`}));

/* home, open maps bar, closing and forgetting */
const api=()=>window.mmApp.store;
let open=[],closed=docId;localStorage.setItem('mm-closed',docId);
const bar=el('div',{id:'otabs'});$('#bar').prepend(bar);
const atHome=()=>!$('#start').hidden;
function draw(){
  open=open.filter(entryOf);if(docId!==closed&&entryOf(docId)&&!open.includes(docId))open.push(docId);
  localStorage.setItem('mm-tabs',JSON.stringify(open));bar.textContent='';
  bar.append(el('div',{className:'home'+(atHome()?' on':'')},el('button',{type:'button',title:'Home','aria-label':'Home',innerHTML:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 11.2L12 4.2l8.5 7"/><path d="M6 9.6V19.5h12V9.6"/><path d="M10 19.5v-4.8h4v4.8"/></svg>',onclick:()=>showStart()})));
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

/* copy in one of the text formats: from Export As */
async function exportCopy(fmt){
  if(!STORE_OK){toast('Exporting files works in the installed app.');return}
  try{
    const p=await api().saveDialog({name:docName,formats:[[fmt,MMF.label(fmt)]],current:fmt});
    if(!p)return;
    const r=await api().write('folder',{rid:p.path,data:await contents(fmt),fresh:true});
    toast('Exported to '+r.rid+'.');
  }catch(x){toast('Could not export: '+x.message)}
}
window.exportCopy=exportCopy;

/* saving */
const oSync=queueSync;
queueSync=()=>{const e=cur();if(skipSync||!linked(e))return;
  if(auto()&&isSaved(e))return oSync();
  e.dirty=true;persistIdx();refreshSyncLabel()};
const lossyNote=f=>MMF.keepsAll(f)?'':' This format keeps the topic text only; notes, colours and layout stay in the app. Use .mindmap to keep everything.';
async function picture(fmt){
  const o=Object.assign({},EXD,{fmt,scope:'all'}),b=buildExport(o);
  if(fmt==='svg')return b.svg;
  const c=await rasterize(b,o.q,fmt==='pdf');
  if(fmt==='png')return new Uint8Array(await(await toBlob(c,'image/png')).arrayBuffer());
  const jpg=new Uint8Array(await(await toBlob(c,'image/jpeg',.95)).arrayBuffer());
  return new Uint8Array(await makePDF(jpg,c.width,c.height,b.w*.75,b.h*.75).arrayBuffer());
}
const contents=async fmt=>MMF.isPicture(fmt)?picture(fmt):MMF.encode(fmt,docName,JSON.parse(ser(root)));
// From now on the map lives in this file, in this format.
function link(id,src,rid,rev,fmt){
  const e=entryOf(id);if(!e)return;
  idx.list.forEach(x=>{if(x!==e&&x.src===src&&x.rid===rid){delete x.rid;delete x.src;delete x.saved;x.dirty=false}});
  Object.assign(e,{src,rid,rev,fmt,saved:true,dirty:false});delete e.conflict;delete e.root;delete e.from;persistIdx();
  if(id===docId)refreshSyncLabel();
}
// copyOnly: "Export As", which never changes where the map itself is saved.
async function toDevice(done,copyOnly){
  try{
    save();const id=docId;
    const p=await api().saveDialog({name:docName,formats:MMF.ALL,current:(!copyOnly&&cur().fmt)||(copyOnly?'png':'mindmap')});
    if(!p||id!==docId)return;
    const own=!copyOnly&&MMF.isDoc(p.ext);
    if(own){clearTimeout(syncT);syncT=null}
    const before=ser(root),r=await api().write('folder',{rid:p.path,data:await contents(p.ext),fresh:true});
    if(own){link(id,'folder',r.rid,r.rev,p.ext);if(ser(root)!==before)queueSync();toast('Saved to '+r.rid+'.'+lossyNote(p.ext));done&&done()}
    else toast('A copy was saved to '+r.rid+'.'+(copyOnly?'':' Pictures cannot be edited, so your map is not linked to it.'));
  }catch(x){toast('Could not save: '+x.message)}
}
// One window for the Drive folder, the name and the format together.
async function toDrive(done,copyOnly){
  if(!STORE_OK){toast('Google Drive works in the installed app.');return}
  try{
    if(!(await api().info()).drive.connected){
      dialog('Google Drive is not connected',col('Connect Google Drive first, then save.'),'Connect now',()=>{setTimeout(()=>connect(()=>toDrive(done,copyOnly)))});return;
    }
    const list=await api().driveFolders();
    const where=sel([...list.map(f=>[f.id,f.name]),['','+ New folder…']],list[0]?list[0].id:'');
    const folderName=el('input',{type:'text',placeholder:'New folder name'});folderName.hidden=!!where.value;where.onchange=()=>folderName.hidden=!!where.value;
    const name=el('input',{type:'text',value:docName,dir:'auto'});
    const type=sel(MMF.ALL.map(f=>[f[0],MMF.label(f[0])]),cur().fmt||'mindmap');
    dialog('Save to Google Drive',col(el('label',{},'Name ',name),el('label',{},'Folder ',where),folderName,el('label',{},'Format ',type)),'Save',()=>{
      if(!name.value.trim()||(!where.value&&!folderName.value.trim()))return false;
      const fmt=type.value,id=docId;
      (async()=>{try{
        save();const folder=where.value||await api().driveMakeFolder(folderName.value.trim()),own=!copyOnly&&MMF.isDoc(fmt);
        if(own){clearTimeout(syncT);syncT=null}
        const before=ser(root),r=await api().write('drive',{rid:null,name:name.value.trim()+'.'+fmt,folder,data:await contents(fmt)});
        if(own){link(id,'drive',r.rid,r.rev,fmt);if(ser(root)!==before)queueSync();toast('Saved to Google Drive.'+lossyNote(fmt));done&&done()}
        else toast('A copy was saved to Google Drive.');
      }catch(x){toast('Could not save: '+x.message)}})();
    });
  }catch(x){toast(x.message)}
}

/* opening */
const openFiles=async paths=>{for(const p of paths||[]){$('#dlg').hidden=true;await openRemote('folder',p)}};
// without the installed app (plain browser), files are read directly
function readFiles(list){
  [...list].forEach(async f=>{try{
    const got=await MMF.decode(f.name.split('.').pop(),new Uint8Array(await f.arrayBuffer()),f.name.replace(/\.[^.]+$/,''));
    if(got.maps)restoreBackup(got.maps);else{save();useDoc(uid(),got.name,got.root)}
  }catch(x){toast('Could not open '+f.name+': '+x.message)}});
}
const accept=MMF.DOCS.map(f=>'.'+f[0]).join();
const chooser=el('input',{type:'file',accept,multiple:true,hidden:true});document.body.append(chooser);
chooser.onchange=()=>{readFiles(chooser.files);chooser.value=''};
function openDevice(){if(STORE_OK)api().openDialog().then(openFiles).catch(x=>toast(x.message));else chooser.click()}
async function openDrive(){
  if(!STORE_OK){toast('Google Drive works in the installed app.');return}
  if((await api().info()).drive.connected)openFrom();else connect(openDrive);
}
$('#stBrowse').onclick=openDevice;$('#fOpen').onclick=openDevice;$('#stDrive').onclick=openDrive;
showRecent=()=>recentDialog();

/* drag map files onto the window */
const isFileDrag=ev=>[...(ev.dataTransfer?.types||[])].includes('Files');
const forNotes=ev=>!!ev.target.closest?.('#side,#dlg');
document.addEventListener('dragover',ev=>{if(!isFileDrag(ev)||forNotes(ev))return;ev.preventDefault();ev.dataTransfer.dropEffect='copy';document.body.classList.add('dropping')});
document.addEventListener('dragleave',ev=>{if(!ev.relatedTarget)document.body.classList.remove('dropping')});
document.addEventListener('drop',ev=>{
  document.body.classList.remove('dropping');
  if(!isFileDrag(ev)||forNotes(ev))return;
  ev.preventDefault();ev.stopPropagation();
  const list=[...ev.dataTransfer.files];
  if(!STORE_OK){readFiles(list);return}
  api().dropped(list).then(paths=>{if(!paths.length)toast('That file type cannot be opened as a map.');return openFiles(paths)}).catch(x=>toast(x.message));
},true);

/* double-click on a file in Explorer */
if(STORE_OK){
  const take=()=>api().pending().then(openFiles).catch(x=>toast(x.message));
  api().onPending(take);take();
}

const pictures=()=>MMF.PICTURES.map(([fmt,t])=>({t,f:()=>exportDialog({fmt})}));
function saveAsTwo(done){
  if(!STORE_OK){toast('Saving files works in the installed app.');return}
  dialog('Save As',col(btn('This device…',()=>{$('#dlg').hidden=true;toDevice(done)}),btn('Google Drive…',()=>{$('#dlg').hidden=true;toDrive(done)})),'Cancel',()=>{},true);
}
saveAs=()=>saveAsTwo();
function save1(done){if(isSaved(cur())){doSave();done&&done()}else saveAsTwo(done)}
function close(){
  const id=docId,e=cur();if(!e||id===closed){showStart();return}
  const finish=()=>{markClosed(id);showStart()};
  if(isSaved(e)&&(!e.dirty||auto())){doSave();finish();return}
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
const pick=el('input',{type:'file',accept,hidden:true});document.body.append(pick);
pick.onchange=async()=>{
  const file=pick.files[0];pick.value='';if(!file)return;
  try{
    const got=await MMF.decode(file.name.split('.').pop(),new Uint8Array(await file.arrayBuffer()),file.name);
    if(!got.root)throw new Error('That file holds several maps; open it instead.');
    const c=freshCopy(got.root);c.fl=1;c.fx=0;c.fy=250;
    snap();root.children.push(c);sel1(c.id);commit();fit();
  }catch(x){toast(x.message)}
};
const sel1=id=>{window.eval('sel='+JSON.stringify(id)+';ms=new Set([sel])')};

// The detailed location of the map, for Properties.
function whereIs(e){
  const line=t=>el('div',{textContent:t,dir:'ltr',style:'word-break:break-all;user-select:text;font-size:13px'});
  const copy=text=>btn('Copy path',()=>navigator.clipboard.writeText(text()).then(()=>toast('Path copied')));
  if(!isSaved(e))return [el('strong',{textContent:'Location'}),line(e&&e.from?'Opened as a copy from '+e.from:'Not saved to a file yet')];
  const out=[el('strong',{textContent:'Location'})],format=el('small',{textContent:'Format: '+MMF.label(e.fmt||'mindmap')});
  if(e.src==='folder'){out.push(line(e.rid),format,el('div',{className:'row'},copy(()=>e.rid),btn('Show in folder',()=>api().showItem(e.rid))))}
  else{const p=line('Google Drive (reading the folder path…)');out.push(p,format,copy(()=>p.textContent));
    api().driveLocation(e.rid).then(l=>{p.textContent=l.path;if(l.link)p.after(el('a',{href:l.link,target:'_blank',textContent:'Open in Google Drive'}))}).catch(()=>{p.textContent='Google Drive (the folder path could not be read right now)'})}
  return out;
}
function properties(){
  const p=root.props||{},f={},b=col();
  [['title','Title',root.text],['author','Author',p.author||localStorage.getItem('mm-author')],['subject','Subject',p.subject],['keywords','Keywords',p.keywords],['comments','Comments',p.comments]].forEach(([k,l,v])=>{
    f[k]=el('input',{type:'text',value:v||'',dir:'auto'});b.append(el('label',{},l,el('br'),f[k]))});
  let t=0,n=0;all(root,x=>{t++;n+=(x.notes||[]).length});const e=cur();
  b.append(el('small',{textContent:`${t} topics, ${n} notes, ${Math.round(ser(root).length/1024)} KB. Modified ${new Date(e?e.t:Date.now()).toLocaleString()}.`}),...whereIs(e));
  dialog('Properties',b,'Apply',()=>{const v=f.title.value.trim();if(!v)return false;snap();root.text=v;root.props={author:f.author.value,subject:f.subject.value,keywords:f.keywords.value,comments:f.comments.value};commit()});
}


/* help: collapsible shortcut groups */
$('#fProps').onclick=properties;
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
      if(i.sw){const s=el('span',{className:'tgl'+(auto()?' on':'')});b.append(s);b.setAttribute('role','switch');b.onclick=()=>{i.f();s.classList.toggle('on',auto())}}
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
  const it=(t,f,o)=>({t,f,...o}),sub=(t,s)=>({t,sub:s});
  const r=at.getBoundingClientRect();
  panel([
    sub('New',()=>[it('Blank map',newMap),sub('Template',()=>TPL.map(x=>it(x.n,()=>{save();useDoc(uid(),x.n,fromTpl(x.t))})))]),
    sub('Open',()=>[it('From this device',openDevice),it('From Google Drive',openDrive),
      sub('From recent maps',()=>recent().map(d=>it(d.name,()=>switchDoc(d.id),{x:()=>forget(d.id)})))]),
    null,it('Save',()=>save1()),
    sub('Save As',()=>[it('This device…',()=>STORE_OK?toDevice():saveAsTwo()),it('Google Drive…',()=>toDrive())]),
    it('Auto save',()=>{localStorage.setItem('mm-auto',auto()?'0':'1');queueSync()},{sw:true}),
    null,it('Import From',()=>pick.click()),it('Copy as text',()=>window.copyAsText()),it('Export As…',()=>window.openExportAs()),it('Print',printMap),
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
