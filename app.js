'use strict';
const $ = id => document.getElementById(id);
const icons={
  undo:'M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2',
  redo:'m15 5 6 6-6 6m6-6H10a6 6 0 0 0-6 6v2',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 5 2.2Q12 12 12 14M12 17h.01',
  select:'M4 3 20 12 13 14 10 21Z', down:'m6 9 6 6 6-6',
  export:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  pan:'M7 13V6a1.6 1.6 0 0 1 3.2 0v5-7a1.6 1.6 0 0 1 3.2 0v7-5a1.6 1.6 0 0 1 3.2 0v6-3a1.6 1.6 0 0 1 3.2 0v6a7 7 0 0 1-7 7h-1c-3 0-4-2-6-5L3 13q-1-4 4 0Z',
  snap:'M4 4h5v9a3 3 0 0 0 6 0V4h5v9a8 8 0 0 1-16 0ZM4 8h5m6 0h5',
  grid:'M3 3h18v18H3ZM9 3v18m6 0V3M3 9h18M3 15h18',
  minus:'M5 12h14',plus:'M5 12h14M12 5v14',fit:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  close:'M5 5l14 14M5 19 19 5',trash:'M4 6h16M9 6V3h6v3m3 0-1 15H7L6 6m4 4v7m4-7v7',
  rotate:'M3 10a9 9 0 1 1 2 8M3 4v6h6', check:'M4 12l5 5L20 6'
};
function icon(name,size=18){
  return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+icons[name]+'"/></svg>';
}
document.querySelectorAll('[data-icon]').forEach(el=>{
  el.innerHTML=icon(el.dataset.icon,el.dataset.icon==='down'?15:18);
  if(el.title)el.setAttribute('aria-label',el.title);
});
const labels={straight:'Straight',curve:'Curve',tee:'T-junction',cross:'Crossroads',taper:'Lane taper',rail:'Rail crossing'};
const storageKey='snaproads.project.v1';
const canvas=$('plan'), c=canvas.getContext('2d');
const undo=[],redo=[];
let project={name:'Crossing study',pieces:Roads.demo(),version:1};
let model,selected=null,tool='select',draft={...Roads.defaults},ghost=null,anchor=null;
let grid=true,snap=true,diagram=false,space=false,drag=null;
let w,h,z=1,ox=0,oy=0,base=1,timer,loadFailed=false;
function notice(t){
  $('toast').hidden=false;$('toast').textContent=t;
  clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,2700);
}
function decode(str){
  const obj=JSON.parse(str);
  if(obj?.version!==1||typeof obj.name!=='string'||!obj.name.trim()||obj.name.length>80)
    throw Error('Choose a Snaproads v1 project.');
  Roads.layout(obj.pieces);
  return {version:1,name:obj.name,pieces:obj.pieces};
}
try {
  const stored=localStorage.getItem(storageKey);
  if(stored)project=decode(stored);
} catch {loadFailed=true;notice('Could not load browser storage. Export JSON to keep your work.')}
function sync(save=true){
  model=Roads.layout(project.pieces);
  $('title').textContent=project.name;
  document.title=project.name+' · Snaproads';
  $('undo').disabled=!undo.length;$('redo').disabled=!redo.length;
  $('count').textContent=model.pieces.length+' pieces  ·  '+model.open.length+' open ends';
  if(save)try{
    localStorage.setItem(storageKey,JSON.stringify(project));
    $('saved').innerHTML=icon('check',14)+' Saved locally';
  }catch{$('saved').textContent='Export to save'}
  controls();draw();
}
function commit(next){
  const result=Roads.layout(next.pieces);
  if(model && result.joins.length<model.joins.length && next.pieces.length===model.pieces.length)
    notice('Loop opened. Check the exposed endpoints.');
  undo.push(project);if(undo.length>80)undo.shift();redo.length=0;
  project=next;sync();
}
function historyMove(from,to){
  if(!from.length)return;
  to.push(project);project=from.pop();
  selected=null;ghost=null;anchor=null;drag=null;tool='select';sync();fit();
}
function mode(t,id=null){
  tool=t;selected=id;ghost=null;anchor=null;
  if(labels[t])draft={...draft,type:t,length:t==='rail'?78:t==='taper'?150:100};
  controls();draw();
}
function remove(){
  if(selected===null)return;
  const pieces=Roads.remove(project.pieces,selected);
  selected=null;commit({...project,pieces});
}
function edit(changes){
  if(selected===null){Object.assign(draft,changes);ghost=null;controls();draw();return}
  const pieces=project.pieces.map(p=>p.id===selected?{...p,...changes}:p);
  try{commit({...project,pieces})}catch(e){notice(e.message);controls()}
}
function turn(){
  const p=model.nodes.get(selected)||draft;
  if(!p.link && (selected!==null||labels[tool]))edit({heading:(p.heading+45)%360});
}
function controls(){
  for(const id of ['pan','select',...Roads.types])$(id).setAttribute('aria-pressed',id===tool);
  for(const [id,on] of Object.entries({grid,snap,diagram,scale:!diagram}))$(id).setAttribute('aria-pressed',on);
  const el=$('inspector');el.replaceChildren();
  const p=model.nodes.get(selected)||(labels[tool]?draft:null);
  $('hint').textContent=tool==='pan'?'Drag to pan · V to select':labels[tool]?
    (snap?'Click a + to connect or click the grid to start a road':'Click to place independently · S to enable snapping'):
    'Pick a road piece or click a + to extend';
  if(!p){
    el.innerHTML='<h2>Properties</h2><p>Select a road to edit its dimensions or choose a piece to start building.</p>';
    return;
  }
  const head=document.createElement('div');head.className='line';
  head.innerHTML='<h2>'+labels[p.type]+'</h2><span class="grow"></span>';
  function action(name,id,title,callback){
    const b=document.createElement('button');b.innerHTML=icon(name,16);b.id=id;
    b.title=title;b.setAttribute('aria-label',title);b.onclick=callback;head.append(b);
  }
  if(!p.link)action('rotate','rotate','Rotate 45° (R)',turn);
  if(selected!==null)action('trash','remove','Delete piece',remove);
  action('close','cancel','Deselect',()=>mode('select'));el.append(head);
  function field(name,label,limits,unit='',locked=false){
    const row=document.createElement('label');row.append(label);
    let input;
    if(Array.isArray(limits)){
      const wrap=document.createElement('span');wrap.className='field';
      input=document.createElement('input');input.type='number';input.min=limits[0];input.max=limits[1];input.step='any';
      const suffix=document.createElement('span');suffix.textContent=unit;
      wrap.append(input,suffix);row.append(wrap);
    }else{
      input=document.createElement('select');
      for(const [value,title] of Object.entries(limits))input.add(new Option(title,value));
      row.append(input);
    }
    input.id='prop-'+name;input.value=p[name];input.disabled=locked;
    input.onchange=()=>{
      if(!input.value||!input.checkValidity()){input.value=p[name];notice('Range '+input.min+' – '+input.max+' '+unit);return}
      edit({[name]:name==='pose'?input.value:Number(input.value)});
    };
    input.onkeydown=e=>{if(e.key==='Enter')input.blur()};
    el.append(row);
  }
  const counts={2:'2 lanes',4:'4 lanes'};
  field('lanes',p.type==='taper'?'Entry':'Lanes',counts,'',!!p.link);
  field('width','Lane width',[9,15],'ft',!!p.link);
  if(['straight','taper','rail'].includes(p.type))field('length','Length',[20,5000],'ft');
  if(p.type==='curve'){
    field('radius','Radius',[35,2000],'ft');field('angle','Sweep',[10,180],'°');
    field('turn','Direction',{'-1':'Left',1:'Right'});
  }
  if(['tee','cross'].includes(p.type)){
    if(p.type==='tee')field('pose','Branch',{left:'Left',right:'Right',stem:'From stem'});
    field('sideLanes','Side road',counts);field('corner','Curb radius',[5,150],'ft');
  }
  if(!p.link)field('heading','Heading',[0,360],'°');
  const note=document.createElement('p');
  note.textContent=(p.type==='taper'?(6-p.lanes)+' lanes at exit. ':'')+
    (p.link?'Entry lanes and width follow the connected road.':selected===null?'Snapping inherits the road’s heading, lanes and width.':'Heading runs clockwise from east.');
  el.append(note);
}
function thumbnail(b,type){
  const a=b.firstElementChild;
  const d=a.getContext('2d');a.width=300;a.height=162;
  const p={...Roads.defaults,type,x:0,y:0,id:1,length:90,corner:10,radius:36,angle:90};
  if(type==='rail')p.length=76;
  const box=Drawing.bounds([p]);
  const scale={straight:2.65,curve:2.85,rail:2.5,tee:1.48,cross:1.48,taper:2.45}[type];
  d.translate(150,81);d.scale(scale,scale);
  d.translate(-(box.left+box.right)/2,-(box.top+box.bottom)/2);
  Drawing.piece(d,p);
}
for(const [i,type] of Roads.types.entries()){
  const b=document.createElement('button');b.id=type;b.title=labels[type]+' ('+(i+1)+')';
  b.innerHTML='<canvas aria-hidden="true"></canvas>'+labels[type];
  $('parts').append(b);thumbnail(b,type);b.onclick=()=>mode(type);
}

