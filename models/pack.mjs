// bob eval models/target.pipe --scene --out target.obj && node models/pack.mjs target.obj
import fs from 'node:fs'
const vertices = [],
  groups = [[], [], []]
let group
for (const line of fs.readFileSync(process.argv[2], 'utf8').split('\n')) {
  const [k, ...items] = line.split(' ')
  if (k === 'o') group = groups[items[0] === 'crown' ? 1 : items[0] === 'cap' ? 2 : 0]
  if (k === 'v') {
    const [x, y, z] = items.map(Number)
    vertices.push(...[x, z, -y].map((v) => Math.round(v * 10000)))
  }
  if (k === 'f')
    for (let i = 2; i < items.length; i++) group.push(items[0] - 1, items[i - 1] - 1, items[i] - 1)
}
fs.writeFileSync(
  'models/target.bin',
  new Int16Array([vertices.length, ...groups.map((g) => g.length), ...vertices, ...groups.flat()]),
)
