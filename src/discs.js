// Name, speed, glide, turn, fade, mass (g), diameter (mm), rim width (mm), stock foil.
const molds = [
  ['Kestrel',12,5,-1,2,173,211,23,'#ff7d33'],
  ['Mistral',13,6,-2,2,169,210,24,'#8bdfff'],
  ['Ballast',14,4,0,4,175,212,25,'#fc525c'],
  ['Cirrus',11,6,-3,1,163,211,21,'#fff4eb'],
  ['Peregrine',13,5,-1,3,174,211,24,'#e5ff57'],
  ['Riptide',10,5,-4,1,165,213,20,'#23f7d1'],

  ['Meridian',8,5,-1,1,171,212,18,'#ffbf32'],
  ['Aspen',7,6,-2,1,167,211,17,'#ff72b5'],
  ['Summit',9,4,0,3,175,212,19,'#50caff'],
  ['Contour',7,5,0,2,173,213,17,'#bcf65d'],
  ['Monsoon',9,5,-3,1,168,210,19,'#ff563d'],
  ['Fjord',8,3,1,4,176,213,18,'#feffa4'],

  ['Horizon',5,5,0,1,177,217,14,'#fb6752'],
  ['Stream',5,6,-2,1,172,216,14,'#ffe63f'],
  ['Bedrock',5,4,0,3,179,218,15,'#a7e8ff'],
  ['Nimbus',4,5,-1,0,174,215,12,'#f6f1eb'],
  ['Saffron',5,4,-1,2,176,218,13,'#ff8826'],
  ['Timberline',6,5,-3,0,173,217,16,'#d0ff66'],

  ['Haven',4,3,0,1,174,213,11,'#ff9251'],
  ['Delta',4,4,-1,1,168,212,12,'#7cfcd3'],
  ['Cobalt',4,2,0,4,176,214,12,'#65b2ff'],
  ['Bracken',3,4,-2,0,170,213,10,'#fff585'],
  ['Slate',4,2,1,3,175,211,11,'#f85786'],
  ['Tundra',3,3,0,2,174,214,10,'#cfc6ff'],

  ['Robin',2,3,0,0,172,212,9,'#ff6049'],
  ['Echo',3,5,-1,0,165,211,10,'#d6ff53'],
  ['Lark',2,4,-1,1,171,213,9,'#ffb057'],
  ['Moraine',3,3,0,2,175,212,10,'#56e6ff'],
  ['Dawn',1,3,0,1,174,211,8,'#ff88ad'],
  ['Drift',2,5,-2,0,167,212,9,'#fff9db']
]
export const discs = molds.map(([name,speed,glide,turn,fade,grams,mm,width,color],i) => ({
  name, speed, glide, turn, fade, color,
  type: ['Distance','Fairway','Midrange','Approach','Putter'][Math.floor(i/6)],
  mass: grams * .001, diameter: mm * .001, rim: width * .001,
  // These coefficients factor in the measured dimensions of each virtual mold.
  inertia: grams * .001 * (mm * .0005) ** 2 * (.54 + .005 * width),
  drag: .095 - width * .00185 - glide * .0019,
  lift: .092 + glide * .009 - width * .0015
}))
export const techniques = [
  'Backhand','Forehand','Hyzer','Anhyzer','Overhand','Roller','Approach','Putt','Straddle','Jump putt'
]