function fit(){
  const box=Drawing.bounds(model.pieces.length?model.pieces:Roads.demo());
  base=Math.max(.001,Math.min(3,(w-80)/(box.right-box.left+54), (h-152)/(box.bottom-box.top+55)));
  z=base;ox=w/2-z*(box.left+box.right)/2;oy=h/2-z*(box.top+box.bottom)/2;
  ghost=null;anchor=null;draw();
}
function reveal(id){
  const box=Drawing.bounds([model.nodes.get(id)]);
  const left=ox+box.left*z, right=ox+box.right*z;
  const top=oy+box.top*z, bottom=oy+box.bottom*z;
  if (right-left>w-96 || bottom-top>h-164) {fit();return}
  ox+=Math.min(0,w-48-right)+Math.max(0,48-left);
  oy+=Math.min(0,h-82-bottom)+Math.max(0,82-top);
  draw();
}
function zoom(k,x=w/2,y=h/2){
  const next=Math.max(.001,Math.min(22,z*k));
  ox=x-(x-ox)*next/z;oy=y-(y-oy)*next/z;z=next;draw();
}
function background(){
  const size=10**Math.floor(Math.log10(24/z))*z;
  const step=size<9?size*5:size;
  for(const m of [1,5]){
    c.beginPath();const s=step*m;
    for(let x=ox%s;x<w;x+=s){c.moveTo(Math.round(x)+.5,0);c.lineTo(Math.round(x)+.5,h)}
    for(let y=oy%s;y<h;y+=s){c.moveTo(0,Math.round(y)+.5);c.lineTo(w,Math.round(y)+.5)}
    c.lineWidth=1;c.strokeStyle=m===1?'#e8ebeb':'#dce1e2';c.stroke();
  }
  c.fillStyle='#c8cfd0';
  for(let x=ox%(step*5);x<w;x+=step*5)for(let y=oy%(step*5);y<h;y+=step*5)c.fillRect(x-1,y-1,2,2);
}
function draw(clean=false){
  if(!w||!model)return;
  c.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
  c.fillStyle='#f3f5f5';c.fillRect(0,0,w,h);
  if(grid)background();
  c.save();c.translate(ox,oy);c.scale(z,z);
  for(const p of model.pieces)Drawing.piece(c,p,!clean&&selected===p.id?Drawing.orange:null,diagram,z);
  if(ghost&&!clean){
    c.globalAlpha=.6;Drawing.piece(c,ghost,Drawing.orange,diagram,z);
  }
  c.restore();
  if(clean)return;
  if(snap&&tool!=='pan') for(const o of model.open){
    const x=ox+z*o.x,y=oy+z*o.y,hot=anchor===o;
    c.beginPath();c.arc(x,y,hot?13:10,0,Math.PI*2);c.fillStyle=hot?Drawing.orange:'white';c.fill();
    c.strokeStyle=Drawing.orange;c.lineWidth=2;c.stroke();
    c.fillStyle=hot?'white':Drawing.orange;c.fillRect(x-5,y-1,10,2);c.fillRect(x-1,y-5,2,10);
  }
  $('percent').textContent=Math.round(100*z/base)+'%';
  $('ruler').hidden=diagram;
  const unit=10**Math.floor(Math.log10(100/z));
  const length=unit*([5,2,1].find(v=>unit*v*z<=100)||1);
  $('ruler').style.width=(length*z)+'px';$('ruler').textContent=Number(length.toPrecision(3))+' ft';
}
new ResizeObserver(()=>{
  const r=canvas.getBoundingClientRect();
  if(!r.width||!r.height)return;
  const first=!w,ratio=window.devicePixelRatio||1;
  ox+=(r.width-(w||0))/2;oy+=(r.height-(h||0))/2;
  w=r.width;h=r.height;canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  if(first)fit();else draw();
}).observe(canvas);

