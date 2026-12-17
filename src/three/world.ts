// @ts-nocheck
// Ported as-is from the original single-page version: procedural three.js scene code.
import { playStampWhoosh, playStampThud, playCannonBoom } from '../sfx';
let getTarget: () => Date | null = () => null;
export function setCountdownTarget(fn: () => Date | null) { getTarget = fn; }
let sleighLapCb = () => {};
let sleighHideCb = () => {};
let sleighArrivedCb = () => {};
let sleighDepartCb = () => {};
/** Called once per lap, right as the sleigh becomes visible flying across the sky (for positional audio, not a separate timer). */
export function onSleighLap(fn: () => void) { sleighLapCb = fn; }
/** Called when the background flyby sound should stop: sleigh leaves view, or it breaks formation to come in for the reveal. */
export function onSleighHidden(fn: () => void) { sleighHideCb = fn; }
/** Called the instant the sleigh finishes its swoop and snaps into the parked/hover spot in front of the lens — the actual "it's here" moment, well after the click that started the arc. */
export function onSleighArrived(fn: () => void) { sleighArrivedCb = fn; }
let treeFlash = 0;
/** Brightens the tree's point light for about a second, synced to sfx-tree-twinkle's random timer in Countdown.tsx. */
export function triggerTreeFlash() { treeFlash = 1; }
/** Called the instant the parked sleigh is clicked again and sets off back into the sky. */
export function onSleighDepart(fn: () => void) { sleighDepartCb = fn; }
/*WORLD-START*/
function makeWorld(T){
const rnd=(a,b)=>a+Math.random()*(b-a),pick=a=>a[Math.floor(Math.random()*a.length)];
const scene=new T.Scene();scene.background=new T.Color(0x070c1c);scene.fog=new T.FogExp2(0x101a36,.0075);
const camera=new T.PerspectiveCamera(40,1,.1,700);
const upd=[],envMats=[];
// Clicking the passing sleigh fetches the total leader. The camera keeps its orbit. The sleigh finishes the circle, then holds in front of the lens, side-on, with the banner trailing.
let rideMode='fly',rideBusy=false,rideU=0,bannerOpen=0,lastName='',lastScore=0,rideSpin=1,rideAng0=0,rideDAng=Math.PI,rideR0=40,rideY0=18,rideDur=8,rideLeadU=.24,rideS=0;
const rideFrom=new T.Vector3(),rideQ=new T.Quaternion(),rideHead=new T.Vector3(1,0,0),flyHead=new T.Vector3(1,0,0),rideStop=new T.Vector3(),rideFace=new T.Vector3(1,0,0);
let rideS0=1.15,paintBanner=()=>{};
let sleighHit=()=>false,sleighNotice=()=>{},sleighReveal=()=>{},sleighCancel=()=>{},sleighParked=()=>false,sleighRelease=()=>{};
const std=(c,o={})=>new T.MeshStandardMaterial({color:c,roughness:.85,metalness:0,...o});
const glow=(c,i=3)=>new T.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:i,roughness:.4});
function M(geo,mat,cast=true,recv=true){const m=new T.Mesh(geo,mat);m.castShadow=cast;m.receiveShadow=recv;return m}
function tex(w,h,draw,srgb=true){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);if(srgb)t.colorSpace=T.SRGBColorSpace;return t}
const soft=tex(64,64,(x)=>{const g=x.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.4,'rgba(255,255,255,.5)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,64,64)});

/* lights */
scene.add(new T.HemisphereLight(0x5a74b8,0x141826,.55));
scene.add(new T.AmbientLight(0x1a2244,.35));
const moon=new T.DirectionalLight(0xa9c0ff,1.25);moon.position.set(-45,70,-35);moon.castShadow=true;
moon.shadow.mapSize.set(2048,2048);Object.assign(moon.shadow.camera,{left:-52,right:52,top:52,bottom:-52,near:10,far:200});moon.shadow.bias=-.0004;moon.shadow.normalBias=.03;scene.add(moon);
const treeL=new T.PointLight(0xffe6c8,28,40,2);treeL.position.set(0,7,0);scene.add(treeL);

/* ground: rolling snow */
{const g=new T.PlaneGeometry(420,420,220,220),p=g.attributes.position;
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),r=Math.hypot(x,y),f=Math.min(1,Math.max(0,(r-17)/10));
  p.setZ(i,f*(Math.sin(x*.21)*Math.cos(y*.17)*.35+Math.sin(x*.05+y*.07)*.6+Math.sin(x*1.3+y*.9)*.04))}
 g.computeVertexNormals();
 const bump=tex(256,256,(x,w,h)=>{const d=x.createImageData(w,h);for(let i=0;i<d.data.length;i+=4){const v=200+Math.random()*55;d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=255}x.putImageData(d,0,0)},false);
 bump.wrapS=bump.wrapT=T.RepeatWrapping;bump.repeat.set(60,60);
 const gnd=M(g,std(0xe6eeff,{roughness:.93,bumpMap:bump,bumpScale:.6}),false,true);gnd.rotation.x=-Math.PI/2;scene.add(gnd);
 const path=M(new T.RingGeometry(13,16.5,96),std(0xb9c3d8,{roughness:1}),false,true);path.rotation.x=-Math.PI/2;path.position.y=.03;scene.add(path)}

/* houses around the square */
const wallCols=['#7a3b2e','#8a4634','#c9b996','#4c5d7c','#3f5a48','#9a7a4a','#6b4a5e','#d8d0bf'];
const bulbPts=[],bulbCols=[0xff3030,0xffc040,0x40ff70,0x4090ff,0xffffff];
const smokers=[];
function houseTex(col,cols,rows){const W=256,H=256,lit=[];
 const map=tex(W,H,(x)=>{x.fillStyle=col;x.fillRect(0,0,W,H);x.globalAlpha=.12;for(let y=0;y<H;y+=8){x.fillStyle='#000';x.fillRect(0,y,W,1);for(let k=(y/8)%2*10;k<W;k+=20)x.fillRect(k,y,1,8)}
  x.globalAlpha=1;const cw=W/cols,rh=H/rows;
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const on=Math.random()<.68;lit.push(on);const wx=c*cw+cw*.25,wy=r*rh+rh*.2,ww=cw*.5,wh=rh*.55;
   x.fillStyle='#ece4d2';x.fillRect(wx-3,wy-3,ww+6,wh+6);x.fillStyle=on?'#e6e2d6':'#1b2236';x.fillRect(wx,wy,ww,wh);
   x.fillStyle='#ece4d2';x.fillRect(wx+ww/2-1.5,wy,3,wh);x.fillRect(wx,wy+wh/2-1.5,ww,3);x.fillStyle='#fff';x.fillRect(wx-5,wy+wh+2,ww+10,5)}});
 let i=0;const em=tex(W,H,(x)=>{x.fillStyle='#000';x.fillRect(0,0,W,H);const cw=W/cols,rh=H/rows;
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){if(!lit[i++])continue;const wx=c*cw+cw*.25,wy=r*rh+rh*.2,ww=cw*.5,wh=rh*.55;
   const g=x.createLinearGradient(0,wy,0,wy+wh);g.addColorStop(0,Math.random()<.5?'#cfe0ff':'#efe4cc');g.addColorStop(1,'#5a5a66');x.fillStyle=g;x.fillRect(wx,wy,ww,wh);
   x.fillStyle='#000';x.fillRect(wx+ww/2-1.5,wy,3,wh);x.fillRect(wx,wy+wh/2-1.5,ww,3)}});
 return {map,em}}
function house(w,d,h,col){const g=new T.Group(),t=houseTex(col,Math.max(2,Math.round(w/2.4)),Math.max(2,Math.round(h/3.4)));
 const wall=M(new T.BoxGeometry(w,h,d),std(0xffffff,{map:t.map,emissive:0xffffff,emissiveMap:t.em,emissiveIntensity:.65,roughness:.9}));wall.position.y=h/2;g.add(wall);
 const rh=w*.42,ov=.5,sh=new T.Shape();sh.moveTo(-w/2-ov,0);sh.lineTo(0,rh);sh.lineTo(w/2+ov,0);
 const rg=new T.ExtrudeGeometry(sh,{depth:d+1,bevelEnabled:false});rg.translate(0,0,-(d+1)/2);
 const roof=M(rg,std(0x2c2f3a,{roughness:.8}));roof.position.y=h;g.add(roof);
 const L=Math.hypot(w/2+ov,rh),a=Math.atan2(rh,w/2+ov),snowM=std(0xf3f7ff,{roughness:.95});
 [-1,1].forEach(s=>{const sn=M(new T.BoxGeometry(L+.1,.32,d+1.15),snowM);sn.position.set(s*(w/2+ov)/2,h+rh/2+.2,0);sn.rotation.z=-s*a;g.add(sn)});
 const ch=M(new T.BoxGeometry(.9,2.4,.9),std(0x5a2e24));ch.position.set(w*.22,h+rh*.55+1,d*.15);g.add(ch);
 const cc=M(new T.BoxGeometry(1.05,.25,1.05),snowM);cc.position.set(w*.22,h+rh*.55+2.3,d*.15);g.add(cc);
 const door=M(new T.BoxGeometry(1.3,2.3,.12),std(0x5b1a1a,{roughness:.5}));door.position.set(0,1.15,d/2+.06);g.add(door);
 const wr=M(new T.TorusGeometry(.32,.11,8,20),std(0x1d5a2c));wr.position.set(0,1.75,d/2+.16);g.add(wr);
 const bow=M(new T.SphereGeometry(.09,8,8),glow(0xff2a2a,1.5),false);bow.position.set(0,1.45,d/2+.2);g.add(bow);
 const step=M(new T.BoxGeometry(1.8,.3,.8),snowM);step.position.set(0,.15,d/2+.4);g.add(step);
 const lamp=M(new T.SphereGeometry(.12,8,8),glow(0xfff0dc,1.6),false);lamp.position.set(.95,2.4,d/2+.2);g.add(lamp);
 const pts=[];for(let x=-w/2-ov;x<=w/2+ov;x+=.55)pts.push(new T.Vector3(x,h-.15-Math.abs(Math.sin(x*1.7))*.12,d/2+.55));
 return {g,pts,chim:new T.Vector3(w*.22,h+rh*.55+2.5,d*.15)}}
for(let i=0;i<24;i++){const a=i/24*Math.PI*2+rnd(-.03,.03),r=rnd(38,44),w=rnd(6,9),d=rnd(6,8),h=rnd(6,12);
 const H=house(w,d,h,pick(wallCols));H.g.position.set(Math.cos(a)*r,0,Math.sin(a)*r);H.g.lookAt(0,0,0);scene.add(H.g);H.g.updateMatrixWorld(true);
 H.pts.forEach((p,k)=>bulbPts.push({p:p.clone().applyMatrix4(H.g.matrixWorld),c:bulbCols[(k+i)%5]}));smokers.push(H.chim.clone().applyMatrix4(H.g.matrixWorld))}
