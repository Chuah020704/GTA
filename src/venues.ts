import * as T from 'three'
import { distance, type Point } from './island.ts'
import { places, room, type Place } from './places.ts'
import { painted } from './surfaces.ts'

const pi=Math.PI, ink=0x162d38, steel=0x708891, ivory=0xffefd1, brass=0xffb447, wood=0x995332
const mint=0x5affca, ice=0xa6edff, red=0xff513d
const themes:Record<string,[number,string]>={
  'Flic en Flac Fruit Bar':[0x007866,'MANGO   /   ANANAS   /   LIME'],
  'Curepipe Tea Room':[0x405c38,'VANILLA   /   BLACK TEA   /   MINT'],
  'Mahébourg Market':[0xb44328,'PAPAYA   /   GUAVA   /   SPICES'],
  'Grand Baie Grocer':[0x28548f,'LOCAL PRODUCE   /   ÉPICERIE'],
  'Lagoon Café':[0x00798c,'ESPRESSO   /   COCO   /   CRÈME'],
  'West Coast Power Plant':[0xde6325,'WC 01   /   GENERATION'],
  'Caudan Power Plant':[0x178bad,'CD 02   /   DISTRIBUTION'],
  'Belle Mare Power Plant':[0xe5a125,'BM 03   /   GENERATION'],
}

const cube=new T.BoxGeometry(), tube=new T.CylinderGeometry(.5,.5,1,16)
const oval=new T.SphereGeometry(.5,10,7), bulb=new T.BoxGeometry()
const matte=new T.MeshLambertMaterial(), lit=new T.MeshBasicMaterial()
type Tick=(t:number)=>void

// One instanced draw per primitive/material per culling group. Local +Z faces the visitor.
function kit(parent:T.Object3D,x=0,z=0,yaw=0){
  const root=new T.Group()
  root.position.set(x,0,z);root.rotation.y=yaw;parent.add(root)
  const batches=new Map<T.BufferGeometry,[T.Matrix4,T.Color][]>()
  function shape(geo:T.BufferGeometry){
    const items:[T.Matrix4,T.Color][]=[]
    batches.set(geo,items)
    return (x:number,y:number,z:number,w:number,h:number,d:number,color:number,rz=0,rx=0,ry=0)=>{
      const m=new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ'))
      items.push([m.scale(new T.Vector3(w,h,d)).setPosition(x,y,z),new T.Color(color)])
    }
  }
  function finish(){
    for(const [geo,items] of batches){
      if(!items.length)continue
      const mesh=new T.InstancedMesh(geo,geo===bulb?lit:matte,items.length)
      items.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)})
      mesh.receiveShadow=geo!==bulb;mesh.computeBoundingSphere();root.add(mesh)
    }
    batches.clear()
  }
  return {root,box:shape(cube),rod:shape(tube),ball:shape(oval),glow:shape(bulb),finish}
}
type Kit=ReturnType<typeof kit>

const plane=new T.PlaneGeometry()
function panel(parent:T.Object3D,map:T.Texture,x:number,y:number,z:number,w:number,h:number,yaw=0){
  const mesh=new T.Mesh(plane,new T.MeshBasicMaterial({map}))
  mesh.position.set(x,y,z);mesh.scale.set(w,h,1);mesh.rotation.y=yaw;parent.add(mesh)
  return mesh
}

