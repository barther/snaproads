// World units are feet. Headings are clockwise degrees from east (positive y down).
const Roads = (() => {
  const types = ['straight', 'curve', 'tee', 'cross', 'taper', 'rail'];
  const rad = Math.PI / 180;
  const defaults = {
    type: 'straight', lanes: 2, width: 12, length: 100, angle: 90, radius: 80,
    turn: 1, sideLanes: 2, corner: 18, pose: 'left', x: 0, y: 0, heading: 0
  };
  function point(p, x, y, heading = 0) {
    const a = p.heading * rad, c = Math.cos(a), s = Math.sin(a);
    return {x: p.x + x*c - y*s, y: p.y + x*s + y*c, heading: (p.heading + heading + 360) % 360};
  }
  function arc(p, fraction, offset = 0) {
    const a = p.angle * rad * fraction, r = p.radius - p.turn * offset;
    return point(p, r*Math.sin(a), p.turn*(p.radius-r*Math.cos(a)), p.turn*p.angle*fraction);
  }
  // In local coordinates the incoming arm always approaches from the west.
  function junction(p) {
    const half = p.width*p.lanes/2, side = p.width*p.sideLanes/2;
    const cx = side + p.corner + 20, cy = half + p.corner + 20;
    const arms = [
      {a:180, reach:cx, half, lanes:p.lanes},
      {a:270, reach:cy, half:side, lanes:p.sideLanes},
      {a:0, reach:cx, half, lanes:p.lanes},
      {a:90, reach:cy, half:side, lanes:p.sideLanes}
    ];
    const omit = {left:90, right:270, stem:0}[p.pose];
    return {cx, cy, arms: arms.filter(arm => p.type === 'cross' || arm.a !== omit)};
  }
  function ports(p) {
    const head = {...point(p,0,0,180), lanes:p.lanes};
    let ends;
    if (p.type === 'curve') ends = [{...arc(p,1), lanes:p.lanes}];
    else if (p.type === 'tee' || p.type === 'cross') {
      const {cx,arms} = junction(p);
      ends = arms.slice(1).map(({a,reach,lanes}) => ({...point(point(p,cx,0,a),reach,0), lanes}));
    } else ends = [{...point(p,p.length,0), lanes:p.type === 'taper' ? 6-p.lanes : p.lanes}];
    return [head,...ends].map((end,i) => ({...end, width:p.width, id:p.id, i}));
  }
  function valid(p) {
    const within = (v,lo,hi) => Number.isFinite(v) && v >= lo && v <= hi;
    return types.includes(p.type) && [2,4].includes(p.lanes) && [2,4].includes(p.sideLanes)
      && within(p.width,9,15) && within(p.radius,35,2000) && within(p.angle,10,180)
      && within(p.length,20,5000) && within(p.corner,5,150)
      && [-1,1].includes(p.turn) && ['left','right','stem'].includes(p.pose)
      && within(p.heading,0,360) && within(p.x,-1e7,1e7) && within(p.y,-1e7,1e7);
  }
  const key = o => o.id + '/' + o.i;
  function layout(items) {
    if (!Array.isArray(items) || items.length > 2000) throw Error('Use a project with up to 2,000 pieces.');
    const open = new Map(), nodes = new Map(), pieces = [];
    for (const raw of items) {
      if (!raw || !Number.isSafeInteger(raw.id) || raw.id < 1 || nodes.has(raw.id) || !valid(raw))
        throw Error('Check piece dimensions and IDs.');
      const p = {...raw};
      if (raw.link != null) {
        const port = open.get(key(raw.link));
        if (!port || !nodes.has(raw.link.id) || !Number.isInteger(raw.link.i))
          throw Error('This connection is already used or missing.');
        Object.assign(p, point(port,0,0), {lanes:port.lanes, width:port.width});
        open.delete(key(port));
      }
      const ends = ports(p);
      for (const end of ends.slice(p.link ? 1 : 0)) open.set(key(end),end);
      pieces.push(p);
      nodes.set(p.id,p);
    }
    // Close matching tips without introducing cycles into the placement tree.
    const joins = [], bins = new Map();
    const bucket = (x,y) => Math.floor(x) + ':' + Math.floor(y);
    for (const o of open.values()) {
      let mate;
      for (let dx=-1;dx<=1 && !mate;dx++) for (let dy=-1;dy<=1 && !mate;dy++) {
        mate = bins.get(bucket(o.x+dx,o.y+dy))?.find(q =>
          open.has(key(q)) && distance(q,o)<1e-6 && Math.abs(Math.abs(q.heading-o.heading)-180)<1e-6
          && q.lanes===o.lanes && q.width===o.width);
      }
      if (mate) {
        joins.push([mate,o]);
        open.delete(key(mate));
        open.delete(key(o));
      } else {
        const k = bucket(o.x,o.y);
        if (!bins.has(k)) bins.set(k,[]);
        bins.get(k).push(o);
      }
    }
    return {pieces, nodes, joins, open:[...open.values()]};
  }
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  function nearest(open, cursor, threshold) {
    let best;
    for (const o of open) {
      const d = distance(o,cursor);
      if (d < threshold) { threshold = d; best = o; }
    }
    return best;
  }
  // Removing a piece makes each child an independent root at its last world pose.
  function remove(items, id) {
    return layout(items).pieces.filter(p=>p.id !== id).map(p=>p.link?.id === id ? {...p,link:null} : p);
  }
  function demo() {
    const items = [];
    function add(type,parent,i,changes) {
      const id = items.length+1;
      items.push({...defaults, id, type, link:parent ? {id:parent,i} : null, ...changes});
      return id;
    }
    const start = add('straight',null,0,{x:-322,y:38,lanes:4,length:92});
    const west = add('tee',start,1,{pose:'left'});
    const middle = add('straight',west,2,{length:110});
    const center = add('cross',middle,1,{});
    add('straight',center,2,{length:242});
    const north = add('rail',center,1,{length:78});
    const top = add('tee',north,1,{pose:'stem'});
    const east = add('straight',top,2,{length:86});
    add('curve',east,1,{radius:102,angle:45});
    const bend = add('curve',west,1,{radius:128,turn:1});
    add('straight',bend,1,{length:32});
    const south = add('straight',center,3,{length:22});
    const corner = add('curve',south,1,{turn:-1,radius:74});
    add('straight',corner,1,{length:120});
    return items;
  }
  return {defaults,types,rad,point,arc,junction,ports,key,layout,nearest,remove,distance,demo};
})();
if (typeof module !== 'undefined') module.exports = Roads;
