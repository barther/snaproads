// Rendering is a projection of the resolved model. Geometry never comes from pixels.
const Drawing = (() => {
  const {rad, junction, point, arc, ports} = Roads;
  const asphalt = '#424850', white = '#f9faf7', yellow = '#ffd05c', orange = '#ff5925';
  function line(c, points, color, width, dash=[]) {
    c.strokeStyle=color; c.lineWidth=width; c.setLineDash(dash);
    c.beginPath();
    for (const p of points) c.lineTo(p.x,p.y);
    c.stroke();
    c.setLineDash([]);
  }
  function polygon(c,pts,color) {
    c.fillStyle=color;
    c.beginPath();
    for(const p of pts) c.lineTo(p.x,p.y);
    c.closePath(); c.fill();
  }
  const xy=(x,y)=>({x,y});
  function track(c, p, schematic) {
    const reach = p.width*p.lanes/2+69;
    c.save(); c.translate(p.length/2,0);
    c.fillStyle='#b8b6ae';
    for(let i=-reach;i<=reach;i+=2.7) c.fillRect(-4.7,i,9.4,1.2);
    if(!schematic){
      c.fillStyle='#787b7c';c.fillRect(-6,-reach+69,12,2*(reach-69));
    }
    for(const x of [-2.4,2.4]){
      c.fillStyle='#252a2c';c.fillRect(x-.68,-reach,1.36,reach*2);
      c.fillStyle='#d9dcdb';c.fillRect(x-.26,-reach,.52,reach*2);
    }
    c.restore();
  }
  function road(c,p,highlight) {
    const half=p.lanes*p.width/2;
    const end=p.type==='taper' ? (6-p.lanes)*p.width/2 : half;
    const local={...p,x:0,y:0,heading:0};
    function path(a,b=a){
      if (p.type!=='curve') return [xy(0,a),xy(p.length,b)];
      return Array.from({length:Math.ceil(p.angle)+1},(_,i)=>arc(local,i/Math.ceil(p.angle),a));
    }
    polygon(c,[...path(-half,-end),...path(half,end).reverse()],asphalt);
    for (const s of [-1,1]) {
      line(c,path(s*half,s*end),highlight||'#252a31',highlight?2:0.7);
      line(c,path(s*(half-1.4),s*(end-1.4)),white,.76);
      line(c,path(s*.63),yellow,.54);
      if (half>p.width || end>p.width) {
        const dash=path(s*p.width);
        if (half!==end) dash[half<end?0:1].x=p.length*(half<end?.24:.76);
        line(c,dash,white,.68,[8,12]);
      }
    }
    if(p.type==='rail') {
      track(c,p,false);
      for(const s of [-1,1]){
        c.fillStyle=white;
        c.fillRect(p.length/2-s*10,s>0?1:-half+1,1.4,half-2);
        if (p.length>=54) {
          c.save(); c.translate(p.length/2-s*19,s*p.width/2);
          for (const k of [-1,1]) line(c,[xy(-3,-k*2),xy(3,k*2)],white,.88);
          c.restore();
        }
      }
    }
  }
  function intersection(c,p,highlight) {
    const {cx,arms}=junction(p);
    c.save(); c.translate(cx,0);
    const at=(a,x,y)=>point({x:0,y:0,heading:a.a},x,y);
    c.beginPath();
    for (let i=0;i<arms.length;i++) {
      const a=arms[i], b=arms[(i+1)%arms.length];
      const start=at(a,a.reach,-a.half), end=at(a,a.reach,a.half);
      c.lineTo(start.x,start.y);c.lineTo(end.x,end.y);
      if ((b.a-a.a+360)%360===90) {
        const corner=at(a,b.half,a.half), next=at(b,b.reach,-b.half);
        c.arcTo(corner.x,corner.y,next.x,next.y,p.corner);
      }
    }
    c.closePath();c.fillStyle=asphalt;c.fill();
    if(highlight){c.strokeStyle=highlight;c.lineWidth=2;c.stroke()}
    for(const a of arms) {
      c.save(); c.rotate(a.a*rad);
      const r=a.reach, h=a.half;
      for(const s of [-1,1]) {
        c.fillStyle=yellow;c.fillRect(r-10,s*.63-.27,10,.54);
        c.fillStyle=white;c.fillRect(r-20,s*(h-1.4)-.38,20,.76);
        if(a.lanes===4)c.fillRect(r-10,s*p.width-.35,10,.7);
      }
      for(let y=-h+2;y<h-2;y+=3) c.fillRect(r-19,y,6,1.65);
      c.fillRect(r-11,-h+1,1.5,h-2);
      c.restore();
    }
    c.restore();
  }
  function schematic(c,p,highlight,z) {
    const q={...p,x:0,y:0,heading:0};
    const pen=highlight||'#37495a', w=5/z;
    c.lineCap='round';
    if (p.type==='tee'||p.type==='cross'){
      const hub=xy(junction(p).cx,0);
      for(const o of ports(q))line(c,[hub,o],pen,w);
      c.beginPath();c.arc(hub.x,0,7/z,0,2*Math.PI);c.fillStyle=pen;c.fill();
      c.beginPath();c.arc(hub.x,0,3/z,0,2*Math.PI);c.fillStyle='white';c.fill();
    } else if (p.type==='curve') line(c,Array.from({length:91},(_,i)=>arc(q,i/90)),pen,w);
    else {
      line(c,ports(q),pen,w);
      if(p.type==='rail')track(c,p,true);
    }
  }
  function piece(c,p,highlight,diagram=false,z=1) {
    c.save();c.translate(p.x,p.y);c.rotate(p.heading*rad);
    if(diagram)schematic(c,p,highlight,z);
    else if(p.type==='tee'||p.type==='cross')intersection(c,p,highlight);
    else road(c,p,highlight);
    c.restore();
  }
  function samples(p) {
    const pts=ports(p);
    if(p.type==='curve') for(let i=1;i<60;i++)pts.push(arc(p,i/60));
    if(p.type==='rail') for(const s of [-1,1])pts.push(point(p,p.length/2,s*(p.width*p.lanes/2+69)));
    return pts;
  }
  function bounds(pieces) {
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    for(const p of pieces) for(const pt of samples(p)) {
      left=Math.min(left,pt.x);right=Math.max(right,pt.x);
      top=Math.min(top,pt.y);bottom=Math.max(bottom,pt.y);
    }
    return {left,top,right,bottom};
  }
  // Test against the road footprint, allowing a small tolerance in screen space.
  function hit(p,q,tol) {
    const a=-p.heading*rad, dx=q.x-p.x,dy=q.y-p.y;
    const x=dx*Math.cos(a)-dy*Math.sin(a),y=dx*Math.sin(a)+dy*Math.cos(a);
    const h=p.width*p.lanes/2;
    if(p.type==='curve'){
      const phi=Math.atan2(x,p.radius-p.turn*y);
      return phi>=0 && phi<=p.angle*rad && Math.abs(Math.hypot(x,p.radius-p.turn*y)-p.radius)<h+tol;
    }
    if(p.type==='tee'||p.type==='cross'){
      const {cx,arms}=junction(p);
      return arms.some(arm=>{
        const v=point({x:0,y:0,heading:-arm.a},x-cx,y);
        return v.x>=-tol && v.x<=arm.reach+tol && Math.abs(v.y)<=arm.half+tol;
      });
    }
    const half=p.type==='taper'?h+(3*p.width-2*h)*x/p.length:h;
    return x>=-tol && x<=p.length+tol && Math.abs(y)<=half+tol;
  }
  return {piece,bounds,hit,orange};
})();