/* hero tree */
const tree=new T.Group();scene.add(tree);
{const trunk=M(new T.CylinderGeometry(.45,.8,4,12),std(0x3d2716,{roughness:1}));trunk.position.y=2;tree.add(trunk);
 const H=16,base=1.6,brG=new T.ConeGeometry(.55,2.4,6);brG.rotateX(Math.PI/2);brG.translate(0,0,1.2);
 const layers=34,mats=[],dummy=new T.Object3D();let n=0;const list=[];
 for(let l=0;l<layers;l++){const y=base+l/layers*H,R=(1-l/layers)*6.2+.25,cnt=Math.max(5,Math.round(R*6));
  for(let k=0;k<cnt;k++){const a=k/cnt*Math.PI*2+l*.7+rnd(-.15,.15);list.push({y,R,a})}}
 const br=new T.InstancedMesh(brG,std(0xffffff,{roughness:.9}),list.length);br.castShadow=true;br.receiveShadow=true;
 const snowG=new T.SphereGeometry(.4,6,4);snowG.scale(1,.35,1.6);const sn=new T.InstancedMesh(snowG,std(0xf4f8ff,{roughness:1}),list.length);
 const col=new T.Color();list.forEach((b,i)=>{const len=b.R/2.4;dummy.position.set(Math.cos(b.a)*.25,b.y,Math.sin(b.a)*.25);dummy.rotation.set(0,0,0);dummy.lookAt(Math.cos(b.a)*5+dummy.position.x,b.y-1.6,Math.sin(b.a)*5+dummy.position.z);dummy.scale.set(1,1,len);dummy.updateMatrix();br.setMatrixAt(i,dummy.matrix);
  col.setHSL(.36+rnd(-.03,.03),.55,rnd(.12,.2));br.setColorAt(i,col);
  const f=rnd(.45,.9);dummy.position.set(Math.cos(b.a)*b.R*f,b.y-.15-f*.5,Math.sin(b.a)*b.R*f);dummy.rotation.set(0,-b.a,0);dummy.scale.setScalar(Math.random()<.55?rnd(.6,1.1):0);dummy.updateMatrix();sn.setMatrixAt(i,dummy.matrix)});
 tree.add(br,sn);
 // lights spiral
 const NB=320,bG=new T.SphereGeometry(.075,6,6),bM=new T.MeshBasicMaterial({color:0xffffff}),bulbs=new T.InstancedMesh(bG,bM,NB),base2=[];
 for(let i=0;i<NB;i++){const f=i/NB,y=base+.4+f*(H-1.2),R=(1-(y-base)/H)*6.2*.96+.2,a=f*Math.PI*2*11+rnd(-.2,.2);dummy.position.set(Math.cos(a)*R,y-.25,Math.sin(a)*R);dummy.rotation.set(0,0,0);dummy.scale.setScalar(1);dummy.updateMatrix();bulbs.setMatrixAt(i,dummy.matrix);
  const c=new T.Color(pick([0xffffff,0xe8f0ff,0xff3a3a,0x6ab0ff,0x6aff9a,0xffffff]));base2.push(c);bulbs.setColorAt(i,c.clone().multiplyScalar(4))}
 tree.add(bulbs);const tc=new T.Color();
 upd.push(t=>{for(let i=0;i<NB;i++){const k=1.1+Math.sin(t*2.3+i*1.37)*.8+(Math.sin(t*.7+i*.21)>.95?3:0);bulbs.setColorAt(i,tc.copy(base2[i]).multiplyScalar(Math.max(.4,k)))}bulbs.instanceColor.needsUpdate=true});
 // garland + ornaments
 const gp=[];for(let i=0;i<=200;i++){const f=i/200,y=base+.6+f*(H-2),R=(1-(y-base)/H)*6.2*.92+.3,a=f*Math.PI*2*5+1;gp.push(new T.Vector3(Math.cos(a)*R,y-.6,Math.sin(a)*R))}
 const gm=std(0xd9a93a,{metalness:1,roughness:.3});envMats.push(gm);tree.add(M(new T.TubeGeometry(new T.CatmullRomCurve3(gp),600,.07,6,false),gm,false));
 [[0xb3121f,.25],[0xd9a93a,.2],[0xc8d0e0,.15],[0x1d4fb0,.25]].forEach(([c,r])=>{const m=std(c,{metalness:.9,roughness:r});envMats.push(m);
  for(let i=0;i<16;i++){const y=base+rnd(.8,H-2.5),R=(1-(y-base)/H)*6.2*.88,a=rnd(0,Math.PI*2),s=rnd(.18,.3);const o=M(new T.SphereGeometry(s,16,12),m,true,false);o.position.set(Math.cos(a)*R,y-.5,Math.sin(a)*R);tree.add(o)}});
 // company logo on top of the tree, with neon border
 {const L=new T.Group();L.position.y=base+H+1.05;tree.add(L);
  function logoCurves(T,SZ,R){const V=[[.07,.93],[.07,.07],[.5,.29],[.93,.07],[.93,.93],[.5,.71]],RC=[.16,.16,.11,.16,.16,.11];
 const round=(P,RR)=>{const n=P.length,c1=[],c2=[],out=[];for(let i=0;i<n;i++){const v=P[i],a=P[(i+n-1)%n],b=P[(i+1)%n];c1.push(v.clone().add(a.clone().sub(v).normalize().multiplyScalar(RR[i])));c2.push(v.clone().add(b.clone().sub(v).normalize().multiplyScalar(RR[i])))}
  for(let i=0;i<n;i++){const v=P[i];for(let k=0;k<=24;k++){const t=k/24,u=1-t;out.push(new T.Vector2(u*u*c1[i].x+2*u*t*v.x+t*t*c2[i].x,u*u*c1[i].y+2*u*t*v.y+t*t*c2[i].y))}
   const s=c2[i],e=c1[(i+1)%n];for(let k=1;k<20;k++){const t=k/20;out.push(new T.Vector2(s.x+(e.x-s.x)*t,s.y+(e.y-s.y)*t))}}
  return new T.CatmullRomCurve3(out.map(p=>new T.Vector3((p.x-.5)*SZ,(p.y-.5)*SZ,0)),true,'catmullrom',.1)};
 const P=V.map(([x,y])=>new T.Vector2(x,y)),n=P.length;let ar=0;for(let i=0;i<n;i++){const p=P[i],q=P[(i+1)%n];ar+=p.x*q.y-q.x*p.y}const sg=ar>0?1:-1;
 const off=d=>P.map((v,i)=>{const a=P[(i+n-1)%n],b=P[(i+1)%n],e1=v.clone().sub(a).normalize(),e2=b.clone().sub(v).normalize(),n1=new T.Vector2(e1.y*sg,-e1.x*sg),n2=new T.Vector2(e2.y*sg,-e2.x*sg),m=n1.clone().add(n2).normalize();return v.clone().add(m.multiplyScalar(d/m.dot(n1)))});
 const o=(R+.04)/SZ;
 return{body:round(P,RC),outer:round(off(o),RC.map(r=>r+o)),inner:round(off(-o),RC.map(r=>Math.max(.03,r-o)))}}
  const SZ=1.8,R=.11,LC=logoCurves(T,SZ,R),body=new T.TubeGeometry(LC.body,420,R,14,true);
  const cA=new T.Color(0x5bbcf0),cB=new T.Color(0x2b3a8c),pa=body.attributes.position,cols=new Float32Array(pa.count*3),tc=new T.Color();
  for(let i=0;i<pa.count;i++){const f=Math.min(1,Math.max(0,((pa.getX(i)/SZ+.5)+(.5-pa.getY(i)/SZ))/2));tc.copy(cA).lerp(cB,f).multiplyScalar(.9);cols[i*3]=tc.r;cols[i*3+1]=tc.g;cols[i*3+2]=tc.b}
  body.setAttribute('color',new T.BufferAttribute(cols,3));
  const logo=new T.Mesh(body,new T.MeshBasicMaterial({vertexColors:true,fog:false}));L.add(logo);
  // neon: outer and inner edge of the stroke
  const n=400,outer=LC.outer.getSpacedPoints(n),inner=LC.inner.getSpacedPoints(n);
  const neonM=new T.MeshBasicMaterial({color:0x6fe0ff,toneMapped:false,fog:false});
  [LC.outer,LC.inner].forEach(cv=>L.add(new T.Mesh(new T.TubeGeometry(cv,600,.03,8,true),neonM)));
  // travelling spark along the neon
  const spark=new T.Mesh(new T.SphereGeometry(.06,10,8),new T.MeshBasicMaterial({color:0xffffff,toneMapped:false,fog:false}));spark.scale.setScalar(1);L.add(spark);
  const spark2=spark.clone();L.add(spark2);
  const halo=new T.Sprite(new T.SpriteMaterial({map:soft,color:0x4aa8ff,transparent:true,opacity:.22,blending:T.AdditiveBlending,depthWrite:false,fog:false}));halo.scale.setScalar(SZ*2.6);L.add(halo);
  const bl=new T.PointLight(0x6fc8ff,8,16,2);L.add(bl);
  const base3=new T.Color(0x6fe0ff),wp=new T.Vector3();
  upd.push(t=>{wp.set(camera.position.x,L.getWorldPosition(wp).y,camera.position.z);L.lookAt(wp);L.rotateY(Math.sin(t*.6)*.12);L.position.y=base+H+1.05+Math.sin(t*1.2)*.06;
   const fl=Math.random()<.02?.4:1,k=(2.4+Math.sin(t*3)*.6)*fl;neonM.color.copy(base3).multiplyScalar(k);
   const f=(((t*.12)%1)+1)%1;spark.position.copy(outer[Math.min(n-1,Math.floor(f*n))]);spark2.position.copy(inner[Math.min(n-1,Math.floor(((f+.5)%1)*n))]);
   spark.material.color.setScalar(4);halo.material.opacity=.18+Math.sin(t*3)*.05})}
 // gifts
 const gc=[[0xa3121c,0xe8c35a],[0x1f4f9c,0xf2f2f2],[0x1c6b3a,0xc82020],[0xe8e2d0,0xa3121c],[0x6a2a8a,0xe8c35a],[0xc9a23a,0x1c6b3a]];
 for(let i=0;i<11;i++){const [c,rc]=gc[i%6],s=rnd(.7,1.4),a=i/11*Math.PI*2+rnd(-.2,.2),r=rnd(2.2,3.6);const b=M(new T.BoxGeometry(s,s*rnd(.6,1),s),std(c,{roughness:.5}));b.position.set(Math.cos(a)*r,b.geometry.parameters.height/2,Math.sin(a)*r);b.rotation.y=rnd(0,3);scene.add(b);
  const p=b.geometry.parameters,rm=std(rc,{roughness:.35,metalness:.3});b.add(M(new T.BoxGeometry(p.width+.02,p.height+.02,.14),rm,false),M(new T.BoxGeometry(.14,p.height+.02,p.depth+.02),rm,false))}}

/* victorian street lamps with light pools */
{const metal=std(0x1a1d24,{metalness:.7,roughness:.45});envMats.push(metal);
 const cone=new T.ConeGeometry(3.2,5.4,24,1,true);cone.translate(0,-2.7,0);
 const beamM=new T.MeshBasicMaterial({color:0xffc070,transparent:true,opacity:.012,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide});
 for(let i=0;i<12;i++){const a=i/12*Math.PI*2+.13,g=new T.Group();g.position.set(Math.cos(a)*18.5,0,Math.sin(a)*18.5);scene.add(g);
  const post=M(new T.CylinderGeometry(.09,.16,5.2,10),metal);post.position.y=2.6;g.add(post);
  const base=M(new T.CylinderGeometry(.28,.34,.5,10),metal);base.position.y=.25;g.add(base);
  const box=M(new T.CylinderGeometry(.34,.24,.7,6),glow(0xfff2e0,1.4),false);box.position.y=5.5;g.add(box);
  const cap=M(new T.ConeGeometry(.48,.45,6),metal);cap.position.y=6.08;g.add(cap);
  const capS=M(new T.ConeGeometry(.42,.2,6),std(0xf3f7ff,{roughness:1}),false);capS.position.y=6.25;g.add(capS);
  const beam=new T.Mesh(cone,beamM);beam.position.y=5.4;g.add(beam);
  if(i%3===0){const pl=new T.PointLight(0xffecd8,9,18,2);pl.position.y=5.2;g.add(pl)}
  const wr=M(new T.TorusGeometry(.38,.09,8,18),std(0x1d5a2c),false);wr.position.set(0,4.4,.12);g.add(wr)}}