function marquee(title:string,line:string,color:number,industrial:boolean){
  return painted(1024,192,c=>{
    const accent='#'+color.toString(16).padStart(6,'0')
    c.fillStyle=industrial?'#102532':accent;c.fillRect(0,0,1024,192)
    c.strokeStyle=industrial?accent:'#ffcf75';c.lineWidth=5;c.strokeRect(8,8,1008,176)
    c.save();c.translate(100,96)
    if(title==='SORTIE   /   EXIT'){
      c.strokeStyle='#eeffe4';c.lineWidth=9;c.strokeRect(-46,-49,63,98)
      c.beginPath();c.moveTo(-22,0);c.lineTo(59,0);c.moveTo(33,-26);c.lineTo(59,0);c.lineTo(33,26);c.stroke()
    }else if(industrial){
      c.rotate(pi/4);c.fillStyle=accent;c.fillRect(-48,-48,96,96);c.rotate(-pi/4)
      c.fillStyle='#142533';c.beginPath();c.moveTo(6,-46);c.lineTo(-24,6);c.lineTo(-3,6)
      c.lineTo(-9,46);c.lineTo(25,-8);c.lineTo(4,-8);c.fill()
    }else{
      c.fillStyle='#ffb843';c.beginPath();c.arc(0,9,48,0,2*pi);c.fill()
      c.fillStyle='#c6f0a1';c.beginPath();c.ellipse(14,-46,27,10,-.49,0,2*pi);c.fill()
      c.strokeStyle='#fff2cd';c.beginPath();c.arc(0,9,36,pi*.75,pi*1.4);c.stroke()
    }
    c.restore();c.fillStyle='#fff6df';c.textAlign='center';c.textBaseline='middle'
    c.font=industrial?'900 70px sans-serif':'bold 78px Georgia, serif'
    c.fillText(industrial?title.toUpperCase():title,575,76,806)
    c.font='bold 32px monospace';c.fillStyle=industrial?'#9ce9fd':'#ffe5a0';c.fillText(line,575,144,804)
  })
}

function door(k:Kit,z:number,color:number){
  k.box(0,1.3,z,2.36,2.6,.12,color)
  for(const s of [-1,1]){
    k.box(s*.54,1.32,z+.075,1.02,2.38,.06,ink)
    k.box(s*.54,1.51,z+.116,.91,1.76,.04,0x437282)
    k.box(s*.72,1.85,z+.14,.085,.99,.006,0x7299a3,-.31)
    k.rod(s*.15,1.17,z+.2,.048,.61,.048,brass)
    for(const y of [.9,1.44])k.box(s*.15,y,z+.17,.045,.042,.08,brass)
    k.box(s*.54,.32,z+.115,.91,.27,.03,steel)
  }
  k.glow(0,2.53,z+.078,2.06,.044,.035,ivory)
}

function produce(k:Kit,x:number,y:number,z:number,index:number){
  const fruits=[0xff9e19,0xe34530,0x99c23f,0xffda49,0xff7454]
  k.box(x,y+.07,z,1.02,.14,.44,wood)
  for(const s of [-1,1])k.box(x+s*.49,y+.14,z,.05,.19,.45,0xce8c4e)
  k.box(x,y+.16,z+.23,.97,.06,.035,0xe9ac68)
  k.box(x,y+.13,z+.254,.24,.105,.018,ivory)
  for(let j=0;j<8;j++){
    const u=x+(j%4-1.5)*.217,v=y+.224+(j<4?.07:0),d=z+(j<4?-.096:.096)
    k.ball(u,v,d,.205,.207+.04*(index%2),.19,fruits[index%5],Math.sin(j)*.4)
    k.ball(u+.034,v+.105,d,.12,.04,.063,0x37703a,.54)
  }
}

function fan(parent:T.Object3D,x:number,y:number,z:number,size:number,ticks:Tick[]){
  const motor=kit(parent,x,z)
  motor.root.position.y=y;motor.root.scale.setScalar(size)
  for(let i=0;i<6;i++){
    const a=i*pi/3
    motor.box(-.275*Math.sin(a),.275*Math.cos(a),0,.145,.39,.045,steel,a+.24)
  }
  motor.rod(0,0,.025,.21,.13,.21,brass,0,pi/2);motor.finish()
  ticks.push(t=>{motor.root.rotation.z=-t*2.4+x})
}

