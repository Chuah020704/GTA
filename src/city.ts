import * as T from 'three'
import { buildings, chapel, coast, ground, harbour, intersections, lighthouse, nearestRoad, palms, randomSequence, roads, shore, slope, towns } from './island.ts'
import { painted, type Surfaces } from './surfaces.ts'

const rand=randomSequence(405)
const pi=Math.PI
const box=new T.BoxGeometry(), pole=new T.CylinderGeometry(.5,.5,1,8)
const plain=new T.MeshLambertMaterial(), white=0xffffff

// Batch nearby geometry together so a culled district costs no vertex or shadow work.
class Batch {
  geo:T.BufferGeometry
  mat:T.Material
  instances:{matrix:T.Matrix4;color:T.Color}[]=[]
  constructor(geo=box as T.BufferGeometry,mat=plain as T.Material){this.geo=geo;this.mat=mat}
  put(x:number,y:number,z:number,w:number,h:number,d:number,color=white,ry=0,rx=0,rz=0){
    const m=new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ'))
    m.scale(new T.Vector3(w,h,d)).setPosition(x,y,z)
    this.instances.push({matrix:m,color:new T.Color(color)})
  }
  add(scene:T.Scene,shadow=true) {
    const tiles=new Map<number,typeof this.instances>()
    for (const instance of this.instances) {
      const e=instance.matrix.elements
      const key=Math.floor(e[12]/200)*100+Math.floor(e[14]/200)
      if(!tiles.has(key))tiles.set(key,[])
      tiles.get(key)!.push(instance)
    }
    for(const tile of tiles.values()){
      const mesh=new T.InstancedMesh(this.geo,this.mat,tile.length)
      tile.forEach(({matrix,color},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)})
      mesh.castShadow=shadow;mesh.receiveShadow=true;mesh.computeBoundingSphere();scene.add(mesh)
    }
    this.instances=[]
  }
}

interface NightRig {
  facades:T.MeshStandardMaterial[]
  signs:T.MeshStandardMaterial[]
  glow:T.MeshStandardMaterial
  lantern:T.MeshStandardMaterial
  beam:T.Group
}

function hitBuilding(x:number,z:number,pad=3){
  for(const b of buildings){
    if(Math.abs(b.x-x)<b.w*.5+pad && Math.abs(b.z-z)<b.d*.5+pad) return true
  }
  return false
}

function hitLandmarkZone(x:number,z:number,pad=3){
  if(Math.hypot(x-chapel.x,z-chapel.z)<17+pad) return true
  if(Math.hypot(x-lighthouse.x,z-lighthouse.z)<13+pad) return true
  if(x>-322-pad && x<-176+pad && z>-408-pad && z<-288+pad) return true
  return false
}

function streets(scene:T.Scene,tex:Surfaces){
  const asphalt:number[]=[], concrete:number[]=[], markings=new Batch()
  function rect(list:number[],x:number,z:number,w:number,d:number){
    const y=list===asphalt?0:.057, l=x-w/2,r=x+w/2,t=z-d/2,b=z+d/2
    list.push(l,y,t,l,y,b,r,y,b,l,y,t,r,y,b,r,y,t)
  }
  for(const {x,z} of intersections) rect(asphalt,x,z,14,14)
  for(const r of roads){
    const x=(r.a.x+r.b.x)/2,z=(r.a.z+r.b.z)/2,L=r.length-14
    const at=(side:number,along:number)=>r.vertical?[x+side,z+along]:[x+along,z+side]
    function line(side:number,along:number,width:number,len:number,color:number){
      const [u,v]=at(side,along)
      markings.put(u,.012,v,r.vertical?width:len,.009,r.vertical?len:width,color)
    }
    rect(asphalt,x,z,r.vertical?14:L,r.vertical?L:14)
    for(const s of [-1,1]){
      const [a,b]=at(9.6*s,0)
      rect(concrete,a,b,r.vertical?5.2:L-10.4,r.vertical?L-10.4:5.2)
      const [u,v]=at(7.08*s,0)
      markings.put(u,.012,v,r.vertical?.18:L-.5,.13,r.vertical?L-.5:.18,0xcac2b5)
      line(.135*s,0,.095,L-10,0xffb739)
      line(6.62*s,0,.14,L-2,0xf5efda)
      for(let i=-L/2+8;i<L/2-6;i+=7) line(s*4.7,i,.115,3,0xf5efda)
      if(L<125) {
        for(let i=-5.6;i<6;i+=1.13) line(i,s*(L/2-2.25),.51,2.6,0xe5e0d1)
        line(-3.3*s*(r.vertical?1:-1),s*(L/2-4.7),6.2,.31,0xf0eadb)
      }
    }
  }
  for (const list of [asphalt,concrete]) {
    const geo=new T.BufferGeometry(),uv:number[]=[],scale=list===asphalt?6.5:3.9
    for(let i=0;i<list.length;i+=3) uv.push(list[i]/scale,list[i+2]/scale)
    geo.setAttribute('position',new T.Float32BufferAttribute(list,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2)); geo.computeVertexNormals()
    const m=new T.Mesh(geo,list===asphalt?tex.asphalt:tex.walk);m.receiveShadow=true;scene.add(m)
  }
  markings.add(scene,false)
}

