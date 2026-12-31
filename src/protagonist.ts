import * as T from 'three'

const { sin, cos, PI } = Math
const mix = T.MathUtils.lerp
const smooth = T.MathUtils.smoothstep
type Point = [number, number, number]
type Ring = [y: number, width: number, depth: number, z?: number, x?: number]

// Tileable twill. Non-textile parts sample the same neutral texel throughout.
function twill() {
  const pixels = new Uint8Array(128 * 128 * 4)
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const warp = (x + y) % 8 < 5
      const thread = cos((warp ? x : y) * PI / 2)
      const grain = (x * 37 + y * 17 + x * y * 13) % 17
      const value = 225 + 13 * thread + grain - (warp ? 0 : 16)
      pixels.set([value, value, value, 255], (128 * y + x) * 4)
    }
  }
  const map = new T.DataTexture(pixels, 128, 128)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

export function protagonist() {
  const root = new T.Group()
  const bones: T.Bone[] = []
  function joint(parent: T.Object3D, name: string, x: number, y: number, z = 0) {
    const bone = new T.Bone()
    bone.name = name
    bone.position.set(x, y, z)
    parent.add(bone)
    bones.push(bone)
    return bone
  }

  const pelvis = joint(root, 'Pelvis', 0, .94)
  const spine = joint(pelvis, 'Chest', 0, .04)
  const neck = joint(spine, 'Neck', 0, .515, -.016)
  const head = joint(neck, 'Head', 0, .157, -.012)
  const limbs = [-1, 1].map(s => {
    const thigh = joint(pelvis, `Thigh${s}`, s * .096, 0)
    const shin = joint(thigh, `Shin${s}`, 0, -.43)
    const foot = joint(shin, `Foot${s}`, 0, -.42)
    const arm = joint(spine, `Arm${s}`, s * .206, .422)
    const elbow = joint(arm, `Elbow${s}`, 0, -.305)
    const hand = joint(elbow, `Hand${s}`, 0, -.262)
    return { s, thigh, shin, foot, arm, elbow, hand }
  })
  root.updateMatrixWorld(true)

  const positions: number[] = [], colors: number[] = [], faces: number[] = []
  const indices: number[] = [], weights: number[] = [], uv: number[] = []
  const point = new T.Vector3()
  const tint = new T.Color()

  // Bake every piece in bind space. Continuous sleeves of skin or cloth blend
  // into the next bone across a short band around the hinge.
  function append(bone: T.Bone, geo: T.BufferGeometry, color: number, cloth = false, next?: T.Bone) {
    const offset = positions.length / 3
    const a = bones.indexOf(bone), b = next ? bones.indexOf(next) : a
    const pos = geo.getAttribute('position'), tex = geo.getAttribute('uv')
    tint.setHex(color)
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos, i)
      const blend = next ? smooth(next.position.y - point.y, -.066, .066) : 0
      point.applyMatrix4(bone.matrixWorld)
      positions.push(point.x, point.y, point.z)
      indices.push(a, b, 0, 0)
      weights.push(1 - blend, blend, 0, 0)
      colors.push(tint.r, tint.g, tint.b)
      if (cloth) uv.push(tex.getX(i), tex.getY(i))
      else uv.push(.004, .004)
    }
    const index = geo.index!
    for (let i = 0; i < index.count; i++) faces.push(offset + index.getX(i))
    geo.dispose()
  }

  function oval(bone: T.Bone, color: number, center: Point, radii: Point, tilt = 0, segments = 12) {
    const shape = new T.SphereGeometry(1, segments, Math.max(6, segments / 2))
    append(bone, shape.scale(...radii).rotateZ(tilt).translate(...center), color)
  }

  function cord(bone: T.Bone, color: number, radius: number, path: Point[]) {
    const curve = new T.CatmullRomCurve3(path.map(p => new T.Vector3(...p)))
    append(bone, new T.TubeGeometry(curve, path.length * 3, radius, 6), color)
  }

  // Ascending elliptical sections, with diagonal wrinkles that taper away
  // at the edges. Duplicate the UV seam on the inward/front meridian.
  function shell(bone: T.Bone, color: number, rows: Ring[], fold = 0, next?: T.Bone) {
    const xyz: number[] = [], st: number[] = [], tris: number[] = []
    const n = 32
    const repeats = Math.max(1, Math.round(Math.max(...rows.map(r => r[1])) * 32))
    rows.forEach(([y, w, d, z = 0, x = 0], i) => {
      const envelope = sin(PI * i / (rows.length - 1))
      for (let j = 0; j <= n; j++) {
        const angle = PI * (2 * j / n - 1)
        const ripple = envelope * fold * (sin(4 * angle + y * 34) + .55 * cos(7 * angle - y * 19))
        xyz.push(x + w * sin(angle) * (1 + ripple), y + ripple * .16, z + d * cos(angle) * (1 + ripple))
        st.push(j / n * repeats, y * 6)
        const k = i * (n + 1) + j
        if (i && j) tris.push(k - n - 2, k - n - 1, k, k - n - 2, k, k - 1)
      }
    })
    for (let j = 1, k = (rows.length - 1) * (n + 1); j < n - 1; j++) {
      tris.push(0, j + 1, j, k, k + j, k + j + 1)
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(st, 2))
    geo.setIndex(tris)
    append(bone, geo, color, fold !== 0, next)
  }

  const skin = 0xb97450, shade = 0x955338, hair = 0x231a19
  const navy = 0x28394b, seam = 0x44566a, cream = 0xffedcf
  const teal = 0x137874, deep = 0x10474b, saffron = 0xf69d43
  oval(pelvis, navy, [0, -.033, .006], [.174, .115, .121], 0, 24)
  shell(spine, teal, [
    [-.111,.201,.16],[-.09,.203,.168],[-.055,.201,.165],[-.02,.193,.155],
    [.012,.179,.133],[.033,.187,.137],[.052,.175,.128],[.088,.18,.134],
    [.12,.172,.123],[.16,.174,.126],[.21,.185,.136],[.29,.207,.144,-.005],
    [.35,.223,.148,-.008],[.4,.233,.136],[.444,.23,.117],[.48,.18,.098],[.505,.081,.076],
  ], .039)
  // Contrast shoulder yoke, inset piping, ribbed collar and front placket.
  shell(spine, deep, [[.369,.236,.155,-.005],[.414,.247,.144],[.458,.235,.123],[.486,.176,.106],[.517,.082,.08]], .014)
  shell(spine, saffron, [[.37,.238,.158,-.005],[.381,.241,.156,-.004]])
  shell(spine, cream, [[.384,.242,.155,-.004],[.388,.243,.154,-.004]])
  shell(neck, skin, [[-.04,.076,.079],[.03,.066,.07],[.101,.06,.066]])
  shell(spine, deep, [[.49,.113,.104,-.014],[.518,.094,.095,-.016],[.54,.089,.086,-.016]], .01)
  shell(spine, saffron, [[.529,.094,.091,-.016],[.534,.093,.09,-.016]])
  cord(spine, deep, .013, [[0,.5,-.112],[0,.43,-.142],[0,.365,-.16],[0,.326,-.16]])
  for (const y of [.355,.404,.454]) oval(spine, cream, [0,y,-.174 + (y-.355)*.27], [.005,.005,.003])

  // Tapered jaw, cheek planes, brow ridge and swept curls over a close fade.
  shell(head, skin, [
    [-.119,.027,.035,-.055],[-.109,.049,.059,-.039],[-.084,.071,.078,-.019],
    [-.052,.081,.092,-.007],[-.025,.087,.1],[-.004,.086,.096,.002],
    [.016,.089,.105],[.054,.09,.105,.004],[.093,.076,.09,.01],[.12,.04,.056,.012],
  ])
  shell(head, hair, [[-.063,.063,.04,.059],[-.028,.083,.066,.044],[.027,.093,.09,.022],
    [.061,.095,.111,.004],[.098,.083,.098,.008],[.127,.055,.07],[.137,.025,.041]])
  for (let i = 0; i < 68; i++) {
    const a = i * 2.39996, h = (i + .5) / 68, r = Math.sqrt(1 - h * h)
    const bulk = .015 + .006 * sin(i * 17) + .006 * h
    oval(head, [hair,0x312422,0x281e1b][i % 3],
      [.086*r*sin(a) + .013*h,.061+.074*h+.006*sin(a),.104*r*cos(a)-.012*h],
      [bulk,bulk*1.12,bulk*1.27], -.45, 8)
  }
  shell(head, skin, [[-.046,.012,.012,-.1],[-.036,.016,.019,-.106],[-.021,.011,.016,-.102],[.015,.008,.009,-.098]])
  cord(head, 0x783c34, .003, [[-.026,-.065,-.092],[0,-.064,-.102],[.026,-.065,-.092]])
  oval(head, 0xa05042, [0,-.069,-.098], [.02,.005,.005])
  for (const { s, thigh, shin, foot, arm, elbow, hand } of limbs) {
    oval(head, skin, [s*.085,-.024,.005], [.014,.03,.018], s*.14)
    oval(head, shade, [s*.096,-.023,.002], [.005,.018,.011])
    oval(head, hair, [s*.083,.021,-.026], [.009,.037,.019], s*.1)
    oval(head, shade, [s*.014,-.04,-.109], [.007,.005,.008])
    oval(head, 0xeee1cc, [s*.034,-.008,-.088], [.017,.0065,.008], -s*.08)
    oval(head, 0x301e18, [s*.033,-.008,-.096], [.006,.006,.0025])
    oval(head, cream, [s*.033+.002,-.006,-.098], [.0015,.0015,.001])
    cord(head, shade, .002, [[s*.017,-.009,-.096],[s*.034,-.002,-.096],[s*.052,-.006,-.082]])
    cord(head, hair, .004, [[s*.015,.011,-.104],[s*.04,.017,-.096],[s*.061,.012,-.077]])

    shell(arm, skin, [
      [-.579,.026,.028],[-.546,.029,.035],[-.49,.033,.039],[-.408,.046,.052],
      [-.36,.048,.055],[-.327,.043,.05],[-.305,.043,.05,.005],[-.28,.043,.049],
      [-.241,.052,.058],[-.18,.059,.068],[-.105,.061,.072],[-.05,.055,.06],
    ], 0, elbow)
    shell(arm, teal, [[-.203,.078,.085],[-.183,.08,.089],[-.156,.076,.086],[-.116,.08,.094],
      [-.065,.081,.102],[0,.072,.097],[.031,.06,.082],[.05,.039,.055],[.058,.018,.021]], .034)
    shell(arm, deep, [[-.212,.079,.086],[-.182,.083,.092]])
    shell(arm, saffron, [[-.206,.081,.089],[-.199,.082,.091]])
    if (s === 1) {
      shell(elbow, navy, [[-.25,.035,.04],[-.219,.037,.042]])
      oval(elbow, seam, [.034,-.235,0], [.01,.022,.022])
      oval(elbow, 0x12242b, [.04,-.235,0], [.007,.018,.018])
    }
    oval(hand, skin, [0,-.044,0], [.026,.061,.042])
    oval(hand, skin, [-s*.017,-.057,-.039], [.014,.043,.014], -s*.34)
    for (let j = 0; j < 4; j++) {
      const length = [.04,.044,.041,.033][j]
      oval(hand, skin, [-s*.006,-.084-length*.68,(j-1.5)*.019], [.012,length,.01], -s*.23, 8)
    }

    shell(thigh, navy, [
      [-.825,.061,.068],[-.797,.064,.07],[-.772,.071,.076],[-.748,.062,.066],
      [-.714,.068,.073],[-.672,.064,.075,.006],[-.599,.073,.087,.014],
      [-.543,.075,.089,.012],[-.496,.068,.078],[-.469,.075,.082],[-.447,.069,.08,-.006],
      [-.43,.074,.086,-.007],[-.407,.072,.082,-.005],[-.379,.079,.089],[-.342,.078,.09],
      [-.28,.083,.097],[-.19,.092,.112],[-.105,.098,.126],[-.035,.101,.13],[.036,.085,.105],
    ], .052, shin)
    cord(thigh, seam, .002, [[s*.098,-.066,0],[s*.09,-.217,0],[s*.078,-.335,0]])
    cord(thigh, seam, .0025, [[-s*.056,-.075,.119],[0,-.158,.124],[s*.057,-.11,.104]])
    shell(shin, seam, [[-.405,.063,.069],[-.376,.068,.075]], .023)
    shell(foot, deep, [[-.083,.055,.134,-.065],[-.054,.056,.139,-.066],[-.03,.052,.13,-.061],
      [-.014,.05,.096,-.031],[.018,.048,.069,.001],[.041,.046,.058,.007]])
    shell(foot, cream, [[-.106,.055,.139,-.066],[-.092,.059,.145,-.067],[-.074,.058,.144,-.067]])
    shell(foot, 0x242627, [[-.11,.054,.136,-.066],[-.104,.056,.141,-.066]])
    cord(foot, saffron, .006, [[s*.048,.013,.019],[s*.055,-.049,-.04],[s*.047,-.054,-.134]])
    for (let j = 0; j < 4; j++) {
      const y = .014-j*.014, z = -.064-j*.022
      cord(foot, cream, .003, [[-.032,y-.012,z],[0,y,z-.007],[.032,y-.012,z]])
    }
  }

  const geometry = new T.BufferGeometry()
  geometry.setIndex(faces)
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('skinIndex', new T.Uint16BufferAttribute(indices, 4))
  geometry.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
  geometry.computeVertexNormals()
  const material = new T.MeshStandardMaterial({ vertexColors: true, map: twill(), roughness: .83 })
  const mesh = new T.SkinnedMesh(geometry, material)
  root.add(mesh)
  mesh.bind(new T.Skeleton(bones))
  mesh.castShadow = mesh.receiveShadow = true
  // Covers the extended stroke as well as standing, without a per-frame vertex scan.
  mesh.boundingSphere = new T.Sphere(new T.Vector3(0, .32, 0), 2.25)

  let stride = 0, stroke = 0, movement = 0, run = 0, air = 0, swim = 0, drive = 0
  let previousHeight = 0, landing = 0
  const anchor = new T.Vector3()
  const sole = new T.Vector3()
  function animate(speed: number, height: number, t: number, dt: number, swimming: boolean): void {
    const step = Math.max(0, dt)
    const ease = 1 - Math.exp(-12 * step)
    const pace = Math.abs(speed)
    const breath = sin(2.5 * t)
    movement = mix(movement, smooth(pace, 0, 1.5), ease)
    run = mix(run, smooth(pace, 3.5, 7.6), ease)
    air = mix(air, smooth(height, 0, .29), 1 - Math.exp(-23 * step))
    if (previousHeight > 0 && height <= 0 && !swimming) landing = 1
    previousHeight = height
    landing *= Math.exp(-13 * step)
    swim = mix(swim, swimming ? 1 : 0, ease)
    drive = mix(drive, swimming ? smooth(pace, .05, 1.65) : 0, ease)
    stride = (stride + step * movement * (1 - .75*air) * Math.min(12.8, 5.6 + pace*1.02)) % (2*PI)
    stroke = (stroke + step * (.61 + .23*drive)) % 1
    const cycle = stroke * 2 * PI
    const gait = movement * (1-air)
    const bob = -cos(2*stride) * gait * (.023+.021*run)
    const tilt = -.027 - gait*(.06+.19*run) - .14*air - .13*landing + .012*breath
    const waterTilt = -.23 - drive*(.91 + .085*cos(cycle))
    pelvis.rotation.set(0, (1-swim)*.12*gait*cos(stride), (1-swim)*.026*gait*sin(stride))
    spine.rotation.set(mix(tilt,waterTilt,swim), -.26*gait*cos(stride)*(1-swim), .018*sin(t*1.6)*(1-drive))
    neck.rotation.set(-spine.rotation.x*.93, -.42*spine.rotation.y + .055*sin(t*.96), -.5*spine.rotation.z)
    // Solve for the head centre rather than guessing a hip depth as the
    // swimmer pitches from vertical sculling to a nearly prone glide.
    anchor.copy(head.position).applyQuaternion(neck.quaternion).add(neck.position)
      .applyQuaternion(spine.quaternion).add(spine.position).applyQuaternion(pelvis.quaternion)
    const landY = .937 + bob - gait*(.044+.052*run) - .071*landing + .003*breath
    const waterY = .143 + .018*sin(cycle) - anchor.y
    pelvis.position.set(.025*gait*sin(stride)*(1-swim), swimming ? waterY : landY, swimming ? -anchor.z*.57 : 0)

    // Breaststroke: glide, outsweep, catch, fold underneath, shoot forward.
    // The heels recover during the pull and whip together after the hands extend.
    const pull = smooth(stroke,.12,.49) - smooth(stroke,.57,.84)
    const catchArm = smooth(stroke,.29,.55) - smooth(stroke,.63,.83)
    const kick = smooth(stroke,.39,.68) - smooth(stroke,.71,.94)
    const spread = smooth(stroke,.53,.76) - smooth(stroke,.78,.97)
    let lowest = Infinity
    for (const { s, thigh, shin, foot, arm, elbow, hand } of limbs) {
      const swing = s*cos(stride), lift = Math.max(0,-s*sin(stride))
      const knee = .12 + gait*(.13 + lift*(.68+.81*run)) + .47*landing
      const hip = .5*knee + gait*swing*(.49+.31*run)
      const scull = s*sin(cycle*2)
      const swimHip = mix(.57+.35*s*sin(cycle), waterTilt+.61*kick, drive)
      const swimKnee = mix(-.85-.49*s*cos(cycle), -.09-1.46*kick, drive)
      thigh.rotation.set(mix(mix(hip,.53+s*.49,air),swimHip,swim), s*swim*.26*spread,
        s*mix(.021,.32*(1-drive)+.42*spread*drive,swim), 'XZY')
      shin.rotation.x = mix(mix(-knee,-1.02+s*.22,air),swimKnee,swim)
      foot.rotation.x = mix(mix(knee-hip-.48*lift*gait,-.43,air), -.65+.52*kick*drive, swim)
      if (!swimming) {
        for (let end = -1; end <= 1; end += 2) {
          sole.set(0, -.11, -.066 + .136*end).applyQuaternion(foot.quaternion).add(foot.position)
            .applyQuaternion(shin.quaternion).add(shin.position).applyQuaternion(thigh.quaternion)
            .add(thigh.position).applyQuaternion(pelvis.quaternion)
          lowest = Math.min(lowest, sole.y)
        }
      }

      const pump = .23+.78*run+.13*gait
      const shoulder = -pump*.56 - swing*gait*(.54+.38*run) + .027*breath
      const sweep = mix(1.05+.34*scull, 3.22-1.95*pull+.43*catchArm, drive)
      const reach = mix(.49+.32*s*cos(cycle*2), .12+.34*catchArm, drive)
      arm.rotation.set(mix(mix(shoulder,-.26-s*.48,air),reach,swim), 0,
        s*mix(.107+.04*gait+.49*air,sweep,swim), 'ZXY')
      elbow.rotation.set(mix(mix(pump+.16*gait*(1-swing),1.04,air),.89*(1-drive),swim),
        0, s*swim*mix(.18,2.24*catchArm,drive))
      hand.rotation.set(-.09-.23*swim*catchArm,s*swim*(.47*scull*(1-drive)+.36*pull*drive),-s*.08)
    }
    if (!swimming) {
      const flight = run * Math.max(0, landY + lowest)
      pelvis.position.y = mix(.002 - lowest + flight, landY, Math.max(air, swim))
    }
  }
  animate(0, 0, 0, 0, false)
  return { root, animate }
}