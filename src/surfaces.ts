import * as T from 'three'
import { clamp, ground, shore, slope, seaLevel } from './island.ts'

export function painted(w:number,h:number,draw:(ctx:CanvasRenderingContext2D)=>void) {
  const c=document.createElement('canvas'); c.width=w; c.height=h
  draw(c.getContext('2d')!)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace; map.anisotropy=4
  return map
}

export async function materials(scene:T.Scene) {
  const loader=new T.TextureLoader()
  const [road,roadNormal,pavers,paverNormal,sand,grass,rock,sky]=await Promise.all(
    ['road','road-n','walk','walk-n','sand','grass','rock','sky'].map(async name=>{
      const t=await loader.loadAsync(`${import.meta.env.BASE_URL}materials/${name}.webp`)
      t.wrapS=t.wrapT=T.RepeatWrapping; t.anisotropy=4
      if(!name.endsWith('-n')) t.colorSpace=T.SRGBColorSpace
      return t
    })
  )
  sky.mapping=T.EquirectangularReflectionMapping
  scene.environment=sky; scene.environmentIntensity=.62
  const asphalt=new T.MeshStandardMaterial({map:road,normalMap:roadNormal,color:0xa4a9b1,roughness:.76})
  const walk=new T.MeshStandardMaterial({map:pavers,normalMap:paverNormal,roughness:.88})
  asphalt.normalScale.setScalar(.52); walk.normalScale.setScalar(.7)
  return {asphalt,walk,sand,grass,rock,sky,roadNormal}
}
export type Surfaces=Awaited<ReturnType<typeof materials>>
export const WATER_LEVEL=seaLevel