function facade(glass:boolean){
  const glowCanvas=document.createElement('canvas')
  glowCanvas.width=1024; glowCanvas.height=512
  const eg=glowCanvas.getContext('2d')!
  eg.fillStyle='#000000'; eg.fillRect(0,0,1024,512)

  const map=painted(1024,512,c=>{
    c.fillStyle='#ede5d8'; c.fillRect(0,0,1024,512)
    for(let j=0;j<4;j++) for(let i=0;i<8;i++) {
      const x=i*128,y=j*128
      const l=glass?2:15,t=glass?4:19,w=128-l*2,h=glass?118:86
      c.fillStyle='#736e67'; c.fillRect(x+l-3,y+t-4,w+6,h+6)
      const g=c.createLinearGradient(x,y,x+48,y+112)
      const dayLit=rand()<.13, nightLit=dayLit||rand()<.38
      g.addColorStop(0,dayLit?'#ffe6b5':'#254051');g.addColorStop(1,dayLit?'#c78b59':rand()<.5?'#668291':'#436573')
      c.fillStyle=g; c.fillRect(x+l,y+t,w,h)
      c.fillStyle='rgba(255,240,214,.29)'
      if (rand()>.4) c.fillRect(x+l,y+t,rand()*w,h)
      c.fillStyle='#283e45'; c.fillRect(x+64,y+t,3,h)
      c.fillStyle='#ffffff5c';c.fillRect(x+67,y+t,1,h)
      c.fillStyle='#23191c44'; c.fillRect(x,y,128,9)
      c.fillStyle='#ffffffaf'; c.fillRect(x,y+124,128,4)
      if(nightLit){
        const ng=eg.createLinearGradient(x,y+t,x,y+t+h)
        const warm=rand()<.78
        ng.addColorStop(0,warm?'#ffe3ab':'#cce8ff')
        ng.addColorStop(1,warm?'#e89a48':'#7fb5e6')
        eg.fillStyle=ng
        eg.fillRect(x+l+2,y+t+2,w-4,h-4)
        eg.fillStyle='#000000'
        eg.fillRect(x+63,y+t,5,h)
      }
    }
  })
  const emissiveMap=new T.CanvasTexture(glowCanvas)
  emissiveMap.colorSpace=T.SRGBColorSpace; emissiveMap.anisotropy=4
  return new T.MeshStandardMaterial({
    map,emissiveMap,emissive:0xffffff,emissiveIntensity:.07,
    roughness:glass?.29:.64,metalness:glass?.27:.06
  })
}

function architecture(scene:T.Scene,rig:NightRig){
  const glassMat=facade(true), resMat=facade(false)
  rig.facades.push(glassMat,resMat)
  const shell=new Batch(), glass=new Batch(box,glassMat), residential=new Batch(box,resMat)
  const pastel=[0xffd7b3,0xfff5ec,0xf7b69e,0xbbebde,0xd1e1ea,0xffe1ae]
  const paint=[0xb84431,0x07867d,0xffcd71,0xff7854,0x2d4857,0x49809a]
  for (const {x,z,w,h,d,style} of buildings) {
    const tower=h>25, tint=pastel[style], main=tower?glass:residential
    const n=Math.ceil((h-4)/16), height=(h-4)/n
    shell.put(x,1.97,z,w,4,d,0x263942)
    for (let i=0;i<n;i++) main.put(x,4+height*(i+.5),z,w,height,d,tower?0xe6f3fc:tint)
    for (const s of [-1,1]) {
      for(let i=-2;i<=2;i++) {
        shell.put(x+s*w*.5,2,z+i*(d-.6)/4,.62,4,.62,tint)
        shell.put(x+i*(w-.6)/4,2,z+s*d*.5,.62,4,.62,tint)
      }
      if (tower) shell.put(x+s*w*.49,h*.5,z,.85,h,d+.4,0xe1e6e0)
      else {
        shell.put(x+s*(w*.5+.88),3.2,z,2.2,.23,d-.7,paint[style],0,0,-s*.19)
        shell.put(x,3.2,z+s*(d*.5+.88),w-.7,.23,2.2,paint[style],0,s*.19)
      }
    }
    const levels=tower?n:Math.round((h-4)/3.3)
    for(let j=0;j<=levels;j++) {
      const y=4+j*(h-4)/levels, ext=tower?.5:1.7
      shell.put(x,y,z,w+ext,.28,d+ext,0xfff5e9)
      if (!tower && j<levels) shell.put(x,y+.53,z,w+ext-.2,.72,d+ext-.2,tint)
    }
    shell.put(x,h+.42,z,w+.25,.67,d+.25,tint)
    shell.put(x+1,h+1.42,z-2,w*.34,2,d*.35,0xb9b5ac)
    if(tower && style%2===0) shell.put(x+1,h+6,z-2,.23,9,.23,0x526376)
  }

  // Authentic Mauritian blade signs along seafront and town commercial strips.
  const labels=['CAUDAN','LAGON','CHAMAREL','MORNE','PHOENIX','FLACQ','SAVANNE','DODO']
  const palettes=['#047570','#c9442e','#184e77','#b56b19']
  const signGeo=new T.BoxGeometry(1.9,7,.48)
  const signMats=labels.map((label,i)=>{
    const bg=palettes[i%palettes.length]
    const sign=painted(128,512,c=>{
      c.fillStyle=bg;c.fillRect(0,0,128,512);c.strokeStyle='#ffd595';c.lineWidth=5;c.strokeRect(6,6,116,500)
      const step=Math.min(84,444/label.length), fontPx=Math.round(step*.9)
      c.fillStyle='#fff3c3';c.textAlign='center';c.textBaseline='middle';c.font=`bold ${fontPx}px sans-serif`
      for(let j=0;j<label.length;j++) c.fillText(label[j],64,256+(j-(label.length-1)*.5)*step)
    })
    const mat=new T.MeshStandardMaterial({map:sign,emissiveMap:sign,emissive:0xffcfa3,emissiveIntensity:.32,roughness:.42})
    rig.signs.push(mat)
    return mat
  })

  const signTargets=[
    ...buildings.filter(b=>b.x<-605).sort((a,b)=>a.z-b.z),
    ...buildings.filter(b=>b.x>-165&&b.x<80&&b.z>-450&&b.z<-250).sort((a,b)=>a.z-b.z).slice(0,6),
    ...buildings.filter(b=>b.z<-670).sort((a,b)=>a.x-b.x).slice(0,4),
    ...buildings.filter(b=>b.z>640).sort((a,b)=>a.x-b.x).slice(0,4),
  ]
  signTargets.forEach(({x,z,w,h,d},i)=>{
    const sx=x-w*.5-.87, sz=z-d*.38
    if(nearestRoad({x:sx,z:sz}).dist<9.2) return
    const m=new T.Mesh(signGeo,signMats[i%signMats.length])
    m.position.set(sx,Math.min(h-1,9),sz); scene.add(m)
  })
  shell.add(scene); glass.add(scene); residential.add(scene)
}

