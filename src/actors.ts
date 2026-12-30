import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { painted } from './surfaces.ts'
import { randomSequence } from './island.ts'

const pi=Math.PI, rand=randomSequence(509)
const surface=(color:number,roughness=.78,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness})
const dark=surface(0x161a23),sole=surface(0xf6f3de),steel=surface(0xb9c4ce,.24,.84)
function add(parent:T.Object3D,geo:T.BufferGeometry,mat:T.Material,x=0,y=0,z=0){
  const mesh=new T.Mesh(geo,mat);mesh.position.set(x,y,z);mesh.castShadow=mesh.receiveShadow=true
  parent.add(mesh); return mesh
}
function rounded(parent:T.Object3D,mat:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,r=.02){
  return add(parent,new RoundedBoxGeometry(w,h,d,2,r),mat,x,y,z)
}
function oval(parent:T.Object3D,mat:T.Material,x:number,y:number,z:number,w:number,h:number,d:number){
  return add(parent,new T.SphereGeometry(1,16,12).scale(w,h,d),mat,x,y,z)
}
function joint(parent:T.Object3D,x:number,y:number,z=0) {
  const group=new T.Group(); parent.add(group);group.position.set(x,y,z);return group
}

// Smooth cross-section lofts. A ring is [height, half-width, half-depth, depth offset].
type Ring=[number,number,number,number?]
function loft(rings:Ring[],exponent=1){
  const positions:number[]=[],uv:number[]=[],indices:number[]=[],n=40
  const curve=(v:number)=>Math.sign(v)*Math.pow(Math.abs(v),exponent)
  rings.forEach(([y,w,d,z=0],i)=>{
    for(let j=0;j<=n;j++) {
      const a=j*2*pi/n-pi/2
      positions.push(w*curve(Math.cos(a)),y,z+d*curve(Math.sin(a)))
      uv.push(j/n,i/(rings.length-1))
      const k=i*(n+1)+j
      if(i && j) indices.push(k-n-2,k-1,k, k-n-2,k,k-n-1)
    }
  })
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3)); g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices);g.computeVertexNormals();return g
}
function contact(parent:T.Group,w:number,d:number){
  const map=painted(128,128,c=>{
    const gradient=c.createRadialGradient(64,64,8,64,64,64)
    gradient.addColorStop(0,'#0e0606bd');gradient.addColorStop(.6,'#0e060675');gradient.addColorStop(1,'#0e060600')
    c.fillStyle=gradient;c.fillRect(0,0,128,128)
  })
  const plane=add(parent,new T.PlaneGeometry(w,d).rotateX(-pi/2),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}),0,.028,0)
  plane.castShadow=false
}
export function person(){
  const root=new T.Group(),hips=joint(root,0,.94),torso=joint(hips,0,.018)
  const skin=surface(0xb86f48),hair=surface(0x201918),jeans=surface(0x263444),denim=surface(0x35485a)
  const cloth=surface(0xffffff)
  cloth.map=painted(768,512,c=>{
    c.fillStyle='#19616a';c.fillRect(0,0,768,512)
    for (let i=0;i<96;i++) {
      c.save();c.translate(rand()*768,rand()*512);c.rotate(rand()*6.28)
      c.fillStyle=['#4d9393','#f0cb91','#124453','#72b2a4'][i%4]
      for (let j=0;j<8;j++) for(const s of [-1,1]) {
        c.beginPath();c.ellipse(7*s,j*6,12-j*.77,2.4,-s*.67,0,Math.PI*2);c.fill()
      }
      c.restore()
    }
    for(let i=0;i<22000;i++){c.fillStyle=i%2?'#ffffff1d':'#0000001d';c.fillRect(rand()*768,rand()*512,2,2)}
  })
  contact(root,1,.82)
  oval(hips,jeans,0,-.024,0,.188,.142,.143)
  add(torso,loft([[-.093,.193,.147],[-.072,.208,.15],[.04,.184,.142],[.13,.167,.134],[.26,.197,.139],[.39,.222,.147],[.47,.246,.13],[.516,.21,.105],[.55,.09,.085]]),cloth)
  oval(torso,skin,0,.562,0,.077,.116,.081)
  const head=joint(torso,0,.668,-.013)
  add(head,loft([[-.102,.034,.053,-.045],[-.078,.069,.088,-.029],[-.026,.091,.105,-.005],[.065,.093,.11],[.121,.081,.094],[.15,.03,.052]]),skin)
  oval(head,hair,0,.071,.026,.101,.1,.105)
  oval(head,hair,0,.015,.072,.083,.079,.054)
  oval(head,skin,0,-.015,-.108,.017,.029,.019)
  rounded(head,hair,0,-.059,-.112,.053,.007,.007)
  rounded(head,dark,0,.019,-.106,.174,.015,.01)
  for(let i=0;i<22;i++) {
    const t=i*2.4,r=.075*Math.sqrt(i/22)
    oval(head,hair,r*Math.sin(t),.149-r*.57,.005+r*Math.cos(t),.039,.033,.042)
  }
  // Sling bag, adjustable strap, zip and woven label.
  const strap=rounded(torso,dark,.012,.249,.148,.055,.656,.019)
  strap.rotation.z=-.64
  const bag=joint(torso,-.05,.16,.17);bag.rotation.z=-.38
  rounded(bag,dark,0,0,0,.278,.16,.093,.034)
  rounded(bag,surface(0x30333c),0,-.02,.04,.232,.093,.038)
  rounded(bag,steel,0,.021,.065,.209,.005,.008)
  rounded(bag,surface(0xff9c32),-.065,-.016,.062,.043,.022,.007)
  const limbs=[-1,1].map(s=>{
    oval(head,skin,s*.093,-.003,.011,.019,.035,.023)
    rounded(head,dark,s*.045,.009,-.103,.078,.046,.018,.013)
    const arm=joint(torso,s*.219,.429)
    arm.rotation.z=s*.14
    oval(arm,skin,0,-.165,0,.063,.185,.065)
    add(arm,loft([[-.18,.079,.083],[-.163,.082,.084],[-.05,.083,.089],[.025,.078,.075],[.067,.054,.051],[.078,.005,.005]]),cloth)
    const elbow=joint(arm,0,-.305)
    add(elbow,loft([[-.277,.037,.033],[-.224,.039,.043],[-.079,.06,.061],[.014,.052,.054]]),skin)
    oval(elbow,skin,0,-.316,-.008,.041,.084,.058)
    oval(elbow,skin,-s*.027,-.301,-.052,.018,.044,.022)
    if(s<0) rounded(elbow,dark,0,-.239,0,.091,.034,.089)
    const thigh=joint(hips,s*.096,-.031)
    add(thigh,loft([[-.45,.08,.079],[-.395,.082,.086],[-.31,.088,.092],[-.13,.111,.115],[.014,.103,.118]]),jeans)
    rounded(thigh,denim,0,-.101,.105,.127,.131,.019)
    const shin=joint(thigh,0,-.421)
    add(shin,loft([[-.385,.068,.069],[-.36,.072,.071],[-.334,.063,.064],[-.23,.07,.079,.012],[-.13,.083,.087,.012],[-.036,.079,.08],[.043,.081,.083]]),jeans)
    rounded(shin,sole,0,-.426,-.053,.151,.097,.287,.038)
    rounded(shin,dark,0,-.409,-.016,.15,.102,.219,.034)
    rounded(shin,sole,0,-.456,-.054,.157,.045,.29)
    rounded(shin,sole,0,-.402,.091,.093,.03,.01)
    return {s,thigh,shin,arm,elbow}
  })
  let phase=0
  return {root,animate(speed:number,jump:number,t:number,dt:number){
    const stride=Math.min(speed/4,1),run=speed>5?1:0
    phase+=dt*(8+run*4)*stride
    hips.position.y=.94+stride*(.027*Math.abs(Math.cos(phase*1))-.026)+.003*Math.sin(3*t)
    torso.rotation.x=-.036-stride*.1-run*.11;torso.rotation.y=Math.sin(phase)*stride*.12
    head.rotation.y=Math.sin(t*.81)*.075
    for(const {s,thigh,shin,arm,elbow} of limbs){
      const f=s*Math.sin(phase)*stride
      thigh.rotation.x=f*(.56+run*.31)+stride*.13+jump*(.38+s*.35)
      shin.rotation.x=-.055-Math.max(0,s*Math.cos(phase))*stride*(.75+run*.55)-jump*.62
      arm.rotation.x=-f*(.51+run*.32)-.12+.031*Math.sin(t*3)+jump*s*.92
      elbow.rotation.x=.27+stride*.41+run*.73
    }
  }}
}

