'use strict';
/* Every file format a map can be saved in or opened from.
   encode(fmt,name,root) -> text or bytes.  decode(ext,bytes) -> {root,name,native} or {maps}. */
const MMF=(()=>{
const DOCS=[
  ['mindmap','Mind Maps'],['json','JSON'],['xmind','XMind'],['mm','FreeMind'],['opml','OPML'],
  ['md','Markdown'],['txt','Text'],['csv','CSV (Excel)'],['html','Web page']
];
const PICTURES=[['png','PNG image'],['svg','SVG image'],['pdf','PDF']];
const ALL=[...DOCS,...PICTURES];
const isPicture=f=>PICTURES.some(p=>p[0]===f);
const isDoc=f=>DOCS.some(p=>p[0]===f);
const keepsAll=f=>f==='mindmap'||f==='json';
const label=f=>{const x=ALL.find(p=>p[0]===f);return x?x[1]+' (.'+x[0]+')':f};

const xe=t=>String(t).replace(/[&<>"\n]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\n':'&#10;'}[c]));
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
  const size=dir.reduce((q,x)=>q+x.length,0),parts=[...out,...dir,rec([[0x06054b50,4],[0,4],[files.length,2],[files.length,2],[size,4],[at,4],[0,2]])];
  const all=new Uint8Array(parts.reduce((q,x)=>q+x.length,0));let p=0;parts.forEach(x=>{all.set(x,p);p+=x.length});
  return all;
}
const xm=n=>({id:n.id,title:n.text,children:{attached:n.children.map(xm)}});
function encode(fmt,name,root){
  switch(fmt){
    case 'mindmap':case 'json':return JSON.stringify({mm:1,name,root},null,fmt==='json'?2:0);
    case 'xmind':return zip([['content.json',JSON.stringify([{id:'sheet1',class:'sheet',title:name,rootTopic:xm(root)}])],['metadata.json','{}'],['manifest.json','{"file-entries":{"content.json":{},"metadata.json":{}}}']]);
    case 'mm':return '<map version="1.0.1">'+tree(root,(n,k)=>`<node TEXT="${xe(n.text)}">${k}</node>`)+'</map>';
    case 'opml':return '<?xml version="1.0" encoding="UTF-8"?><opml version="2.0"><body>'+tree(root,(n,k)=>`<outline text="${xe(n.text)}">${k}</outline>`)+'</body></opml>';
    case 'md':return asText(root);
    case 'txt':return asText(root).replace(/^( *)- /gm,'$1');
    case 'csv':{const rows=[['Level','Topic','Parent']],w=(n,d,p)=>{rows.push([d,n.text,p]);n.children.forEach(c=>w(c,d+1,n.text))};w(root,0,'');
      return '\ufeff'+rows.map(r=>r.map(v=>'"'+String(v).replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')+'"').join(',')).join('\r\n')}
    case 'html':return '<!DOCTYPE html><meta charset="utf-8"><ul dir="auto">'+tree(root,(n,k)=>`<li>${xe(n.text).replace(/&#10;/g,'<br>')}${k?'<ul>'+k+'</ul>':''}</li>`)+'</ul>';
  }
  throw new Error('Unknown format.');
}

/* ---- reading ---- */
async function unzip(b){
  const v=new DataView(b.buffer,b.byteOffset,b.byteLength),dec=new TextDecoder(),out={};
  let end=b.length-22;while(end>=0&&v.getUint32(end,true)!==0x06054b50)end--;
  if(end<0)throw new Error('not a zip file');
  let p=v.getUint32(end+16,true);
  for(let i=v.getUint16(end+10,true);i>0;i--){
    const method=v.getUint16(p+10,true),size=v.getUint32(p+20,true),nl=v.getUint16(p+28,true),at=v.getUint32(p+42,true);
    const name=dec.decode(b.subarray(p+46,p+46+nl));
    if(name==='content.json'||name==='content.xml'){
      const from=at+30+v.getUint16(at+26,true)+v.getUint16(at+28,true),raw=b.slice(from,from+size);
      out[name]=method===0?dec.decode(raw):await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    }
    p+=46+nl+v.getUint16(p+30,true)+v.getUint16(p+32,true);
  }
  return out;
}
const topic=(t,kids)=>{const n=mk(String(t||''),'#1d2433');n.children=kids;return n};
function paint(r){
  r.color='#1d2433';
  r.children.forEach((k,i)=>{const c=PAL[i%PAL.length],w=x=>{x.color=c;x.children.forEach(w)};w(k)});
  return r;
}
const oneRoot=list=>{if(!list.length)throw new Error('This file has no topics.');return paint(list.length===1?list[0]:topic('Imported map',list))};
const kidsNamed=(el,tag)=>[...el.children].filter(c=>c.localName===tag);
function xml(text){const d=new DOMParser().parseFromString(text,'application/xml');if(d.querySelector('parsererror'))throw new Error('This file is damaged.');return d}
function csvRows(t){
  const rows=[];let row=[],cell='',q=false;
  for(let i=0;i<t.length;i++){const c=t[i];
    if(q){if(c==='"'){if(t[i+1]==='"'){cell+=c;i++}else q=false}else cell+=c}
    else if(c==='"')q=true;else if(c===','){row.push(cell);cell=''}
    else if(c==='\n'){row.push(cell);rows.push(row);row=[];cell=''}else if(c!=='\r')cell+=c}
  if(cell||row.length){row.push(cell);rows.push(row)}
  return rows;
}
async function read(ext,bytes){
  if(ext==='xmind'){
    const z=await unzip(bytes);
    if(z['content.json']){const w=t=>topic(t.title,((t.children||{}).attached||[]).map(w));return oneRoot([w(JSON.parse(z['content.json'])[0].rootTopic)])}
    const w=t=>topic((kidsNamed(t,'title')[0]||{}).textContent,kidsNamed(t,'children').flatMap(c=>kidsNamed(c,'topics')).filter(c=>(c.getAttribute('type')||'attached')==='attached').flatMap(c=>kidsNamed(c,'topic')).map(w));
    const sheet=xml(z['content.xml']).getElementsByTagName('sheet')[0];
    return oneRoot(kidsNamed(sheet,'topic').map(w));
  }
  const text=new TextDecoder().decode(bytes).replace(/^\ufeff/,'');
  if(ext==='mm'){const w=e=>topic(e.getAttribute('TEXT'),kidsNamed(e,'node').map(w));return oneRoot(kidsNamed(xml(text).documentElement,'node').map(w))}
  if(ext==='opml'){const w=e=>topic(e.getAttribute('text'),kidsNamed(e,'outline').map(w));return oneRoot(kidsNamed(xml(text).getElementsByTagName('body')[0],'outline').map(w))}
  if(ext==='html'){
    const d=new DOMParser().parseFromString(text.replace(/<br\s*\/?>/gi,'\n'),'text/html'),ul=d.querySelector('ul');
    const w=li=>topic([...li.childNodes].filter(c=>!/^(UL|OL)$/.test(c.nodeName)).map(c=>c.textContent).join('').trim(),kidsNamed(li,'ul').flatMap(u=>kidsNamed(u,'li')).map(w));
    return oneRoot(ul?kidsNamed(ul,'li').map(w):[]);
  }
  if(ext==='csv'){
    const top=[],st=[];
    csvRows(text).slice(1).forEach(r=>{const d=+r[0];if(r.length<2||!(d>=0))return;const n=topic(r[1].replace(/^'(?=[=+\-@])/,''),[]);
      st.length=Math.min(d,st.length);(st.length?st[st.length-1].children:top).push(n);st.push(n)});
    return oneRoot(top);
  }
  const r=fromText(text);if(!r)throw new Error('This file is not a mind map.');
  return r;
}
async function decode(ext,bytes,fileName){
  ext=String(ext).toLowerCase();
  if(ext==='mindmap'||ext==='json'){
    let o;try{o=JSON.parse(new TextDecoder().decode(bytes).replace(/^\ufeff/,''))}catch(x){throw new Error('This file is not a mind map.')}
    if(o&&Array.isArray(o.maps))return{maps:o.maps};
    const r=norm(o&&(o.root||o));if(!r)throw new Error('This file is not a mind map.');
    return{root:r,name:o.name||fileName,native:!!(o.mm&&!o.packed)||ext==='mindmap'};
  }
  const r=await read(ext,bytes);
  return{root:r,name:r.text||fileName,native:false};
}
return{DOCS,PICTURES,ALL,isDoc,isPicture,keepsAll,label,encode,decode};
})();