function factory(k:Kit,p:Place,color:number,ticks:Tick[]){
  const {h,d}=p.building, top=Math.min(h,19), width=d*.66
  // Bridge the existing balcony lips and leave the district blade sign to the left.
  k.box(0,(top+4)/2,.69,width,top-4,.61,ink)
  for(let i=-8;i<=8;i++)k.box(i*width/18,(top+4)/2,1.02,width/19,top-4.2,.12,i%3?0x405461:0x526b74)
  k.box(0,top-.48,1.14,width,.67,.19,color)
  for(const s of [-1,1]){
    const x=s*width*.276
    k.box(x,7.74,1.17,4.45,4.32,.28,steel)
    k.rod(x,7.74,1.35,4.12,.23,4.12,ink,0,pi/2)
    fan(k.root,x,7.74,1.6,3.85,ticks)
    for(let i=-4;i<=4;i++)k.box(x+i*.44,7.74,2.03,.045,4.21,.05,0x304953)
    for(const y of [5.67,7.74,9.81])k.box(x,y,2.08,4.46,.074,.08,steel)
    const pipe=s*(width/2-.41)
    k.rod(pipe,(top+3)/2,1.46,.57,top-3,.57,color)
    for(let y=4.8;y<top;y+=1.7)k.rod(pipe,y,1.46,.705,.13,.705,ink)
    k.box(s*4.7,1.49,.46,6.8,2.85,.21,steel)
    for(let j=0;j<12;j++)k.box(s*4.7,.46+j*.18,.63,6.46,.113,.23,ink,0,.28)
    for(let i=0;i<10;i++)k.box(s*4.7+(i-4.5)*.64,.215,.59,.32,.22,.04,brass,-.38)
    // Roof plant stands on the street side, clear of the city's central penthouse.
    const height=s<0?9:12, u=s*d*.29
    k.rod(u,h+.92,-3,3.5,1.86,3.5,ink)
    k.rod(u,h+height/2,-3,1.94,height,1.94,0xb3babe)
    for(const off of [1,2.7,4.4])k.rod(u,h+height-off,-3,1.98,.77,1.98,color)
    k.rod(u,h+height,-3,2.15,.28,2.15,ink)
    k.glow(u,h+height+.22,-2.23,.28,.24,.28,red)
  }
  for(let i=0;i<11;i++)k.box(0,5.2+i*.47,1.25,2.58,.25,.32,steel,0,.24)
  for(const y of [4.65,10.26,top-.95])k.glow(0,y,1.2,width-.6,.075,.1,ice)
}

function frontage(world:T.Scene,p:Place,sign:T.Texture){
  const [color]=themes[p.name], plant=p.kind==='plant', ticks:Tick[]=[]
  const k=kit(world,p.building.x-p.building.w/2,p.z,-pi/2)
  const detail=kit(k.root)
  k.box(0,1.57,.27,plant?16.6:11.4,3.08,.21,plant?ink:color)
  door(k,.45,color)
  k.box(0,.072,1.03,2.6,.04,1.45,ink)
  for(const s of [-1,1]){
    k.glow(s*1.26,1.51,.43,.045,2.32,.07,plant?ice:ivory)
    k.box(s*3.7,3.48,1.36,.13,.22,2.2,ink)
  }
  // The old pitched canopy ends at ~1.99 m. Mount the fascia beyond it.
  k.box(0,3.67,2.46,9.36,1.76,.24,ink)
  panel(k.root,sign,0,3.67,2.6,9.19,1.64)
  k.glow(0,2.78,2.36,9.12,.045,.17,plant?ice:ivory)
  if(plant){
    k.box(0,3.12,1.43,9.29,.19,2.04,ink)
    factory(k,p,color,ticks)
  }else{
    for(let i=-11;i<=11;i++){
      const stripe=i%2?ivory:color
      k.box(i*.49,2.845,1.39,.489,.078,2.26,stripe,0,.135)
      k.box(i*.49,2.604,2.48,.488,.22,.08,stripe)
      detail.ball(i*.49,2.505,2.48,.486,.193,.081,stripe)
    }
    for(const s of [-1,1]){
      const x=s*3.47
      k.box(x,1.54,.402,4,1.92,.052,0x183d47)
      k.glow(x,2.392,.49,3.87,.05,.13,ivory)
      for(const y of [.64,1.47]){
        k.box(x,y,.642,4.04,.096,.57,wood)
        for(let j=-1;j<=1;j++)produce(detail,x+j*1.24,y+.05,.65,j+(s>0?2:1)+(y>1?2:0))
      }
      for(let i=-1;i<=1;i++)k.box(x+i*1.93,1.55,.936,.07,1.92,.06,ivory)
    }
  }
  detail.finish();k.finish();k.root.visible=false
  return {p,root:k.root,detail:detail.root,ticks}
}