/* kids */
const SK=[0xf2c9a5,0xd9a37a,0xa86e4a,0x7a4a30];
const kidMats={white:std(0xf4f4f4,{roughness:1}),boot:std(0x2a1d16,{roughness:.6}),eye:std(0x111111,{roughness:.3}),cheek:std(0xe8807a,{roughness:.8})};
function kid(coat,pants,hat,skin){const g=new T.Group(),u={g};const C=std(coat,{roughness:.75}),P=std(pants,{roughness:.95}),S=std(skin,{roughness:.55}),Hm=std(hat,{roughness:1});
 const body=new T.Group();g.add(body);u.body=body;
 const torso=M(new T.CapsuleGeometry(.27,.42,6,14),C);torso.scale.set(1.12,1,.92);torso.position.y=1.18;body.add(torso);
 const hem=M(new T.TorusGeometry(.27,.06,6,18),C);hem.rotation.x=Math.PI/2;hem.position.y=.9;body.add(hem);
 for(let k=0;k<3;k++){const b=M(new T.SphereGeometry(.035,6,6),kidMats.white,false);b.position.set(0,1.32-k*.15,.27);body.add(b)}
 const head=new T.Group();head.position.y=1.62;body.add(head);u.head=head;
 head.add(M(new T.SphereGeometry(.24,20,16),S));
 [-.085,.085].forEach(x=>{const e=M(new T.SphereGeometry(.03,8,6),kidMats.eye,false);e.position.set(x,.02,.215);head.add(e);const c=M(new T.SphereGeometry(.05,8,6),kidMats.cheek,false);c.position.set(x*1.5,-.06,.18);c.scale.z=.4;head.add(c)});
 const nose=M(new T.SphereGeometry(.035,8,6),S,false);nose.position.set(0,-.03,.24);head.add(nose);
 const beanie=M(new T.SphereGeometry(.26,18,10,0,Math.PI*2,0,Math.PI/2),Hm);beanie.position.y=.03;head.add(beanie);
 const fold=M(new T.TorusGeometry(.245,.06,8,22),Hm);fold.rotation.x=Math.PI/2;fold.position.y=.04;head.add(fold);
 const pom=M(new T.SphereGeometry(.09,10,8),kidMats.white);pom.position.y=.31;head.add(pom);
 const scM=std(pick([0xc81e2a,0xe8e2d0,0x1e6b3a,0xe0a020]),{roughness:1});
 const sc=M(new T.TorusGeometry(.17,.07,8,18),scM);sc.rotation.x=Math.PI/2;sc.position.y=1.42;body.add(sc);
 const tail=new T.Group();tail.position.set(.1,1.4,.16);body.add(tail);const tl=M(new T.BoxGeometry(.11,.36,.04),scM);tl.position.y=-.18;tail.add(tl);u.tail=tail;
 const leg=(x)=>{const hip=new T.Group();hip.position.set(x,.86,0);g.add(hip);const th=M(new T.CapsuleGeometry(.1,.26,4,10),P);th.position.y=-.2;hip.add(th);
  const knee=new T.Group();knee.position.y=-.42;hip.add(knee);const sh=M(new T.CapsuleGeometry(.09,.22,4,10),P);sh.position.y=-.17;knee.add(sh);
  const bt=M(new T.BoxGeometry(.17,.14,.28),kidMats.boot);bt.position.set(0,-.36,.04);knee.add(bt);return [hip,knee]};
 [u.lH,u.lK]=leg(-.12);[u.rH,u.rK]=leg(.12);
 const arm=(x)=>{const shd=new T.Group();shd.position.set(x,1.36,0);body.add(shd);const up=M(new T.CapsuleGeometry(.085,.22,4,10),C);up.position.y=-.17;shd.add(up);
  const el=new T.Group();el.position.y=-.34;shd.add(el);const fa=M(new T.CapsuleGeometry(.08,.2,4,10),C);fa.position.y=-.14;el.add(fa);
  const mit=M(new T.SphereGeometry(.09,10,8),std(pick([0xc81e2a,0xf0f0f0,0x2a4fa0]),{roughness:1}));mit.position.y=-.32;el.add(mit);return [shd,el]};
 [u.lS,u.lE]=arm(-.34);[u.rS,u.rE]=arm(.34);
 scene.add(g);return u}
function stride(u,ph,amp){const s=Math.sin(ph);u.lH.rotation.x=-s*amp;u.rH.rotation.x=s*amp;
 u.lK.rotation.x=Math.max(0,Math.sin(ph-1.2))*amp*1.7;u.rK.rotation.x=Math.max(0,-Math.sin(ph-1.2))*amp*1.7;
 u.lS.rotation.x=s*amp*.9;u.rS.rotation.x=-s*amp*.9;u.lE.rotation.x=u.rE.rotation.x=-.4-amp*.6;
 u.body.position.y=Math.abs(Math.cos(ph))*.07*amp;u.body.rotation.x=amp*.18;u.tail.rotation.x=.3+Math.sin(ph*2)*.25*amp}
const KC=[[0xc0392b,0x2c3e50,0xf0f0f0],[0x2e86c1,0x34495e,0xc0392b],[0xf1c40f,0x2c3e50,0x27ae60],[0x27ae60,0x3b3b4f,0xf0f0f0],[0x8e44ad,0x2c3e50,0xf39c12],[0xe67e22,0x34495e,0x2e86c1],[0xe84393,0x2d3436,0xf0f0f0],[0x16a085,0x2c3e50,0xc0392b],[0xd35400,0x2c2c3a,0xecf0f1],[0x2980b9,0x3d3d4d,0xe74c3c]];
let kc=0;const mk=()=>{const c=KC[kc%KC.length];return kid(c[0],c[1],c[2],SK[kc++%4])};
// chase game around the tree
for(let i=0;i<3;i++){const u=mk(),off=i*.6,pv=new T.Vector3();let yaw=0;
 const at=(t,o)=>{const a=t*.42-off+.22*Math.sin(t*.35+i*2.1),r=10+Math.sin(a*2+i)*.6;o.set(Math.cos(a)*r*1.05,0,Math.sin(a)*r*.95);return o};
 upd.push(t=>{at(t,u.g.position);at(t-.05,pv);const dx=u.g.position.x-pv.x,dz=u.g.position.z-pv.z,ny=Math.atan2(dx,dz);let d=ny-yaw;d=Math.atan2(Math.sin(d),Math.cos(d));yaw+=d*.35;
  u.g.rotation.y=yaw;stride(u,t*10+i,.9);u.body.rotation.z=-d*.6})}
// snowball fight with impact puffs
const puffs=[];for(let i=0;i<40;i++){const s=new T.Sprite(new T.SpriteMaterial({map:soft,color:0xffffff,transparent:true,opacity:0,depthWrite:false}));s.scale.setScalar(.3);scene.add(s);puffs.push({s,v:new T.Vector3(),l:0})}
function puff(at){for(let k=0;k<10;k++){const p=puffs.find(q=>q.l<=0);if(!p)return;p.s.position.copy(at);p.v.set(rnd(-1,1),rnd(.5,2),rnd(-1,1)).multiplyScalar(2.2);p.l=1}}
{const A=mk(),B=mk();A.g.position.set(-11,0,7);B.g.position.set(-5.5,0,11.5);A.g.lookAt(B.g.position);B.g.lookAt(A.g.position);
 const ball=M(new T.SphereGeometry(.13,12,10),std(0xffffff,{roughness:1}),true,false);scene.add(ball);let lastC=-1;
 upd.push(t=>{const P=1.7,c=Math.floor(t/P),f=(t%P)/P,from=c%2?B:A,to=c%2?A:B;
  const w=Math.min(1,f*4);from.rS.rotation.x=f<.25?-2.8*Math.sin(w*Math.PI/2)*1+(f>.18?2.2*(f-.18)/.07:0):-.6;from.rE.rotation.x=-.8;from.body.rotation.x=f<.25?-.15:.12;
  to.rS.rotation.x=-.4;to.body.rotation.x=f>.85?-.25:.05;to.lS.rotation.x=f>.7?-1.6:-.3;to.lE.rotation.x=-1.2;
  const s=from.g.position,e=to.g.position;ball.visible=f>.22;const k=Math.max(0,(f-.22)/.78);ball.position.set(s.x+(e.x-s.x)*k,1.6+Math.sin(k*Math.PI)*2.2-k*.2,s.z+(e.z-s.z)*k);
  if(c!==lastC&&f>.97){}if(f>.97&&lastC!==c){lastC=c;puff(ball.position.clone())}})}
// snow angel
{const u=mk();u.g.position.set(8,0.28,-11);u.g.rotation.set(-Math.PI/2,0,.6);
 const imp=M(new T.CircleGeometry(1,32),std(0xc9d4ea,{roughness:1}),false,true);imp.scale.set(1.1,1.6,1);imp.rotation.x=-Math.PI/2;imp.position.set(8,.05,-11.2);scene.add(imp);
 upd.push(t=>{const s=(Math.sin(t*2.4)+1)/2;u.lS.rotation.z=-.3-s*1.9;u.rS.rotation.z=.3+s*1.9;u.lH.rotation.z=-.05-s*.45;u.rH.rotation.z=.05+s*.45;u.head.rotation.x=-.2})}
// catching snowflakes
{const u=mk();u.g.position.set(12,0,4);u.g.rotation.y=-1.9;
 upd.push(t=>{const h=Math.max(0,Math.sin(t*2.6));u.g.position.y=h*h*.35;u.head.rotation.x=-.6;u.lS.rotation.z=-1.1-h*.4;u.rS.rotation.z=1.1+h*.4;u.lS.rotation.x=u.rS.rotation.x=-1;u.body.rotation.y=Math.sin(t*.8)*.5})}
// building a snowman
{const u=mk();u.g.position.set(-9,0,-9.5);u.g.rotation.y=.9;
 upd.push(t=>{const s=Math.sin(t*1.6);u.body.rotation.x=.45+s*.12;u.lS.rotation.x=u.rS.rotation.x=-1.2+s*.3;u.lE.rotation.x=u.rE.rotation.x=-.3;u.lK.rotation.x=u.rK.rotation.x=.5;u.lH.rotation.x=u.rH.rotation.x=-.35})}
// sledding hill: slide down, stand up, walk back up pulling the sled, turn, sit, slide again
{const HC=new T.Vector3(21,0,-2),HR=8.5,HH=2.7,prof=d=>d<HR?HH*Math.pow(1-(d/HR)**2,2):0,lp=[];for(let k=0;k<=40;k++){const d=k/40*HR;lp.push(new T.Vector2(d,prof(d)))}
 const hill=M(new T.LatheGeometry(lp,64),std(0xeef3ff,{roughness:.95,side:T.DoubleSide}),false,true);hill.position.copy(HC);scene.add(hill);
 const hY=(x,z)=>prof(Math.hypot(x-HC.x,z-HC.z));
 const sled=new T.Group();scene.add(sled);const wood=std(0x8a3a20,{roughness:.6});
 const deck=M(new T.BoxGeometry(.7,.08,1.6),wood);deck.position.y=.22;sled.add(deck);
 [-.3,.3].forEach(x=>{const run=M(new T.TorusGeometry(.7,.03,6,20,Math.PI*.6),std(0x2a2a2a,{metalness:.8,roughness:.3}),false);run.rotation.y=Math.PI/2;run.position.set(x,.75,-.1);sled.add(run)});
 const u=mk();
 const top=new T.Vector3(19.8,0,-1.6),bot=new T.Vector3(10.2,0,-9.8),dir=bot.clone().sub(top),len=dir.length();dir.normalize();
 const yawD=Math.atan2(dir.x,dir.z),yawU=yawD+Math.PI,side=new T.Vector3(dir.z,0,-dir.x);
 const ropeG=new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]),rope=new T.Line(ropeG,new T.LineBasicMaterial({color:0x5a3a22}));scene.add(rope);
 const p=new T.Vector3(),q=new T.Vector3(),seatOff=new T.Vector3(0,-.5,-.15),hand=new T.Vector3();
 const pose=(w)=>{u.lH.rotation.x=u.rH.rotation.x=-1.5*w;u.lK.rotation.x=u.rK.rotation.x=.25*w;u.lS.rotation.x=u.rS.rotation.x=-.8*w;u.lE.rotation.x=u.rE.rotation.x=-.4-.1*w;u.lS.rotation.z=u.rS.rotation.z=0;u.body.rotation.set(0,0,0);u.body.position.y=0};
 const lerpA=(a,b,f)=>{let d=b-a;d=Math.atan2(Math.sin(d),Math.cos(d));return a+d*f};
 let pit=0;const placeSled=(pos,yaw)=>{sled.position.copy(pos);sled.position.y=hY(pos.x,pos.z);q.set(Math.sin(yaw)*.5,0,Math.cos(yaw)*.5).add(pos);const tp=Math.max(-.4,Math.min(.4,Math.atan2(sled.position.y-hY(q.x,q.z),.5)));pit+=(tp-pit)*.15;sled.rotation.set(0,yaw,0);sled.rotateX(pit)};
 const seatKid=()=>{u.g.position.copy(seatOff);sled.localToWorld(u.g.position);u.g.quaternion.copy(sled.quaternion)};
 upd.push((t)=>{const C=14,c=t%C;rope.visible=false;
  if(c<3.4){const f=c/3.4,ez=(1-Math.cos(Math.PI*f))/2;p.copy(top).addScaledVector(dir,len*ez);placeSled(p,yawD);pose(1);seatKid();const j=Math.sin(Math.PI*f);u.lS.rotation.z=-.3-Math.sin(t*10)*.15*j;u.rS.rotation.z=.3+Math.sin(t*10)*.15*j;u.head.rotation.x=-.1}
  else if(c<4.6){const f=(c-3.4)/1.2,e=f*f*(3-2*f);placeSled(bot,yawD);seatKid();q.copy(bot).addScaledVector(side,.9);q.y=0;u.g.position.lerp(q,e);u.g.rotation.set(0,lerpA(yawD,yawU,e),0);pose(1-e)}
  else if(c<12.4){const f=(c-4.6)/7.8;p.copy(bot).addScaledVector(dir,-len*f).addScaledVector(side,.9*(1-Math.min(1,f*4)));u.g.position.set(p.x,hY(p.x,p.z),p.z);u.g.rotation.set(0,yawU,0);
   pose(0);stride(u,t*7.5,.5);u.body.rotation.x=.22;u.rS.rotation.x=.5;u.rE.rotation.x=-.2;
   q.copy(p).addScaledVector(dir,1.9);placeSled(q,yawU);hand.set(.42,.85,.25);u.g.localToWorld(hand);rope.visible=true;
   const ra=ropeG.attributes.position;ra.setXYZ(0,hand.x,hand.y,hand.z);q.set(0,.3,.8);sled.localToWorld(q);ra.setXYZ(1,q.x,q.y,q.z);ra.needsUpdate=true}
  else{const f=(c-12.4)/1.6,e=f*f*(3-2*f);p.copy(top).addScaledVector(dir,1.9*(1-e));placeSled(p,lerpA(yawU,yawD,e));
   seatKid();const sp=u.g.position.clone(),sq=u.g.quaternion.clone();q.copy(top);q.y=hY(q.x,q.z);u.g.position.copy(q).lerp(sp,e);
   u.g.quaternion.setFromEuler(new T.Euler(0,lerpA(yawU,yawD,Math.min(1,e*1.4)),0)).slerp(sq,e*e);pose(e)}})}
