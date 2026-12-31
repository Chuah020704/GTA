export type Point = { x: number; z: number }
export const point = (x: number, z: number): Point => ({ x, z })
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(x, b))
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export function randomSequence(seed: number) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
}

// Natural Earth, 1:10m Mauritius main island. Compressed to a two-kilometre trip.
export const coast = [
  [901,-103],[888,-11],[874,94],[835,213],[822,272],[848,331],[756,364],[651,443],
  [599,536],[625,601],[625,628],[638,661],[651,680],[638,720],[612,727],[585,727],
  [572,733],[520,825],[493,865],[441,898],[139,997],[-164,1043],[-282,1036],
  [-453,977],[-545,970],[-624,1003],[-834,812],[-886,759],[-899,707],[-847,680],
  [-755,700],[-702,694],[-676,641],[-663,529],[-663,489],[-702,470],[-676,378],
  [-676,160],[-650,42],[-624,-24],[-545,-195],[-518,-222],[-505,-235],[-426,-307],
  [-387,-321],[-308,-347],[-282,-360],[-216,-426],[-203,-498],[-203,-571],
  [-150,-676],[-98,-814],[-85,-854],[-58,-880],[33,-959],[60,-973],[112,-973],
  [125,-986],[152,-1012],[165,-1045],[204,-1058],[270,-1045],[428,-999],[467,-973],
  [493,-933],[467,-867],[480,-828],[507,-788],[533,-722],[572,-670],[585,-623],
  [599,-597],[612,-597],[651,-604],[664,-597],[717,-564],[717,-538],[704,-413],
  [743,-373],[769,-340],[809,-235],[874,-149],
].map(([x,z]) => point(x,z))

// Signed distance to the beach. Positive on land. Shared by rendering and physics.
const edges = coast.map((a,i) => {
  const b = coast[(i+1)%coast.length], dx = b.x-a.x, dz = b.z-a.z
  return { a, b, dx, dz, inverse: 1/(dx*dx+dz*dz) }
})
export function shore(x: number, z: number) {
  let inside = false, min = Infinity
  for (const {a,b,dx,dz,inverse} of edges) {
    const u=x-a.x, v=z-a.z
    if ((a.z>z)!==(b.z>z) && u < dx*v/dz) inside = !inside
    const t = clamp((u*dx+v*dz)*inverse,0,1)
    min = Math.min(min, (u-dx*t)**2 + (v-dz*t)**2)
  }
  return Math.sqrt(min)*(inside ? 1 : -1)
}

export type Town = { name: string; region: string; xs: number[]; zs: number[] }
export const towns: Town[] = [
  { name: 'Flic en Flac', region: 'West Coast', xs: [-642,-548,-454,-360], zs: [100,190,280,370,460] },
  { name: 'Curepipe', region: 'Central Plateau', xs: [-360,-260,-160,-60,40], zs: [10,100,190,280,370,460] },
  { name: 'Mahébourg', region: 'South-East Port', xs: [-548,-360,-160,40,240,440], zs: [650,810] },
  { name: 'Port Louis', region: 'Capital & Harbour', xs: [-160,-60,40,140,240], zs: [-510,-400,-290,-180] },
  { name: 'Grand Baie', region: 'Northern Lagoon', xs: [40,240,410], zs: [-850,-680] },
  { name: 'Belle Mare', region: 'East Coast', xs: [440,550,660,770], zs: [-180,-60,60,190,295] },
]
export function district(p: Point): string {
  if (p.z < -875 && p.x > 80 && p.x < 330) return 'Cap Malheureux'
  if (p.z < -590) return 'Grand Baie'
  if (p.x < -595 && p.z > 560) return 'Le Morne'
  if (p.z > 550) return 'Mahébourg'
  if (p.x > 375) return 'Belle Mare'
  if (p.z < -100 && p.x > -235) return 'Port Louis'
  if (p.x < -350 && p.z > 35) return 'Flic en Flac'
  if (p.z > -65 && p.x > -390 && p.x < 95) return 'Curepipe'
  return 'Black River Gorges'
}