function floorMap(plant:boolean,color:number){
  return painted(1200,1000,c=>{
    c.fillStyle=plant?'#25343e':'#af9279';c.fillRect(0,0,1200,1000)
    const accent='#'+color.toString(16).padStart(6,'0')
    for(let j=0;j<20;j++)for(let i=0;i<24;i++){
      const x=i*50,y=j*50
      c.fillStyle=plant?((i+j)%2?'#43525e':'#465661'):((i+j)%2?'#f1ddbd':'#e8d1ac')
      c.fillRect(x+1,y+1,48,48)
      if(plant){
        c.fillStyle='#263642';for(const a of [5,43])for(const b of [5,43])c.fillRect(x+a,y+b,3,3)
      }else if(Math.min(i,23-i,j,19-j)===2){
        c.save();c.translate(x+25,y+25);c.rotate(pi/4);c.fillStyle=accent;c.fillRect(-15,-15,30,30)
        c.fillStyle='#ffc368';c.fillRect(-6,-6,12,12);c.restore()
      }
    }
    if(plant){
      for(const x of [108,1084]){
        c.fillStyle='#ffb73e';c.fillRect(x,85,8,830)
        for(let i=0;i<22;i++)c.fillRect(x+(x<600?-23:12),92+i*37,19,17)
      }
      c.strokeStyle='#89c8d6';c.lineWidth=6;c.setLineDash([35,18]);c.strokeRect(465,132,270,733)
    }else{
      c.save();c.translate(600,500);c.strokeStyle=accent;c.lineWidth=5
      c.beginPath();c.arc(0,0,152,0,pi*2);c.stroke()
      for(let i=0;i<12;i++){
        c.rotate(pi/6);c.beginPath();c.ellipse(0,-78,18,60,.22,0,pi*2);c.stroke()
      }
      c.restore()
    }
    const shade=c.createLinearGradient(0,0,0,1000)
    shade.addColorStop(0,'#130e19ac');shade.addColorStop(.16,'#130e1900');shade.addColorStop(.9,'#130e1900');shade.addColorStop(1,'#130e1977')
    c.fillStyle=shade;c.fillRect(0,0,1200,1000)
    const edge=c.createLinearGradient(0,0,1200,0)
    edge.addColorStop(0,'#130e19bb');edge.addColorStop(.13,'#130e1900');edge.addColorStop(.87,'#130e1900');edge.addColorStop(1,'#130e19bb')
    c.fillStyle=edge;c.fillRect(0,0,1200,1000)
  })
}

function attendant(k:Kit,color:number,ticks:Tick[]){
  const x=1.36,z=-4.76,skin=0xa45a39,hair=0x281b21
  k.ball(x,1.25,z,.56,.73,.35,ivory)
  k.box(x,1.22,z+.14,.36,.47,.066,color)
  k.box(x+.085,1.36,z+.18,.128,.057,.013,ivory)
  k.rod(x,1.59,z,.16,.24,.16,skin)
  for(const s of [-1,1]){
    k.ball(x+s*.281,1.33,z+.027,.164,.43,.195,ivory,s*.19)
    k.ball(x+s*.26,1.16,z+.23,.158,.16,.39,skin,0,.21)
  }
  const head=kit(k.root,x,z)
  head.root.position.y=1.79
  head.ball(0,0,0,.404,.47,.381,skin)
  head.ball(0,.107,-.033,.442,.354,.402,hair)
  head.ball(0,.25,-.092,.218,.194,.204,hair)
  head.ball(0,-.034,.184,.051,.076,.056,skin)
  head.ball(0,-.103,.167,.098,.022,.018,0x722b28)
  for(const s of [-1,1]){
    head.ball(s*.078,.012,.179,.045,.043,.022,hair)
    head.ball(s*.082,.063,.171,.085,.016,.016,hair,-s*.11)
    head.ball(s*.197,-.026,0,.066,.1,.069,skin)
    head.ball(s*.205,-.082,.02,.033,.046,.034,brass)
  }
  head.finish();ticks.push(t=>{head.root.rotation.y=-.27+.19*Math.sin(t*.95);head.root.rotation.x=.06*Math.sin(t*2)})
}