// ring-a-roses: four kids holding hands, circling
{const C0=new T.Vector3(-2.5,0,15.5),ring=[0,1,2,3].map(()=>mk());
 upd.push(t=>{const a0=t*.45;ring.forEach((u,i)=>{const a=a0+i*Math.PI/2,r=1.3;u.g.position.set(C0.x+Math.cos(a)*r,0,C0.z+Math.sin(a)*r);u.g.rotation.y=Math.atan2(C0.x-u.g.position.x,C0.z-u.g.position.z);
  const s=Math.sin(t*5.4+i*.5);u.lS.rotation.set(-.25,0,-1.15);u.rS.rotation.set(-.25,0,1.15);u.lE.rotation.x=u.rE.rotation.x=-.1;
  u.lH.rotation.set(0,0,-.08-.18*Math.max(0,s));u.rH.rotation.set(0,0,.08+.18*Math.max(0,-s));u.lK.rotation.x=u.rK.rotation.x=.1;u.body.position.y=Math.abs(s)*.06;u.head.rotation.z=Math.sin(t*2+i)*.12})})}
/* snowmen */
[[-14,-3,1],[6,13,.9],[-4,-16,1.1]].forEach(([x,z,s],i)=>{const g=new T.Group(),W=std(0xf6f9ff,{roughness:1});
 [[1.05,1],[.78,2.55],[.55,3.65]].forEach(([r,y],k)=>{const b=M(new T.SphereGeometry(r,24,18),W);b.position.y=y;b.scale.set(1+k*.02,.94,1);g.add(b)});
 const car=M(new T.ConeGeometry(.08,.55,10),std(0xff6a10,{roughness:.6}));car.rotation.x=Math.PI/2;car.position.set(0,3.62,.75);g.add(car);
 const coal=std(0x151515,{roughness:.4});[[-.18,3.82,.47],[.18,3.82,.47],[0,2.75,.77],[0,2.45,.79],[0,2.15,.74]].forEach(p=>{const c=M(new T.SphereGeometry(.06,8,6),coal,false);c.position.set(...p);g.add(c)});
 const hat=M(new T.CylinderGeometry(.38,.38,.65,20),std(0x111111,{roughness:.5}));hat.position.y=4.42;g.add(hat);const br=M(new T.CylinderGeometry(.6,.6,.06,24),hat.material);br.position.y=4.1;g.add(br);
 const band=M(new T.CylinderGeometry(.39,.39,.12,20),std(0xa3121c));band.position.y=4.18;g.add(band);
 const sc=M(new T.TorusGeometry(.5,.13,8,20),std(0x1e6b3a,{roughness:1}));sc.rotation.x=Math.PI/2;sc.position.y=3.2;g.add(sc);
 const stick=std(0x4a2e1a,{roughness:1});[-1,1].forEach(sd=>{const a=M(new T.CylinderGeometry(.035,.05,1.6,6),stick);a.position.set(sd*1.25,2.8,0);a.rotation.z=sd*-1.0;g.add(a)});
 g.position.set(x,0,z);g.scale.setScalar(s);g.lookAt(0,0,0);scene.add(g)});
/* eave string lights (one instanced mesh) */
{const bG=new T.SphereGeometry(.09,6,6),bl=new T.InstancedMesh(bG,new T.MeshBasicMaterial({color:0xffffff}),bulbPts.length),d=new T.Object3D(),c=new T.Color();
 bulbPts.forEach((b,i)=>{d.position.copy(b.p);d.updateMatrix();bl.setMatrixAt(i,d.matrix);bl.setColorAt(i,c.set(b.c).multiplyScalar(1.5))});scene.add(bl);
 upd.push(t=>{if(Math.floor(t*1.2)%2===(t>0?0:1)){}const ph=Math.floor(t*1.4);bulbPts.forEach((b,i)=>bl.setColorAt(i,c.set(b.c).multiplyScalar((i+ph)%3?1.5:.6)));bl.instanceColor.needsUpdate=true})}
/* chimney smoke */
{const sm=[];smokers.forEach((p,i)=>{for(let k=0;k<10;k++){const s=new T.Sprite(new T.SpriteMaterial({map:soft,color:0x9aa6c4,transparent:true,opacity:0,depthWrite:false}));scene.add(s);sm.push({s,o:p,age:k/10+i*.13})}});
 upd.push((t,dt)=>{for(const q of sm){q.age+=dt*.18;const a=q.age%1;q.s.position.set(q.o.x+a*a*3.5,q.o.y+a*5,q.o.z+Math.sin(a*4+q.o.x)*.4);q.s.scale.setScalar(.6+a*3.2);q.s.material.opacity=Math.sin(a*Math.PI)*.32}})}
