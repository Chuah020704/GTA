import test from 'node:test'
import assert from 'node:assert/strict'
import {Game,stops,formatTime,deltaAngle} from '../src/game.ts'
import {roads,shore,route,ground,nearestRoad,blocked,buildings,distance} from '../src/island.ts'
import {deadzone} from '../src/controls.ts'

function advance(game,seconds,values={}) {
  const input={throttle:0,steer:0,sprint:false,brake:false,...values}
  for(let i=0;i<Math.round(seconds*90);i++)game.step(input,1/90)
}
test('island roads stay above water, clear of buildings and hills',()=>{
  for(const r of roads)for(let i=0;i<=20;i++){
    const x=r.a.x+(r.b.x-r.a.x)*i/20, z=r.a.z+(r.b.z-r.a.z)*i/20
    assert.ok(shore(x,z)>18);assert.equal(ground(x,z),0);assert.equal(blocked(x,z,5),false)
  }
  assert.ok(blocked(1024,0,.4));assert.ok(ground(239,10)>60)
})
test('all stops are reachable by the road network without cross-country segments',()=>{
  let p=new Game().car
  for(const stop of stops){
    const path=route(p,stop)
    assert.deepEqual(path[0],p);assert.deepEqual(path.at(-1),stop)
    for(let i=1;i<path.length;i++) {
      const a=path[i-1],b=path[i]
      assert.ok(distance(a,b)<6 || roads.some(r=>(r.a===a&&r.b===b)||(r.a===b&&r.b===a)) ||
        roads.some(r=>(a.road===r && [r.a,r.b].includes(b))||(b.road===r && [r.a,r.b].includes(a))))
      assert.ok(nearestRoad(b).dist<6)
    }
    p=stop
  }
})
test('diagonal movement is normalized; sprint, airborne state and landing work',()=>{
  const g=new Game(),start={...g.human}
  advance(g,.5,{steer:1,throttle:-1});assert.ok(Math.abs(distance(start,g.human)-1.75)<.01)
  const p={...g.human};advance(g,.5,{throttle:-1,sprint:true});assert.ok(distance(p,g.human)>3.5)
  g.jump();advance(g,.22);assert.ok(g.height>.5);g.interact();assert.ok(!g.driving)
  advance(g,.7);assert.equal(g.height,0);assert.ok(!g.canEnter)
})
test('walls stop a walking player; recovery puts both actors in a safe spot',()=>{
  const b=buildings[0],g=new Game();g.yaw=0;g.human={x:b.x,z:b.z+b.d/2+1,yaw:0}
  advance(g,2,{throttle:1,sprint:true});assert.ok(g.human.z>=b.z+b.d/2+.29)
  g.recover();assert.ok(g.canEnter);assert.ok(!blocked(g.car.x,g.car.z,2))
})
test('entry, acceleration, moving exit lock, stop, reverse, steering and safe exit',()=>{
  const g=new Game();g.interact();assert.ok(g.driving)
  advance(g,1.2,{throttle:1});assert.ok(g.speed>10);g.interact();assert.ok(g.driving)
  advance(g,1,{brake:true});assert.equal(g.speed,0)
  const yaw=g.car.yaw;advance(g,.4,{throttle:-1,steer:1});assert.ok(g.speed<0);assert.ok(g.car.yaw<yaw)
  advance(g,.5,{brake:true});g.interact();assert.ok(!g.driving);assert.ok(g.canEnter)
})
test('first gate is reachable with continuous forward input in live traffic',()=>{
  const g=new Game();g.interact();advance(g,6,{throttle:1});assert.equal(g.next,1)
})
test('the entire GPS course can be driven with steering and throttle alone on closed roads',()=>{
  const g=new Game();g.interact();g.traffic=[]
  for(const [i,goal] of stops.entries()){
    const path=route(g.car,goal).slice(1)
    for(let frame=0;frame<18000 && g.next===i;frame++){
      while(path.length>1 && distance(g.car,path[0])<5)path.shift()
      const waypoint=path[0]
      const angle=deltaAngle(g.car.yaw,Math.atan2(waypoint.x-g.car.x,g.car.z-waypoint.z))
      g.step({steer:Math.min(1,Math.max(-1,angle*3)),throttle:.18,brake:false},1/60)
    }
    assert.equal(g.next,i+1,goal.name)
  }
  assert.ok(g.finished)
})
test('stops require a car and correct order; free roam, recovery and replay keep the record',()=>{
  const g=new Game();Object.assign(g.human,stops[0]);advance(g,.1);assert.equal(g.next,0)
  g.recover();g.interact();Object.assign(g.car,stops[1]);advance(g,.1);assert.equal(g.next,0)
  for(const [i,s] of stops.entries()) {Object.assign(g.car,s);advance(g,.1);assert.equal(g.next,i+1)}
  const best=g.best;assert.ok(best>0);assert.ok(g.finished);assert.equal(g.target,undefined)
  advance(g,1);assert.equal(g.elapsed,best);g.recover();assert.ok(g.finished)
  g.restart();assert.equal(g.next,0);assert.equal(g.best,best);assert.equal(g.elapsed,0);assert.equal(formatTime(75.9),'1:15')
})
test('gamepad dead zone and camera limits',()=>{
  assert.equal(deadzone(.12),0);assert.equal(deadzone(-1),-1);assert.equal(deadzone(1),1)
  const g=new Game();g.look(1,10);assert.equal(g.pitch,.82);g.look(-1,-10);assert.equal(g.pitch,-.1)
})