import { blocked, clamp, distance, nearestRoad, point, towns, type Point } from './island.ts'

export const stops = [
  { name:'Ocean Drive', x:-645, z:370 },
  { name:'Central Plaza', x:-160, z:370 },
  { name:'Southport Market', x:-160, z:810 },
  { name:'Marina Club', x:440, z:60 },
  { name:'Palm Heights', x:240, z:-400 },
  { name:'Cape Lighthouse', x:240, z:-850 },
  { name:'Skyline Avenue', x:40, z:100 },
  { name:'Playa Sol', x:-642, z:190 },
]
export const paints=['#ef3b21','#00c3b7','#ffc434','#2865d5','#f2ece2']
export type Input = { steer:number; throttle:number; sprint:boolean; brake:boolean }
export type Pose = Point & {yaw:number}
const spawn = () => ({ x:-643.1, z:225, yaw:Math.PI })
const parked = () => ({ x:-646.3, z:228.6, yaw:Math.PI })
const forward = (yaw:number) => point(Math.sin(yaw), -Math.cos(yaw))
const approach = (v:number,end:number,step:number) => v+clamp(end-v,-step,step)
export const deltaAngle = (a:number,b:number) => Math.atan2(Math.sin(b-a),Math.cos(b-a))
export function formatTime(t:number) {
  return `${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,'0')}`
}

// Clockwise rectangular cruising routes, on the right side of each street.
function makeTraffic() {
  return towns.flatMap(({xs,zs},town) => {
    const x=xs[0]+2.8,z=zs[0]+2.8, w=xs.at(-1)!-x-2.8,d=zs.at(-1)!-z-2.8
    const length=2*(w+d)
    const pose=(n:number):Pose=> {
      if(n<w) return {x:x+n,z,yaw:Math.PI/2}
      if(n<w+d) return {x:x+w,z:z+n-w,yaw:Math.PI}
      if(n<w*2+d) return {x:x+2*w+d-n,z:z+d,yaw:-Math.PI/2}
      return {x,z:z+length-n,yaw:0}
    }
    return Array.from({length:6},(_,i)=>{
      const n=length*(i+.3)/6
      return { ...pose(n), n, pose, length, pace:8+town*.6 }
    })
  })
}

function overlaps(p:Point,car:Pose,r:number) {
  const dx=p.x-car.x,dz=p.z-car.z, c=Math.cos(car.yaw),s=Math.sin(car.yaw)
  return Math.abs(dx*c+dz*s)<1+r && Math.abs(dx*s-dz*c)<2.23+r
}

export class Game {
  human=spawn()
  car=parked()
  traffic=makeTraffic()
  driving=false
  speed=0
  walking=0
  steering=0
  height=0
  vertical=0
  yaw=Math.PI+.06
  pitch=.145
  orbit=0
  next=0
  started=false
  elapsed=0
  best=0
  paint=0
  message=''
  messageLeft=0
  get focus() { return this.driving ? this.car : this.human }
  get finished() {return this.next===stops.length}
  get canEnter() {return !this.driving && distance(this.human,this.car)<5.6 && this.height===0}
  get target() {return !this.driving ? this.car : stops[this.next]}