/* night sky: stars, mountains, giant moon, clouds */
const moonDir=new T.Vector3(0,0,-1),MOON_EL=.34,MOON_D=380;
{// twinkling stars
 const n=3200,p=new Float32Array(n*3),sz=new Float32Array(n),ph=new Float32Array(n);
 for(let i=0;i<n;i++){const th=Math.random()*Math.PI*2,el=Math.asin(rnd(.03,1)),r=420;p[i*3]=Math.cos(th)*Math.cos(el)*r;p[i*3+1]=Math.sin(el)*r;p[i*3+2]=Math.sin(th)*Math.cos(el)*r;sz[i]=Math.random()<.9?rnd(1.2,2.6):rnd(3,5.5);ph[i]=Math.random()}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('size',new T.BufferAttribute(sz,1));g.setAttribute('ph',new T.BufferAttribute(ph,1));
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:false,uniforms:{time:{value:0}},
  vertexShader:'attribute float size;attribute float ph;uniform float time;varying float vA;void main(){vA=.55+.45*sin(time*(1.+ph)+ph*40.);gl_PointSize=size*(.75+.35*vA);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying float vA;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.05,d);gl_FragColor=vec4(vec3(1.,.98,.94),a*vA);}'});
 const stars=new T.Points(g,m);stars.frustumCulled=false;stars.renderOrder=-9;scene.add(stars);
 upd.push(t=>{m.uniforms.time.value=t;stars.position.set(camera.position.x,0,camera.position.z)})}
{// snowy mountain range on the horizon
 const N=900,R=8,pos=[],col=[],idx=[],hz=new T.Color(.13,.17,.31);
 const ridge=a=>{const h=34+16*Math.sin(a*3+1)+11*Math.sin(a*7.3+2)+7*Math.abs(Math.sin(a*13.1))+5*Math.sin(a*29.7+.5)+2.5*Math.sin(a*61.3);return Math.max(18,h+22*Math.pow(Math.abs(Math.sin(a*5.2+.3)),3))};
 for(let i=0;i<=N;i++){const a=i/N*Math.PI*2,h=ridge(a);for(let k=0;k<=R;k++){const f=k/R,j=k&&k<R?rnd(-.04,.04):0,rr=300-f*f*40+Math.sin(a*90+k)*3;
  pos.push(Math.cos(a)*rr,-4+h*(f+j),Math.sin(a)*rr);
  const lit=.55+.45*Math.sin(a*11+f*4+Math.sin(a*57)*2),snow=f>.38+.3*Math.abs(Math.sin(a*37+k*1.7));
  const c=snow?new T.Color(.62,.68,.82).multiplyScalar(.45+.55*lit):new T.Color(.07,.08,.13).multiplyScalar(.7+.5*lit);c.lerp(hz,Math.pow(1-f,2.2)*.85);col.push(c.r,c.g,c.b)}}
 for(let i=0;i<N;i++)for(let k=0;k<R;k++){const a=i*(R+1)+k,b=a+R+1;idx.push(a,b,a+1,b,b+1,a+1)}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setIndex(idx);
 const mt=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,fog:false,side:T.DoubleSide}));mt.renderOrder=-5;scene.add(mt)}
{// the moon
 const mtx=tex(512,512,(x)=>{const c=256,R=250;x.clearRect(0,0,512,512);x.save();x.beginPath();x.arc(c,c,R,0,7);x.clip();
  let g=x.createRadialGradient(c-40,c-50,20,c,c,R);g.addColorStop(0,'#f3e6cc');g.addColorStop(.7,'#e0caa4');g.addColorStop(1,'#b89c74');x.fillStyle=g;x.fillRect(0,0,512,512);
  [[190,170,90],[300,150,70],[330,250,85],[220,300,60],[160,260,45],[280,340,55],[360,330,40],[240,210,50]].forEach(([mx,my,r])=>{const q=x.createRadialGradient(mx,my,0,mx,my,r);q.addColorStop(0,'rgba(120,100,78,.55)');q.addColorStop(.7,'rgba(130,110,85,.35)');q.addColorStop(1,'rgba(130,110,85,0)');x.fillStyle=q;x.beginPath();x.ellipse(mx,my,r,r*rnd(.7,1),rnd(0,3),0,7);x.fill()});
  for(let i=0;i<260;i++){const cx=rnd(10,500),cy=rnd(10,500),r=Math.pow(Math.random(),3)*16+1.5;x.fillStyle='rgba(90,72,55,.35)';x.beginPath();x.arc(cx,cy,r,0,7);x.fill();x.fillStyle='rgba(255,245,225,.35)';x.beginPath();x.arc(cx-r*.25,cy-r*.25,r*.7,0,7);x.fill()}
  const d=x.getImageData(0,0,512,512);for(let i=0;i<d.data.length;i+=4){const n=(Math.random()-.5)*18;d.data[i]+=n;d.data[i+1]+=n;d.data[i+2]+=n}x.putImageData(d,0,0);
  g=x.createRadialGradient(c,c,R*.75,c,c,R);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(40,25,10,.35)');x.fillStyle=g;x.fillRect(0,0,512,512);x.restore()});
 const moonS=new T.Sprite(new T.SpriteMaterial({map:mtx,color:0xeeeeee,fog:false,transparent:true}));const D=2*MOON_D*Math.tan(.15);moonS.scale.setScalar(D);moonS.renderOrder=-6;moonS.visible=false;scene.add(moonS);
 const halo=new T.Sprite(new T.SpriteMaterial({map:soft,color:0xe8dcc0,transparent:true,opacity:.42,fog:false,blending:T.AdditiveBlending,depthWrite:false}));halo.scale.setScalar(D*2.6);halo.renderOrder=-7;halo.visible=false;scene.add(halo);
 const v=new T.Vector3(),Y=new T.Vector3(0,1,0);
 upd.push(()=>{v.set(-camera.position.x,0,-camera.position.z).normalize().applyAxisAngle(Y,.5);moonDir.copy(v);
  moonS.position.copy(camera.position).addScaledVector(v,Math.cos(MOON_EL)*MOON_D);moonS.position.y=camera.position.y+Math.sin(MOON_EL)*MOON_D;halo.position.copy(moonS.position)})}
{// big moonlit clouds
 const ctex=()=>tex(512,256,(x)=>{x.clearRect(0,0,512,256);const puffs=[];for(let i=0;i<46;i++){const px=rnd(60,452),hh=Math.sin((px-60)/392*Math.PI)*rnd(70,130);puffs.push([px,200-rnd(0,hh),rnd(28,62)])}
  puffs.forEach(([px,py,r])=>{const g=x.createRadialGradient(px,py-r*.25,0,px,py,r);g.addColorStop(0,'rgba(245,246,250,.95)');g.addColorStop(.55,'rgba(215,220,232,.75)');g.addColorStop(1,'rgba(200,205,220,0)');x.fillStyle=g;x.beginPath();x.arc(px,py,r,0,7);x.fill()});
  x.globalCompositeOperation='source-atop';const s=x.createLinearGradient(0,60,0,230);s.addColorStop(0,'rgba(255,255,255,0)');s.addColorStop(1,'rgba(55,62,90,.75)');x.fillStyle=s;x.fillRect(0,0,512,256)});
 const cts=[ctex(),ctex(),ctex()],cl=[];
 for(let i=0;i<16;i++){const sp=new T.Sprite(new T.SpriteMaterial({map:cts[i%3],color:0xc6cde0,transparent:true,opacity:rnd(.75,.95),fog:false,depthWrite:false}));
  const w=rnd(110,190);sp.scale.set(w,w*.5,1);sp.renderOrder=-4;scene.add(sp);cl.push({sp,a:i/16*Math.PI*2+rnd(-.15,.15),r:rnd(230,280),y:rnd(40,105),v:rnd(.004,.009)})}
 upd.push((t,dt)=>{for(const c of cl){c.a+=c.v*dt;c.sp.position.set(Math.cos(c.a)*c.r+camera.position.x*.2,c.y,Math.sin(c.a)*c.r+camera.position.z*.2)}})}
/* sky dome */
{const g=new T.SphereGeometry(450,48,24),m=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,uniforms:{},
 vertexShader:'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'varying vec3 vP;void main(){float h=clamp(vP.y,0.,1.);vec3 top=vec3(.025,.04,.10),mid=vec3(.05,.09,.20),hor=vec3(.13,.17,.31),glow=vec3(.10,.10,.16);'+
 'vec3 c=mix(hor,mid,smoothstep(0.,.18,h));c=mix(c,top,smoothstep(.18,.75,h));c+=glow*pow(1.-h,10.)*.6;gl_FragColor=vec4(c,1.);}'});
 const dome=new T.Mesh(g,m);dome.renderOrder=-10;scene.add(dome);upd.push(()=>dome.position.set(camera.position.x,0,camera.position.z))}
/* santa's sleigh and reindeer */
const santa=new T.Group();scene.add(santa);
{const red=new T.MeshStandardMaterial({color:0xb01218,roughness:.45,emissive:0x5a0608,emissiveIntensity:.6}),gold=new T.MeshStandardMaterial({color:0xe0b040,metalness:1,roughness:.25,emissive:0x6a4a10,emissiveIntensity:.8});envMats.push(gold);
 const fur=new T.MeshStandardMaterial({color:0xffffff,roughness:1,emissive:0x8090b0,emissiveIntensity:.35}),brown=new T.MeshStandardMaterial({color:0x6b4426,roughness:.85,emissive:0x2a1a0e,emissiveIntensity:.5}),dark=new T.MeshStandardMaterial({color:0x2a1a10,roughness:.7,emissive:0x140a06,emissiveIntensity:.4});
 const sl=new T.Group();santa.add(sl);
 const sh=new T.Shape();sh.moveTo(-1.8,0);sh.lineTo(1.4,0);sh.quadraticCurveTo(2.3,0,2.3,.9);sh.quadraticCurveTo(2.3,1.6,1.7,1.5);sh.lineTo(.9,.8);sh.lineTo(-.9,.9);sh.quadraticCurveTo(-1.9,1.1,-2.1,2.1);sh.quadraticCurveTo(-2.4,1.2,-1.8,0);
 const bg=new T.ExtrudeGeometry(sh,{depth:1.6,bevelEnabled:true,bevelSize:.08,bevelThickness:.08,bevelSegments:2});bg.translate(0,0,-.8);bg.rotateY(-Math.PI/2);
 const body=new T.Mesh(bg,red);body.position.y=.45;sl.add(body);
 [-.75,.75].forEach(x=>{const rp=[];for(let i=0;i<=20;i++){const f=i/20;rp.push(new T.Vector3(x,f<.8?0:Math.sin((f-.8)/.2*Math.PI*.8)*.9,-2+f*4.4+(f>.8?-(f-.8)*2:0)))}
  sl.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(rp),40,.07,6,false),gold));
  [-1.2,.8].forEach(z=>{const p=new T.Mesh(new T.CylinderGeometry(.04,.04,.5,6),gold);p.position.set(x,.25,z);sl.add(p)})});
 const trim=new T.Mesh(new T.BoxGeometry(1.75,.1,3.3),gold);trim.position.y=.47;sl.add(trim);
 // santa
 const sb=new T.Mesh(new T.SphereGeometry(.62,18,14),red);sb.scale.set(1,1.15,1);sb.position.set(0,1.55,-.5);sl.add(sb);
 const belt=new T.Mesh(new T.TorusGeometry(.6,.07,8,24),dark);belt.rotation.x=Math.PI/2;belt.position.set(0,1.45,-.5);sl.add(belt);
 const head=new T.Group();head.position.set(0,2.35,-.45);sl.add(head);
 head.add(new T.Mesh(new T.SphereGeometry(.3,16,12),new T.MeshStandardMaterial({color:0xf0c0a0,roughness:.6,emissive:0x50302a,emissiveIntensity:.5})));
 const beard=new T.Mesh(new T.SphereGeometry(.34,14,10,0,Math.PI*2,Math.PI*.35,Math.PI*.65),fur);beard.position.set(0,-.08,.06);head.add(beard);
 const hat=new T.Mesh(new T.ConeGeometry(.3,.75,14),red);hat.position.set(0,.42,-.08);hat.rotation.x=-.5;head.add(hat);
 const hb=new T.Mesh(new T.TorusGeometry(.28,.08,8,18),fur);hb.rotation.x=Math.PI/2;hb.position.y=.17;head.add(hb);
 const hp=new T.Mesh(new T.SphereGeometry(.11,8,8),fur);hp.position.set(0,.6,-.42);head.add(hp);
 const arm=new T.Mesh(new T.CapsuleGeometry(.14,.5,4,8),red);arm.position.set(.5,1.9,-.15);arm.rotation.z=-2.3;sl.add(arm);
 const mit=new T.Mesh(new T.SphereGeometry(.15,8,8),dark);mit.position.set(.92,2.3,-.15);sl.add(mit);
 const sack=new T.Mesh(new T.SphereGeometry(.75,14,10),brown);sack.scale.set(1,1.1,.9);sack.position.set(0,1.5,-1.55);sl.add(sack);
 [[0xc81e2a,.3],[0x2a8a4a,-.3],[0x2a5ab0,0]].forEach(([c,x],i)=>{const b=new T.Mesh(new T.BoxGeometry(.4,.4,.4),new T.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:.3}));b.position.set(x,2.1+i*.08,-1.5);b.rotation.y=i;sl.add(b)});
 const lan=new T.PointLight(0xffc070,60,18,2);lan.position.set(0,2.2,1.2);sl.add(lan);
 const lamp=new T.Mesh(new T.SphereGeometry(.13,8,8),glow(0xffd080,8));lamp.position.set(.9,1.6,1.4);sl.add(lamp);
 // reindeer
 const deer=[];function reindeer(rud){const g=new T.Group(),u={g,legs:[]};
  const b=new T.Mesh(new T.CapsuleGeometry(.36,1.1,4,10),brown);b.rotation.x=Math.PI/2;b.position.y=1.3;g.add(b);
  const belly=new T.Mesh(new T.SphereGeometry(.3,8,8),fur);belly.scale.set(1,.6,2.2);belly.position.set(0,1.05,0);g.add(belly);
  const neck=new T.Mesh(new T.CapsuleGeometry(.17,.5,4,8),brown);neck.position.set(0,1.75,.75);neck.rotation.x=.75;g.add(neck);
  const hd=new T.Group();hd.position.set(0,2.1,1.05);g.add(hd);u.head=hd;
  const sk=new T.Mesh(new T.CapsuleGeometry(.16,.32,4,8),brown);sk.rotation.x=Math.PI/2-.3;hd.add(sk);
  const nose=new T.Mesh(new T.SphereGeometry(rud?.12:.07,10,8),rud?glow(0xff1010,12):dark);nose.position.set(0,-.08,.36);hd.add(nose);u.nose=nose;
  [-1,1].forEach(s=>{const an=new T.Group();an.position.set(s*.1,.18,-.05);hd.add(an);const m=new T.MeshStandardMaterial({color:0xd8c3a0,roughness:.8,emissive:0x504030,emissiveIntensity:.5});
   const a1=new T.Mesh(new T.CylinderGeometry(.025,.035,.7,5),m);a1.position.y=.3;a1.rotation.z=s*-.5;an.add(a1);
   for(let k=0;k<3;k++){const t2=new T.Mesh(new T.CylinderGeometry(.02,.025,.3,4),m);t2.position.set(s*(.08+k*.1),.25+k*.15,.05);t2.rotation.set(.5,0,s*.4);an.add(t2)}
   const ear=new T.Mesh(new T.ConeGeometry(.06,.18,6),brown);ear.position.set(s*.16,.05,-.05);ear.rotation.z=s*-1.2;hd.add(ear)});
  const tl=new T.Mesh(new T.SphereGeometry(.12,6,6),fur);tl.position.set(0,1.45,-.9);g.add(tl);
  [[-.2,.5],[.2,.5],[-.2,-.5],[.2,-.5]].forEach(([x,z],i)=>{const hip=new T.Group();hip.position.set(x,1.1,z);g.add(hip);const l=new T.Mesh(new T.CapsuleGeometry(.07,.7,4,6),brown);l.position.y=-.4;hip.add(l);const ho=new T.Mesh(new T.SphereGeometry(.08,6,6),dark);ho.position.y=-.8;hip.add(ho);u.legs.push(hip)});
  const col=new T.Mesh(new T.TorusGeometry(.3,.06,6,16),red);col.position.set(0,1.62,.62);col.rotation.x=.75;g.add(col);
  const bell=new T.Mesh(new T.SphereGeometry(.07,8,8),gold);bell.position.set(0,1.38,.82);g.add(bell);
  santa.add(g);return u}
 const lead=reindeer(true);lead.g.position.set(0,.2,13.5);deer.push(lead);
 for(let r=0;r<4;r++)[-.75,.75].forEach(x=>{const d=reindeer(false);d.g.position.set(x,.2,4+r*2.3);deer.push(d)});
 const lineM=new T.LineBasicMaterial({color:0xe0b040,transparent:true,opacity:.8});
 [-.75,.75].forEach(x=>{const lg=new T.BufferGeometry().setFromPoints([new T.Vector3(x*.9,1.1,1.8),new T.Vector3(x,1.6,11.4),new T.Vector3(0,1.6,14)]);santa.add(new T.Line(lg,lineM))});
 // sparkle trail
 const tr=[];for(let i=0;i<160;i++){const s=new T.Sprite(new T.SpriteMaterial({map:soft,color:i%3?0xffd070:0xffffff,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false,fog:false}));scene.add(s);tr.push({s,l:0,v:new T.Vector3()})}
 let ti=0;const tmp=new T.Vector3(),fw=new T.Vector3(),rt=new T.Vector3(),prev=new T.Vector3(),_p=new T.Vector3(),_a=new T.Vector3(),_b=new T.Vector3(),_end=new T.Vector3(),_quat=new T.Quaternion();
 santa.scale.setScalar(1.15);
 const hitBox=new T.Mesh(new T.BoxGeometry(16,9,30),new T.MeshBasicMaterial({visible:false,depthWrite:false}));hitBox.position.set(0,2.2,7);santa.add(hitBox);
 const picker=new T.Raycaster();
 sleighHit=(ray)=>{if(!santa.visible||rideMode==='arc'||rideMode==='away'||rideBusy)return false;santa.updateWorldMatrix(true,true);picker.set(ray.origin,ray.direction);return picker.intersectObject(hitBox,false).length>0};
 sleighNotice=()=>{if(rideMode==='fly')rideBusy=true};
 sleighCancel=()=>{rideBusy=false};
 sleighParked=()=>rideMode==='hover';
 sleighRelease=()=>{if(rideMode!=='hover')return;rideFrom.copy(santa.position);rideQ.copy(santa.quaternion);rideS0=santa.scale.x||.48;rideU=0;rideMode='away';rideBusy=false;sleighDepartCb()};
 sleighReveal=(name,score,realName,realScore)=>{lastName=String(name||'');lastScore=+score||0;paintBanner(lastName,lastScore,realName,realScore);rideFrom.copy(santa.position);rideQ.copy(santa.quaternion);rideS0=santa.scale.x||1.15;
  rideHead.copy(flyHead);rideHead.y=0;if(rideHead.lengthSq()<1e-4)rideHead.set(1,0,0);else rideHead.normalize();
  const lead=16,lx=rideFrom.x+rideHead.x*lead,lz=rideFrom.z+rideHead.z*lead,TAU=Math.PI*2;
  rideAng0=Math.atan2(lx,lz);rideR0=Math.hypot(lx,lz);rideY0=rideFrom.y;
  const camA=Math.atan2(camera.position.x,camera.position.z);
  rideSpin=Math.sign(lz*rideHead.x-lx*rideHead.z)||1;
  let d=camA-rideAng0;if(rideSpin>0){d=((d%TAU)+TAU)%TAU;if(d<.7)d+=TAU}else{d=(((-d)%TAU)+TAU)%TAU;if(d<.7)d+=TAU;d=-d}
  rideDAng=d;rideFace.copy(rideHead);const leadT=lead/9,spiralT=3.2+Math.abs(d)/TAU*5.4;rideDur=leadT+spiralT;rideLeadU=leadT/rideDur;
  rideU=0;rideS=0;rideMode='arc';rideBusy=false;santa.visible=true;sleighHideCb()};
 const sil=new T.MeshBasicMaterial({color:0x030409,fog:false}),silL=new T.LineBasicMaterial({color:0x030409,fog:false});lead.nose.material.fog=false;
 const RIDE_R1=24,RIDE_Y1=8.6,RIDE_SC=0.48;
 // The banner's world-space reach once parked: the hitch offset (2.15) plus the fully-open cloth width (7.2).
 const BANNER_REACH=9.35;
 // Phone aspects have much less horizontal FOV than wide screens at the same vertical FOV, so a fixed
 // park distance leaves the banner's fixed-length reach swinging outside the frustum on mobile. Push the
 // park spot back just far enough that it always fits, instead of a distance tuned only for wide screens.
 function hoverDist(){
  const halfReach=(BANNER_REACH*RIDE_SC)/2+1,vf=camera.fov*Math.PI/360,hf=Math.atan(Math.tan(vf)*camera.aspect);
  return Math.min(11,Math.max(5.45,halfReach/Math.tan(hf)/0.78));
 }
 function stopAt(out){out.copy(camera.position).addScaledVector(camera.getWorldDirection(_end),hoverDist());out.y-=0.9}
 function ridePos(u,out){if(u<=rideLeadU){const f=rideLeadU>0?u/rideLeadU:1;out.copy(rideFrom).addScaledVector(rideHead,16*f);out.y=rideY0;return}
  const f=(u-rideLeadU)/Math.max(1e-4,1-rideLeadU),s=1-Math.pow(1-f,1.55),rs=Math.min(1,s/.48),rse=rs*rs*(3-2*rs);
  const ang=rideAng0+rideDAng*s,R=rideR0+(RIDE_R1-rideR0)*rse,y=rideY0+(RIDE_Y1-rideY0)*rse;out.set(Math.sin(ang)*R,y,Math.cos(ang)*R);
  if(s>.8){stopAt(rideStop);out.lerp(rideStop,Math.min(1,(s-.8)/.2))}}
 upd.push((t,dt)=>{const C=24,p=(t%C)/C;
  fw.copy(moonDir);rt.set(-fw.z,0,fw.x);
  const k=Math.floor(t/C)%2?1:-1;
  if(rideMode==='arc'){rideU=Math.min(1,rideU+dt/rideDur);const u=rideU;ridePos(u,_p);ridePos(Math.min(1,u+.045),_a);santa.position.copy(_p);
   const f=u<=rideLeadU?0:(u-rideLeadU)/Math.max(1e-4,1-rideLeadU);rideS=1-Math.pow(1-f,1.55);
   if(f<=0){if(_a.distanceToSquared(_p)>1e-4)santa.lookAt(_a)}
   else{const ang=rideAng0+rideDAng*rideS;rideFace.set(Math.cos(ang)*rideSpin,0,-Math.sin(ang)*rideSpin);_b.copy(_p).addScaledVector(rideFace,14);santa.lookAt(_b)}
   if(u<.14){_quat.copy(santa.quaternion);santa.quaternion.copy(rideQ).slerp(_quat,u/.14)}
   const rs=Math.min(1,rideS/.48),rse=rs*rs*(3-2*rs);
   santa.scale.setScalar(rideS0+(RIDE_SC-rideS0)*rse);
   santa.rotateZ(Math.sin(Math.PI*Math.min(1,f))*.34*rideSpin);santa.visible=true;if(u>=1){rideMode='hover';sleighArrivedCb()}}
  if(rideMode==='hover'){stopAt(_p);_p.y+=Math.sin(t*1.15)*.08;
   const dx=camera.position.x,dz=camera.position.z,hl=Math.hypot(dx,dz)||1;rideFace.set(rideSpin*dz/hl,0,-rideSpin*dx/hl);
   // the banner trails from santa along rideFace, so centre the sleigh+banner pair on the camera's
   // forward point (not just the sleigh) — otherwise the banner swings off-screen on narrow aspects
   santa.position.copy(_p).addScaledVector(rideFace,(BANNER_REACH*RIDE_SC)/2);
   _b.copy(santa.position).addScaledVector(rideFace,14);santa.lookAt(_b);
   santa.rotateZ(Math.sin(t*.7)*.02);santa.scale.setScalar(RIDE_SC);santa.visible=true}
  if(rideMode==='away'){rideU=Math.min(1,rideU+dt/2.6);const u=rideU*rideU*(3-2*rideU),x=(p*2-1)*95*k;
   _p.copy(camera.position).addScaledVector(fw,78).addScaledVector(rt,x);_p.y=camera.position.y+78*Math.tan(MOON_EL)-18+Math.sin(p*Math.PI*2)*4+Math.sin(t*1.3)*.6;
   santa.position.lerpVectors(rideFrom,_p,u);tmp.copy(rt).multiplyScalar(k);santa.lookAt(santa.position.clone().add(tmp));
   if(u<1){_quat.copy(santa.quaternion);santa.quaternion.copy(rideQ).slerp(_quat,u)}
   santa.scale.setScalar(rideS0+(1.15-rideS0)*u);santa.visible=true;if(rideU>=1){rideMode='fly';sleighLapCb()}}
  if(rideMode==='fly'){const x=(p*2-1)*95*k;
   prev.copy(santa.position);
   santa.position.copy(camera.position).addScaledVector(fw,78).addScaledVector(rt,x);santa.position.y=camera.position.y+78*Math.tan(MOON_EL)-18+Math.sin(p*Math.PI*2)*4+Math.sin(t*1.3)*.6;
   flyHead.copy(rt).multiplyScalar(k);
   tmp.copy(flyHead);santa.lookAt(santa.position.clone().add(tmp).add(new T.Vector3(0,Math.cos(p*Math.PI*2)*.12,0)));santa.rotateZ(Math.sin(t*(rideBusy?2.4:.9))*(rideBusy?.16:.06)*k);
   santa.scale.setScalar(rideBusy?1.15+Math.sin(t*8)*.05:1.15);
   const wasVisible=santa.visible,nowVisible=p>.02&&p<.98;if(wasVisible!==nowVisible){santa.visible=nowVisible;if(nowVisible)sleighLapCb();else sleighHideCb()}}
  for(const d of deer){const ph=t*(rideMode==='fly'?9:12)+d.g.position.z;d.legs.forEach((l,i)=>l.rotation.x=Math.sin(ph+(i<2?0:Math.PI))*.9);d.g.position.y=.2+Math.sin(ph)*.12;d.head.rotation.x=Math.sin(ph)*.08}
  const flying=rideMode==='fly';
  lan.intensity=flying?60:0;lamp.material.emissiveIntensity=flying?8:0;lamp.visible=flying;
  lead.nose.material.emissiveIntensity=(rideMode==='fly'?(rideBusy?16:9):3)+Math.sin(t*6)*(rideMode==='fly'?4:1.2);
  for(let n=0;n<4&&santa.visible&&rideMode!=='hover';n++){const q=tr[ti++%tr.length];q.s.position.set(rnd(-.6,.6),rnd(.4,1.2),rnd(-2.4,-1.6));santa.localToWorld(q.s.position);q.v.set(rnd(-.4,.4),rnd(-1.2,-.3),rnd(-.4,.4));q.l=1}
  for(const q of tr){if(q.l<=0)continue;q.l-=dt*.55;q.s.position.addScaledVector(q.v,dt);q.s.material.opacity=Math.max(0,q.l);q.s.scale.setScalar(.35+(1-q.l)*.5+Math.random()*.2)}})}