// One alpha-cut frond, bent along the midrib. Each tree gets two layers of leaves.
function frond(){
  const map=painted(256,512,c=>{
    for(const sign of [-1,1]) for (let i=0;i<80;i++) {
      const t=i/80, y=507-t*474
      const span=(.75+rand()*.25)*Math.pow(Math.sin(t*pi),.64)*123*sign
      c.fillStyle=['#578331','#759535','#426923','#9dab44','#658637'][i%5]
      c.beginPath();c.moveTo(128,y);c.quadraticCurveTo(128+span*.67,y-14,128+span,y-48*rand()-8)
      c.lineTo(128,y-10-rand()*7);c.fill()
    }
    c.strokeStyle='#879143'; c.lineWidth=5;c.beginPath();c.moveTo(128,512);c.lineTo(128,19);c.stroke()
  })
  const geo=new T.PlaneGeometry(1,1,2,7),pos=geo.attributes.position
  for(let i=0;i<pos.count;i++) {
    const t=pos.getY(i)+.5, x=pos.getX(i)
    pos.setXYZ(i,x, .95*Math.sin(2.75*t)-.95*t*t-Math.abs(x)*.54,3.45*t)
  }
  geo.computeVertexNormals()
  return new Batch(geo,new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaTest:.42,emissive:0x141d06}))
}

function greeneryAndRocks(scene:T.Scene,compact:boolean){
  const leaf=frond(), trunk=new Batch(new T.CylinderGeometry(.13,.25,1,8),new T.MeshLambertMaterial({
    map:painted(128,512,c=>{
      for(let y=0;y<512;y+=8){c.fillStyle=`hsl(32 22% ${42+rand()*20}%)`; c.fillRect(0,y,128,8);c.fillStyle='#524338';c.fillRect(0,y,128,1+rand()*2)}
    })
  }))
  for(const {x,z} of palms) {
    if(hitLandmarkZone(x,z,1)) continue
    const y0=ground(x,z), h=5.3+rand()*4.3, lean=rand()*.23-.115
    trunk.put(x-h*Math.sin(lean)*.5,y0+h*.5,z,1,h+.14,1,0xd9c8aa,0,0,lean)
    const n=compact?9:14
    for (let i=0;i<n;i++) {
      const scale=.8+rand()*.42
      leaf.put(x-h*Math.sin(lean),y0+h*Math.cos(lean),z,1.22,scale,scale,i%2?0xefffb9:0xbddb93,i*2.4+h,(i/n-.57)*1.02)
    }
  }

  const crown=new Batch(new T.IcosahedronGeometry(1,1)), stem=new Batch(pole)
  for(let i=0;i<3500;i++) {
    const x=rand()*1800-900,z=rand()*2100-1050
    if(shore(x,z)<32 || nearestRoad({x,z}).dist<17 || hitBuilding(x,z,3) || hitLandmarkZone(x,z,4)) continue
    const y=ground(x,z), s=1+rand()*2.7
    stem.put(x,y+s*.7,z,.38,s*2,.38,0x69553a)
    crown.put(x,y+s*1.9,z,s,s*1.35,s,rand()<.5?0x577b36:0x355f32,s)
  }

  // Tropical flowering hibiscus & bougainvillea bushes near town plazas, chapel & promenades.
  const blooms=[0xd92378,0xa61e8c,0xe82c38,0xff6b3d,0xffb82e]
  const flowerSpots:[number,number][]=[]
  for(const b of buildings){
    if(rand()>.48) continue
    const sx=b.x+(rand()<.5?-1:1)*(b.w*.5+2.1), sz=b.z+(rand()-.5)*b.d*.7
    if(shore(sx,sz)>24 && nearestRoad({x:sx,z:sz}).dist>13.2 && !hitBuilding(sx,sz,.8) && !hitLandmarkZone(sx,sz,2)){
      flowerSpots.push([sx,sz])
    }
  }
  for(const [sx,sz] of [
    [chapel.x-10.5,chapel.z+7],[chapel.x+10.5,chapel.z+7],[chapel.x-9.5,chapel.z-6],[chapel.x+9.5,chapel.z-6],
    [-180,-386],[-180,-368],[-180,-320],[-180,-302],[466,725],[466,755],[466,782],
  ] as [number,number][]){
    if(nearestRoad({x:sx,z:sz}).dist>13) flowerSpots.push([sx,sz])
  }
  for(const [x,z] of flowerSpots){
    const y=ground(x,z), r=.85+rand()*.65, col=blooms[Math.floor(rand()*blooms.length)]
    crown.put(x,y+r*.62,z,r*1.25,r*.92,r*1.2,0x2d6629,rand()*pi)
    for(let k=0;k<3;k++){
      const a=k*2.1+rand(), rad=r*.55
      crown.put(x+Math.cos(a)*rad,y+r*(.85+rand()*.3),z+Math.sin(a)*rad,r*.42,r*.38,r*.42,col,a)
    }
  }

  // Pieter Both iconic spire & balanced summit boulder at (239, 10) + scattered volcanic basalt boulders.
  const basalt=new Batch(new T.IcosahedronGeometry(1,0))
  const pbX=239, pbZ=10, pbY=ground(pbX,pbZ)
  basalt.put(pbX-2.2,pbY+2.5,pbZ+1.4,9.5,11,8.8,0x3c3a3f,.4,.08,-.06)
  basalt.put(pbX+1.8,pbY+5.5,pbZ-1.2,7.2,13,6.8,0x47454b,1.2,-.06,.09)
  basalt.put(pbX,pbY+11.2,pbZ,4.1,10.5,3.9,0x343338,2.1,.04,-.04)
  basalt.put(pbX+.2,pbY+18.4,pbZ-.1,6.4,5.4,5.9,0x4c4950,.85,.18,-.14)

  const basaltShades=[0x353439,0x454349,0x2c2b30,0x535056]
  // Le Morne Brabant scree & cliff talus boulders
  for(let i=0;i<95;i++){
    const a=rand()*pi*2, rad=32+rand()*95
    const x=-755+Math.cos(a)*rad, z=785+Math.sin(a)*rad
    const s=shore(x,z)
    if(s<-6 || nearestRoad({x,z}).dist<16 || hitBuilding(x,z,4)) continue
    const y=ground(x,z,s), sc=1.2+rand()*3.4
    basalt.put(x,y+sc*.42,z,sc*(.9+rand()*.5),sc*(.7+rand()*.5),sc*(.9+rand()*.4),basaltShades[i%4],rand()*pi,rand()*.5,rand()*.5)
  }
  // Mountain slope & rocky headland basalt boulders
  for(let i=0;i<520;i++){
    const x=rand()*1900-950, z=rand()*2200-1100
    const s=shore(x,z)
    if(s<-8 || nearestRoad({x,z}).dist<16 || hitBuilding(x,z,4) || hitLandmarkZone(x,z,6)) continue
    const inResortBeach=(x<-645&&z>120&&z<450)||(z<-930&&x>40&&x<400)||(x>825&&z>-170&&z<290)
    const y=ground(x,z,s)
    const headlands=s>=-5 && s<=14 && !inResortBeach
    const mountain=y>14 && slope(x,z)>.33
    if(!headlands && !mountain) continue
    const sc=headlands?1.1+rand()*2.5:1.4+rand()*3.8
    basalt.put(x,y+sc*.38,z,sc*(1+rand()*.45),sc*(.65+rand()*.45),sc*(.9+rand()*.45),basaltShades[i%4],rand()*pi,rand()*.4,rand()*.4)
  }

  trunk.add(scene); leaf.add(scene,!compact); stem.add(scene); crown.add(scene); basalt.add(scene,!compact)
}