function cursor(e){
  const r=canvas.getBoundingClientRect();
  return {x:(e.clientX-r.left-ox)/z,y:(e.clientY-r.top-oy)/z};
}
function preview(e){
  const pt=cursor(e);
  anchor=snap ? Roads.nearest(model.open,pt,(labels[tool]?32:15)/z) : null;
  ghost=null;
  if(labels[tool]){
    let id=1+model.pieces.reduce((m,p)=>Math.max(m,p.id),0);
    if(!Number.isSafeInteger(id)){id=1;while(model.nodes.has(id))id++}
    ghost={...draft,...pt,id,link:null};
    if(anchor){
      Object.assign(ghost,{x:anchor.x,y:anchor.y,heading:anchor.heading,lanes:anchor.lanes,width:anchor.width,
        link:{id:anchor.id,i:anchor.i}});
    }
  }
  canvas.style.cursor=space||tool==='pan'?'grab':anchor?'pointer':ghost?'crosshair':'default';
  $('coords').textContent='X '+Math.round(pt.x)+' ft   Y '+Math.round(-pt.y)+' ft';
  draw();
}
canvas.onpointerdown=e=>{
  if(drag||e.button===2)return;
  preview(e);
  if(!space&&tool!=='pan'&&e.button===0){
    if(anchor&&!ghost){mode('straight');preview(e)}
    if(ghost){
      const p=ghost;
      ghost=null;anchor=null;selected=p.id;tool='select';
      try{commit({...project,pieces:[...project.pieces,p]});reveal(p.id)}
      catch(err){notice(err.message);mode('select')}
      return;
    }
    const clicked=model.pieces.findLast(p=>Drawing.hit(p,cursor(e),4/z));
    mode('select',clicked?.id??null);
    if(clicked){
      let root=clicked;
      while(root.link)root=model.nodes.get(root.link.id);
      drag={root};
    }
  }
  drag={...drag,x:e.clientX,y:e.clientY,ox,oy,pointer:e.pointerId};
  canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing';
};
canvas.onpointermove=e=>{
  if(!drag){preview(e);return}
  if(e.pointerId!==drag.pointer)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(drag.root){
    const root=drag.root;
    if(!drag.pieces && Math.hypot(dx,dy)<4)return;
    drag.pieces=project.pieces.map(p=>p.id===root.id?{...p,x:root.x+dx/z,y:root.y+dy/z}:p);
    model=Roads.layout(drag.pieces);
  }else{ox=drag.ox+dx;oy=drag.oy+dy}
  draw();
};
function endDrag(e){
  if(!drag||drag.pointer!==e.pointerId)return;
  const pieces=drag.pieces;drag=null;canvas.style.cursor='default';
  if(pieces){
    model=Roads.layout(project.pieces);
    if(e.type==='pointerup')commit({...project,pieces});else draw();
  }
}
canvas.onpointerup=endDrag;canvas.onpointercancel=endDrag;
canvas.onpointerleave=()=>{if(!drag){ghost=null;anchor=null;draw()}};
canvas.onwheel=e=>{
  e.preventDefault();if(drag)return;
  zoom(Math.exp(-e.deltaY*.0015),e.offsetX,e.offsetY);preview(e);
};
$('select').onclick=()=>mode('select');$('pan').onclick=()=>mode('pan');
$('snap').onclick=()=>{snap=!snap;anchor=ghost=null;controls();draw()};
$('grid').onclick=()=>{grid=!grid;controls();draw()};
$('scale').onclick=()=>{diagram=false;controls();draw()};
$('diagram').onclick=()=>{diagram=true;controls();draw()};
$('minus').onclick=()=>zoom(.8);$('plus').onclick=()=>zoom(1.25);$('percent').onclick=()=>zoom(base/z);
$('fit').onclick=fit;$('undo').onclick=()=>historyMove(undo,redo);$('redo').onclick=()=>historyMove(redo,undo);
$('help').onclick=()=>$('manual').showModal();document.querySelector('.close').onclick=()=>$('manual').close();

