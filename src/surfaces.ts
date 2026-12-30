import * as T from 'three'
import { ground, shore } from './island.ts'

export function painted(w:number,h:number,draw:(ctx:CanvasRenderingContext2D)=>void) {
  const c=document.createElement('canvas'); c.width=w; c.height=h
  draw(c.getContext('2d')!)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace; map.anisotropy=4
  return map
}

export async function materials(scene:T.Scene) {
  const loader=new T.TextureLoader()
  const [road,roadNormal,pavers,paverNormal,sand,grass,sky]=await Promise.all(
    ['road','road-n','walk','walk-n','sand','grass','sky'].map(async name=>{
      const t=await loader.loadAsync(`${import.meta.env.BASE_URL}materials/${name}.webp`)
      t.wrapS=t.wrapT=T.RepeatWrapping; t.anisotropy=4
      if(!name.endsWith('-n')) t.colorSpace=T.SRGBColorSpace
      return t
    })
  )
  sky.mapping=T.EquirectangularReflectionMapping
  scene.environment=sky; scene.environmentIntensity=.57
  const asphalt=new T.MeshStandardMaterial({map:road,normalMap:roadNormal,color:0xa4a9b1,roughness:.76})
  const walk=new T.MeshStandardMaterial({map:pavers,normalMap:paverNormal,roughness:.88})
  asphalt.normalScale.setScalar(.52); walk.normalScale.setScalar(.7)
  return {asphalt,walk,sand,grass,sky,roadNormal}
}
export type Surfaces=Awaited<ReturnType<typeof materials>>

export function landscape(scene:T.Scene,tex:Surfaces,compact:boolean) {
  scene.fog=new T.FogExp2(0xffe1c4,.0036)
  const sun=new T.DirectionalLight(0xffd29e,3.05)
  sun.castShadow=true
  sun.shadow.mapSize.setScalar(compact?1024:2048)
  Object.assign(sun.shadow.camera,{left:-34,right:34,bottom:-34,top:34,near:1,far:185})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias=-.00025; sun.shadow.normalBias=.027; sun.shadow.radius=2
  scene.add(sun,sun.target,new T.HemisphereLight(0xd0e9ff,0xffcdb7,1.27))
  const shell=new T.Mesh(new T.SphereGeometry(1490,48,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false, uniforms:{ pano:{value:tex.sky} },
    vertexShader:`varying vec3 dir;
      void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D pano; varying vec3 dir;
      void main(){
        vec3 d=normalize(dir);
        float y=max(d.y,0.);
        vec2 uv=vec2(atan(-d.x,d.z)*.159155+.512,asin(y)*.31831+.5);
        vec3 photo=texture2D(pano,uv).rgb;
        float sun=max(dot(d,normalize(vec3(-.59,.083,.81))),0.);
        vec3 tint=mix(vec3(1.,.52,.32),vec3(.132,.415,.75),smoothstep(.0,.42,y));
        vec3 col=photo*mix(vec3(1.35,.90,.7),vec3(.7,.94,1.1),smoothstep(.0,.38,y))+.24*tint;
        col+=vec3(1.,.47,.11)*(.42*pow(sun,14.)+1.55*pow(sun,500.)+4.*smoothstep(.99974,.99986,sun));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  }))
  shell.renderOrder=-5; scene.add(shell)

  // Height and beach weights are sampled once. Tile both textures in world metres.
  const mat=new T.MeshLambertMaterial({map:tex.grass})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.beach={value:tex.sand}
    shader.vertexShader='attribute float inland; varying float vInland;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vInland=inland;')
    shader.fragmentShader='uniform sampler2D beach; varying float vInland;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`diffuseColor.rgb *= mix(texture2D(beach,vMapUv).rgb*vec3(1.2,1.12,1.),
        texture2D(map,vMapUv).rgb*vec3(.63,.89,.56),vInland);`)
  }
  const terrain:T.Mesh[]=[]
  const divisions=compact?25:40
  for(let cx=-900;cx<=900;cx+=200) for(let cz=-1000;cz<=1000;cz+=200){
    if(shore(cx,cz)<-150)continue
    const land=new T.PlaneGeometry(200,200,divisions,divisions).rotateX(-Math.PI/2)
    const pos=land.attributes.position, weights=new Float32Array(pos.count)
    for (let i=0;i<pos.count;i++) {
      const x=pos.getX(i)+cx,z=pos.getZ(i)+cz,s=shore(x,z)
      pos.setY(i,ground(x,z,s)-.055)
      weights[i]=T.MathUtils.smoothstep(s,17,30)
      land.attributes.uv.setXY(i,x/7,z/7)
    }
    land.setAttribute('inland',new T.BufferAttribute(weights,1));land.computeVertexNormals()
    const tile=new T.Mesh(land,mat);tile.position.set(cx,0,cz)
    tile.receiveShadow=true;scene.add(tile);terrain.push(tile)
  }
  const sea=new T.Mesh(new T.PlaneGeometry(3200,3200).rotateX(-Math.PI/2),new T.ShaderMaterial({
    uniforms:{time:{value:0},waves:{value:tex.roadNormal}},
    vertexShader:`varying vec3 wp; void main(){ wp=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.); }`,
    fragmentShader:`varying vec3 wp; uniform sampler2D waves; uniform float time;
      void main(){
        vec3 eye=cameraPosition-wp;
        float dist=length(eye); vec3 v=eye/dist;
        vec2 p=wp.xz*vec2(.024,.051);
        vec2 n=texture2D(waves,p+time*.012).rg+texture2D(waves,p.yx*.31-time*.009).gr-1.;
        vec3 norm=normalize(vec3(n.x*.57,1.,n.y*.54));
        float shine=pow(max(0.,dot(reflect(-v,norm),normalize(vec3(-.59,.083,.81)))),170.);
        float f=pow(1.-clamp(dot(v,norm),0.,1.),4.);
        vec3 water=mix(vec3(.018,.43,.43),vec3(.01,.18,.26),smoothstep(5.,75.,dist));
        water=mix(water,vec3(.34,.55,.72),f*.67)+vec3(1.6,.79,.37)*shine;
        gl_FragColor=vec4(mix(water,vec3(.96,.72,.55),smoothstep(135.,670.,dist)),1.);
        #include <colorspace_fragment>
      }`,
  }))
  sea.position.y=-1.57; scene.add(sea)
  return (t:number,target:T.Vector3,camera:T.Camera)=>{
    for(const tile of terrain)tile.visible=target.distanceToSquared(tile.position)<710**2
    sea.material.uniforms.time.value=t
    shell.position.copy(camera.position); sea.position.x=target.x; sea.position.z=target.z
    sun.target.position.copy(target); sun.position.set(-51,39,66).add(target)
  }
}