function buildChapel(block:Batch,rods:Batch,glow:Batch){
  const cx=chapel.x, cz=chapel.z, y0=ground(cx,cz)
  // Basalt stone terrace & entrance steps
  block.put(cx,y0+.28,cz,16,.56,22.4,0x858078)
  block.put(cx,y0+.16,cz+11.9,6.4,.32,1.6,0x9a948b)
  block.put(cx,y0+.36,cz+11.2,5.6,.32,1.2,0xa7a198)

  // Crisp white stone nave, transept & dark volcanic basalt/timber quoins
  const wallY=y0+.56
  block.put(cx,wallY+3.1,cz,11.4,6.2,16.4,0xfaf6ee)
  block.put(cx,wallY+2.7,cz-1.2,15.8,5.4,6.2,0xfaf6ee)
  block.put(cx,wallY+2.5,cz-9.6,7.4,5.0,3.4,0xf5f0e6)

  for(const sx of [-1,1]){
    for(const sz of [-1,1]){
      block.put(cx+sx*5.72,wallY+3.1,cz+sz*8.15,.46,6.25,.46,0x3b2f2a)
      block.put(cx+sx*7.9,wallY+2.7,cz-1.2+sz*3.08,.42,5.45,.42,0x3b2f2a)
    }
    block.put(cx+sx*5.75,wallY+6.12,cz,.32,.28,16.8,0x3b2f2a)
    for(const wz of [-5.8,3.2,6.1]){
      block.put(cx+sx*5.73,wallY+3.2,cz+wz,.18,2.3,.95,0x2a3948)
      glow.put(cx+sx*5.76,wallY+3.2,cz+wz,.08,1.95,.72,0xffd796)
    }
  }

  // Steep vivid crimson-red pitched nave roof, gable infill & transept roof
  const crimson=0xc91d25, crimsonRidge=0x9d131a
  const roofBase=wallY+6.15, span=6.35, rise=5.15
  const slopeLen=Math.hypot(span,rise), pitch=Math.atan2(rise,span)
  block.put(cx-span*.5,roofBase+rise*.5,cz,slopeLen,.28,17.8,crimson,0,0,pitch)
  block.put(cx+span*.5,roofBase+rise*.5,cz,slopeLen,.28,17.8,crimson,0,0,-pitch)
  block.put(cx,roofBase+rise+.1,cz,.46,.34,18.0,crimsonRidge)

  // Gable stone triangles at north and south ends
  for(let k=0;k<5;k++){
    const t=(k+.5)/5, gw=11.2*(1-t), gh=rise/5
    for(const sz of [-8.12,8.12]){
      block.put(cx,roofBase+gh*(k+.5),cz+sz,gw,gh+.08,.44,0xfaf6ee)
    }
  }
  for(const sz of [-8.85,8.85]){
    block.put(cx-span*.5,roofBase+rise*.5,cz+sz,slopeLen,.34,.22,0x3b2f2a,0,0,pitch)
    block.put(cx+span*.5,roofBase+rise*.5,cz+sz,slopeLen,.34,.22,0x3b2f2a,0,0,-pitch)
  }

  // Transept & apse crimson pitched roofs
  const tSpan=3.45, tRise=2.65, tLen=Math.hypot(tSpan,tRise), tPitch=Math.atan2(tRise,tSpan)
  block.put(cx,wallY+5.35+tRise*.5,cz-1.2-tSpan*.5,16.8,.26,tLen,crimson,0,-tPitch,0)
  block.put(cx,wallY+5.35+tRise*.5,cz-1.2+tSpan*.5,16.8,.26,tLen,crimson,0,tPitch,0)
  block.put(cx,wallY+5.35+tRise+.08,cz-1.2,17.0,.3,.4,crimsonRidge)
  block.put(cx,wallY+5.05,cz-9.8,8.2,.28,4.0,crimson,0,-.22,0)

  // Front entrance porch facing south (+Z) with dark timber posts & red pitched hood
  const pz=cz+9.75
  for(const sx of [-2.1,2.1]){
    block.put(cx+sx,wallY+1.75,pz,.32,3.5,.32,0x3b2f2a)
    block.put(cx+sx,wallY+1.75,pz+1.35,.32,3.5,.32,0x3b2f2a)
  }
  block.put(cx,wallY+3.52,pz+.6,4.8,.24,2.9,0x3b2f2a)
  block.put(cx-1.35,wallY+4.38,pz+.6,3.15,.22,3.2,crimson,0,0,.58)
  block.put(cx+1.35,wallY+4.38,pz+.6,3.15,.22,3.2,crimson,0,0,-.58)
  block.put(cx,wallY+5.22,pz+.6,.34,.26,3.3,crimsonRidge)
  block.put(cx,wallY+1.8,cz+8.22,2.2,3.5,.22,0x452f24)
  glow.put(cx,wallY+3.35,pz+1.1,.42,.32,.42,0xffe2a8)

  // Bell gable & iconic white rooftop cross overlooking the northern lagoon
  const bellY=roofBase+rise
  for(const sx of [-.85,.85]) block.put(cx+sx,bellY+.95,cz+8.1,.48,1.9,.52,0xfaf6ee)
  block.put(cx,bellY+2.05,cz+8.1,2.35,.42,.58,0xfaf6ee)
  rods.put(cx,bellY+.95,cz+8.1,.68,.75,.68,0xc4933b)
  block.put(cx,bellY+3.45,cz+8.1,.32,2.55,.32,0xffffff)
  block.put(cx,bellY+3.85,cz+8.1,1.55,.30,.30,0xffffff)
}