  notify(text:string){this.message=text; this.messageLeft=2.6}
  jump(){
    if (!this.driving && this.height===0) this.vertical=5.2
  }
  recover(){
    this.car=parked(); this.human=spawn(); this.speed=this.height=this.vertical=this.walking=this.steering=0
    this.yaw=Math.PI+.06; this.pitch=.145; this.orbit=0; this.driving=false
    this.notify('Back at Playa Sol')
  }
  restart(){
    this.recover(); this.next=this.elapsed=0; this.started=false
    this.notify('New run • Enter the coupe to start')
  }
  interact(){
    if (!this.driving) {
      if (!this.canEnter) {this.notify('Move closer to your coupe'); return}
      this.driving=true; this.yaw=this.car.yaw; this.pitch=.22; this.orbit=0
      this.walking=this.height=this.vertical=0
      if (!this.started) {this.started=true; this.notify('Island Run • Follow the gold route')}
      return
    }
    if (Math.abs(this.speed)>2) {this.notify('Brake to a stop before exiting');return}
    const {x,z,yaw}=this.car
    for (const side of [-1,1]) {
      const p={x:x+1.85*side*Math.cos(yaw),z:z+1.85*side*Math.sin(yaw),yaw}
      if (blocked(p.x,p.z,.32) || this.traffic.some(t=>overlaps(p,t,.4))) continue
      this.human=p; this.driving=false; this.speed=this.steering=0; this.pitch=.145
      this.messageLeft=0
      return
    }
    this.notify('Find space beside the doors')
  }
  look(dx:number,dy:number){
    this.yaw+=dx; this.pitch=clamp(this.pitch+dy,-.10,.82); this.orbit=1.4
  }
  step(input:Input,dt:number){
    this.messageLeft=Math.max(0,this.messageLeft-dt)
    this.orbit=Math.max(0,this.orbit-dt)
    if (this.started && !this.finished) this.elapsed+=dt
    for (const t of this.traffic) {
      const n=(t.n+t.pace*dt)%t.length, p=t.pose(n)
      const ahead=t.pose((n+4)%t.length)
      if (distance(ahead,this.car)<5 || (!this.driving && distance(ahead,this.human)<4.2)) continue
      if (this.traffic.some(other=>other!==t && distance(ahead,other)<4.6)) continue
      t.n=n; Object.assign(t,p)
    }
    if (this.driving) this.drive(input,dt)
    else this.walk(input,dt)
    if (this.driving && !this.finished && distance(this.car,stops[this.next])<11) {
      const place=stops[this.next++].name
      if(this.finished) {
        this.best=this.best?Math.min(this.elapsed,this.best):this.elapsed
        this.notify(`Run complete • ${formatTime(this.elapsed)} • Free roam`)
      } else this.notify(`${place}  ✓   +$250`)
    }
  }
  private walk(input:Input,dt:number){
    const {human:p,yaw}=this, f=forward(yaw)
    const magnitude=Math.hypot(input.steer,input.throttle)
    const velocity=(input.sprint?7.6:3.5)/Math.max(1,magnitude)
    const dx=(f.x*input.throttle-f.z*input.steer)*velocity
    const dz=(f.z*input.throttle+f.x*input.steer)*velocity
    const clear=(x:number,z:number)=>!blocked(x,z,.3) && !overlaps({x,z},this.car,.27)
      && !this.traffic.some(t=>overlaps({x,z},t,.27))
    let moved=false
    if (dx && clear(p.x+dx*dt,p.z)) {p.x+=dx*dt; moved=true}
    if (dz && clear(p.x,p.z+dz*dt)) {p.z+=dz*dt; moved=true}
    this.walking=moved?velocity*magnitude:0
    if (magnitude>.02) p.yaw+=deltaAngle(p.yaw,Math.atan2(dx,-dz))*(1-Math.exp(-16*dt))
    this.vertical-=14*dt; this.height=Math.max(0,this.height+this.vertical*dt)
    if(!this.height) this.vertical=0
  }
  private drive(input:Input,dt:number){
    const car=this.car
    const offroad=nearestRoad(car).dist>7
    if (input.brake) this.speed=approach(this.speed,0,23*dt)
    else if(input.throttle) {
      const braking=input.throttle*this.speed<0
      this.speed=approach(this.speed,input.throttle*(input.throttle>0?42:13),dt*(braking?19:10))
    } else this.speed=approach(this.speed,0,dt*3)
    if(offroad && Math.abs(this.speed)>14) this.speed=approach(this.speed,Math.sign(this.speed)*14,dt*20)
    this.steering=approach(this.steering,input.steer,5*dt)
    const yaw=car.yaw+this.steering*clamp(this.speed/6,-1,1)*dt*(2.1-Math.abs(this.speed)*.019)
    const f=forward(yaw), x=car.x+f.x*this.speed*dt, z=car.z+f.z*this.speed*dt
    const hit=[-1.22,0,1.22].some(i=>{
      const p=point(x+f.x*i,z+f.z*i)
      return blocked(p.x,p.z,1.02) || this.traffic.some(t=>overlaps(p,t,1))
    })
    if(hit) {
      if (Math.abs(this.speed)>7) this.notify('Road blocked • Reverse or recover')
      this.speed*=-.16
    } else Object.assign(car,{x,z,yaw})
    if (!this.orbit) this.yaw+=deltaAngle(this.yaw,car.yaw)*(1-Math.exp(-7*dt))
  }
}