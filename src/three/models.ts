// @ts-nocheck
// Ported as-is from the original single-page version: procedural three.js scene code.
/*MODELS-START*/
function makeModels(T){
const std=(c,o={})=>new T.MeshStandardMaterial({color:c,roughness:.8,metalness:0,...o});
const phys=(c,o={})=>new T.MeshPhysicalMaterial({color:c,metalness:.45,roughness:.28,clearcoat:1,clearcoatRoughness:.06,...o});
const M=(g,m)=>new T.Mesh(g,m);
function tex(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t}
const V=(x,y,z=0)=>new T.Vector3(x,y,z);
function limb(r,len,mat){const m=M(new T.CapsuleGeometry(r,len,4,10),mat);m.userData.base=len+2*r;return m}
function setLimb(m,a,b){const d=b.clone().sub(a),l=d.length();m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());m.scale.set(1,l/m.userData.base,1)}
const SK=[0xf0c8a4,0xd9a37a,0xa86e4a,0x7a4a30];
/* F1 car */
function f1(col,noDriver){const g=new T.Group(),paint=phys(col),carbon=std(0x15171b,{roughness:.35,metalness:.4}),rub=std(0x151515,{roughness:.75}),rimM=std(0x2a2d33,{metalness:.9,roughness:.3});
 const sh=new T.Shape();[[2.8,.2],[1.4,.36],[.45,.52],[-.15,.72],[-.55,.98],[-.95,.9],[-2.2,.5],[-2.5,.42],[-2.5,.16],[2.8,.16]].forEach(([x,y],i)=>i?sh.lineTo(x,y):sh.moveTo(x,y));
 const bg=new T.ExtrudeGeometry(sh,{depth:.6,bevelEnabled:true,bevelSize:.06,bevelThickness:.06,bevelSegments:3});bg.translate(0,0,-.3);g.add(M(bg,paint));
 const fl=M(new T.BoxGeometry(4.6,.06,1.5),carbon);fl.position.set(-.2,.12,0);g.add(fl);
 [-1,1].forEach(s=>{const sp=M(new T.CapsuleGeometry(.24,1.4,6,14),paint);sp.rotation.z=Math.PI/2;sp.scale.set(1,1,.85);sp.position.set(-.6,.36,s*.6);g.add(sp);
  const ep=M(new T.BoxGeometry(.6,.24,.03),carbon);ep.position.set(2.5,.22,s*.95);g.add(ep);const re=M(new T.BoxGeometry(.75,.55,.04),carbon);re.position.set(-2.32,.8,s*.58);g.add(re)});
 const ck=M(new T.SphereGeometry(.28,16,8),carbon);ck.scale.set(1.4,.35,.8);ck.position.set(.05,.7,0);g.add(ck);
 if(!noDriver){const hel=M(new T.SphereGeometry(.16,18,14),phys(0xf2f2f2));hel.position.set(0,.84,0);g.add(hel);
 const vis=M(new T.SphereGeometry(.165,14,8,Math.PI-.9,1.8,1.15,.55),std(0x0b0d12,{metalness:.8,roughness:.1}));vis.position.copy(hel.position);g.add(vis)}
 const hg0=noDriver?null:1;
 const hg=new T.Group();hg.visible=!noDriver;hg.position.set(-.05,.98,0);hg.rotation.y=Math.PI/2;const halo=M(new T.TorusGeometry(.3,.03,8,24,Math.PI),carbon);halo.rotation.x=Math.PI/2;hg.add(halo);g.add(hg);
 const fw=M(new T.BoxGeometry(.55,.04,1.9),carbon);fw.position.set(2.55,.13,0);g.add(fw);const fw2=M(new T.BoxGeometry(.35,.03,1.8),paint);fw2.position.set(2.42,.2,0);g.add(fw2);
 const rw=M(new T.BoxGeometry(.5,.05,1.15),paint);rw.position.set(-2.35,1.02,0);g.add(rw);const rf=M(new T.BoxGeometry(.3,.04,1.15),carbon);rf.position.set(-2.2,1.12,0);g.add(rf);
 const pil=M(new T.BoxGeometry(.08,.5,.06),carbon);pil.position.set(-2.3,.72,0);g.add(pil);
 const ws=[];[[1.75,.34,.36],[-1.6,.37,.46]].forEach(([x,r,w])=>[-1,1].forEach(s=>{const wg=new T.Group();wg.position.set(x,r,s*.86);g.add(wg);
  const ty=M(new T.CylinderGeometry(r,r,w,30),rub);ty.rotation.x=Math.PI/2;wg.add(ty);const rm=M(new T.CylinderGeometry(r*.62,r*.62,w+.01,20),rimM);rm.rotation.x=Math.PI/2;wg.add(rm);
  const st=M(new T.TorusGeometry(r*.82,.014,6,28),std(0xffd000));st.position.z=s*(w/2+.004);wg.add(st);const sp=M(new T.BoxGeometry(r*1.1,.05,w+.02),std(0x555a62,{metalness:.8}));wg.add(sp);ws.push({g:wg,r})}));
 return{g,anim(t,mv,dt){if(mv)ws.forEach(w=>w.g.rotation.z-=dt*28/w.r);g.position.y=mv?Math.sin(t*60)*.004:0}}}