export type Road = { a: Point; b: Point; vertical: boolean; length: number }
const nodes = new Map<string,Point>()
const graph = new Map<Point, Point[]>()
function junction(x: number,z: number) {
  const key = `${x}:${z}`
  if (!nodes.has(key)) {
    const p=point(x,z)
    nodes.set(key,p)
    graph.set(p,[])
  }
  return nodes.get(key)!
}
export const roads: Road[] = []
function connect(...path: Point[]) {
  for (let i=1;i<path.length;i++) {
    const a = path[i-1], b = path[i]
    if (graph.get(a)!.includes(b)) continue
    graph.get(a)!.push(b)
    graph.get(b)!.push(a)
    roads.push({a,b,vertical:a.x===b.x,length:distance(a,b)})
  }
}
for (const {xs,zs} of towns) {
  for (const x of xs) connect(...zs.map(z=>junction(x,z)))
  for (const z of zs) connect(...xs.map(x=>junction(x,z)))
}
for (const x of [-548,-360,-160,40]) connect(junction(x,460), junction(x,650))
for (const x of [-160,40]) connect(junction(x,-180),junction(x,10))
for (const x of [40,240]) connect(junction(x,-680),junction(x,-510))
connect(junction(-548,100),junction(-548,-100),junction(-360,-100),junction(-360,10))
connect(junction(240,-180),junction(440,-180))
connect(junction(40,190),junction(440,190))
connect(junction(440,295),junction(440,650))
connect(junction(410,-680),junction(410,-400),junction(240,-400))
export const intersections = Array.from(nodes.values())

export function nearestRoad(p: Point) {
  let d2=Infinity, road=roads[0], x=0, z=0
  for (const r of roads) {
    const u=clamp(p.x,Math.min(r.a.x,r.b.x),Math.max(r.a.x,r.b.x))
    const v=clamp(p.z,Math.min(r.a.z,r.b.z),Math.max(r.a.z,r.b.z))
    const ds=(p.x-u)**2+(p.z-v)**2
    if (ds<d2) {d2=ds; x=u; z=v; road=r}
  }
  return {x,z,road,dist:Math.sqrt(d2)}
}

// Dijkstra between projections on the street network, including partial streets.
export function route(from: Point,to: Point): Point[] {
  const s=nearestRoad(from), t=nearestRoad(to)
  if (s.road===t.road) return [from,s,t,to]
  const pending=new Set(intersections), costs=new Map<Point,number>(), prev=new Map<Point,Point>()
  const cost=(p:Point)=>costs.get(p)??Infinity
  for (const p of [s.road.a,s.road.b]) costs.set(p,distance(p,s))
  while (pending.size) {
    let u: Point | undefined
    for (const p of pending) if (!u || cost(u)>cost(p)) u=p
    if (!u || !isFinite(cost(u))) break
    pending.delete(u)
    for (const v of graph.get(u)!) {
      const alt=cost(u)+distance(u,v)
      if (alt<cost(v)) {costs.set(v,alt); prev.set(v,u)}
    }
  }
  const {a,b}=t.road
  let end: Point | undefined = cost(a)+distance(a,t)<cost(b)+distance(b,t) ? a:b
  const steps:Point[]=[]
  while (end) { steps.push(end); end=prev.get(end) }
  return [from,s,...steps.reverse(),t,to]
}

export function ground(x: number,z: number,beach=shore(x,z)) {
  if (beach<16) return Math.max(-5,(beach-16)*0.095)
  const peak=(cx:number,cz:number,r:number,h:number) => h*Math.max(0,1-((x-cx)**2+(z-cz)**2)/(r*r))**2
  const hills=peak(239,10,168,86)+peak(251,430,165,58)+peak(-339,-233,108,49)
    +peak(563,-396,114,68)+peak(-46,-683,65,33)+peak(222,904,78,21)+peak(-755,785,132,74)
  return hills*(1+0.06*Math.sin(x*.08)*Math.cos(z*.11)+0.03*Math.cos(x*.22+z*.14))
}

