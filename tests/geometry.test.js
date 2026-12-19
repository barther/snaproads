const {test} = require('node:test');
const assert = require('node:assert/strict');
const R = require('../geometry');
const piece=(id,type,opts={})=>({...R.defaults,id,type,...opts});
const linked=(id,i=1)=>({link:{id,i}});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7, a+' != '+b);

test('curves end at the correct point and tangent in either direction',()=>{
  for(const turn of [-1,1]){
    const p=piece(1,'curve',{radius:63,turn});
    const e=R.ports(p)[1];
    near(e.x,63);near(e.y,63*turn);near(e.heading,turn===1?90:270);
    near(R.distance(R.arc(p,0),R.arc(p,1)),Math.sqrt(2)*63);
  }
});
test('attachment inherits width, count and heading, including the reverse inlet',()=>{
  const a=piece(1,'straight',{lanes:4,width:11,heading:135});
  const b=piece(2,'curve',linked(1,0));
  const c=piece(3,'straight',linked(2));
  const {pieces:[,bend,exit]}=R.layout([a,b,c]);
  near(bend.heading,315);near(exit.heading,45);
  assert.equal(exit.lanes,4);assert.equal(exit.width,11);
  assert.equal(c.lanes,2);
});
test('a length change moves all downstream pieces along the local axis',()=>{
  const parts=[piece(1,'straight',{heading:90}),piece(2,'rail',linked(1)),piece(3,'cross',linked(2))];
  const before=R.layout(parts);
  parts[0].length+=42;
  const after=R.layout(parts);
  for(const i of [1,2]){
    near(before.pieces[i].x,after.pieces[i].x);
    near(after.pieces[i].y-before.pieces[i].y,42);
  }
});
test('junction ports keep side and main lane counts distinct',()=>{
  const p=piece(1,'cross',{lanes:4,sideLanes:2});
  assert.deepEqual(R.ports(p).map(o=>o.lanes),[4,2,4,2]);
  for (const pose of ['left','right','stem'])
    assert.equal(R.ports({...p,type:'tee',pose}).length,3);
});
test('taper switches between two and four lanes in both directions',()=>{
  for(const lanes of [2,4]){
    const p=piece(1,'taper',{lanes});
    assert.equal(R.layout([p,piece(2,'straight',linked(1))]).pieces[1].lanes,6-lanes);
  }
});
test('demo loop closes, reopens on a radius edit and survives JSON round-trip',()=>{
  const parts=R.demo(), model=R.layout(parts);
  assert.equal(model.joins.length,1);assert.equal(model.open.length,4);
  assert.deepEqual(R.layout(JSON.parse(JSON.stringify(parts))),model);
  parts[9].radius+=1;
  assert.equal(R.layout(parts).open.length,6);
});
test('coincident tips must oppose each other and have matching lane counts and widths',()=>{
  const a=piece(1,'straight');
  for (const change of [{width:11},{lanes:4},{heading:90},{x:101}]){
    assert.equal(R.layout([a,piece(2,'straight',{x:100,...change})]).joins.length,0);
  }
  assert.equal(R.layout([a,piece(2,'straight',{x:100})]).joins.length,1);
});
test('deleting a junction releases its children in place',()=>{
  const original=R.demo(),before=R.layout(original);
  const after=R.layout(R.remove(original,4));
  for(const p of after.pieces){
    near(p.x,before.nodes.get(p.id).x);near(p.y,before.nodes.get(p.id).y);
    assert.notEqual(p.link?.id,4);
  }
});
test('snap distance is bounded and the closest port wins',()=>{
  const ends=R.layout(R.demo()).open;
  const target={x:ends[0].x+5,y:ends[0].y};
  assert.equal(R.nearest(ends,target,6),ends[0]);
  assert.equal(R.nearest(ends,target,4),undefined);
});
test('invalid dimensions, duplicate IDs and dangling or occupied links fail',()=>{
  const a=piece(1,'straight'), b=piece(2,'curve',linked(1));
  for(const malformed of [[a,a],[b],[a,b,piece(3,'cross',linked(1))],[{...a,width:NaN}],[{...a,length:-1}],[{...a,type:'unknown'}]])
    assert.throws(()=>R.layout(malformed));
});