/* motorbike */
function moto(col){const g=new T.Group(),paint=phys(col),dark=std(0x16181c,{roughness:.4,metalness:.5}),rub=std(0x141414,{roughness:.8}),chrome=std(0xd0d4da,{metalness:1,roughness:.18});
 const ws=[];[.75,-.72].forEach(x=>{const wg=new T.Group();wg.position.set(x,.36,0);g.add(wg);wg.add(M(new T.TorusGeometry(.29,.075,14,36),rub));wg.add(M(new T.TorusGeometry(.22,.02,8,28),dark));
  const disc=M(new T.CylinderGeometry(.15,.15,.02,24),chrome);disc.rotation.x=Math.PI/2;disc.position.z=.06;wg.add(disc);for(let k=0;k<3;k++){const sp=M(new T.BoxGeometry(.42,.03,.03),dark);sp.rotation.z=k*Math.PI/3;wg.add(sp)}ws.push({g:wg,r:.37})});
 const sh=new T.Shape();[[1.0,.6],[.78,.95],[.5,1.12],[.12,1.08],[-.3,.98],[-.55,1.0],[-.95,1.12],[-1.0,1.0],[-.7,.78],[-.2,.5],[.4,.42],[.92,.5]].forEach(([x,y],i)=>i?sh.lineTo(x,y):sh.moveTo(x,y));
 const fg=new T.ExtrudeGeometry(sh,{depth:.38,bevelEnabled:true,bevelSize:.05,bevelThickness:.05,bevelSegments:3});fg.translate(0,0,-.19);g.add(M(fg,paint));
 const scr=M(new T.BoxGeometry(.34,.2,.34),new T.MeshPhysicalMaterial({color:0x223344,transparent:true,opacity:.55,roughness:.05,metalness:.2}));scr.position.set(.66,1.16,0);scr.rotation.z=.6;g.add(scr);
 [-1,1].forEach(s=>{const fk=M(new T.CylinderGeometry(.03,.03,.68,8),chrome);fk.position.set(.65,.7,s*.1);fk.rotation.z=.3;g.add(fk);const sa=M(new T.BoxGeometry(.75,.07,.05),dark);sa.position.set(-.35,.45,s*.12);sa.rotation.z=-.12;g.add(sa)});
 const ex=M(new T.CylinderGeometry(.05,.06,.6,12),chrome);ex.position.set(-.62,.62,.2);ex.rotation.z=1.3;g.add(ex);
 const suit=std(col,{roughness:.45}),blk=std(0x15171b,{roughness:.5});
 const put=(geo,mat,x,y,z,rz)=>{const m=M(geo,mat);m.position.set(x,y,z);m.rotation.z=rz;g.add(m);return m};
 put(new T.CapsuleGeometry(.19,.5,6,12),suit,.02,1.36,0,-1.2);
 const hl=put(new T.SphereGeometry(.16,18,14),paint,.42,1.52,0,0);const v=M(new T.SphereGeometry(.165,14,8,Math.PI-.9,1.8,1.1,.6),std(0x0b0d12,{metalness:.8,roughness:.1}));v.position.copy(hl.position);g.add(v);
 [-1,1].forEach(s=>{put(new T.CapsuleGeometry(.065,.26,4,10),suit,.36,1.32,s*.2,-.45);put(new T.CapsuleGeometry(.055,.24,4,10),blk,.54,1.18,s*.2,-1.25);
  put(new T.CapsuleGeometry(.085,.36,4,10),suit,-.12,1.12,s*.21,-1.35);put(new T.CapsuleGeometry(.07,.34,4,10),blk,.04,.88,s*.23,.55);put(new T.BoxGeometry(.24,.1,.1),blk,.0,.7,s*.23,0)});
 return{g,anim(t,mv,dt){if(mv)ws.forEach(w=>w.g.rotation.z-=dt*18/w.r);g.rotation.z=mv?Math.sin(t*2.3)*.015:0}}}