export function slope(x: number, z: number): number {
  const eps = 2.5
  return Math.hypot(ground(x + eps, z) - ground(x - eps, z), ground(x, z + eps) - ground(x, z - eps)) / (2 * eps)
}

export type Building = Point & { w:number; d:number; h:number; style:number }
export const buildings: Building[]=[]
export const palms: Point[]=[]
const rand=randomSequence(772)
for (const {xs,zs,name} of towns) {
  for (let i=1;i<xs.length;i++) for (let j=1;j<zs.length;j++) {
    const width=xs[i]-xs[i-1], depth=zs[j]-zs[j-1]
    const plaza = rand()<.13 && !(name==='Flic en Flac' && i===1)
    if (plaza) continue
    for (const sx of [1,-1]) for (const sz of [1,-1]) {
      const w=Math.min(width/2-15,21+rand()*13), d=Math.min(depth/2-15,20+rand()*13)
      const x=(sx>0?xs[i-1]:xs[i])+sx*(13+w/2), z=(sz>0?zs[j-1]:zs[j])+sz*(13+d/2)
      const tower=name==='Port Louis'||(name==='Flic en Flac' && j===4)||(name==='Curepipe' && i>=2 && i<=3 && j>=2 && j<=4)
      const coastal=name==='Grand Baie'||name==='Belle Mare'
      const h=4+3.3*Math.floor(tower ? 5+rand()**2*23 : name==='Mahébourg'?1+rand()*2 : coastal?1+rand()*3.5 : 2+rand()*5)
      buildings.push({x,z,w,d,h,style:Math.floor(rand()*6)})
    }
  }
}
for (const r of roads) {
  if (r.length>130 || r.length<60) continue
  const boulevard = r.a.x===-642 && r.vertical
  const count = boulevard ? 5 : 2
  for(let i=0;i<count;i++) for(const sign of [1,-1]) {
    const t=(i+.5)/count
    const offset=sign*(boulevard && sign===-1 ? 11.5 : 8.25)
    const x=r.a.x+(r.b.x-r.a.x)*t+(r.vertical?offset:0)
    const z=r.a.z+(r.b.z-r.a.z)*t+(r.vertical?0:offset)
    if (boulevard || rand()>.4) palms.push({x,z})
  }
}

export const lighthouse=point(234,-934)
export const chapel=point(150,-895)
export const harbour=point(-195,-345)
export type Landmark = Point & { name: string; kind: 'lighthouse' | 'chapel' | 'harbour' | 'peak' | 'beach' | 'reserve' }
export const landmarks: Landmark[] = [
  { ...chapel, name: 'Cap Malheureux Chapel', kind: 'chapel' },
  { ...lighthouse, name: 'Canonniers Lighthouse', kind: 'lighthouse' },
  { ...harbour, name: 'Port Louis Caudan Quay', kind: 'harbour' },
  { x: 239, z: 10, name: 'Pieter Both Summit', kind: 'peak' },
  { x: -755, z: 785, name: 'Le Morne Brabant', kind: 'peak' },
  { x: -660, z: 280, name: 'Flic en Flac Beach', kind: 'beach' },
  { x: 251, z: 430, name: 'Black River Reserve', kind: 'reserve' },
  { x: 855, z: 60, name: 'Belle Mare Lagoon', kind: 'beach' },
  { x: 490, z: 810, name: 'Mahébourg Waterfront', kind: 'harbour' },
]
export const obstacles=[...buildings, {...lighthouse,w:9,d:9,h:26}, {...chapel,w:11,d:15,h:11},
  ...palms.map(p=>({...p,w:.48,d:.48,h:6}))]
export const seaLevel = -1.57
export const offshoreLimit = 145
export const isWater = (p: Point) => shore(p.x,p.z)<0

export function blocked(x:number,z:number,radius:number,allowWater=false) {
  const limit = allowWater ? -offshoreLimit : 1
  return shore(x,z)<radius+limit || obstacles.some(b=>Math.abs(x-b.x)<b.w/2+radius && Math.abs(z-b.z)<b.d/2+radius)
}