function buildHarbour(block:Batch,rods:Batch,umbrella:Batch,hull:Batch,glow:Batch){
  const y0=ground(harbour.x,harbour.z)
  // Concrete quay apron extending from Caudan promenade (-178) out to the deep-water berth (-316)
  block.put(-247,y0-.95,-348,138,2.02,116,0x8a867e)
  block.put(-247,y0+.04,-348,137.6,.08,115.6,0xc8c2b7)
  block.put(-314.6,y0+.09,-348,.55,.04,114,0xf2b735)

  // Cast-iron bollards & quay fenders along the western berth
  for(let z=-400;z<=296*-1;z+=11){
    rods.put(-313.6,y0+.42,z,.52,.78,.52,0x272c33)
    rods.put(-313.6,y0+.82,z,.68,.16,.68,0x272c33)
    block.put(-316.1,y0-.45,z,.38,1.3,1.9,0x22262b)
  }

  // 2 tall red-and-white port gantry cranes along the western edge
  const red=0xd43328, ivory=0xf6f2ea, steel=0x343d46
  for(const cz of [-376,-318]){
    const cx=-303
    for(const sx of [-4.8,4.8]) for(const sz of [-4.6,4.6]){
      for(let tier=0;tier<5;tier++){
        block.put(cx+sx,y0+2.6+tier*5.2,cz+sz,.72,5.2,.72,tier%2?ivory:red)
      }
    }
    for(const h of [8.5,17.5,26.0]){
      block.put(cx,y0+h,cz-4.6,10.4,.62,.62,red)
      block.put(cx,y0+h,cz+4.6,10.4,.62,.62,red)
      block.put(cx-4.8,y0+h,cz,.62,.62,9.8,ivory)
      block.put(cx+4.8,y0+h,cz,.62,.62,9.8,ivory)
    }
    // Machinery cabin, waterside boom & A-frame apex
    block.put(cx+1.5,y0+27.6,cz,6.2,2.6,5.4,ivory)
    block.put(cx-6.5,y0+26.6,cz,42,1.15,1.15,red)
    block.put(cx-6.5,y0+26.6,cz-2.6,42,.55,.55,red)
    block.put(cx-6.5,y0+26.6,cz+2.6,42,.55,.55,red)
    block.put(cx,y0+31.2,cz,.85,9.2,.85,ivory)
    block.put(cx-11.5,y0+30.2,cz,24,.22,.22,steel,0,0,.29)
    block.put(cx+7.5,y0+30.2,cz,16,.22,.22,steel,0,0,-.42)
    // Trolley & spreader over berth
    block.put(cx-15,y0+25.4,cz,3.2,.8,3.6,steel)
    rods.put(cx-15,y0+19.5,cz,.12,11.5,.12,steel)
    block.put(cx-15,y0+13.5,cz,2.6,.55,6.4,0xf2a922)
    glow.put(cx,y0+36.1,cz,.55,.55,.55,0xff5a36)
    glow.put(cx-15,y0+25.9,cz,1.4,.22,1.4,0xffe4b5)
  }

  // Berthed container feeder vessel alongside western quay
  const shipX=-326, shipZ=-348
  hull.put(shipX,-1.1,shipZ,5.4,2.8,24,0x243b4a)
  block.put(shipX,.45,shipZ,9.2,1.4,34,0x9c2f27)
  block.put(shipX,3.2,shipZ+12.5,8.2,4.4,6.4,0xf5f2eb)
  block.put(shipX,6.1,shipZ+12.5,8.6,1.6,4.8,0xdbe7ef)
  block.put(shipX,7.8,shipZ+13.8,1.4,2.4,1.8,0xd43328)
  glow.put(shipX,9.4,shipZ+12.5,.45,.45,.45,0xffe4a8)

  // Colorful stacked shipping containers (keeping harbour (-195,-345) wide open!)
  const cColors=[0x1d5e9a,0xb83d2b,0x147b7f,0xd89124]
  const stacks:[number,number,number,number][]=[]
  for(const rowZ of [-394,-384,-374,-364,-332,-322,-312,-302]){
    for(const colX of [-284,-268,-252,-236]){
      stacks.push([colX,rowZ,1+Math.floor(rand()*3),Math.floor(rand()*4)])
    }
  }
  for(const [cx,cz,tiers,ci] of stacks){
    for(let t=0;t<tiers;t++){
      const col=cColors[(ci+t)%cColors.length], cy=y0+.08+2.68*(t+.5)
      block.put(cx,cy,cz,12.2,2.62,2.52,col)
      block.put(cx-6.12,cy,cz,.08,2.42,2.32,0xe8e4dc)
      block.put(cx+6.12,cy,cz,.08,2.42,2.32,0x2a3036)
    }
  }

  // Caudan Waterfront colorful promenade parasols & café tables (east side of apron, clear of (-195,-345))
  const parasolCols=[0x129490,0xe8533f,0xf4ad28,0xd13878,0x2e77c7]
  let piIdx=0
  for(const pz of [-394,-382,-370,-322,-310,-298]){
    for(const px of [-208,-194,-182]){
      if(Math.hypot(px-harbour.x,pz-harbour.z)<18) continue
      rods.put(px,y0+1.45,pz,.1,2.8,.1,0xe2ddd4)
      umbrella.put(px,y0+2.75,pz,2.25,.95,2.25,parasolCols[piIdx++%parasolCols.length])
      rods.put(px,y0+.48,pz,1.15,.08,1.15,0xf7f2e8)
      for(const s of [-1,1]) block.put(px+s*.88,y0+.38,pz,.48,.46,.48,0x6e4b30)
      if(piIdx%2===0) glow.put(px,y0+2.42,pz,.26,.18,.26,0xffdca0)
    }
  }
}