/* flying banner towed from the back of the sleigh cart */
{const banner=new T.Group();banner.position.set(0,1.85,-2.15);banner.visible=false;santa.add(banner);
 const goldB=std(0xe0b040,{metalness:.85,roughness:.28,emissive:0x6a4a10,emissiveIntensity:.45});envMats.push(goldB);
 const hitch=M(new T.BoxGeometry(1.7,.07,.07),goldB,false,false);banner.add(hitch);
 [-.82,.82].forEach(x=>{const peg=M(new T.SphereGeometry(.09,8,6),goldB,false,false);peg.position.set(x,0,0);banner.add(peg)});
 const bc=document.createElement('canvas');bc.width=1400;bc.height=420;const bx=bc.getContext('2d');
 const btex=new T.CanvasTexture(bc);btex.colorSpace=T.SRGBColorSpace;
 const BW=7.2,BH=2.15,clothMat=new T.MeshBasicMaterial({map:btex,transparent:true,depthWrite:true,fog:false,toneMapped:true,side:T.FrontSide});
 const clothGeo=new T.PlaneGeometry(BW,BH,22,4);clothGeo.translate(-BW/2,0,0);
 const clothGeoB=new T.PlaneGeometry(BW,BH,22,4);clothGeoB.translate(BW/2,0,0);
 const cloth=new T.Mesh(clothGeo,clothMat);cloth.rotation.y=-Math.PI/2;cloth.position.z=-.15;cloth.scale.x=.02;cloth.frustumCulled=false;banner.add(cloth);
 const clothB=new T.Mesh(clothGeoB,clothMat);clothB.rotation.y=Math.PI/2;clothB.position.z=-.15;clothB.scale.x=.02;clothB.frustumCulled=false;clothB.visible=false;banner.add(clothB);
 const basePos=Float32Array.from(clothGeo.attributes.position.array),basePosB=Float32Array.from(clothGeoB.attributes.position.array);
 const toCam=new T.Vector3();
 function rr(x,l,t,w,h,r){x.beginPath();x.moveTo(l+r,t);x.arcTo(l+w,t,l+w,t+h,r);x.arcTo(l+w,t+h,l,t+h,r);x.arcTo(l,t+h,l,t,r);x.arcTo(l,t,l+w,t,r);x.closePath()}

 function paintBase(){bx.clearRect(0,0,1400,420);bx.fillStyle='#6a1218';rr(bx,16,16,1368,388,36);bx.fill();
  bx.lineWidth=12;bx.strokeStyle='#8a6840';rr(bx,36,36,1328,348,28);bx.stroke();bx.lineWidth=3;bx.strokeStyle='#a48458';rr(bx,52,52,1296,316,20);bx.stroke();
  bx.fillStyle='#1c0609';rr(bx,78,140,1244,148,16);bx.fill()}
 function paintName(label,name,score,nameColor,labelColor,strokeColor){bx.textAlign='center';bx.textBaseline='middle';
  bx.font='700 46px Outfit, sans-serif';if(strokeColor){bx.lineJoin='round';bx.strokeStyle=strokeColor;bx.lineWidth=6;bx.strokeText(label,700,96)}
  bx.fillStyle=labelColor;bx.fillText(label,700,96);
  let size=108;const t=name||'';do{bx.font=`800 ${size}px Poppins, "Arial Black", sans-serif`;size-=2}while(size>34&&bx.measureText(t).width>1180);
  if(strokeColor){bx.lineJoin='round';bx.strokeStyle=strokeColor;bx.lineWidth=9;bx.strokeText(t,700,214)}
  bx.fillStyle=nameColor;bx.fillText(t,700,214);
  bx.font='700 42px Outfit, sans-serif';const sc=Number(score||0).toLocaleString('en-US');
  if(strokeColor){bx.lineJoin='round';bx.strokeStyle=strokeColor;bx.lineWidth=6;bx.strokeText(sc,700,318)}
  bx.fillStyle=labelColor;bx.fillText(sc,700,318)}
 function paintFake(){paintBase();paintName('TOP SCORER',fakeD&&fakeD.name,fakeD&&fakeD.score,'#c4b08a','#b39a72')}
 function paintReal(){paintBase();bx.save();bx.fillStyle='#0d2614';rr(bx,78,140,1244,148,16);bx.fill();
  bx.lineWidth=4;bx.strokeStyle='#e0b040';rr(bx,78,140,1244,148,16);bx.stroke();bx.restore();
  paintName('ACTUAL WINNER',realD&&realD.name,realD&&realD.score,'#d9c89a','#7fae76','#06130a');
  bx.beginPath();bx.arc(1288,96,30,0,Math.PI*2);bx.fillStyle='#e0b040';bx.fill();bx.fillStyle='#3a2406';bx.font='800 30px Poppins, sans-serif';bx.textAlign='center';bx.textBaseline='middle';bx.fillText('✓',1288,99)}
 // "DISQUALIFIED" rubber stamp: swoops in huge from the audience side, then slams down to size on the name
 const STAMP_LAND=.72;
 function stampScale(u){if(u<STAMP_LAND){const f=u/STAMP_LAND;return 1+(STAMP_BIG-1)*Math.pow(1-f,2.2)}
  const f=(u-STAMP_LAND)/(1-STAMP_LAND);return 1-.16*Math.sin(f*Math.PI)}
 const STAMP_BIG=6.5;
 function stampShape(scale){bx.save();
  bx.translate(700,266);bx.rotate(-.12);bx.scale(Math.max(.01,scale),Math.max(.01,scale));
  bx.strokeStyle='#c21c1c';bx.lineWidth=10;bx.strokeRect(-330,-70,660,140);
  bx.fillStyle='rgba(194,28,28,.16)';bx.fillRect(-330,-70,660,140);
  bx.fillStyle='#c21c1c';bx.textAlign='center';bx.textBaseline='middle';bx.font='900 60px Impact, "Arial Black", sans-serif';bx.fillText('DISQUALIFIED',0,6);
  bx.restore()}
 // coal cannonball that smashes in and gets polished off to reveal the real winner underneath
 let coalBlobs=null;
 function makeCoal(){coalBlobs=[];for(let i=0;i<10;i++)coalBlobs.push({dx:rnd(-460,460),dy:rnd(-120,120),r:rnd(60,140)})}
 function drawCoalBall(sx,sy){bx.save();
  for(let k=1;k<=4;k++){const bk=46-k*4;bx.globalAlpha=.16*(1-k/5);bx.fillStyle='#120e0c';bx.beginPath();bx.arc(sx+k*22,sy,bk,0,Math.PI*2);bx.fill()}
  bx.globalAlpha=1;const g=bx.createRadialGradient(sx-16,sy-16,4,sx,sy,52);
  g.addColorStop(0,'#5c5248');g.addColorStop(.5,'#221b16');g.addColorStop(1,'#090706');
  bx.fillStyle=g;bx.beginPath();bx.arc(sx,sy,52,0,Math.PI*2);bx.fill();
  for(let k=0;k<3;k++){bx.globalAlpha=.6-k*.15;bx.fillStyle='#ff8a3c';bx.beginPath();bx.arc(sx+60+k*34,sy+rnd(-10,10),4-k,0,Math.PI*2);bx.fill()}
  bx.restore()}
 function drawSoot(alpha){if(!coalBlobs||alpha<=0)return;bx.save();bx.globalAlpha=alpha;
  for(const b of coalBlobs){const g=bx.createRadialGradient(700+b.dx,210+b.dy,0,700+b.dx,210+b.dy,b.r);
   g.addColorStop(0,'rgba(18,14,12,.97)');g.addColorStop(1,'rgba(18,14,12,0)');bx.fillStyle=g;
   bx.beginPath();bx.arc(700+b.dx,210+b.dy,b.r,0,Math.PI*2);bx.fill()}
  bx.globalAlpha=alpha*.9;for(const b of coalBlobs){bx.fillStyle='#ff7a2c';bx.beginPath();bx.arc(700+b.dx+rnd(-20,20),210+b.dy+rnd(-20,20),rnd(2,4),0,Math.PI*2);bx.fill()}
  bx.restore()}

 let phase='idle',phaseT=0,fakeD=null,realD=null,stampImpacted=false,stampFlash=0;
 const HOLD_FAKE=2.2,STAMP_IN=.62,STAMP_HOLD=1.0,COAL_FLY=.3,COAL_HOLD=.2,WIPE=.6;

 function redraw(){if(!bx)return;
  if(phase==='stamp'){paintFake();stampShape(stampScale(Math.min(1,phaseT/STAMP_IN)));
   if(stampFlash>0){bx.save();bx.fillStyle=`rgba(255,255,255,${stampFlash*.55})`;bx.fillRect(0,0,1400,420);bx.restore()}}
  else if(phase==='stampHold'){paintFake();stampShape(1)}
  else if(phase==='coalFly'){paintFake();stampShape(1);
   const p=Math.min(1,phaseT/COAL_FLY),sx=1440-(1440-700)*p,sy=210-Math.sin(p*Math.PI)*30;drawCoalBall(sx,sy)}
  else if(phase==='coalHold'){paintFake();stampShape(1);drawSoot(1)}
  else if(phase==='wipe'){paintReal();const w=Math.min(1,phaseT/WIPE),revealed=1400*w,band=90;
   bx.save();bx.beginPath();bx.rect(revealed,0,1400-revealed,420);bx.clip();paintFake();stampShape(1);drawSoot(Math.max(0,1-w*1.3));bx.restore();
   if(revealed>0){const g=bx.createLinearGradient(revealed-band,0,revealed,0);g.addColorStop(0,'rgba(255,224,150,0)');g.addColorStop(1,'rgba(255,224,150,.6)');bx.fillStyle=g;bx.fillRect(Math.max(0,revealed-band),0,band,420)}}
  else if(phase==='real'){paintReal()}
  else{paintFake()}
  btex.needsUpdate=true}

 paintBanner=(name,score,realName,realScore)=>{fakeD={name,score};
  const rn=String(realName||'').trim();
  realD=rn&&rn.toLowerCase()!==String(name||'').trim().toLowerCase()?{name:rn,score:+realScore||0}:null;
  phase=realD?'holdFake':'idle';phaseT=0;redraw()};
 try{document.fonts&&document.fonts.ready.then(()=>redraw())}catch(e){}
 upd.push((t,dt)=>{
  if(stampFlash>0)stampFlash=Math.max(0,stampFlash-dt*5);
  if(phase!=='idle'&&phase!=='real'&&rideMode==='hover'){phaseT+=dt;
   if(phase==='stamp'&&!stampImpacted&&phaseT>=STAMP_IN*STAMP_LAND){stampImpacted=true;stampFlash=1;playStampThud()}
   if(phase==='holdFake'&&phaseT>=HOLD_FAKE){phase='stamp';phaseT=0;stampImpacted=false;playStampWhoosh()}
   else if(phase==='stamp'&&phaseT>=STAMP_IN){phase='stampHold';phaseT=0}
   else if(phase==='stampHold'&&phaseT>=STAMP_HOLD){phase='coalFly';phaseT=0;makeCoal()}
   else if(phase==='coalFly'&&phaseT>=COAL_FLY){phase='coalHold';phaseT=0;playCannonBoom()}
   else if(phase==='coalHold'&&phaseT>=COAL_HOLD){phase='wipe';phaseT=0}
   else if(phase==='wipe'&&phaseT>=WIPE){phase='real';phaseT=0}
   redraw()}
  const goal=rideMode==='hover'?1:rideMode==='arc'?Math.max(0,(rideS-.7)/.3):0;
  bannerOpen+=(goal-bannerOpen)*Math.min(1,dt*3.2);banner.visible=bannerOpen>.03;
  santa.updateWorldMatrix(true,false);toCam.copy(camera.position);santa.worldToLocal(toCam);
  const open=Math.max(.02,bannerOpen),faceB=toCam.x>0;cloth.visible=!faceB;clothB.visible=faceB;
  cloth.scale.x=clothB.scale.x=open;clothMat.opacity=Math.min(1,bannerOpen*1.4);
  const wave=(geo,base,sign)=>{const arr=geo.attributes.position;for(let i=0;i<arr.count;i++){const bx0=base[i*3],by0=base[i*3+1],tail=Math.max(0,sign*bx0/BW);
   arr.setY(i,by0-tail*tail*.22+Math.sin(t*2.1+bx0*.8)*.05*tail);arr.setZ(i,Math.sin(t*2.8+bx0*1.1)*.16*tail+Math.sin(t*1.4+by0)*.03*tail)}arr.needsUpdate=true};
  wave(clothGeo,basePos,-1);wave(clothGeoB,basePosB,1)})}