/* road bicycle with a pedalling rider */
function cycle(col,n){const g=new T.Group(),frameM=phys(col,{metalness:.5}),dark=std(0x1a1c20,{roughness:.4,metalness:.6}),rub=std(0x121212,{roughness:.8}),alu=std(0xb8bec8,{metalness:1,roughness:.25});
 const skin=std(SK[n%4],{roughness:.55}),jersey=std(col,{roughness:.6}),shorts=std(0x15171b,{roughness:.7}),shoe=std(0xf2f2f2,{roughness:.4});
 const R=.34,ws=[];[.52,-.5].forEach(x=>{const wg=new T.Group();wg.position.set(x,R,0);g.add(wg);wg.add(M(new T.TorusGeometry(R-.02,.022,10,48),rub));wg.add(M(new T.TorusGeometry(R-.05,.012,8,48),dark));
  const sp=[];for(let k=0;k<20;k++){const a=k/20*Math.PI*2;sp.push(0,0,(k%2?.02:-.02),Math.cos(a)*(R-.05),Math.sin(a)*(R-.05),0)}const sg=new T.BufferGeometry();sg.setAttribute('position',new T.Float32BufferAttribute(sp,3));wg.add(new T.LineSegments(sg,new T.LineBasicMaterial({color:0x9aa0a8})));
  const hub=M(new T.CylinderGeometry(.03,.03,.1,10),alu);hub.rotation.x=Math.PI/2;wg.add(hub);ws.push({g:wg,r:R})});
 const tube=(a,b,r,m,z=0)=>{const t=limb(r,.1,m);setLimb(t,V(a[0],a[1],z),V(b[0],b[1],z));g.add(t);return t};
 const Rh=[-.5,R],B=[-.04,.3],S=[-.17,.84],H=[.37,.86],Hb=[.41,.7],F=[.52,R];
 tube(B,S,.024,frameM);tube(S,H,.022,frameM);tube(B,Hb,.028,frameM);tube(Hb,H,.03,frameM);
 [-1,1].forEach(s=>{tube(B,Rh,.014,frameM,s*.05);tube([-.16,.8],Rh,.012,frameM,s*.05);tube(Hb,F,.016,dark,s*.05)});
 const post=tube(S,[-.2,.93],.014,alu);const saddle=M(new T.BoxGeometry(.26,.04,.11),dark);saddle.position.set(-.22,.95,0);g.add(saddle);
 tube(H,[.47,.92],.016,alu);const bar=M(new T.CylinderGeometry(.013,.013,.42,8),dark);bar.rotation.x=Math.PI/2;bar.position.set(.48,.93,0);g.add(bar);
 [-1,1].forEach(s=>{const dr=M(new T.TorusGeometry(.07,.012,6,14,Math.PI),dark);dr.position.set(.52,.86,s*.2);dr.rotation.z=-Math.PI/2;g.add(dr)});
 const ring=M(new T.TorusGeometry(.09,.012,6,24),alu);ring.position.set(B[0],B[1],.06);g.add(ring);
 // rider
 const hip=V(-.16,1.02),sh=V(.27,1.32);const torso=limb(.15,.3,jersey);setLimb(torso,hip,sh);torso.scale.x=torso.scale.z=1.05;g.add(torso);
 const head=M(new T.SphereGeometry(.11,16,12),skin);head.position.set(.4,1.45,0);g.add(head);
 const helm=M(new T.SphereGeometry(.125,16,10,0,Math.PI*2,0,Math.PI*.55),phys(col));helm.scale.set(1.25,1,1);helm.position.set(.38,1.47,0);helm.rotation.z=-.3;g.add(helm);
 const glasses=M(new T.BoxGeometry(.03,.035,.2),std(0x0b0d12,{metalness:.8,roughness:.1}));glasses.position.set(.5,1.46,0);g.add(glasses);
 [-1,1].forEach(s=>{const z=s*.15,ua=limb(.045,.2,jersey),fa=limb(.04,.2,skin);setLimb(ua,V(sh.x,sh.y,z),V(.42,1.12,z));setLimb(fa,V(.42,1.12,z),V(.5,.95,z));g.add(ua,fa)});
 const legs=[-1,1].map(s=>{const th=limb(.07,.3,shorts),sn=limb(.055,.3,skin),ft=M(new T.BoxGeometry(.2,.06,.08),shoe),pd=M(new T.BoxGeometry(.08,.02,.08),dark),ca=limb(.012,.12,alu);g.add(th,sn,ft,pd,ca);return{s,th,sn,ft,pd,ca}});
 const L1=.44,L2=.43;let crank=0;
 function pose(){legs.forEach(l=>{const a=crank+(l.s>0?0:Math.PI),z=l.s*.12,P=V(B[0]+Math.cos(a)*.17,B[1]+Math.sin(a)*.17,z),Hp=V(hip.x,hip.y,z*.8);
   setLimb(l.ca,V(B[0],B[1],z*.8),P);l.pd.position.copy(P);
   const d=Math.min(L1+L2-.002,P.distanceTo(Hp)),ang=Math.atan2(P.y-Hp.y,P.x-Hp.x),al=Math.acos((L1*L1+d*d-L2*L2)/(2*L1*d)),K=V(Hp.x+Math.cos(ang+al)*L1,Hp.y+Math.sin(ang+al)*L1,z);
   setLimb(l.th,Hp,K);setLimb(l.sn,K,P);l.ft.position.set(P.x+.03,P.y+.03,z)})}
 pose();
 return{g,anim(t,mv,dt){if(mv){crank-=dt*7;ws.forEach(w=>w.g.rotation.z-=dt*9/w.r);pose();g.rotation.z=Math.sin(t*7)*.006}}}}
