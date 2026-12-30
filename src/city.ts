import * as T from 'three'
import { buildings, coast, ground, intersections, lighthouse, nearestRoad, palms, randomSequence, roads, shore } from './island.ts'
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
  const map=painted(1024,512,c=>{
    c.fillStyle='#ede5d8'; c.fillRect(0,0,1024,512)
    for(let j=0;j<4;j++) for(let i=0;i<8;i++) {
      const x=i*128,y=j*128
      const l=glass?2:15,t=glass?4:19,w=128-l*2,h=glass?118:86
      c.fillStyle='#736e67'; c.fillRect(x+l-3,y+t-4,w+6,h+6)
      const g=c.createLinearGradient(x,y,x+48,y+112)
      const lit=rand()<.115
      g.addColorStop(0,lit?'#ffe6b5':'#254051');g.addColorStop(1,lit?'#c78b59':rand()<.5?'#668291':'#436573')
      c.fillStyle=g; c.fillRect(x+l,y+t,w,h)
      c.fillStyle='rgba(255,240,214,.29)'
      if (rand()>.4) c.fillRect(x+l,y+t,rand()*w,h)
      c.fillStyle='#283e45'; c.fillRect(x+64,y+t,3,h)
      c.fillStyle='#ffffff5c';c.fillRect(x+67,y+t,1,h)
      c.fillStyle='#23191c44'; c.fillRect(x,y,128,9)
      c.fillStyle='#ffffffaf'; c.fillRect(x,y+124,128,4)
    }
  })
  return new T.MeshStandardMaterial({map,roughness:glass?.29:.64,metalness:glass?.27:.06})
}

function architecture(scene:T.Scene){
  const shell=new Batch(), glass=new Batch(box,facade(true)), residential=new Batch(box,facade(false))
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
  // Blade signs face traffic along the seafront, with separate storefront lettering.
  const labels=['SOL','LUNA','BAHÍA','VERA','OASIS','PALMA','AZUL','MIRA']
  buildings.filter(b=>b.x< -605).sort((a,b)=>a.z-b.z).forEach(({x,z,w,h,d},i)=>{
    const label=labels[i%labels.length], color=i%2?'#047570':'#d85035'
    const sign=painted(128,512,c=>{
      c.fillStyle=color;c.fillRect(0,0,128,512);c.strokeStyle='#ffd595';c.lineWidth=5;c.strokeRect(6,6,116,500)
      c.fillStyle='#fff3c3';c.textAlign='center';c.textBaseline='middle';c.font='bold 88px sans-serif'
      for(let j=0;j<label.length;j++) c.fillText(label[j],64,256+(j-(label.length-1)*.5)*91)
    })
    const m=new T.Mesh(new T.BoxGeometry(1.9,7,.48),new T.MeshStandardMaterial({map:sign,emissiveMap:sign,emissive:0x996644}))
    m.position.set(x-w*.5-.87,Math.min(h-1,9),z-d*.38); scene.add(m)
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
function greenery(scene:T.Scene,compact:boolean){
  const leaf=frond(), trunk=new Batch(new T.CylinderGeometry(.13,.25,1,8),new T.MeshLambertMaterial({
    map:painted(128,512,c=>{
      for(let y=0;y<512;y+=8){c.fillStyle=`hsl(32 22% ${42+rand()*20}%)`; c.fillRect(0,y,128,8);c.fillStyle='#524338';c.fillRect(0,y,128,1+rand()*2)}
    })
  }))
  for(const {x,z} of palms) {
    const h=5.3+rand()*4.3,lean=rand()*.23-.115
    trunk.put(x-h*Math.sin(lean)*.5,h*.5,z,1,h+.14,1,0xd9c8aa,0,0,lean)
    const n=compact?9:14
    for (let i=0;i<n;i++) {
      const scale=.8+rand()*.42
      leaf.put(x-h*Math.sin(lean),h*Math.cos(lean),z,1.22,scale,scale,i%2?0xefffb9:0xbddb93,i*2.4+h,(i/n-.57)*1.02)
    }
  }
  const crown=new Batch(new T.IcosahedronGeometry(1,1)), stem=new Batch(pole)
  for(let i=0;i<3500;i++) {
    const x=rand()*1800-900,z=rand()*2100-1050
    if(shore(x,z)<32 || nearestRoad({x,z}).dist<17 || buildings.some(b=>Math.abs(b.x-x)<b.w/2+3&&Math.abs(b.z-z)<b.d/2+3)) continue
    const y=ground(x,z), s=1+rand()*2.7
    stem.put(x,y+s*.7,z,.38,s*2,.38,0x69553a)
    crown.put(x,y+s*1.9,z,s,s*1.35,s,rand()<.5?0x577b36:0x355f32,s)
  }
  trunk.add(scene); leaf.add(scene,!compact); stem.add(scene); crown.add(scene)
}

function details(scene:T.Scene){
  const rods=new Batch(pole), block=new Batch(), glow=new Batch(box,new T.MeshBasicMaterial())
  for(const {x,z} of intersections){
    rods.put(x+8.7,3.48,z+8.7,.15,7,.15,0x353b41)
    block.put(x+7.35,6.96,z+8.7,2.8,.13,.14,0x394450)
    glow.put(x+6.3,6.83,z+8.7,1.1,.18,.46,0xffe4b5)
    block.put(x+8.7,3.7,z+8.7,1.9,.48,.13,0x117458)
  }
  // Sunshades, deck chairs and anchored sailboats beyond the promenade.
  const umbrella=new Batch(new T.ConeGeometry(1,1,12)), hull=new Batch(new T.SphereGeometry(1,12,7))
  for(let z=170;z<370;z+=14){
    const x=-664+rand()*2,y=ground(x,z)
    rods.put(x,y+1.2,z,.08,2.5,.08,0xdad4cb)
    umbrella.put(x,y+2.25,z,1.92,1,1.92,rand()<.5?0xe85736:0xf6e2bc)
    for (const s of [-1,1]) block.put(x-.4,y+.32,z+s*.86,2,.21,.65,0xf8eee1,0,0,.09)
  }
  for(let i=0;i<coast.length;i+=3){
    const x=coast[i].x*1.12,z=coast[i].z*1.12
    if (shore(x,z)>-25) continue
    hull.put(x,-1.51,z,2.3,1.35,6.1,0xece6dd)
    rods.put(x,5,z,.15,13,.15,0x5a5354)
    umbrella.put(x,5.45,z,.16,11,3.8,0xffefdc)
  }
  const {x,z}=lighthouse
  for(let i=0;i<5;i++) rods.put(x,2.5+i*5,z,9-i*.79,5,9-i*.79,i%2?0xd44030:0xfff7ea)
  rods.put(x,25,z,8,.55,8,0x333841);glow.put(x,27,z,4.5,3.8,4.5,0xffcd80)
  umbrella.put(x,30,z,4.2,3,4.2,0x943625)
  rods.add(scene);block.add(scene);glow.add(scene,false);umbrella.add(scene);hull.add(scene)
}

export function buildCity(scene:T.Scene,tex:Surfaces,compact:boolean) {
  streets(scene,tex); architecture(scene); greenery(scene,compact); details(scene)
  const chunks=scene.children.filter((o):o is T.InstancedMesh=>o instanceof T.InstancedMesh)
  return (p:T.Vector3)=>{
    for(const mesh of chunks){
      const b=mesh.boundingSphere!
      mesh.visible=p.distanceToSquared(b.center)<(b.radius+(compact?405:550))**2
    }
  }
}