/* snowfall: fine + big foreground flakes */
const fall=[];function flakes(n,size,op,box,speed){const p=new Float32Array(n*3),ph=new Float32Array(n),sp=new Float32Array(n);
 for(let i=0;i<n;i++){p[i*3]=rnd(-box,box);p[i*3+1]=rnd(0,60);p[i*3+2]=rnd(-box,box);ph[i]=rnd(0,6.3);sp[i]=rnd(.6,1.4)*speed}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));const m=new T.PointsMaterial({map:soft,size,transparent:true,opacity:op,depthWrite:false,sizeAttenuation:true});
 const pts=new T.Points(g,m);pts.frustumCulled=false;scene.add(pts);fall.push({p,ph,sp,box,g})}
flakes(9000,.16,.95,70,2.2);flakes(900,.5,.55,26,1.6);
let gust=0;
upd.push((t,dt)=>{const wind=Math.sin(t*.23)*.9+gust*6;gust*=.97;for(const L of fall){const p=L.p;for(let i=0,n=L.ph.length;i<n;i++){const k=i*3;p[k+1]-=L.sp[i]*dt*(1+gust*2);p[k]+=(Math.sin(t*.9+L.ph[i])*.35+wind)*dt;p[k+2]+=Math.cos(t*.7+L.ph[i])*.25*dt;
  if(p[k+1]<0){p[k+1]=60;p[k]=camera.position.x+rnd(-L.box,L.box);p[k+2]=camera.position.z+rnd(-L.box,L.box)}if(Math.abs(p[k]-camera.position.x)>L.box)p[k]=camera.position.x-Math.sign(p[k]-camera.position.x)*L.box*.98}L.g.attributes.position.needsUpdate=true}
 for(const q of puffs){if(q.l<=0)continue;q.l-=dt*1.6;q.v.y-=dt*4;q.s.position.addScaledVector(q.v,dt);q.s.material.opacity=Math.max(0,q.l)*.9;q.s.scale.setScalar(.25+(1-q.l)*.5)}});