export function landscape(scene:T.Scene,tex:Surfaces,compact:boolean) {
  const fog=new T.FogExp2(0xffe1c4,.0034)
  scene.fog=fog
  const sun=new T.DirectionalLight(0xffd29e,3.05)
  sun.castShadow=true
  sun.shadow.mapSize.setScalar(compact?1024:2048)
  Object.assign(sun.shadow.camera,{left:-34,right:34,bottom:-34,top:34,near:1,far:185})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias=-.00025; sun.shadow.normalBias=.027; sun.shadow.radius=2
  const hemi=new T.HemisphereLight(0xd0e9ff,0xffcdb7,1.27)
  scene.add(sun,sun.target,hemi)

  const skyUniforms={
    pano:{value:tex.sky},
    uSunDir:{value:new T.Vector3(-.59,.22,.78).normalize()},
    uDay:{value:.85},
    uSunset:{value:.58},
    uTime:{value:0},
  }
  const shell=new T.Mesh(new T.SphereGeometry(1490,48,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:skyUniforms,
    vertexShader:`varying vec3 dir;
      void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D pano; uniform vec3 uSunDir; uniform float uDay, uSunset, uTime;
      varying vec3 dir;
      void main(){
        vec3 d=normalize(dir);
        float y=max(d.y,0.);
        vec2 uv=vec2(atan(-d.x,d.z)*.159155+.512,asin(y)*.31831+.5);
        vec3 photo=texture2D(pano,uv).rgb;
        vec3 sDir=normalize(uSunDir);
        float sunDot=max(dot(d,sDir),0.);

        vec3 dayTint=mix(vec3(.74,.90,.99),vec3(.13,.46,.84),smoothstep(.0,.48,y));
        vec3 dayCol=photo*mix(vec3(1.04,1.02,1.),vec3(.72,.95,1.15),smoothstep(.0,.42,y))+.26*dayTint;

        vec3 duskTint=mix(vec3(1.,.48,.26),vec3(.16,.34,.68),smoothstep(.0,.44,y));
        vec3 duskCol=photo*mix(vec3(1.36,.86,.66),vec3(.66,.86,1.05),smoothstep(.0,.38,y))+.28*duskTint;
        duskCol+=vec3(1.,.43,.14)*(.36*pow(sunDot,5.)*(1.-smoothstep(.0,.52,y)));

        vec3 nightCol=mix(vec3(.042,.072,.138),vec3(.008,.016,.042),smoothstep(.0,.55,y))+photo*.032;
        float starVis=(1.-smoothstep(.06,.42,uDay))*smoothstep(.02,.20,d.y);
        if(starVis>.001){
          vec3 sp=d*185.;
          vec3 sid=floor(sp);
          vec3 sf=fract(sp)-.5;
          float h1=fract(sin(dot(sid,vec3(127.1,311.7,74.7)))*43758.5453);
          float h2=fract(sin(dot(sid,vec3(269.5,183.3,246.1)))*43758.5453);
          if(h1>.855){
            vec3 jit=(vec3(h1,h2,fract(h1*17.3+h2*31.7))-.5)*.56;
            float r=length(sf-jit);
            float tw=.68+.32*sin(uTime*(1.8+h2*3.4)+h1*62.8);
            float spark=(1.-smoothstep(.015,.13,r))*tw*smoothstep(.855,.998,h1);
            nightCol+=mix(vec3(.78,.88,1.),vec3(1.,.91,.76),h2)*spark*1.9*starVis;
          }
          vec3 moonDir=normalize(vec3(-sDir.x,max(.34,-sDir.y),-sDir.z));
          float moonDot=max(dot(d,moonDir),0.);
          nightCol+=vec3(.72,.84,1.)*(.08*pow(moonDot,28.)+1.25*smoothstep(.99945,.99975,moonDot))*starVis;
        }

        vec3 col=mix(nightCol,dayCol,uDay);
        col=mix(col,duskCol,uSunset*.82);
        float sunVis=smoothstep(-.10,.05,sDir.y)*smoothstep(-.03,.02,d.y);
        vec3 coronaCol=mix(vec3(1.,.93,.78),vec3(1.,.46,.12),clamp(uSunset*1.25,0.,1.));
        col+=coronaCol*(.38*pow(sunDot,14.)+1.5*pow(sunDot,480.)+4.*smoothstep(.99974,.99986,sunDot))*sunVis;
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  }))
  shell.renderOrder=-5; scene.add(shell)

  // 3-biome splatted terrain: coral sand, tropical Mauritian grass, and volcanic basalt rock.
  const mat=new T.MeshLambertMaterial({map:tex.grass})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.beach={value:tex.sand}
    shader.uniforms.rockMap={value:tex.rock}
    shader.vertexShader='attribute float inland;\nattribute float rocky;\nvarying float vInland;\nvarying float vRocky;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vInland=inland;\n vRocky=rocky;')
    shader.fragmentShader='uniform sampler2D beach;\nuniform sampler2D rockMap;\nvarying float vInland;\nvarying float vRocky;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`vec3 sandCol=texture2D(beach,vMapUv).rgb*vec3(1.2,1.12,1.);
        vec3 grassCol=texture2D(map,vMapUv).rgb*mix(vec3(.56,.85,.49),vec3(.69,.93,.59),texture2D(map,vMapUv*.19).g);
        vec3 rockCol=mix(texture2D(rockMap,vMapUv*.55).rgb,texture2D(rockMap,vMapUv*.17).rgb,.34)*vec3(.53,.51,.54);
        vec3 biome=mix(sandCol,grassCol,clamp(vInland,0.,1.));
        diffuseColor.rgb*=mix(biome,rockCol,clamp(vRocky,0.,1.));`)
  }
  const terrain:T.Mesh[]=[]
  const divisions=compact?25:40
  for(let cx=-900;cx<=900;cx+=200) for(let cz=-1000;cz<=1000;cz+=200){
    if(shore(cx,cz)<-150)continue
    const land=new T.PlaneGeometry(200,200,divisions,divisions).rotateX(-Math.PI/2)
    const pos=land.attributes.position, inland=new Float32Array(pos.count), rocky=new Float32Array(pos.count)
    for (let i=0;i<pos.count;i++) {
      const x=pos.getX(i)+cx,z=pos.getZ(i)+cz,s=shore(x,z),y=ground(x,z,s)
      pos.setY(i,y-.055)
      inland[i]=T.MathUtils.smoothstep(s,17,30)
      const sl=y>.05?slope(x,z):0
      rocky[i]=clamp(T.MathUtils.smoothstep(sl,.32,.62)+T.MathUtils.smoothstep(y,26,58)*.65,0,1)
      land.attributes.uv.setXY(i,x/7,z/7)
    }
    land.setAttribute('inland',new T.BufferAttribute(inland,1))
    land.setAttribute('rocky',new T.BufferAttribute(rocky,1))
    land.computeVertexNormals()
    const tile=new T.Mesh(land,mat);tile.position.set(cx,0,cz)
    tile.receiveShadow=true;scene.add(tile);terrain.push(tile)
  }

  // Precompute 256x256 Mauritian shoreline SDF texture for lagoon, barrier reef & breaking surf foam.
  const shoreSize=256, shoreBytes=new Uint8Array(shoreSize*shoreSize*4)
  for(let j=0;j<shoreSize;j++){
    const z=-1250+(j/(shoreSize-1))*2500
    for(let i=0;i<shoreSize;i++){
      const x=-1200+(i/(shoreSize-1))*2400
      const s=shore(x,z), idx=(j*shoreSize+i)*4
      shoreBytes[idx]=Math.round(clamp((s+230)/260,0,1)*255)
      shoreBytes[idx+1]=Math.round(clamp((s+24)/36,0,1)*255)
      shoreBytes[idx+2]=0
      shoreBytes[idx+3]=255
    }
  }
  const uShoreTex=new T.DataTexture(shoreBytes,shoreSize,shoreSize,T.RGBAFormat,T.UnsignedByteType)
  uShoreTex.minFilter=uShoreTex.magFilter=T.LinearFilter
  uShoreTex.wrapS=uShoreTex.wrapT=T.ClampToEdgeWrapping
  uShoreTex.generateMipmaps=false
  uShoreTex.needsUpdate=true

  const seaUniforms={
    wake:{value:new T.Vector4()}, // world XZ, heading, speed
    hull:{value:0},
    mirror:{value:null as T.Texture|null},
    mirrorVP:{value:new T.Matrix4()},
    reflected:{value:false},
    time:{value:0},
    waves:{value:tex.roadNormal},
    uShore:{value:uShoreTex},
    uSunDir:{value:new T.Vector3(-.59,.22,.78).normalize()},
    uSunColor:{value:new T.Color(1.55,.82,.42)},
    uSkyReflect:{value:new T.Color(.34,.55,.72)},
    uFogColor:{value:new T.Color(0xffe1c4)},
    uFogDensity:{value:.0034},
    uDay:{value:.85},
  }
  const sea=new T.Mesh(new T.PlaneGeometry(3200,3200).rotateX(-Math.PI/2),new T.ShaderMaterial({
    uniforms:seaUniforms,
    vertexShader:`varying vec3 wp; void main(){ wp=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.); }`,
    fragmentShader:`varying vec3 wp;
      uniform sampler2D waves, uShore, mirror;
      uniform mat4 mirrorVP;
      uniform bool reflected;
      uniform vec4 wake;
      uniform float hull;
      uniform float time, uFogDensity, uDay;
      uniform vec3 uSunDir, uSunColor, uSkyReflect, uFogColor;
      void main(){
        vec3 eye=cameraPosition-wp;
        float dist=length(eye); vec3 v=eye/dist;
        vec2 p=wp.xz*vec2(.024,.051);
        vec2 n=texture2D(waves,p+time*.012).rg+texture2D(waves,p.yx*.31-time*.009).gr-1.;
        vec3 norm=normalize(vec3(n.x*.55,1.,n.y*.52));

        vec2 shUv=(wp.xz+vec2(1200.,1250.))/vec2(2400.,2500.);
        float inBounds=step(0.,shUv.x)*step(shUv.x,1.)*step(0.,shUv.y)*step(shUv.y,1.);
        vec4 sh=texture2D(uShore,clamp(shUv,0.,1.));
        float sWide=mix(-230.,sh.r*260.-230.,inBounds);
        float sNear=mix(-24.,sh.g*36.-24.,inBounds);

        float coral1=texture2D(waves,wp.xz*.0078).r;
        float coral2=texture2D(waves,wp.zx*.019+.37).g;
        float coralPatch=smoothstep(.47,.76,coral1*.62+coral2*.38);

        vec3 shallowAqua=vec3(.095,.68,.65);
        vec3 lagoonTurq=vec3(.018,.48,.53);
        vec3 coralCol=vec3(.014,.20,.26);
        vec3 deepCobalt=vec3(.006,.082,.215);

        vec3 lagoon=mix(lagoonTurq,shallowAqua,smoothstep(-22.,-1.,sNear));
        float patchMask=smoothstep(-136.,-105.,sWide)*(1.-smoothstep(-18.,-8.,sNear));
        lagoon=mix(lagoon,coralCol,coralPatch*patchMask*.62);

        float outerOcean=1.-smoothstep(-188.,-134.,sWide);
        vec3 water=mix(lagoon,deepCobalt,outerOcean);
        water=mix(water,deepCobalt*.82,smoothstep(80.,420.,dist)*.38);
        water*=mix(.19,1.,uDay);

        float reefS=sWide+(coral1-.5)*14.;
        float reefOffset=(reefS+145.)/10.5;
        float reefBand=exp(-reefOffset*reefOffset);
        float reefRoll=.55+.45*sin(reefS*.44-time*2.15+n.x*2.2);
        float reefFoam=smoothstep(.30,.84,reefBand*reefRoll)*.82;

        float surfZone=smoothstep(-8.8,-5.2,sNear)*(1.-smoothstep(.8,2.6,sNear));
        float wave1=smoothstep(.52,.93,sin(sNear*1.08-time*2.55+n.x*2.2)*.5+.5);
        float wave2=smoothstep(.60,.95,sin(sNear*1.85-time*3.35-n.y*1.9)*.5+.5);
        float swash=smoothstep(-2.3,.3,sNear)*(1.-smoothstep(.9,2.3,sNear));
        float beachFoam=clamp((wave1*.72+wave2*.45)*surfZone+swash*.85,0.,1.);

        float foam=clamp(max(reefFoam,beachFoam),0.,1.);
        if(hull>0.) {
          vec2 delta=wp.xz-wake.xy;
          vec2 right=vec2(cos(wake.z),sin(wake.z));
          float aft=dot(delta,vec2(-right.y,right.x));
          float across=abs(dot(delta,right));
          float speed=smoothstep(.1,6.,wake.w);
          float trail=1.-smoothstep(0.,3.+13.*speed,aft);
          float edge=across-hull-.32*aft+.17*n.x;
          float ripple=sin(14.*length(delta)-time*5.+n.y*4.)*.5+.5;
          float bow=(1.-smoothstep(.1,.44,abs(length(delta)-hull-.27)))*ripple;
          float churn=exp(-edge*edge*7.)*smoothstep(-.5,.6,aft)*trail*(.6+.4*ripple);
          foam=max(foam,max(bow*.48,churn*smoothstep(0.,1.,wake.w)));
        }
        vec3 foamCol=vec3(.93,.97,.99)*mix(.28,1.,uDay);
        water=mix(water,foamCol,foam);

        float shine=pow(max(0.,dot(reflect(-v,norm),normalize(uSunDir))),165.)*(1.-foam*.65);
        float f=pow(1.-clamp(dot(v,norm),0.,1.),4.);
        vec3 reflection=uSkyReflect;
        if(reflected){
          vec4 clip=mirrorVP*vec4(wp,1.);
          vec2 uv=.5+.5*clip.xy/max(.001,clip.w)+norm.xz*vec2(.039,.061);
          vec2 edge=min(uv,1.-uv);
          reflection=mix(reflection,texture2D(mirror,uv).rgb,smoothstep(0.,.035,min(edge.x,edge.y)));
        }
        water=mix(water,reflection,(.055+.74*f)*(1.-foam*.82))+uSunColor*shine;

        float fogFactor=1.-exp(-pow(dist*uFogDensity,2.));
        gl_FragColor=vec4(mix(water,uFogColor,clamp(fogFactor,0.,1.)),1.);
        #include <colorspace_fragment>
      }`,
  }))
  sea.position.y=WATER_LEVEL; scene.add(sea)

  const sunVec=new T.Vector3(), lightVec=new T.Vector3()
  const cNoonSun=new T.Color(0xfff6e5), cSetSun=new T.Color(0xff9c50), cMoon=new T.Color(0x8db6f2)
  const cNoonSky=new T.Color(0xcce8ff), cSetSky=new T.Color(0xffbfa0), cNightSky=new T.Color(0x1f3356)
  const cNoonGnd=new T.Color(0xd9c6a3), cSetGnd=new T.Color(0xc98a6b), cNightGnd=new T.Color(0x101824)
  const cNoonFog=new T.Color(0xd6ecfa), cSetFog=new T.Color(0xffcfa8), cNightFog=new T.Color(0x0b1526)
  const cNoonRef=new T.Color(.34,.62,.84), cSetRef=new T.Color(.42,.50,.68), cNightRef=new T.Color(.05,.09,.17)
  const tmpA=new T.Color(), tmpB=new T.Color()

  function lighting(t:number,target:T.Vector3,camera:T.Camera,dayTime=17.1){
    for(const tile of terrain)tile.visible=target.distanceToSquared(tile.position)<710**2

    const hour=((dayTime%24)+24)%24
    const phase=((hour-6)/24)*Math.PI*2
    const elev=Math.sin(phase), azim=Math.cos(phase)
    const day=T.MathUtils.smoothstep(elev,-.08,.28)
    const sunset=T.MathUtils.smoothstep(elev,-.22,.03)*(1-T.MathUtils.smoothstep(elev,.08,.44))

    sunVec.set(azim*.92,elev*.92,.38-elev*.14).normalize()
    const solar=elev>-.06
    if(solar){
      lightVec.set(azim*.92,Math.max(.11,elev*.92),.38-elev*.14).normalize()
    }else{
      lightVec.copy(sunVec).negate(); lightVec.y=Math.max(.34,lightVec.y); lightVec.normalize()
    }

    // Fade out the shadow caster before changing hemispheres at twilight.
    const strength=solar?T.MathUtils.smoothstep(elev,-.06,.16):T.MathUtils.smoothstep(-elev,.06,.25)
    sun.color.copy(solar?cNoonSun:cMoon).lerp(cSetSun,solar?sunset*.88:0)
    sun.intensity=strength*(solar?2.45+.95*elev:.24-.16*elev)

    tmpA.copy(cNightSky).lerp(cNoonSky,day).lerp(cSetSky,sunset*.7)
    tmpB.copy(cNightGnd).lerp(cNoonGnd,day).lerp(cSetGnd,sunset*.7)
    hemi.color.copy(tmpA); hemi.groundColor.copy(tmpB)
    hemi.intensity=T.MathUtils.lerp(.34,1.32,day)+.34*sunset
    scene.environmentIntensity=T.MathUtils.lerp(.09,.62,day)+.1*sunset

    fog.color.copy(cNightFog).lerp(cNoonFog,day).lerp(cSetFog,sunset*.85)
    fog.density=T.MathUtils.lerp(.0031,.0027,day)+sunset*.0008

    skyUniforms.uSunDir.value.copy(sunVec)
    skyUniforms.uDay.value=day
    skyUniforms.uSunset.value=sunset
    skyUniforms.uTime.value=t

    seaUniforms.time.value=t
    seaUniforms.uSunDir.value.copy(lightVec)
    seaUniforms.uDay.value=day
    seaUniforms.uFogColor.value.copy(fog.color)
    seaUniforms.uFogDensity.value=fog.density
    seaUniforms.uSkyReflect.value.copy(cNightRef).lerp(cNoonRef,day).lerp(cSetRef,sunset*.75)
    seaUniforms.uSunColor.value.copy(sun.color).multiplyScalar(strength*(solar?1.55+sunset*.35:.45))

    shell.position.copy(camera.position); sea.position.x=target.x; sea.position.z=target.z
    sun.target.position.copy(target); sun.position.copy(lightVec).multiplyScalar(92).add(target)
  }
  return Object.assign(lighting,{compact,sea,seaUniforms,sun,fog,shell})
}