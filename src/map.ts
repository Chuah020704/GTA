import { buildings, coast, district, roads, route, towns, type Point } from './island.ts'
import { stops, type Game } from './game.ts'

export function drawMap(canvas:HTMLCanvasElement,g:Game,full=false){
  const c=canvas.getContext('2d')!, size=canvas.width
  const scale=size/(full?2280:205), center=full?{x:0,z:0}:g.focus
  const x=(p:Point)=>size/2+(p.x-center.x)*scale, y=(p:Point)=>size/2+(p.z-center.z)*scale
  const line=(path:Point[],color:string,width:number)=>{
    c.beginPath();path.forEach(p=>c.lineTo(x(p),y(p)));c.strokeStyle=color;c.lineWidth=width;c.stroke()
  }
  c.fillStyle='#226478';c.fillRect(0,0,size,size);c.lineJoin=c.lineCap='round'
  line([...coast,coast[0]],'#499097',scale*26);c.fillStyle='#273d3f';c.fill()
  c.strokeStyle='#8d8c71';c.lineWidth=scale*6;c.stroke()
  c.fillStyle='#19252c'
  for(const b of buildings) c.fillRect(x(b)-b.w*scale/2,y(b)-b.d*scale/2,b.w*scale,b.d*scale)
  for(const r of roads) line([r.a,r.b],'#839095',scale*11)
  if(!g.finished) {
    const path=route(g.car,stops[g.next])
    if(!g.driving) path.unshift(g.human)
    line(path,'#493a1d',full?12:13);line(path,'#ffc44e',full?7:8)
  }
  if (full){
    c.textAlign='center';c.textBaseline='middle'
    for (const {name,xs,zs} of towns){
      const p={x:(xs[0]+xs.at(-1)!)/2,z:(zs[0]+zs.at(-1)!)/2}
      c.font='bold 30px Barlow, sans-serif';c.lineWidth=10;c.strokeStyle='#132332';c.fillStyle='white'
      c.strokeText(name,x(p),y(p));c.fillText(name,x(p),y(p))
    }
  }
  for(let i=0;i<stops.length;i++){
    if(!full && i!==g.next) continue
    const p=stops[i]
    c.beginPath();c.arc(x(p),y(p),i===g.next?16:10,0,2*Math.PI)
    c.fillStyle=i===g.next?'#ffca50':i<g.next?'#67e1ba':'#182534';c.fill()
    c.strokeStyle='#fff';c.lineWidth=4;c.stroke()
  }
  if(!g.driving){
    c.save();c.translate(x(g.car),y(g.car));c.rotate(Math.PI/4);c.fillStyle='#ffbc40';c.fillRect(-10,-10,20,20);c.restore()
  }
  c.save();c.translate(x(g.focus),y(g.focus));c.rotate(g.yaw)
  c.beginPath();c.moveTo(0,-30);c.lineTo(19,20);c.lineTo(0,12);c.lineTo(-19,20);c.closePath()
  c.fillStyle='white';c.lineWidth=7;c.strokeStyle='#142025';c.stroke();c.fill();c.restore()
  c.textAlign='center';c.textBaseline='middle';c.fillStyle='#121e28';c.beginPath();c.arc(size/2,31,23,0,2*Math.PI);c.fill()
  c.font='bold 26px Barlow,sans-serif';c.fillStyle='white';c.fillText('N',size/2,31)
  if(!full) document.getElementById('district')!.textContent=district(g.focus)
}