/* countdown written in cloud puffs */
const CT={group:new T.Group(),pts:null,ok:false};
{const G=CT.group;scene.add(G);
 const FONT_D='900 150px Orbitron, "Arial Black", Impact, sans-serif',FONT_L='700 60px Orbitron, "Arial Black", sans-serif';
 const cache={};
 function glyph(str,font,w,h){const key=str+font;if(cache[key])return cache[key];const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');
  x.fillStyle='#fff';x.font=font;x.textAlign='center';x.textBaseline='middle';x.fillText(str,w/2,h/2+h*.04);let d=null;try{d=x.getImageData(0,0,w,h).data}catch(e){}
  const pts=[];if(d)for(let y=0;y<h;y+=3)for(let xx=0;xx<w;xx+=3)if(d[(y*w+xx)*4+3]>128)pts.push([xx/w-.5,.5-y/h]);
  if(pts.length<8)for(let i=0;i<60;i++)pts.push([rnd(-.3,.3),rnd(-.4,.4)]);return cache[key]=pts}
 // layout: d d : d d : d d : d d, labels under each pair
 const DW=1,DH=1.35,CW=.42,GAP=.34,DG=.16,slots=[];let x=0;
 for(let g=0;g<4;g++){const start=x;for(let k=0;k<2;k++){slots.push({kind:'d',x:x+DW/2,w:DW,h:DH,n:560,ch:''});x+=DW+(k<1?DG:0)}
  slots.push({kind:'l',x:(start+x)/2,y:-1.05,w:2.4,h:.46,n:0,ch:['DAYS','HOURS','MINUTES','SECONDS'][g]});
  if(g<3){x+=GAP;slots.push({kind:'c',x:x+CW/2,w:CW,h:DH,n:110,ch:':'});x+=CW+GAP}}
 const total=x;slots.forEach(s=>s.x-=total/2);CT.width=total;
 const N=slots.reduce((a,s)=>a+s.n,0),K=new Float32Array(Math.max(1,slots.reduce((a,s)=>a+s.n,0))).fill(6.5),P=new Float32Array(N*2),V=new Float32Array(N*2),TG=new Float32Array(N*2),pos=new Float32Array(N*3),size=new Float32Array(N),shade=new Float32Array(N),seed=new Float32Array(N);
 let o=0;slots.forEach(s=>{s.o=o;o+=s.n});const WISP=o;
 for(let i=0;i<N;i++){P[i*2]=rnd(-total,total);P[i*2+1]=rnd(-2,3);pos[i*3+2]=rnd(-.15,.15);seed[i]=Math.random()*100;shade[i]=rnd(.75,1)}
 function setSlot(s,ch){if(s.ch===ch&&s.done)return;s.ch=ch;s.done=true;const lab=s.kind==='l',pts=lab?glyph(ch,FONT_L,440,84):glyph(ch,FONT_D,s.kind==='c'?70:120,160);
  for(let k=0;k<s.n;k++){const i=s.o+k,p=pts[Math.floor(k*pts.length/s.n)];TG[i*2]=s.x+p[0]*s.w+rnd(-.008,.008);TG[i*2+1]=(s.y||0)+p[1]*s.h+rnd(-.008,.008);
   size[i]=lab?rnd(.045,.07):rnd(.085,.13);shade[i]=.7+.3*(p[1]+.5)+rnd(-.08,.08);
   if(s.started){K[i]=900;V[i*2]*=.2;V[i*2+1]*=.2}}s.started=true}
 for(let i=WISP;i<N;i++){TG[i*2]=rnd(-total*.6,total*.6);TG[i*2+1]=rnd(-1.5,1.2);size[i]=rnd(.25,.5);shade[i]=rnd(.5,.75)}
 const labelDraw=[],labelMeshes=[];
 slots.filter(s=>s.kind==='l').forEach(s=>{const c=document.createElement('canvas');c.width=640;c.height=120;const tx=new T.CanvasTexture(c);tx.colorSpace=T.SRGBColorSpace;
  const draw=()=>{const x=c.getContext('2d');if(!x||!x.clearRect)return;x.clearRect(0,0,640,120);x.font='700 64px Outfit, "Segoe UI", Arial, sans-serif';try{x.letterSpacing='10px'}catch(e){}x.textAlign='center';x.textBaseline='middle';
   x.shadowColor='rgba(220,230,255,.55)';x.shadowBlur=18;x.fillStyle='#e6ecf8';x.fillText(s.ch,320,62);x.shadowBlur=0;x.fillText(s.ch,320,62);tx.needsUpdate=true};draw();labelDraw.push(draw);
  const m=new T.Mesh(new T.PlaneGeometry(s.w,s.w*120/640,40,1),new T.MeshBasicMaterial({map:tx,transparent:true,depthWrite:false,fog:false,toneMapped:false,color:0xd8dde8}));m.position.set(s.x,s.y,0);m.userData.x=s.x;m.userData.y=s.y;m.userData.base=Float32Array.from(m.geometry.attributes.position.array);m.renderOrder=-2;G.add(m);labelMeshes.push(m)});
 try{document.fonts&&document.fonts.ready.then(()=>{for(const k in cache)delete cache[k];slots.forEach(s=>{if(s.kind!=='l')s.done=false});labelDraw.forEach(f=>f())})}catch(e){}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('size',new T.BufferAttribute(size,1));g.setAttribute('shade',new T.BufferAttribute(shade,1));g.setAttribute('seed',new T.BufferAttribute(seed,1));
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,fog:false,uniforms:{uGrow:{value:0},uHalf:{value:6},uCy:{value:0},uPx:{value:600},uScale:{value:10},uMap:{value:soft},uFade:{value:1}},
  vertexShader:'attribute float size;attribute float shade;attribute float seed;uniform float uPx;uniform float uScale;uniform float uGrow;uniform float uHalf;uniform float uCy;varying float vS;varying float vW;void main(){vS=shade;vW=step(99.,seed);vec3 q=position;float e=q.x/uHalf;float g=1.+uGrow*e*e;q.y=uCy+(q.y-uCy)*g;vec4 mv=modelViewMatrix*vec4(q,1.);gl_PointSize=size*g*uScale*uPx/-mv.z;gl_Position=projectionMatrix*mv;}',
  fragmentShader:'uniform sampler2D uMap;uniform float uFade;varying float vS;varying float vW;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.22,d);vec3 lo=vec3(.50,.54,.66),hi=vec3(.74,.76,.80);vec3 c=mix(lo,hi,clamp(vS,0.,1.));gl_FragColor=vec4(c,a*.9*uFade);}'});
 const pts=new T.Points(g,mat);pts.frustumCulled=false;pts.renderOrder=-3;G.add(pts);CT.pts=pts;CT.mat=mat;
 // interaction (local coordinates on the text plane)
 const plane=new T.Plane(),nrm=new T.Vector3(),hit=new T.Vector3();
 CT.local=(ray)=>{nrm.set(0,0,1).applyQuaternion(G.quaternion);plane.setFromNormalAndCoplanarPoint(nrm,G.position);if(!ray.intersectPlane(plane,hit))return null;const l=G.worldToLocal(hit.clone());return Math.abs(l.x)<total/2+.8&&l.y>-1.6&&l.y<1.2?l:null};
 CT.blast=(l,r=1.1,s=9)=>{for(let i=0;i<N;i++){const dx=P[i*2]-l.x,dy=P[i*2+1]-l.y,d=Math.hypot(dx,dy)+1e-3;if(d<r){K[i]=6.5;const f=(1-d/r)*s;V[i*2]+=dx/d*f+rnd(-1,1);V[i*2+1]+=dy/d*f+rnd(-.5,1.5)}}};
 CT.drag=(l,dx,dy,r=.8)=>{for(let i=0;i<N;i++){const ex=P[i*2]-l.x,ey=P[i*2+1]-l.y,d=Math.hypot(ex,ey);if(d<r){K[i]=6.5;const f=(1-d/r);V[i*2]+=dx*f*14;V[i*2+1]+=dy*f*14}}};
 CT.hover=(l)=>{for(let i=0;i<N;i++){const ex=P[i*2]-l.x,ey=P[i*2+1]-l.y,d=Math.hypot(ex,ey)+1e-3;if(d<.45){const f=(1-d/.45)*.6;V[i*2]+=ex/d*f;V[i*2+1]+=ey/d*f}}};
 const dir=new T.Vector3(),up=new T.Vector3();CT.px=600;CT.aspect=16/9;
 upd.push((t,dt)=>{
  // which digits to show
  let ms=0;try{const tg=getTarget();ms=tg?Math.max(0,tg-Date.now()):(17*864e5)}catch(e){}
  const on=ms>0;G.visible=on;if(!on)return;
  const v=[Math.min(99,Math.floor(ms/864e5)),Math.floor(ms/36e5)%24,Math.floor(ms/6e4)%60,Math.floor(ms/1e3)%60].map(n=>String(n).padStart(2,'0')).join('');
  let di=0;slots.forEach(s=>{if(s.kind==='d')setSlot(s,v[di++]);else if(s.kind==='c')setSlot(s,':')});
  // pinned to the camera's own frame: always level, horizontally centred, near the top of the screen
  const wide=CT.aspect>1.2,D=110,vf=camera.fov*Math.PI/360,hf=Math.atan(Math.tan(vf)*CT.aspect);
  dir.set(0,0,-1).applyQuaternion(camera.quaternion);up.set(0,1,0).applyQuaternion(camera.quaternion);
  G.quaternion.copy(camera.quaternion);
  G.position.copy(camera.position).addScaledVector(dir,D).addScaledVector(up,D*Math.tan(vf)*(wide?.64:.56));
  const GROW=wide?1.15:.7,Wd=2*D*Math.tan(hf)*(wide?.57:.82),sc=Wd/total;G.scale.setScalar(sc);
  // pincushion: both ends grow taller about the clock's own centre line, the middle stays short
  mat.uniforms.uGrow.value=GROW;mat.uniforms.uHalf.value=total/2;
  // digits flare equally up and down about their own centre; each label word hangs from the digits' bottom edge,
  // follows the same curve, and is tilted along it so the bottom edge mirrors the top
  const gf=x=>{const e=Math.min(1,Math.abs(x)/(total/2));return 1+GROW*e*e},Df=x=>DH/2*(gf(x)-1);
  for(const m of labelMeshes){const a=m.geometry.attributes.position,b=m.userData.base,lx=m.userData.x;
   for(let q=0;q<a.count;q++){const bx=b[q*3],wx=lx+bx;a.setY(q,-Df(wx)+b[q*3+1]*gf(wx))}
   a.needsUpdate=true}
  mat.uniforms.uScale.value=sc;mat.uniforms.uPx.value=CT.px;
  // physics: spring back to target, billowing
  const h=Math.min(dt,.12),sub=Math.max(2,Math.ceil(h/.0167)),hh=h/sub;
  for(let i=0;i<N;i++){const j=i*2,k=K[i],dm=1.8*Math.sqrt(k);for(let q=0;q<sub;q++){V[j]+=((TG[j]-P[j])*k-V[j]*dm)*hh;V[j+1]+=((TG[j+1]-P[j+1])*k-V[j+1]*dm)*hh;P[j]+=V[j]*hh;P[j+1]+=V[j+1]*hh}
   const s=seed[i];pos[i*3]=P[j]+Math.sin(t*.8+s)*.01;pos[i*3+1]=P[j+1]+Math.cos(t*.6+s*1.3)*.01}
  g.attributes.position.needsUpdate=true});
 CT.ok=true}
/* cinematic camera */
const look=new T.Vector3(0,6.5,0);let mx=0,my=0,sx=0,sy=0;
function camAt(t){sx+=(mx-sx)*.03;sy+=(my-sy)*.03;const a=t*.04+sx*.6+.6,r=30+Math.sin(t*.07)*1.8-sy*1.2,y=Math.max(4.5,8+Math.sin(t*.05)*1.6-sy*2);
 camera.position.set(Math.sin(a)*r+Math.sin(t*1.3)*.04,y+Math.sin(t*1.7)*.03,Math.cos(a)*r);look.set(Math.sin(t*.11)*1.5,12.5+Math.sin(t*.09)*1.2-sy*2,0);camera.lookAt(look);treeL.intensity=26+Math.sin(t*3)*2}
return{scene,camera,envMats,CT,santa,update(t,dt){camAt(t);if(treeFlash>0){treeFlash=Math.max(0,treeFlash-dt);treeL.intensity+=treeFlash*18}for(const f of upd)f(t,dt)},mouse(x,y){mx=x;my=y},gust(){gust=1},sleighHit,sleighNotice,sleighReveal,sleighCancel,sleighParked,sleighRelease}}
/*WORLD-END*/
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const typed: (T: typeof import('three')) => any = makeWorld;
export { typed as makeWorld };