function shop(k:Kit,p:Place,color:number,ticks:Tick[]){
  k.box(0,.5,-4.402,5.28,1,.314,color)
  for(let i=-17;i<=17;i++)k.box(i*.149,.49,-4.233,.092,.91,.036,wood)
  k.box(0,1.03,-4.415,5.44,.106,.426,ivory)
  k.glow(0,.948,-4.217,5.28,.028,.03,brass)
  k.box(0,1.14,-4.4,.48,.105,.31,ink)
  k.box(0,1.322,-4.39,.5,.295,.061,ink,0,-.19)
  k.glow(0,1.327,-4.351,.427,.216,.012,mint,0,-.19)
  if(p.name.includes('Café')){
    k.box(-1.5,1.38,-4.67,1.08,.59,.346,ink)
    k.box(-1.5,1.603,-4.523,1.14,.226,.51,color)
    k.box(-1.5,1.117,-4.415,1.09,.057,.371,steel)
    for(const x of [-1.74,-1.26]){
      k.rod(x,1.456,-4.365,.146,.095,.146,steel)
      k.rod(x,1.215,-4.365,.144,.14,.144,ivory)
      k.glow(x,1.596,-4.258,.087,.046,.012,mint)
    }
  }else if(p.name.includes('Tea')){
    k.ball(-1.5,1.283,-4.46,.474,.412,.38,ivory)
    k.rod(-1.5,1.472,-4.46,.251,.047,.251,color)
    k.ball(-1.5,1.527,-4.46,.081,.082,.081,brass)
    k.rod(-1.236,1.323,-4.46,.09,.326,.09,ivory,-.86)
    for(const x of [-2.06,-.85]){
      k.rod(x,1.099,-4.439,.298,.027,.298,ivory)
      k.rod(x,1.186,-4.439,.178,.15,.178,color)
      k.rod(x,1.263,-4.439,.148,.01,.148,wood)
    }
  }else produce(k,-1.36,1.09,-4.5,2)
  attendant(k,color,ticks)
  for(const s of [-1,1]){
    const x=s*3.96
    k.box(x,1.78,-4.91,2.23,2.61,.125,ink)
    for(let i=0;i<12;i++)k.box(x+(i-5.5)*.175,1.78,-4.813,.08,2.54,.054,wood)
    k.rod(x,.414,-4.58,.653,.828,.653,color)
    k.rod(x,.79,-4.58,.71,.108,.71,brass)
    for(let i=0;i<11;i++)k.ball(x+.34*Math.sin(i*2),1.32+.37*Math.cos(i),-4.55+.14*Math.cos(i*3),.24,1.18,.18,i%2?0x398654:0x74a744,-.71*Math.sin(i*2))
    const wall=kit(k.root,-s*room.halfWidth,0,s*pi/2)
    for(const u of [-2.66,0,2.66]){
      wall.box(u,1.49,.09,2.47,2.98,.15,wood)
      wall.box(u,1.63,.176,2.29,2.55,.035,ink)
      for(const edge of [-1,1])wall.box(u+edge*1.206,1.51,.394,.082,3.02,.69,wood)
      for(let i=0;i<4;i++){
        const y=.49+i*.635
        wall.box(u,y,.434,2.32,.08,.674,0xd99c5e)
        wall.glow(u,y-.054,.693,2.27,.022,.042,ivory)
        if(i<2){
          for(const a of [-1,1])produce(wall,u+a*.54,y+.043,.466,i+(s+1)+(a+1)+Math.round(u)+3)
        }else for(let j=0;j<8;j++){
          const a=u+(j-3.5)*.266,tint=[color,brass,0xc14d38,0x698842][(j+i)%4]
          if(i===2 || p.name.includes('Tea')){
            wall.box(a,y+.227,.49,.217,.368,.27,tint)
            wall.box(a,y+.249,.632,.142,.158,.015,ivory)
            wall.box(a,y+.39,.5,.229,.048,.283,brass)
          }else{
            wall.rod(a,y+.2,.479,.173,.312,.173,tint)
            wall.rod(a,y+.414,.479,.078,.12,.078,tint)
            wall.rod(a,y+.482,.479,.09,.048,.09,brass)
            wall.rod(a,y+.19,.479,.179,.113,.179,ivory)
          }
        }
      }
    }
    wall.finish()
    // Upholstered banquettes flank the exit.
    k.box(x,.27,4.61,2.99,.51,.74,wood)
    k.box(x,.593,4.61,3.03,.16,.755,color)
    for(let i=-2;i<=2;i++)k.box(x+i*.593,1,4.841,.574,.746,.234,i%2?color:0xe19b56,0,-.09)
  }
}