const shellRings:Ring[]=[
  [.145,.81,1.97],[.205,.957,2.135],[.295,.984,2.21],[.46,.987,2.235],[.637,1,2.194,.04],
  [.717,.976,2.093,.077],[.776,.917,1.904,.146],[.822,.84,1.53,.19],[.84,.68,1.354,.198],
]
const glassRings:Ring[]=[
  [.748,.904,1.583,.145],[.838,.876,1.443,.158],[1.189,.717,.806,.14],[1.251,.68,.667,.16],[1.29,.544,.5,.16],[1.3,0,0,.16],
]
export function coupe(){
  const root=new T.Group(),body=joint(root,0,0)
  const paint=new T.MeshPhysicalMaterial({color:0xef3b21,roughness:.22,metalness:.48,clearcoat:1,clearcoatRoughness:.13})
  const glass=surface(0x162635,.13,.59),rubber=surface(0x141419),lights=new T.MeshBasicMaterial({color:0xff3522})
  contact(root,3.2,6.1)
  add(body,loft(shellRings,.36),paint)
  add(body,loft(glassRings,.54),glass)
  rounded(body,paint,0,1.266,.16,1.33,.089,1.21,.044)
  rounded(body,dark,0,.212,0,1.94,.185,4.33,.079)
  rounded(body,paint,0,.735,1.66,1.78,.119,.822,.058)
  rounded(body,dark,0,.563,2.192,1.79,.164,.07)
  rounded(body,lights,0,.597,2.231,1.69,.022,.008)
  rounded(body,dark,0,.855,2.005,1.85,.052,.152)
  const plate=painted(256,100,c=>{
    c.fillStyle='#f5e7bc'; c.fillRect(0,0,256,100);c.fillStyle='#b2312e';c.font='bold 19px sans-serif';c.textAlign='center';c.fillText('COSTA  VERA',128,24)
    c.fillStyle='#212735';c.font='bold 62px monospace';c.fillText('SOL 88',128,84)
  })
  add(body,new T.PlaneGeometry(.47,.185),new T.MeshBasicMaterial({map:plate}),0,.413,2.245)
  const wheels:T.Group[]=[]
  for(const s of [-1,1]) {
    rounded(body,dark,s*.97,.225,0,.09,.14,2.34)
    rounded(body,dark,s*.69,.821,2.005,.052,.105,.074)
    rounded(body,lights,s*.607,.576,2.225,.446,.071,.022)
    rounded(body,sole,s*.652,.6,-2.105,.486,.115,.127,.055)
    rounded(body,dark,s*.575,.36,-2.187,.464,.18,.124)
    rounded(body,paint,s*1.026,.855,-.741,.259,.116,.173,.055)
    rounded(body,glass,s*1.041,.859,-.652,.18,.066,.012)
    rounded(body,steel,s*.99,.674,.373,.015,.035,.201)
    rounded(body,paint,s*.787,1.02,.445,.084,.538,.108).rotation.z=s*.376
    add(body,new T.CylinderGeometry(.083,.083,.19,24),steel,.682*s,.243,2.194).rotation.x=pi/2
    add(body,new T.CircleGeometry(.065,24),dark,.682*s,.243,2.291)
    for(const end of [-1,1]) {
      const wheel=joint(root,s*.956,.346,end*1.395)
      wheels.push(wheel)
      add(wheel,new T.CylinderGeometry(.347,.347,.224,36),rubber).rotation.z=pi/2
      add(wheel,new T.TorusGeometry(.236,.019,8,36),steel,s*.121).rotation.y=pi/2
      add(wheel,new T.CylinderGeometry(.217,.217,.011,32),dark,s*.118).rotation.z=pi/2
      for(let i=0;i<6;i++) rounded(wheel,steel,s*.128,0,0,.02,.458,.02,.009).rotation.x=i*pi/6
      oval(wheel,dark,s*.148,0,0,.021,.064,.064)
    }
  }
  return {root,paint,animate(speed:number,turn:number,brake:boolean,dt:number){
    lights.color.set(brake?0xffb070:0xff3522)
    body.rotation.z=-turn*speed*.0013
    for(const wheel of wheels){wheel.rotation.order='YXZ';wheel.rotation.x-=speed*dt/.346;wheel.rotation.y=wheel.position.z<0?-turn*.42:0}
  }}
}