function details(scene:T.Scene,rig:NightRig){
  const rods=new Batch(pole), block=new Batch(), glow=new Batch(box,rig.glow)
  const umbrella=new Batch(new T.ConeGeometry(1,1,12)), hull=new Batch(new T.SphereGeometry(1,12,7))

  buildChapel(block,rods,glow)
  buildHarbour(block,rods,umbrella,hull,glow)

  // Streetlamps & green Mauritian dual-blade street name signs at intersections
  for(const {x,z} of intersections){
    const sx=x+8.7, sz=z+8.7, y0=ground(sx,sz)
    rods.put(sx,y0+3.5,sz,.15,7,.15,0x353b41)
    block.put(x+7.35,y0+6.96,sz,2.8,.13,.14,0x394450)
    glow.put(x+6.3,y0+6.83,sz,1.1,.2,.48,0xffe4b5)
    // Green Mauritian street name blades along X and Z with crisp white lettering trim
    block.put(sx-.85,y0+3.65,sz,1.75,.42,.11,0x0d6e4f)
    block.put(sx-.85,y0+3.65,sz,1.45,.12,.13,0xf4f8f2)
    block.put(sx,y0+4.12,sz-.85,.11,.42,1.75,0x0d6e4f)
    block.put(sx,y0+4.12,sz-.85,.13,.12,1.45,0xf4f8f2)
  }

  // Roadside wooden/metal guardrails on inter-town connectors (outside sidewalks, never blocking cross-roads)
  for(const r of roads){
    if(r.length<175) continue
    const mx=(r.a.x+r.b.x)*.5, mz=(r.a.z+r.b.z)*.5
    const half=r.length*.5-24
    for(const side of [-12.45,12.45]){
      for(let along=-half;along<=half;along+=12){
        const gx=r.vertical?mx+side:mx+along
        const gz=r.vertical?mz+along:mz+side
        if(shore(gx,gz)<18 || hitBuilding(gx,gz,2) || hitLandmarkZone(gx,gz,2)) continue
        // Ensure no perpendicular road passes near this guardrail segment
        let crossRoad=false
        for(const o of roads){
          if(o===r) continue
          const cx=Math.max(Math.min(gx,Math.max(o.a.x,o.b.x)),Math.min(o.a.x,o.b.x))
          const cz=Math.max(Math.min(gz,Math.max(o.a.z,o.b.z)),Math.min(o.a.z,o.b.z))
          if(Math.hypot(gx-cx,gz-cz)<14.5){crossRoad=true;break}
        }
        if(crossRoad) continue
        const gy=ground(gx,gz)
        for(const pOff of [-3,3]){
          const px=r.vertical?gx:gx+pOff, pz=r.vertical?gz+pOff:gz
          block.put(px,gy+.42,pz,.18,.84,.18,0x6b4e34)
        }
        block.put(gx,gy+.64,gz,r.vertical?.12:11.8,.24,r.vertical?11.8:.12,0xc4ccd4)
        block.put(gx,gy+.72,gz,r.vertical?.15:.35,.12,r.vertical?.35:.15,side>0?0xe84838:0xf5b82e)
      }
    }
  }

  // Mauritian bus stop shelters with benches in every town
  for(const town of towns){
    let placed=0
    for(const r of roads){
      if(placed>=2) break
      const mx=(r.a.x+r.b.x)*.5, mz=(r.a.z+r.b.z)*.5
      const inTown=town.xs.some(tx=>Math.abs(tx-mx)<95)&&town.zs.some(tz=>Math.abs(tz-mz)<95)
      if(!inTown || r.length<78) continue
      const side=10.55, along=(placed===0?1:-1)*Math.min(18,r.length*.22)
      const bx=r.vertical?mx+side:mx+along, bz=r.vertical?mz+along:mz+side
      if(shore(bx,bz)<20 || hitBuilding(bx,bz,2.6) || hitLandmarkZone(bx,bz,4)) continue
      if(nearestRoad({x:bx,z:bz}).dist<9.8) continue
      const by=ground(bx,bz), ry=r.vertical?pi*.5:0
      const ca=Math.cos(ry), sa=Math.sin(ry)
      const local=(lx:number,lz:number):[number,number]=>[bx+lx*ca+lz*sa,bz-lx*sa+lz*ca]
      for(const lx of [-2.1,2.1]) for(const lz of [-.75,.75]){
        const [px,pz]=local(lx,lz)
        rods.put(px,by+1.35,pz,.11,2.7,.11,0x2e3b44)
      }
      const [rx0,rz0]=local(0,-.1)
      block.put(rx0,by+2.74,rz0,4.8,.14,2.15,0x117a6f,ry,.08,0)
      const [bkx,bkz]=local(0,.72)
      block.put(bkx,by+1.45,bkz,4.1,1.85,.08,0x8fb4c4,ry)
      const [bnx,bnz]=local(0,.35)
      block.put(bnx,by+.48,bnz,3.2,.1,0.48,0xa86e39,ry)
      for(const lx of [-1.2,1.2]){
        const [lpx,lpz]=local(lx,.35)
        block.put(lpx,by+.24,lpz,.12,.46,.42,0x2e3b44,ry)
      }
      glow.put(rx0,by+2.62,rz0,2.6,.08,.22,0xfff0c8,ry)
      // Red & white Mauritian BUS STOP totem pole
      const [spx,spz]=local(2.85,-.55)
      rods.put(spx,by+1.45,spz,.09,2.9,.09,0xdcd8cf)
      block.put(spx,by+2.75,spz,.56,.56,.1,0xd43428,ry)
      block.put(spx,by+2.75,spz,.46,.16,.12,0xffffff,ry)
      placed++
    }
  }

  // Colorful open-air Mauritian market stalls in Port Louis and Mahébourg
  const stallCanopies=[0xe84c38,0xf2a528,0x15857a,0x65a32e,0x2964b8,0xd13878]
  const produceCols=[0xe85b26,0xf4c730,0x5a9c2e,0xc93668]
  function placeMarket(x0:number,z0:number,rows:number,cols:number){
    let idx=0
    for(let r=0;r<rows;r++) for(let c=0;c<cols;c++){
      const sx=x0+c*7.4, sz=z0+r*7.2
      if(shore(sx,sz)<24 || nearestRoad({x:sx,z:sz}).dist<15.2 || hitBuilding(sx,sz,4.5)) continue
      if(Math.hypot(sx-harbour.x,sz-harbour.z)<22) continue
      const sy=ground(sx,sz), col=stallCanopies[idx%stallCanopies.length]
      for(const dx of [-1.8,1.8]) for(const dz of [-1.4,1.4]){
        rods.put(sx+dx,sy+1.3,sz+dz,.09,2.6,.09,0x6e4e32)
      }
      block.put(sx,sy+2.68,sz-.72,4.1,.12,1.72,col,0,.22,0)
      block.put(sx,sy+2.68,sz+.72,4.1,.12,1.72,idx%2?0xfaf3e3:col,0,-.22,0)
      block.put(sx,sy+.82,sz,3.5,.76,1.5,0x8c5b32)
      for(let k=0;k<3;k++){
        block.put(sx-1.05+k*1.05,sy+1.3,sz,.88,.24,1.15,produceCols[(idx+k)%produceCols.length])
      }
      if(idx%2===0) glow.put(sx,sy+2.38,sz,.24,.2,.24,0xffe09e)
      idx++
    }
  }
  placeMarket(-212,-282,3,3) // Port Louis Central / Waterfront Bazaar
  placeMarket(52,-462,2,3)   // Port Louis Town Market
  placeMarket(466,718,4,3)   // Mahébourg Waterfront Bazaar
  placeMarket(326,718,2,4)   // Mahébourg Village Market

  // Beach loungers & umbrellas at Flic en Flac, Grand Baie, and Belle Mare
  const beachPalette=[0xe85736,0x148c8a,0xf5b83d,0xf6e2bc,0xd9436e]
  function addLoungerSet(x:number,z:number,ry:number,ci:number){
    const y=ground(x,z), ca=Math.cos(ry), sa=Math.sin(ry)
    rods.put(x,y+1.2,z,.08,2.45,.08,0xdad4cb)
    umbrella.put(x,y+2.25,z,1.95,.95,1.95,beachPalette[ci%beachPalette.length])
    for(const s of [-.88,.88]){
      const lx=x-ca*.35+sa*s, lz=z+sa*.35+ca*s
      block.put(lx,y+.32,lz,2.0,.18,.68,0xf8eee1,ry,0,.09)
      block.put(lx,y+.39,lz,1.82,.07,.58,beachPalette[(ci+1)%beachPalette.length],ry,0,.09)
    }
  }
  // Flic en Flac (West Coast sunset beach)
  let bIdx=0
  for(let z=142;z<=432;z+=16){
    for(let x=-692;x<=-656;x+=3){
      const s=shore(x,z)
      if(s>=8 && s<=15 && nearestRoad({x,z}).dist>18){
        addLoungerSet(x,z,0,bIdx++); break
      }
    }
  }
  // Grand Baie (Northern lagoon beach)
  for(let x=52;x<=392;x+=18){
    for(let z=-1025;z<=-935;z+=3){
      const s=shore(x,z)
      if(s>=8 && s<=16 && nearestRoad({x,z}).dist>18 && Math.hypot(x-lighthouse.x,z-lighthouse.z)>22){
        addLoungerSet(x,z,-pi*.5,bIdx++); break
      }
    }
  }
  // Belle Mare (East Coast white coral sand beach)
  for(let z=-152;z<=278;z+=18){
    for(let x=835;x<=905;x+=3){
      const s=shore(x,z)
      if(s>=8 && s<=16 && nearestRoad({x,z}).dist>18){
        addLoungerSet(x,z,pi,bIdx++); break
      }
    }
  }

  // Twin-hull Mauritian catamarans & sailboats anchored in the turquoise lagoons
  function addCatamaran(x:number,z:number,ry:number,trimCol:number){
    const ca=Math.cos(ry), sa=Math.sin(ry)
    for(const s of [-1.85,1.85]){
      const hx=x+sa*s, hz=z+ca*s
      hull.put(hx,-1.48,hz,1.05,1.05,6.8,0xf7f4ee,ry)
      block.put(hx,-1.05,hz,.42,.22,11.2,trimCol,ry)
    }
    block.put(x,-.88,z,4.1,.28,5.8,0xf2ede4,ry)
    block.put(x,-.28,z,2.9,.95,3.4,0xffffff,ry)
    block.put(x,-.18,z,3.02,.38,2.2,0x274456,ry)
    rods.put(x,6.2,z,.16,14,.16,0xd8dde2)
    umbrella.put(x-ca*.2,6.6,z+sa*.2,.16,11.8,4.2,0xfff8ec,ry)
    umbrella.put(x+ca*2.4,5.4,z-sa*2.4,.14,9.2,2.6,0xf4f9ff,ry)
    glow.put(x,13.3,z,.24,.24,.24,0xffe6a8)
  }
  const lagoonAnchors:[number,number,number][]=[
    [135,-995,.4],[172,-1012,-.3],[92,-1008,.9],[285,-998,-.5], // Cap Malheureux & Grand Baie lagoon
    [-718,220,.2],[-726,315,-.4],[-712,395,.6],                  // Flic en Flac lagoon
    [908,-40,2.7],[915,65,2.9],[902,175,2.4],                    // Belle Mare lagoon
    [535,745,2.1],[548,805,2.6],                                 // Mahébourg bay
  ]
  const trims=[0x128c88,0xd94b38,0x2268b0,0xe89c24]
  lagoonAnchors.forEach(([ax,az,ry],i)=>{
    if(shore(ax,az)<-22) addCatamaran(ax,az,ry,trims[i%trims.length])
  })
  for(let i=0;i<coast.length;i+=3){
    const x=coast[i].x*1.12,z=coast[i].z*1.12
    if (shore(x,z)>-28 || (x>-370&&x<-290&&z>-410&&z<-290)) continue
    if(i%6===0){
      addCatamaran(x,z,i*.7,trims[(i/3|0)%trims.length])
    }else{
      hull.put(x,-1.51,z,2.3,1.35,6.1,0xece6dd)
      rods.put(x,5,z,.15,13,.15,0x5a5354)
      umbrella.put(x,5.45,z,.16,11,3.8,0xffefdc)
      glow.put(x,11.6,z,.2,.2,.2,0xffe2a0)
    }
  }

  // Canonniers Point Lighthouse & rotating night beacon beam
  const {x,z}=lighthouse, ly=ground(x,z)
  for(let i=0;i<5;i++) rods.put(x,ly+2.5+i*5,z,9-i*.79,5,9-i*.79,i%2?0xd44030:0xfff7ea)
  rods.put(x,ly+25,z,8,.55,8,0x333841)
  umbrella.put(x,ly+30,z,4.2,3,4.2,0x943625)

  const lantern=new T.Mesh(new T.CylinderGeometry(2.15,2.15,3.8,16),rig.lantern)
  lantern.position.set(x,ly+27,z); scene.add(lantern)

  const beamMat=new T.MeshBasicMaterial({
    color:0xffe49c,transparent:true,opacity:.22,depthWrite:false,
    side:T.DoubleSide,blending:T.AdditiveBlending
  })
  const beamGeo=new T.ConeGeometry(6.8,96,16,1,true)
  beamGeo.translate(0,-48,0); beamGeo.rotateX(pi*.5)
  for(const dir of [-1,1]){
    const cone=new T.Mesh(beamGeo,beamMat)
    if(dir<0) cone.rotation.y=pi
    rig.beam.add(cone)
  }
  rig.beam.position.set(x,ly+27,z)
  rig.beam.visible=false
  scene.add(rig.beam)

  rods.add(scene);block.add(scene);glow.add(scene,false);umbrella.add(scene);hull.add(scene)
}

