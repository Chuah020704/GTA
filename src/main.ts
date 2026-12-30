import './style.css'
import { createElement, Flag, Sun, Pause, VolumeX, Volume2, Play, RotateCcw, ChevronDown, Map, Mouse } from 'lucide'
import { Game, formatTime, paints, stops } from './game.ts'
import { distance } from './island.ts'
import { createView } from './view.ts'
import { controls, type Action } from './controls.ts'
import { drawMap } from './map.ts'
import { Sound } from './sound.ts'

const icons={Flag,Sun,Pause,VolumeX,Play,RotateCcw,ChevronDown,Map}
document.querySelectorAll<HTMLElement>('[data-icon]').forEach(el=>el.replaceWith(createElement(icons[el.dataset.icon as keyof typeof icons])))
const $=(id:string)=>document.getElementById(id)!
const text=(id:string,value:string)=>{if($(id).textContent!==value) $(id).textContent=value}
const world=$('world') as HTMLCanvasElement
const game=new Game(),sound=new Sound()
const storage='costa-vera:record'
try {
  const best=Number(localStorage.getItem(storage))
  if(Number.isFinite(best)&&best>0)game.best=best
} catch { /* Storage is optional in private browsing. */ }
let screen:'game'|'menu'|'atlas'='game'
let lastHint='',lastMap=-1

function show(next:typeof screen){
  screen=next;input.clear();lastMap=-1
  $('hud').hidden=next!=='game';$('overlay').hidden=next==='game'
  $('menu').hidden=next!=='menu';$('atlas').hidden=next!=='atlas'
  sound.update(false,0)
  if (next==='atlas') drawMap($('map') as HTMLCanvasElement,game,true)
  if (next==='menu') {
    $('swatch').style.background=paints[game.paint]
    text('record',`Gates ${game.next} / ${stops.length}  ·  Time ${formatTime(game.elapsed)}  ·  Best ${game.best?formatTime(game.best):'—'}`)
  }
}
function action(key:Action){
  if(key==='map') return show(screen==='atlas'?'game':'atlas')
  if(key==='pause') return show(screen==='game'?'menu':'game')
  if(key==='recover'||key==='restart'){
    if(key==='recover') game.recover(); else game.restart()
    return show('game')
  }
  if (key==='paint') {
    game.paint=(game.paint+1)%paints.length
    $('swatch').style.background=paints[game.paint]
    return
  }
  if (key==='sound') {
    sound.toggle();$('sound').replaceChildren(createElement(sound.enabled?Volume2:VolumeX))
    $('sound').setAttribute('aria-label',sound.enabled?'Mute sound':'Enable sound');return
  }
  if (screen!=='game') return
  if(key==='enter') game.interact()
  if(key==='jump') game.jump()
}
const input=controls(game,action,()=>screen==='game')
$('fullscreen').hidden=!document.fullscreenEnabled
$('fullscreen').onclick=async()=>{
  if(document.fullscreenElement) await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
}
document.onfullscreenchange=()=>text('fullscreen',document.fullscreenElement?'Windowed':'Full screen')
document.addEventListener('visibilitychange',()=>{if(document.hidden && screen==='game' && $('loading').hidden)show('menu')})
world.addEventListener('webglcontextlost',e=>{
  e.preventDefault();show('menu');$('loading').hidden=false;$('overlay').hidden=true
  text('status','Graphics connection lost. Reload to resume play.')
})

function hints(){
  const pad=input.mode==='pad', d=game.driving, id=input.mode+String(d)
  if(id===lastHint)return
  lastHint=id
  const list=d ? [[pad?'RT LT':'W S','Drive'],[pad?'LS':'A D','Steer'],[pad?'A':'Space','Brake'],[pad?'Y':'E','Exit']]
    : [[pad?'LS':'W A S D','Move'],[pad?'RB':'Shift','Sprint'],[pad?'A':'Space','Jump'],[pad?'RS':'','Look']]
  $('hints').replaceChildren(...list.map(([key,name])=>{
    const span=document.createElement('span'),kbd=document.createElement('kbd');kbd.textContent=key
    span.append(key?kbd:createElement(Mouse),name);return span
  }))
  $('enter').querySelector('kbd')!.textContent=pad?'Y':'E'
  $('radar').querySelector('kbd')!.textContent=pad?'View':'M'
  text('door',d?'Exit':'Enter');text('gas',d?'Gas':'Run');text('brake',d?'Brake':'Jump')
  document.body.dataset.vehicle=d?'car':'foot'
}
function hud(pin:{left:number;top:number}|null,now:number){
  hints()
  const {driving,finished,next,car,human}=game
  const dest=stops[next]
  const meters=(n:number)=>n>=1000?`${(n/1000).toFixed(1)} km`:`${Math.round(n)} m`
  text('goal',finished?'Free roam':driving?dest.name:game.canEnter?'Get in the car':'Return to your car')
  text('count',finished?'COMPLETE':`${String(next+1).padStart(2,'0')} / 08`)
  text('meters',finished?'':driving?meters(distance(car,dest)):meters(distance(human,car)))
  text('cash',`$${(next*250).toLocaleString('en-US')}`)
  text('time',`18:${String(20+Math.floor(now/60)%40).padStart(2,'0')}`)
  $('dash').hidden=!driving
  text('speed',`${Math.round(Math.abs(game.speed)*3.6)}`)
  text('gear',game.speed<-.01?'R':'D');text('timer',formatTime(game.elapsed))
  $('notice').hidden=game.messageLeft===0;text('notice',game.message)
  $('door').hidden=!driving&&!game.canEnter
  const enter=game.canEnter && input.mode!=='touch'
  $('enter').hidden=!enter
  $('pin').hidden=game.canEnter || (!dest && driving)
  const guided=pin && pin.left>6 && pin.left<94 && pin.top>15 && pin.top<86
  $('guidance').hidden=!guided && !enter
  if(guided || enter) {
    $('guidance').style.left=`${guided?pin.left:50}%`
    $('guidance').style.top=`${guided?pin.top:79}%`
    const value=driving?meters(distance(car,dest)):meters(distance(car,human))
    const marker=$('pin').querySelector('span')!
    if(marker.textContent!==value)marker.textContent=value
  }
  if(lastMap<0 || now-lastMap>.09){drawMap($('mini') as HTMLCanvasElement,game);lastMap=now}
}
async function start(){
  const render=await createView(world)
  let previous=performance.now(), now=0
  function animate(stamp:number){
    const dt=Math.min(.12,Math.max(0,(stamp-previous)/1000));previous=stamp
    const data=input.read(dt)
    if(screen==='game') {
      now+=dt
      const next=game.next
      // Bound displacement even at low refresh rates so vehicles cannot tunnel through curbs.
      const count=Math.ceil(dt*90)
      for(let i=0;i<count;i++)game.step(data,dt/count)
      if(next!==game.next){
        sound.chime()
        if(game.finished)try{localStorage.setItem(storage,String(game.best))}catch{/* Session only. */}
      }
      sound.update(game.driving,game.speed)
      hud(render(game,dt,data.brake),now)
    }
    requestAnimationFrame(animate)
  }
  animate(previous);$('loading').hidden=true;$('hud').hidden=false
}
start().catch(err=>{
  console.error(err)
  text('status','The island could not load. Check the connection and enable WebGL 2 hardware acceleration, then reload.')
})