// Traffic uses a single vertex-coloured draw per visible car.
export function trafficMesh(color:number){
  const pieces:T.BufferGeometry[]=[]
  function part(g:T.BufferGeometry,c:number,x=0,y=0,z=0){
    const geom=g.index?g.toNonIndexed():g
    const values=new Float32Array(geom.attributes.position.count*3),tint=new T.Color(c)
    for(let i=0;i<values.length;i+=3) tint.toArray(values,i)
    geom.setAttribute('color',new T.BufferAttribute(values,3));pieces.push(geom.translate(x,y,z))
  }
  part(loft(shellRings,.43),color);part(loft(glassRings,.44),0x213345)
  part(new T.BoxGeometry(1.4,.08,1.25),color,0,1.25,.16)
  for (const s of [-1,1]) {
    for(const e of [-1,1]) part(new T.CylinderGeometry(.35,.35,.21,12).rotateZ(pi/2),0x161721,s*.937,.35,e*1.4)
    part(new T.BoxGeometry(.43,.13,.093),0xf23826,s*.61,.55,2.19)
    part(new T.BoxGeometry(.44,.13,.132),0xfff6ce,s*.61,.55,-2.13)
  }
  const m=new T.Mesh(mergeGeometries(pieces),new T.MeshStandardMaterial({vertexColors:true,roughness:.38,metalness:.3}))
  m.castShadow=m.receiveShadow=true;return m
}