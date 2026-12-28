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
#otabs{display:flex;gap:2px;overflow-x:auto;padding:4px 6px 0}
#otabs div{display:flex;border:1px solid #8886;border-bottom:0;border-radius:8px 8px 0 0;white-space:nowrap;opacity:.65}
#otabs div.on{opacity:1;box-shadow:inset 0 3px #3b82f6}
#otabs button{border:0;background:none}
#fm{position:fixed;z-index:999;min-width:230px;max-height:80vh;overflow:auto;background:Canvas;color:CanvasText;border:1px solid #8886;border-radius:8px;padding:4px;direction:ltr}
#fm button,#fm summary{display:block;width:100%;text-align:left;border:0;background:none;color:inherit;font:inherit;padding:7px 10px;cursor:pointer}
#fm button:hover,#fm summary:hover{background:#8883}
#fm details>button{padding-left:26px}
#fm hr{border:0;border-top:1px solid #8885;margin:3px 0}
.fm-col{display:flex;flex-direction:column;gap:8px;max-height:60vh;overflow:auto;font-size:14px}`}));

/* open maps bar */
let open=[];try{open=JSON.parse(localStorage.getItem('mm-tabs'))||[]}catch(x){}
const bar=el('div',{id:'otabs',dir:'auto'});$('#bar').prepend(bar);
function draw(){
  open=open.filter(entryOf);if(entryOf(docId)&&!open.includes(docId))open.push(docId);
  localStorage.setItem('mm-tabs',JSON.stringify(open));bar.textContent='';
  open.forEach(id=>bar.append(el('div',{className:id===docId?'on':''},
    btn(entryOf(id).name,()=>{if(id!==docId)switchDoc(id)}),
    btn('×',async()=>{if(id!==docId)await switchDoc(id);close()}))));
}
const oName=showName;showName=(...a)=>{oName(...a);draw()};

/* saving */
const oSync=queueSync;
queueSync=()=>{const e=cur();if(skipSync||!linked(e))return;
  if(auto()&&isSaved(e))return oSync();
  e.dirty=true;persistIdx();refreshSyncLabel()};
const oUseSrc=useDocSrc;
useDocSrc=(...a)=>{oUseSrc(...a);const e=cur();if(e){e.saved=true;persistIdx();queueSync()}};
function save1(done){
  const e=cur();
  if(isSaved(e)){doSave();done&&done();return}
  const s=sel(STORE_OK?[['folder','This device (maps folder)'],['choose','This device (another folder)'],['drive','Google Drive']]:[['browser','Inside this app']],STORE_OK?'folder':'browser');
  dialog('Save As',col('Save “'+e.name+'” to:',s),'Save',()=>{(async()=>{
    let k=s.value,f;
    if(k==='choose'){f=await window.mmApp.store.chooseFolder(false);if(!f)return;k='folder'}
    if(k==='drive'&&!(await window.mmApp.store.info()).drive.connected){showStorage();return}
    save();Object.assign(e,{src:k,root:f,saved:true,dirty:k!=='browser'});persistIdx();doSave();done&&done();
  })()});
}
function close(){
  const id=docId,e=cur();
  const finish=()=>{open=open.filter(x=>x!==id);const n=open[open.length-1];if(n)switchDoc(n);else{draw();showStart()}};
  if(isSaved(e)&&(!linked(e)||!e.dirty||auto())){doSave();finish();return}
  const no=btn("Don't save",()=>{
    $('#dlg').hidden=true;clearTimeout(syncT);
    if(isSaved(e)){e.dirty=false;e.rev=null;persistIdx()}
    else{idx.list=idx.list.filter(d=>d.id!==id);localStorage.removeItem('mm-d-'+id);persistIdx()}
    finish();
  });
  dialog('Close map',col('Save changes to “'+e.name+'” before closing?',no),'Save',()=>{setTimeout(()=>save1(finish))});
}

/* import as floating topic */
const pick=el('input',{type:'file',accept:'.mindmap,.json,.txt,.md',hidden:true});document.body.append(pick);
pick.onchange=()=>readFile(pick,(f,t)=>{
  const r=fromText(t);if(!r){toast('That file is not a map or an outline.');return}
  const c=freshCopy(r.root||r);c.fl=1;c.fx=0;c.fy=250;
  snap();root.children.push(c);sel1(c.id);commit();fit();
});
const sel1=id=>{window.eval('sel='+JSON.stringify(id)+';ms=new Set([sel])')};

/* share */
const download=()=>{save();el('a',{href:URL.createObjectURL(new Blob([JSON.stringify({mm:1,name:docName,root:JSON.parse(ser(root))})])),download:docName+'.mindmap'}).click()};
async function share(member){
  const e=cur();
  if(!(STORE_OK&&e.src==='drive'&&e.rid)){toast('Save this map to Google Drive first.');return}
  const mail=el('input',{type:'email',placeholder:'name@example.com'});
  const run=async m=>{try{await pushDoc(docId);const link=await window.mmApp.store.share(e.rid,m);
    if(m)toast('Added '+m+' as editor');else{await navigator.clipboard.writeText(link);toast('Link copied (works for added members)')}}
    catch(x){toast(x.message)}};
  if(member)dialog('Add member (can edit)',col(mail),'Add',()=>{if(!mail.validity.valid||!mail.value)return false;run(mail.value)});
  else run('');
}
function attach(){
  const mail=el('input',{type:'email',placeholder:'Recipient email'}),f=sel([['map','Map file (.mindmap)'],['other','PNG, PDF, SVG…']],'map');
  dialog('Attach to email',col(mail,f,'The file is saved first; attach it to the email that opens.'),'Continue',()=>{
    setTimeout(()=>{f.value==='map'?download():exportDialog();window.open('mailto:'+encodeURIComponent(mail.value)+'?subject='+encodeURIComponent(docName))});
  });
}

/* options and properties */
const spell=()=>document.body.spellcheck=localStorage.getItem('mm-spell')!=='0';spell();
async function options(){
  const a=el('input',{type:'text',value:localStorage.getItem('mm-author')||'',placeholder:'Your name'});
  const as=el('input',{type:'checkbox',checked:auto()}),sp=el('input',{type:'checkbox',checked:document.body.spellcheck});
  const inf=STORE_OK?await window.mmApp.store.info():null;
  const d=inf&&sel([['folder','This device'],['drive','Google Drive'],['browser','Inside the app']],inf.defaultSrc);
  const b=col(el('label',{},'Author ',a),el('label',{},as,' Auto save'),el('label',{},sp,' Check spelling'));
  if(d)b.append(el('label',{},'Default save location ',d),btn('Storage and Google Drive…',showStorage));
  b.append(btn('Check for updates',()=>$('#fUpd').click()));
  dialog('Options',b,'Apply',()=>{localStorage.setItem('mm-author',a.value);localStorage.setItem('mm-auto',as.checked?'1':'0');localStorage.setItem('mm-spell',sp.checked?'1':'0');spell();if(d)window.mmApp.store.setDefault(d.value);queueSync()});
}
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

/* File menu */
let menu=null;const hide=()=>{menu&&menu.remove();menu=null};
function show(at){
  if(menu)return hide();
  const it=(t,f)=>btn(t,()=>{hide();f()}),sub=(t,...k)=>el('details',{},el('summary',{textContent:t}),...k),hr=()=>el('hr');
  const drive=f=>()=>STORE_OK?f():toast('Google Drive works in the installed app.');
  menu=el('div',{id:'fm'},
    sub('New',it('Blank map',newMap),sub('Template',...TPL.map(x=>it(x.n,()=>{save();useDoc(uid(),x.n,fromTpl(x.t))})))),
    sub('Open',it('From device',()=>$('#fo').click()),it('From Google Drive',drive(()=>openFrom('drive'))),
      sub('Recent maps',...[...idx.list].sort((a,b)=>b.t-a.t).slice(0,10).map(d=>it(d.name,()=>switchDoc(d.id))))),
    hr(),it('Save',()=>save1()),
    sub('Save As',it('Copy to folder or Google Drive',saveAs),it('Map file (.mindmap)',download),it('Other format',()=>exportDialog())),
    it('Auto save: '+(auto()?'On ✓':'Off'),()=>{localStorage.setItem('mm-auto',auto()?'0':'1');queueSync();toast('Auto save '+(auto()?'on':'off'))}),
    hr(),it('Import from (as floating topic)',()=>pick.click()),it('Export As',()=>exportDialog()),it('Print',printMap),
    hr(),sub('Share',it('Link (Google Drive)',()=>share(false)),it('Attach to email',attach)),it('Add member',()=>share(true)),
    hr(),it('Options',options),it('Properties',properties),it('Help: shortcuts',showKeys),it('Close',close));
  const r=at.getBoundingClientRect();menu.style.cssText=`left:${r.left}px;top:${r.bottom}px`;document.body.append(menu);
}
document.addEventListener('click',ev=>{
  const t=ev.target.closest&&ev.target.closest('.tab[data-t="file"],#fSave,#fSaveAs,#fClose');
  if(!t){if(menu&&!menu.contains(ev.target))hide();return}
  ev.stopImmediatePropagation();ev.preventDefault();
  if(t.id==='fSave')save1();else if(t.id==='fSaveAs')saveAs();else if(t.id==='fClose')close();else show(t);
},true);
draw();
})();
