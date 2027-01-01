// The walkable town's doors and delivery orders. Pure data plus the rules, so the tests can check every direction against the layout.
// Metres. North (the mountain) is -z, east is +x. Two streets cross at 0,0; the courier's scooter is at the south end.
// face: which way you look when you come OUT of the door.
export const COURIER = { x: 3.6, z: 27 }
export const START = { x: .6, z: 30, yaw: Math.PI }
export const DOORS = [
  { id: 'blue', x: -28, z: 7, face: 'n', color: '#2f6fd0', right: ['终于来了！面都凉了！', 'Zhōngyú lái le! Miàn dōu liáng le!', 'Finally! The noodles are cold!'], who: 'auntie' },
  { id: 'red', x: -10.5, z: 7, face: 'n', color: '#c8342b', right: ['我没点外卖。算了，给我吧。', 'Wǒ méi diǎn wàimài. Suàn le, gěi wǒ ba.', 'I didn’t order anything. Whatever, give it here.'], who: 'dude' },
  { id: 'left', x: 10.5, z: -7, face: 's', color: '#6b4f3a', right: ['谢谢。别告诉雷总我在吃东西。', 'Xièxie. Bié gàosu Léi zǒng wǒ zài chī dōngxi.', 'Thanks. Don’t tell Boss Lei I’m eating.'], who: 'girl' },
  { id: 'right', x: 33, z: -7, face: 's', color: '#6b4f3a', right: ['放门口吧。我没穿裤子。', 'Fàng ménkǒu ba. Wǒ méi chuān kùzi.', 'Leave it at the door. I’m not wearing pants.'], who: 'dude' },
  { id: 'green', x: 33, z: 7, face: 'n', color: '#2f8a4c', right: ['你就是那个中文很差的老外？', 'Nǐ jiù shì nàge Zhōngwén hěn chà de lǎowài?', 'You’re that foreigner with the terrible Chinese?'], who: 'auntie' },
  { id: 'cat', x: -7, z: -35, face: 'e', color: '#8a7a6a', right: ['猫说谢谢。我没说。', 'Māo shuō xièxie. Wǒ méi shuō.', 'The cat says thanks. I didn’t.'], who: 'girl' },
  { id: 'lantern', x: 7, z: -35, face: 'w', color: '#7a2a24', right: ['这么晚还在送外卖？你妈妈知道吗？', 'Zhème wǎn hái zài sòng wàimài? Nǐ māma zhīdào ma?', 'Still delivering this late? Does your mother know?'], who: 'auntie' },
  { id: 'tea', x: 7, z: -53, face: 'w', color: '#4a6b46', right: ['爬山以前，先喝茶。', 'Páshān yǐqián, xiān hē chá.', 'Before you climb the mountain, drink tea.'], who: 'uncle' },
]
// Where it goes, out loud. hard: turn by turn, starting at the scooter with the mountain in front. route: what the test walks.
export const ORDERS = [
  { id: 'o-blue', door: 'blue', say: ['面馆旁边，蓝色的门。', 'Miànguǎn pángbiān, lánsè de mén.', 'Next to the noodle shop, the blue door.'] },
  { id: 'o-red', door: 'red', say: ['面馆旁边，红色的门。', 'Miànguǎn pángbiān, hóngsè de mén.', 'Next to the noodle shop, the red door.'] },
  { id: 'o-green', door: 'green', say: ['车库旁边，绿色的门。', 'Chēkù pángbiān, lǜsè de mén.', 'Next to the garage, the green door.'] },
  { id: 'o-cat', door: 'cat', say: ['拳馆后面，门口有一只猫。', 'Quánguǎn hòumiàn, ménkǒu yǒu yì zhī māo.', 'Behind the gym. There’s a cat at the door.'] },
  { id: 'o-lantern', door: 'lantern', say: ['办公楼后面，门口有红灯笼。', 'Bàngōnglóu hòumiàn, ménkǒu yǒu hóng dēnglong.', 'Behind the office building. There are red lanterns at the door.'] },
  { id: 'o-tea', door: 'tea', say: ['山下面的茶馆。', 'Shān xiàmiàn de cháguǎn.', 'The teahouse at the bottom of the mountain.'] },
  { id: 'o-across', door: 'right', say: ['绿色的门对面那家。', 'Lǜsè de mén duìmiàn nà jiā.', 'The place across from the green door.'] },
  { id: 'o-office', door: 'left', say: ['办公楼左边那家。', 'Bàngōnglóu zuǒbian nà jiā.', 'The place to the left of the office building.'] },
  { id: 'o-turn1', door: 'red', hard: true, route: ['left', 'left'], say: ['对着山往前走，到路口左转，左边第一个门。', 'Duìzhe shān wǎng qián zǒu, dào lùkǒu zuǒ zhuǎn, zuǒbian dì yī ge mén.', 'Walk toward the mountain, turn left at the crossing, first door on the left.'] },
  { id: 'o-turn2', door: 'left', hard: true, route: ['right', 'left'], say: ['对着山往前走，到路口右转，左边第一个门。', 'Duìzhe shān wǎng qián zǒu, dào lùkǒu yòu zhuǎn, zuǒbian dì yī ge mén.', 'Walk toward the mountain, turn right at the crossing, first door on the left.'] },
  { id: 'o-turn3', door: 'cat', hard: true, route: ['ahead', 'left'], say: ['对着山一直走，过了路口，左边第一个门。', 'Duìzhe shān yìzhí zǒu, guò le lùkǒu, zuǒbian dì yī ge mén.', 'Go straight toward the mountain, past the crossing, first door on the left.'] },
  { id: 'o-turn4', door: 'lantern', hard: true, route: ['ahead', 'right'], say: ['对着山一直走，过了路口，右边第一个门。', 'Duìzhe shān yìzhí zǒu, guò le lùkǒu, yòubian dì yī ge mén.', 'Go straight toward the mountain, past the crossing, first door on the right.'] },
]
export const YELL = [
  { id: 'y-0', who: 'dude', say: ['你敲错门了！', 'Nǐ qiāo cuò mén le!', 'You’ve got the wrong door!'] },
  { id: 'y-1', who: 'auntie', say: ['我没点外卖！走开！', 'Wǒ méi diǎn wàimài! Zǒukāi!', 'I didn’t order anything! Go away!'] },
  { id: 'y-2', who: 'uncle', say: ['几点了？神经病！', 'Jǐ diǎn le? Shénjīngbìng!', 'Do you know what time it is? Psycho!'] },
]
export const RIDER = {
  hello: ['帅哥，帮个忙！我的车坏了。', 'Shuàigē, bāng ge máng! Wǒ de chē huài le.', 'Hey handsome, do me a favor! My scooter broke down.'],
  again: ['太好了！还有一份。', 'Tài hǎo le! Hái yǒu yí fèn.', 'Great! There’s one more.'],
  wait: ['你怎么还在这儿？外卖凉了！', 'Nǐ zěnme hái zài zhèr? Wàimài liáng le!', 'Why are you still here? The food’s getting cold!'],
}
export const PAY = 20, LEAST = 5
// Easy ones first; turn-by-turn ones join after four deliveries. Never the same order or door twice in a row.
export function pickOrder(done, last, rnd = Math.random) {
  const was = ORDERS.find(o => o.id === last)
  if (done < 4) return ORDERS.filter(o => !o.hard && o.door !== was?.door)[Math.floor(rnd() * ORDERS.filter(o => !o.hard && o.door !== was?.door).length)]
  const pool = ORDERS.filter(o => o.door !== was?.door && !!o.hard === rnd() < .6)
  return (pool.length ? pool : ORDERS.filter(o => o.door !== was?.door))[Math.floor(rnd() * (pool.length || ORDERS.filter(o => o.door !== was?.door).length))]
}
export const VOICES3D = [
  ...ORDERS.map(o => [o.id, 'rider', o.say[0]]), ...DOORS.map(d => ['door-' + d.id, d.who, d.right[0]]), ...YELL.map(y => [y.id, y.who, y.say[0]]),
  ...Object.entries(RIDER).map(([k, v]) => ['rider-' + k, 'rider', v[0]]),
]
