import * as T from 'three'
import { buildCity } from './city.ts'
import { coupe, person, trafficMesh } from './actors.ts'
import { landscape, materials } from './surfaces.ts'
import { distance, ground, nearestRoad, obstacles, type Point } from './island.ts'
import { paints, stops, type Game, type Pose } from './game.ts'

function floor(p:Point){
  const r=nearestRoad(p).dist
  return ground(p.x,p.z)+(r>7 && r<12.2?.06:.005)
}
function pose(o:T.Object3D,p:Pose){o.position.set(p.x,floor(p),p.z);o.rotation.y=-p.yaw}

export async function createView(canvas:HTMLCanvasElement){
  const compact=matchMedia('(pointer:coarse)').matches
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(58,1,.075,1700)
  const renderer=new T.WebGLRenderer({canvas,antialias:!compact,powerPreference:'high-performance'})
  renderer.shadowMap.enabled=true; renderer.shadowMap.type=T.PCFShadowMap
  let resolution=compact?1:Math.min(devicePixelRatio,1.5)
  function resize(){
    camera.aspect=innerWidth/innerHeight
    camera.fov=camera.aspect<1?67:57
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(resolution,Math.sqrt(2350000/(innerWidth*innerHeight))))
    renderer.setSize(innerWidth,innerHeight,false)
  }
  addEventListener('resize',resize);resize()
  const tex=await materials(scene)
  const lighting=landscape(scene,tex,compact)
  const cull=buildCity(scene,tex,compact)
  const player=person(),car=coupe()
  scene.add(player.root,car.root)
  const fleet=[0x124766,0xe8d9bb,0x8b2930,0x282d3d,0x96a3aa,0xd69213].map(trafficMesh)
  const traffic:T.Mesh[]=[]
  const gate=new T.Group(), gold=new T.MeshBasicMaterial({color:0xffbf30,side:T.DoubleSide})
  const ring=new T.Mesh(new T.RingGeometry(8.8,9,72).rotateX(-Math.PI/2),gold)
  const curtain=new T.Mesh(new T.CylinderGeometry(9,9,1.4,64,1,true),new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`varying float opacity;void main(){opacity=(1.-uv.y)*.48;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying float opacity;void main(){gl_FragColor=vec4(1.,.72,.09,opacity);}`,
  }))
  curtain.position.y=.7;gate.add(ring,curtain);scene.add(gate)
  const lookAt=new T.Vector3(),offset=new T.Vector3(),pin=new T.Vector3()
  let t=0,slowTime=0,lastPaint=-1
  function follow(g:Game){
    const {x,z}=g.focus, {yaw,pitch,driving}=g
    const shoulder=driving?0:camera.aspect<1?.82:.49
    const dist=(driving?7.75:4.45)*(camera.aspect<1?1.31:1)
    lookAt.set(x+Math.cos(yaw)*shoulder, floor(g.focus)+(driving?1.29:1.42+g.height*.55),z+Math.sin(yaw)*shoulder)
    offset.set(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
    let length=dist
    for (let s=.4;s<dist;s+=.27) {
      const u=lookAt.x+offset.x*s,v=lookAt.z+offset.z*s
      if(obstacles.some(b=>Math.abs(b.x-u)<b.w/2+.21 && Math.abs(b.z-v)<b.d/2+.21)) {length=s-.18;break}
    }
    camera.position.copy(lookAt).addScaledVector(offset,length)
    camera.position.y=Math.max(ground(camera.position.x,camera.position.z)+.45,camera.position.y)
    camera.lookAt(lookAt)
  }
  return (game:Game,dt:number,braking:boolean)=>{
    t+=dt
    if(dt>.041 && dt<.2) slowTime+=dt
    else slowTime=Math.max(0,slowTime-dt*.5)
    if(slowTime>3 && resolution>.75){resolution=Math.max(.75,resolution*.8);resize();slowTime=0}
    if(lastPaint!==game.paint){lastPaint=game.paint;car.paint.color.set(paints[game.paint])}
    player.root.visible=!game.driving
    if (player.root.visible){
      pose(player.root,game.human);player.root.position.y+=game.height
      player.animate(game.walking,game.height,t,dt)
    }
    pose(car.root,game.car);car.animate(game.speed,game.steering,braking,dt)
    game.traffic.forEach((p,i)=>{
      if(!traffic[i]) {traffic[i]=fleet[i%fleet.length].clone();scene.add(traffic[i])}
      const o=traffic[i];o.visible=distance(game.focus,p)<230
      if(o.visible){o.position.set(p.x,.012,p.z);o.rotation.y=-p.yaw}
    })
    follow(game)
    gate.visible=game.driving && !game.finished
    if(gate.visible){const p=stops[game.next];gate.position.set(p.x,.096,p.z)}
    cull(lookAt);lighting(t,lookAt,camera);renderer.render(scene,camera)
    if (!game.target) return null
    const target=game.target
    pin.set(target.x,floor(target)+(game.driving?4:1.88),target.z).project(camera)
    if(pin.z>1 || pin.z< -1) return null
    return {left:(pin.x+1)*50,top:(1-pin.y)*50}
  }
}