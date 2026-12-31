import { buildings, distance, point } from './island.ts'

export const room = {
  halfWidth: 6, halfDepth: 5, margin: 1.15, // 80 cm of fixtures plus player clearance
  exit: point(0, 4.5), counter: point(0, -3), radius: 1.6,
}
export const interactionRadius = 2.5

// Anchor to the west wall of an existing street-front building, not its centre.
function entrance(name: string, kind: 'shop' | 'plant', streetX: number, nearZ: number) {
  const anchor = point(streetX + 26, nearZ)
  const building = buildings
    .filter(b => Math.abs(b.x - b.w / 2 - streetX - 13) < 0.01)
    .sort((a, b) => distance(a, anchor) - distance(b, anchor))[0]!
  return { name, kind, building, x: building.x - building.w / 2 - 2, z: building.z }
}

export const places = [
  entrance('Flic en Flac Fruit Bar', 'shop', -642, 215),
  entrance('West Coast Power Plant', 'plant', -642, 253),
  entrance('Curepipe Tea Room', 'shop', -360, 306),
  entrance('Mahébourg Market', 'shop', -160, 675),
  entrance('Caudan Power Plant', 'plant', -160, -375),
  entrance('Grand Baie Grocer', 'shop', 40, -823),
  entrance('Belle Mare Power Plant', 'plant', 440, 86),
  entrance('Lagoon Café', 'shop', 440, 32),
]

export type Place = typeof places[number]

export const strangers = [
  { name: 'Asha', x: -652, z: 237, yaw: Math.PI / 2, line: 'Try the fruit bar across Coastal Road for a faster sprint.' },
  { name: 'Dev', x: -631, z: 242, yaw: -Math.PI / 2, line: 'The power plant has a grid monitor at the back.' },
  { name: 'Mira', x: 450, z: 48, yaw: -Math.PI / 2, line: 'The lagoon is open all the way to the reef. Even cars float!' },
  { name: 'Ravi', x: -150, z: -360, yaw: -Math.PI / 2, line: 'Stopped traffic can give you a ride. Approach from the side.' },
]