function monitor(){
  return painted(1024,384,c=>{
    c.fillStyle='#071e2b';c.fillRect(0,0,1024,384)
    c.fillStyle='#9eeaff';c.font='bold 30px monospace';c.fillText('ISLAND GRID   /   BUS A',32,48)
    c.fillStyle='#5dffbe';c.fillText('● ONLINE',821,48)
    for(let x=32;x<680;x+=32)for(let y=83;y<330;y+=32){c.fillStyle='#30596a';c.fillRect(x,y,3,3)}
    for(let i=0;i<3;i++){
      c.strokeStyle=['#55ffbe','#58ceff','#ffbd51'][i];c.lineWidth=4;c.beginPath()
      for(let x=32;x<675;x++)c.lineTo(x,202+83*Math.sin(.028*x+i*2*pi/3))
      c.stroke();c.fillStyle=c.strokeStyle;c.fillText(['50.0 Hz','22.0 kV','3 PHASE'][i],746,129+i*79)
      c.fillRect(746,143+i*79,179-i*28,7)
    }
    c.fillStyle='#7496a8';c.font='24px monospace';c.fillText('L1       L2       L3                AC SYNCHRONISED',32,356)
  })
}

function controlRoom(k:Kit,color:number,ticks:Tick[]){
  k.box(0,.54,-4.6,5.27,1.08,.74,ink)
  k.box(0,1.11,-4.58,5.43,.122,.71,steel,0,.18)
  k.box(0,1.94,-4.81,3.56,1.39,.225,ink)
  panel(k.root,monitor(),0,1.94,-4.684,3.43,1.27)
  const scan=kit(k.root,0,-4.661)
  scan.glow(0,1.957,0,.011,.78,.008,mint);scan.finish()
  ticks.push(t=>{scan.root.position.x=-1.61+2.13*((t*.46)%1)})
  for(let j=-12;j<=12;j++){
    const x=j*.197
    k.box(x,1.213,-4.638,.126,.052,.112,ink)
    k.glow(x,1.177,-4.409,.118,.052,.089,j%4?mint:red)
    k.box(x,.546,-4.219,.087,.642,.026,steel)
  }
  for(const s of [-1,1]){
    const wall=kit(k.root,-s*room.halfWidth,0,s*pi/2)
    for(const u of [-2.68,0,2.68]){
      wall.box(u,1.579,.204,2.44,3.158,.383,ink)
      wall.box(u,1.986,.44,2.09,2.12,.153,steel)
      wall.rod(u,2,.527,1.947,.117,1.947,ink,0,pi/2)
      fan(wall.root,u,2,.634,1.845,ticks)
      for(let j=-4;j<=4;j++)wall.box(u+.22*j,2,.772,.024,1.942,.027,steel)
      for(let j=0;j<5;j++)wall.box(u,.196+j*.138,.457,2.11,.061,.14,steel)
      wall.glow(u,3.1,.469,1.89,.052,.096,ice)
    }
    for(const y of [3.34,3.65]){
      wall.rod(0,y,.362,.207,9.45,.207,y>3.5?steel:color,pi/2)
      for(let j=-4;j<=4;j++)wall.rod(j,y,.362,.273,.094,.273,ink,pi/2)
    }
    wall.finish()
    for(let i=0;i<3;i++){
      const x=s*(3.18+i*.794)
      k.rod(x,1.61,-4.604,.64,3.22,.64,steel)
      for(const y of [.29,1.12,2.12,3.02])k.rod(x,y,-4.604,.718,.134,.718,color)
      k.rod(x,1.71,-4.327,.36,.136,.36,ink,0,pi/2)
      k.rod(x,1.71,-4.248,.29,.027,.29,ivory,0,pi/2)
      k.box(x,1.71,-4.221,.017,.244,.018,red,s*(i+.5)*.38)
      k.box(x,1.56,4.637,.733,3.12,.667,steel)
      k.box(x,1.604,4.287,.614,2.784,.052,ink)
      for(let j=0;j<11;j++){
        k.box(x,.41+j*.228,4.251,.554,.16,.051,0x374e59)
        k.glow(x+.185,.41+j*.228,4.217,.077,.048,.024,j%4?mint:brass)
      }
    }
  }
}