function menus(which){
  for(const [id,btn] of [['files','project'],['exports','export']]){
    $(id).hidden=id!==which||!$(id).hidden;$(btn).setAttribute('aria-expanded',!$(id).hidden);
  }
}
document.addEventListener('click',e=>menus(e.target.closest('#project')?'files':e.target.closest('#export')?'exports':null));
function replaceProject(next){
  mode('select');commit(next);fit();
}
$('blank').onclick=()=>replaceProject({version:1,name:'Untitled road',pieces:[]});
$('example').onclick=()=>replaceProject({name:'Crossing study',version:1,pieces:Roads.demo()});
$('rename').onclick=()=>{
  const name=prompt('Project name',project.name)?.trim().slice(0,80);
  if(name)commit({...project,name});
};
$('open').onclick=()=>$('upload').click();
$('upload').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  try{
    if(file.size>5e6)throw Error('Open a file smaller than 5 MB.');
    replaceProject(decode(await file.text()));
  }catch(err){notice(err instanceof SyntaxError?'Invalid JSON file':err.message)}
};
function download(blob,ext){
  const a=document.createElement('a');a.download=(project.name.replace(/[^a-z0-9_-]+/gi,'-')||'roads')+'.'+ext;
  a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
$('json').onclick=()=>download(new Blob([JSON.stringify(project,null,2)],{type:'application/json'}),'json');
$('png').onclick=()=>{draw(true);canvas.toBlob(b=>download(b,'png'));draw()};
window.addEventListener('keydown',e=>{
  if($('manual').open||drag||e.target.matches('input,select'))return;
  const k=e.key.toLowerCase();
  if(e.ctrlKey||e.metaKey){
    if(k==='z'||k==='y'){e.preventDefault();$(e.shiftKey||k==='y'?'redo':'undo').click()}
    return;
  }
  if(k===' '){space=true;e.preventDefault();return}
  if(k==='escape'){menus();mode('select')}
  if(k==='delete'||k==='backspace'){e.preventDefault();remove()}
  if(k==='r')turn();
  const target={v:'select',h:'pan',s:'snap',g:'grid',f:'fit','?':'help'}[k]||Roads.types[Number(k)-1];
  if(target)$(target).click();
});
window.addEventListener('keyup',e=>{if(e.key===' ')space=false});
window.addEventListener('blur',()=>space=false);
sync(!loadFailed);