export function buildCity(scene:T.Scene,tex:Surfaces,compact:boolean) {
  const rig:NightRig={
    facades:[],
    signs:[],
    glow:new T.MeshStandardMaterial({color:0xfff3d6,emissive:0xffbe66,emissiveIntensity:.32,roughness:.35}),
    lantern:new T.MeshStandardMaterial({color:0xfff4d8,emissive:0xffcf75,emissiveIntensity:.55,roughness:.25}),
    beam:new T.Group(),
  }
  streets(scene,tex); architecture(scene,rig); greeneryAndRocks(scene,compact); details(scene,rig)
  const chunks=scene.children.filter((o):o is T.InstancedMesh=>o instanceof T.InstancedMesh)
  let prevNight:boolean|undefined
  return (p:T.Vector3,isNight=false)=>{
    for(const mesh of chunks){
      const b=mesh.boundingSphere!
      mesh.visible=p.distanceToSquared(b.center)<(b.radius+(compact?405:550))**2
    }
    if(isNight!==prevNight){
      prevNight=isNight
      for(const m of rig.facades) m.emissiveIntensity=isNight?1.35:.07
      for(const m of rig.signs) m.emissiveIntensity=isNight?1.65:.32
      rig.glow.emissiveIntensity=isNight?2.6:.32
      rig.lantern.emissiveIntensity=isNight?3.4:.55
      rig.beam.visible=isNight
    }
    if(isNight) rig.beam.rotation.y=performance.now()*.00065
  }
}