function interior(p:Place,sign:T.Texture,exit:T.Texture){
  const scene=new T.Scene(), plant=p.kind==='plant',[color]=themes[p.name],ticks:Tick[]=[]
  scene.background=new T.Color(plant?ink:ivory)
  const k=kit(scene),w=room.halfWidth,d=room.halfDepth,trim=plant?ink:wood
  const floor=panel(scene,floorMap(plant,color),0,0,0,w*2,d*2)
  floor.rotation.x=-pi/2
  k.box(0,4.08,0,w*2,.16,d*2,plant?0x394550:0xffe2b2)
  for(const s of [-1,1]){
    k.box(0,2,s*(d+.08),w*2,4,.16,plant?0x465a67:0xffe4bf)
    k.box(s*(w+.08),2,0,.16,4,d*2,plant?steel:ivory)
    for(const y of [.088,3.781]){
      k.box(0,y,s*(d-.046),w*2,.173,.091,trim)
      k.box(s*(w-.046),y,0,.091,.173,d*2-.19,trim)
    }
    k.glow(s*5.83,3.677,0,.088,.051,9.76,plant?ice:ivory)
  }
  for(let i=-2;i<=2;i++){
    k.box(0,3.878,i*1.94,11.74,.22,.179,trim)
    for(const s of [-1,1]){
      const x=s*2.84,z=i*1.94
      if(plant)k.glow(x,3.739,z,3.77,.053,.142,ice)
      else{
        k.rod(x,3.56,z,.026,.48,.026,ink)
        for(let j=0;j<5;j++)k.rod(x,3.39-j*.067,z,.236+j*.104,.066,.236+j*.104,j%2?wood:0xe2a55a)
        k.glow(x,3.064,z,.364,.062,.361,ivory)
      }
    }
  }
  const back=kit(scene,0,d,pi);door(back,.078,color);back.finish()
  k.box(0,2.94,d-.055,2.49,.586,.11,trim)
  k.box(0,3.17,-d+.083,5.61,1.092,.166,trim)
  panel(scene,exit,0,2.94,d-.12,2.44,.53,pi)
  panel(scene,sign,0,3.17,-d+.178,5.52,1.016)
  if(plant)controlRoom(k,color,ticks);else shop(k,p,color,ticks)
  k.finish()
  scene.add(new T.HemisphereLight(plant?0xd8f4ff:0xfff5de,plant?0x8295ac:0xe5b092,1.62))
  const key=new T.DirectionalLight(plant?0xc4ebff:0xffe7c8,1.46)
  key.position.set(-3,5,4);scene.add(key)
  const service=new T.PointLight(plant?mint:0xffbd77,8,6)
  service.position.set(0,2.44,-3.1);scene.add(service)
  const foyer=new T.PointLight(plant?ice:0xffdb97,12,8)
  foyer.position.set(0,3.15,2.47);scene.add(foyer)
  ticks.push(t=>{service.intensity=9+(plant?2.3:.7)*Math.sin(t*(plant?3:1.3))})
  return {scene,ticks}
}

export function createVenues(world:T.Scene){
  const rooms=new Map<string,ReturnType<typeof interior>>()
  const signs=new Map<string,T.Texture>()
  const fronts=places.map(p=>{
    const [color,line]=themes[p.name],sign=marquee(p.name,line,color,p.kind==='plant')
    signs.set(p.name,sign)
    return frontage(world,p,sign)
  })
  const exit=marquee('SORTIE   /   EXIT','RUE   •   STREET',0x008063,true)
  // Keep the exterior light count constant to avoid night-time shader recompilation.
  const porch=new T.PointLight(ivory,0,7);world.add(porch)
  function outside(focus:Point,night:boolean,t:number){
    let nearest=36
    porch.intensity=0
    for(const {p,root,detail,ticks} of fronts){
      const r=distance(focus,p)
      root.visible=r<(p.kind==='plant'?320:154)
      if(!root.visible)continue
      detail.visible=r<54
      if(r<100)for(const tick of ticks)tick(t)
      if(night && r<nearest){
        nearest=r;porch.position.set(p.x-.32,2.52,p.z)
        porch.color.setHex(p.kind==='plant'?ice:0xffce88)
        porch.intensity=(13+.5*Math.sin(t*2))*Math.min(1,(36-r)/9)
      }
    }
  }
  function inside(place:Place,t:number):T.Scene{
    let entry=rooms.get(place.name)
    if(!entry){
      entry=interior(place,signs.get(place.name)!,exit)
      rooms.set(place.name,entry)
    }
    for(const tick of entry.ticks)tick(t)
    return entry.scene
  }
  return {outside,inside}
}