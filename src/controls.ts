import { clamp } from './island.ts'
import type { Game, Input } from './game.ts'

export type Action = 'enter' | 'jump' | 'map' | 'pause' | 'recover' | 'sound' | 'restart' | 'paint' | 'horn' | 'time'
const keyboard: Record<string, Action> = {
  KeyE: 'enter',
  Space: 'jump',
  KeyM: 'map',
  Escape: 'pause',
  KeyR: 'recover',
  KeyV: 'sound',
  KeyP: 'paint',
  KeyH: 'horn',
  KeyT: 'time',
}
export const deadzone = (x: number) => Math.sign(x) * Math.max(0, (Math.abs(x) - 0.15) / 0.85)
export function controls(game:Game,action:(key:Action)=>void,active:()=>boolean){
  const keys=new Set<string>(), held=new Set<string>()
  const stick=document.querySelector<HTMLElement>('#stick')!,nub=stick.querySelector('span')!
  const world=document.querySelector('canvas')!
  let stickId=-1,lookId=-1,sx=0,sy=0,lx=0,ly=0
  let padWas:boolean[]=[],mode=matchMedia('(pointer:coarse)').matches?'touch':'keyboard'
  const setMode=(m:string)=>{mode=m;document.body.dataset.input=m}
  setMode(mode)
  function resetStick(){ stickId=-1;sx=sy=0;nub.style.transform='' }
  const clear=()=>{keys.clear();held.clear();resetStick();lookId=-1}
  addEventListener('blur',clear)
  addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey) return
    if(e.code==='Space' && e.target instanceof HTMLButtonElement && !active()) return
    if(e.code==='Space'||e.code.startsWith('Arrow')) e.preventDefault()
    if(e.repeat)return
    setMode('keyboard');keys.add(e.code)
    if(keyboard[e.code]) action(keyboard[e.code])
  })
  addEventListener('keyup',e=>keys.delete(e.code))
  addEventListener('pointerdown',e=>setMode(e.pointerType==='touch'?'touch':'keyboard'),{capture:true})
  world.onpointerdown=e=>{
    if(!active() || lookId!==-1)return
    world.setPointerCapture(e.pointerId);lookId=e.pointerId;lx=e.clientX;ly=e.clientY
  }
  world.onpointermove=e=>{
    if(lookId!==e.pointerId || !active())return
    game.look((e.clientX-lx)*.005,(e.clientY-ly)*.004);lx=e.clientX;ly=e.clientY
  }
  world.onlostpointercapture=()=>{lookId=-1}
  function move(e:PointerEvent){
    if(e.pointerId!==stickId)return
    const box=stick.getBoundingClientRect(),r=box.width*.34
    const dx=e.clientX-box.left-box.width/2,dy=e.clientY-box.top-box.height/2
    const scale=Math.max(r,Math.hypot(dx,dy));sx=dx/scale;sy=-dy/scale
    nub.style.transform=`translate(${sx*r}px,${-sy*r}px)`
  }
  stick.onpointerdown=e=>{stickId=e.pointerId;stick.setPointerCapture(stickId);move(e)}
  stick.onpointermove=move
  stick.onlostpointercapture=resetStick
  document.querySelectorAll<HTMLButtonElement>('[data-hold]').forEach(b=>{
    const name=b.dataset.hold!
    b.onpointerdown=e=>{held.add(name);b.setPointerCapture(e.pointerId);if(name==='brake') action('jump')}
    b.onlostpointercapture=()=>held.delete(name)
  })
  document.querySelectorAll<HTMLButtonElement>('[data-action]').forEach(b=>{
    b.onclick=()=>{b.blur();action(b.dataset.action as Action)}
  })
  const has=(...codes:string[])=>Number(codes.some(k=>keys.has(k)))
  function read(dt:number):Input {
    const pad=Array.from(navigator.getGamepads?.()??[]).find(p=>p?.connected)
    const axes=(i:number)=>deadzone(pad?.axes[i]??0)
    const pressed=(i:number)=>pad?.buttons[i]?.pressed??false
    const trigger=(i:number)=>pad?.buttons[i]?.value??0
    if(pad && (pad.buttons.some(b=>b.pressed) || pad.axes.some(a=>Math.abs(a)>.2))) setMode('pad')
    const bindings:Record<number,Action>={
      0:'jump',
      2:'horn',
      3:'enter',
      4:'paint',
      8:'map',
      9:'pause',
      10:'horn',
      12:'recover',
      13:'time',
    }
    for(const [i,key] of Object.entries(bindings)) if(pressed(+i)&&!padWas[+i]) action(key)
    padWas=pad?.buttons.map(b=>b.pressed)??[]
    const pan=axes(2)+has('KeyC')-has('KeyQ')
    if(active() && (pan||axes(3))) game.look(pan*dt*2.5,axes(3)*dt*1.65)
    const gas=game.driving ? trigger(7)-trigger(6)+Number(held.has('gas')):-axes(1)
    return {
      throttle:clamp(has('KeyW','ArrowUp')-has('KeyS','ArrowDown')+sy+gas,-1,1),
      steer:clamp(has('KeyD','ArrowRight')-has('KeyA','ArrowLeft')+sx+axes(0),-1,1),
      sprint:!!has('ShiftLeft','ShiftRight')||pressed(5)||held.has('gas'),
      brake:keys.has('Space')||pressed(0)||held.has('brake'),
    }
  }
  return {read,clear,get mode(){return mode}}
}