/* runner */
function runner(col,n){const g=new T.Group(),inner=new T.Group();inner.rotation.y=Math.PI/2;g.add(inner);const u={};
 const skin=std(SK[(n+1)%4],{roughness:.55}),shirt=std(col,{roughness:.7}),shorts=std(0x1b1e26,{roughness:.8}),shoe=std(0xf2f2f2,{roughness:.45});
 const body=new T.Group();inner.add(body);u.body=body;
 const torso=M(new T.CapsuleGeometry(.17,.48,6,14),shirt);torso.scale.set(1.18,1,.78);torso.position.y=1.3;body.add(torso);
 const hp=M(new T.SphereGeometry(.2,14,10),shorts);hp.scale.set(1.15,.8,.85);hp.position.y=.98;body.add(hp);
 const bib=new T.Mesh(new T.PlaneGeometry(.22,.17),new T.MeshStandardMaterial({map:tex(128,96,(x)=>{x.fillStyle='#f4f4f4';x.fillRect(0,0,128,96);x.fillStyle='#111';x.font='800 60px Outfit, Arial, sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(String(n),64,52)}),roughness:.8}));bib.position.set(0,1.32,.15);body.add(bib);
 const neck=M(new T.CylinderGeometry(.055,.06,.12,10),skin);neck.position.y=1.62;body.add(neck);
 const head=M(new T.SphereGeometry(.12,16,12),skin);head.scale.set(.9,1.1,1);head.position.y=1.76;body.add(head);
 const hair=M(new T.SphereGeometry(.125,14,10,0,Math.PI*2,0,Math.PI*.5),std(0x2a1a12,{roughness:.9}));hair.position.y=1.78;hair.rotation.x=-.25;body.add(hair);
 const leg=x=>{const h=new T.Group();h.position.set(x,.95,0);inner.add(h);const th=M(new T.CapsuleGeometry(.075,.34,4,10),skin);th.position.y=-.22;h.add(th);
  const kn=new T.Group();kn.position.y=-.45;h.add(kn);const s2=M(new T.CapsuleGeometry(.06,.34,4,10),skin);s2.position.y=-.21;kn.add(s2);const sb=M(new T.BoxGeometry(.11,.08,.27),shoe);sb.position.set(0,-.46,.06);kn.add(sb);return[h,kn]};
 [u.lH,u.lK]=leg(-.1);[u.rH,u.rK]=leg(.1);
 const arm=x=>{const sp=new T.Group();sp.position.set(x,1.5,0);body.add(sp);const up=M(new T.CapsuleGeometry(.05,.24,4,10),skin);up.position.y=-.15;sp.add(up);
  const el=new T.Group();el.position.y=-.3;sp.add(el);const fa=M(new T.CapsuleGeometry(.045,.22,4,10),skin);fa.position.y=-.13;el.add(fa);return[sp,el]};
 [u.lS,u.lE]=arm(-.25);[u.rS,u.rE]=arm(.25);
 const run=(ph)=>{const s=Math.sin(ph),a=1;u.lH.rotation.x=-s*a;u.rH.rotation.x=s*a;u.lK.rotation.x=Math.max(0,Math.sin(ph-1.3))*2;u.rK.rotation.x=Math.max(0,-Math.sin(ph-1.3))*2;
  u.lS.rotation.x=s*1.1;u.rS.rotation.x=-s*1.1;u.lE.rotation.x=u.rE.rotation.x=-1.5;body.rotation.x=.14;body.position.y=Math.abs(Math.cos(ph))*.07};
 const rest=(t)=>{const b=Math.sin(t*3.2);body.rotation.x=.85;body.position.y=-.12+b*.015;u.lH.rotation.x=u.rH.rotation.x=-.55;u.lK.rotation.x=u.rK.rotation.x=.6;u.lS.rotation.x=u.rS.rotation.x=-.55;u.lE.rotation.x=u.rE.rotation.x=-.25};
 run(.8);return{g,anim(t,mv){if(mv)run(t*11);else rest(t)}}}
/* snail */
function snail(col){const g=new T.Group(),skin=new T.MeshPhysicalMaterial({color:0xa08e70,roughness:.35,clearcoat:.9,clearcoatRoughness:.15});
 const foot=M(new T.CapsuleGeometry(.3,1.5,8,16),skin);foot.rotation.z=Math.PI/2;foot.scale.set(1,.55,1);foot.position.set(0,.17,0);g.add(foot);
 const neck=M(new T.CapsuleGeometry(.21,.42,8,14),skin);neck.position.set(.9,.42,0);neck.rotation.z=-.65;g.add(neck);
 const stalks=[];[-1,1].forEach(s=>{const st=new T.Group();st.position.set(1.05,.68,s*.08);g.add(st);const c=M(new T.CylinderGeometry(.025,.04,.55,8),skin);c.position.y=.27;st.add(c);
  const e=M(new T.SphereGeometry(.055,12,10),new T.MeshPhysicalMaterial({color:0x151515,roughness:.1,clearcoat:1}));e.position.y=.56;st.add(e);st.rotation.set(s*.28,0,-.35);stalks.push(st)});
 const shA=phys(new T.Color(col).lerp(new T.Color(0x7a4a28),.45).getHex(),{metalness:.1,roughness:.35}),shB=phys(new T.Color(col).lerp(new T.Color(0x3a2210),.6).getHex(),{metalness:.1,roughness:.35});
 const sg=new T.SphereGeometry(1,18,14);for(let i=0;i<46;i++){const a=i*.2,rad=.62*Math.exp(-.105*a),tb=.4*Math.exp(-.105*a),m=M(sg,(Math.floor(i/3)%2)?shA:shB);m.scale.setScalar(tb);m.position.set(-.15+Math.cos(a)*rad,.85+Math.sin(a)*rad,(i/46)*.05);g.add(m)}
 return{g,anim(t,mv){stalks.forEach((s,i)=>{s.rotation.z=-.35+Math.sin(t*1.7+i)*.12});g.scale.x=1+Math.sin(t*3)*.03*(mv?1:.3)}}}
/* sleeping koala, optionally tucked under a blanket */
function koala(col,blanket){const g=new T.Group(),fur=std(0xe4e6ec,{roughness:1}),furL=std(0xffffff,{roughness:1}),nose=new T.MeshPhysicalMaterial({color:0x1b1b1f,roughness:.25,clearcoat:.8}),dk=std(0x222226,{roughness:.6});
 const body=M(new T.SphereGeometry(.45,24,18),fur);body.scale.set(1.4,.72,.95);body.position.set(-.1,.33,0);g.add(body);
 const belly=M(new T.SphereGeometry(.3,16,12),furL);belly.scale.set(1.3,.6,.7);belly.position.set(0,.26,.22);g.add(belly);
 const head=new T.Group();head.position.set(.58,.36,0);head.rotation.z=-.12;g.add(head);
 head.add(M(new T.SphereGeometry(.31,24,18),fur));
 [-1,1].forEach(s=>{const e=M(new T.SphereGeometry(.17,16,12),fur);e.scale.set(.55,1,1);e.position.set(-.05,.24,s*.27);head.add(e);const ei=M(new T.SphereGeometry(.12,12,10),furL);ei.scale.set(.5,1,1);ei.position.set(.02,.23,s*.29);head.add(ei);
  const eye=M(new T.TorusGeometry(.045,.012,6,14,Math.PI),dk);eye.position.set(.27,.06,s*.11);eye.rotation.set(0,Math.PI/2,Math.PI);head.add(eye)});
 const ns=M(new T.SphereGeometry(.1,16,12),nose);ns.scale.set(.75,1.3,.85);ns.position.set(.3,-.04,0);head.add(ns);
 [-1,1].forEach(s=>{const p=M(new T.CapsuleGeometry(.07,.28,4,10),fur);p.rotation.z=Math.PI/2;p.position.set(.62,.1,s*.16);g.add(p);const l=M(new T.CapsuleGeometry(.08,.22,4,10),fur);l.rotation.z=Math.PI/2;l.position.set(-.55,.1,s*.22);g.add(l)});
 let bl=null;
 if(blanket){const pil=M(new T.SphereGeometry(.3,20,14),std(0xf4f4f6,{roughness:.9}));pil.scale.set(1.2,.35,1);pil.position.set(.62,.06,0);g.add(pil);head.position.y=.4;
  const cA=new T.Color(col),plaid=tex(256,256,(x)=>{x.fillStyle='#'+cA.getHexString();x.fillRect(0,0,256,256);x.globalAlpha=.35;x.fillStyle='#ffffff';for(let i=0;i<256;i+=64){x.fillRect(i+20,0,10,256);x.fillRect(0,i+20,256,10)}x.globalAlpha=.25;x.fillStyle='#000';for(let i=0;i<256;i+=64){x.fillRect(i+44,0,4,256);x.fillRect(0,i+44,256,4)}});
  plaid.wrapS=plaid.wrapT=T.RepeatWrapping;plaid.repeat.set(2,2);
  bl=M(new T.SphereGeometry(.5,32,20,0,Math.PI*2,0,Math.PI*.58),new T.MeshStandardMaterial({map:plaid,roughness:.95,side:T.DoubleSide}));bl.scale.set(1.5,.95,1.12);bl.position.set(-.12,.12,0);g.add(bl);
  const hem=M(new T.TorusGeometry(.5,.035,8,40),std(0xffffff,{roughness:.9}));hem.rotation.x=Math.PI/2;hem.scale.set(1.5,1.12,1);hem.position.set(-.12,.01,0);g.add(hem)}
 return{g,anim(t){const b=1+Math.sin(t*1.6)*.035;body.scale.y=.72*b;if(bl)bl.scale.y=.95*b;head.rotation.z=-.12+Math.sin(t*1.6)*.02}}}
function santaCar(){const car=f1('#d42a2a',true),g=car.g,red=std(0xc81e28,{roughness:.6}),white=std(0xf7f7fa,{roughness:1}),skin=std(0xf2c3a0,{roughness:.55});
 const body=M(new T.CapsuleGeometry(.24,.22,6,14),red);body.position.set(-.02,.98,0);g.add(body);
 const trim=M(new T.TorusGeometry(.24,.05,8,20),white);trim.rotation.x=Math.PI/2;trim.position.set(-.02,.84,0);g.add(trim);
 const head=new T.Group();head.position.set(.02,1.42,0);g.add(head);head.add(M(new T.SphereGeometry(.19,20,16),skin));
 const beard=M(new T.SphereGeometry(.2,18,14,-Math.PI/2,Math.PI,Math.PI*.38,Math.PI*.62),white);beard.position.set(.03,-.05,0);beard.scale.set(1.05,1.25,1.05);head.add(beard);
 const mus=M(new T.CapsuleGeometry(.04,.14,4,8),white);mus.rotation.x=Math.PI/2;mus.position.set(.18,-.03,0);head.add(mus);
 const nose=M(new T.SphereGeometry(.045,10,8),std(0xe88a7a));nose.position.set(.19,.01,0);head.add(nose);
 [-1,1].forEach(z=>{const e=M(new T.SphereGeometry(.022,8,6),std(0x111111));e.position.set(.16,.07,z*.07);head.add(e);const b=M(new T.CapsuleGeometry(.018,.06,3,6),white);b.rotation.x=Math.PI/2;b.position.set(.16,.12,z*.08);head.add(b)});
 const hat=M(new T.ConeGeometry(.19,.42,18),red);hat.position.set(-.06,.3,0);hat.rotation.z=.55;head.add(hat);
 const brim=M(new T.TorusGeometry(.18,.055,8,22),white);brim.rotation.x=Math.PI/2;brim.position.set(0,.13,0);head.add(brim);
 const pom=M(new T.SphereGeometry(.07,10,8),white);pom.position.set(-.27,.42,0);head.add(pom);
 const arm=new T.Group();arm.position.set(.02,1.12,.24);g.add(arm);const ua=M(new T.CapsuleGeometry(.07,.3,4,10),red);ua.position.y=.2;arm.add(ua);const cuff=M(new T.TorusGeometry(.07,.03,6,14),white);cuff.rotation.x=Math.PI/2;cuff.position.y=.38;arm.add(cuff);
 const mit=M(new T.SphereGeometry(.09,12,10),white);mit.position.y=.48;arm.add(mit);arm.rotation.x=.35;
 const arm2=M(new T.CapsuleGeometry(.07,.32,4,10),red);arm2.position.set(.2,1.02,-.16);arm2.rotation.z=-1.2;g.add(arm2);
 return{g,anim(t,mv,dt){car.anim(t,mv,dt);arm.rotation.z=Math.sin(t*5)*.35;head.rotation.y=Math.sin(t*.8)*.12}}}
function build(kind,col,n){if(kind==='santa')return santaCar();n=+n||1;switch(kind){case'f1':return f1(col);case'bike':return moto(col);case'cycle':return cycle(col,n);case'run':return runner(col,n);case'snail':return snail(col);case'koalaB':return koala(col,true);default:return koala(col,false)}}
return{build}}
/*MODELS-END*/
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const typed: (T: typeof import('three')) => any = makeModels;
export { typed as makeModels };
