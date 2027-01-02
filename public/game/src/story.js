// Everything outside the fights that people say: the noodle shop, 雷总's office, the monkey, 铁兰 and 白师父.

import { VOICES3D } from './world/orders.js'

// Short calls, strung together: 左！右！上！  who = whose voice.
export const SHORT = { left: ['左！', 'zuǒ', 'left'], right: ['右！', 'yòu', 'right'], up: ['上！', 'shàng', 'up'], down: ['下！', 'xià', 'down'] }
export const shortCalls = who => Object.entries(SHORT).map(([dir, [zh, py, en]]) => ({ dir, zh, py, en, id: `c-${who}-${dir}` }))
// The eight compass directions. Chinese says east and west first: 东南, never 南东.
export const COMPASS = [['n', '北！', 'běi', 'north'], ['e', '东！', 'dōng', 'east'], ['s', '南！', 'nán', 'south'], ['w', '西！', 'xī', 'west'],
  ['ne', '东北！', 'dōngběi', 'northeast'], ['se', '东南！', 'dōngnán', 'southeast'], ['sw', '西南！', 'xīnán', 'southwest'], ['nw', '西北！', 'xīběi', 'northwest']].map(([dir, zh, py, en]) => ({ dir, zh, py, en, id: 'c-tielan-' + dir }))
// They start like a direction and aren't one.
export const COMPASS_FAKES = [['dongxi', '东西！', 'dōngxi', 'stuff'], ['nangua', '南瓜！', 'nánguā', 'pumpkin'], ['xigua', '西瓜！', 'xīguā', 'watermelon'], ['beijing', '北京！', 'Běijīng', 'Beijing']].map(([k, zh, py, en]) => ({ zh, py, en, id: 'c-tielan-' + k }))
export const CHASE = [
  { dir: 'left', zh: '左！', py: 'zuǒ', en: 'left', id: 'c-siyu-left' }, { dir: 'right', zh: '右！', py: 'yòu', en: 'right', id: 'c-siyu-right' },
  { dir: 'up', zh: '跳！', py: 'tiào', en: 'jump', id: 'c-siyu-up' }, { dir: 'down', zh: '低头！', py: 'dītóu', en: 'duck', id: 'c-siyu-down' },
]
export const CHASE_FAKES = [{ zh: '等一下！', py: 'děng yíxià', en: 'wait a sec', id: 'c-siyu-wait' }, { zh: '好看！', py: 'hǎokàn', en: 'pretty! (she’s filming)', id: 'c-siyu-pretty' }]

// ---- noodle shop. buff: hp, dmg (percent), combo (head start on the meter). Each visit shows a few of these, and a dish costs more every time you order it again.
// Most of the words are from Lantern's Food & Dining track, so ordering is practice.
export const HELLO = ['小伙子，吃点儿什么？', 'Xiǎohuǒzi, chī diǎnr shénme?', 'What’ll it be, kid?']
export const DISHES = [
  { id: 'd-niuroumian', pre: '来一碗', word: '牛肉面', post: '。', py: ['niu2', 'rou4', 'mian4'], gloss: 'beef noodles', en: 'A bowl of beef noodles.', price: 18, buff: { hp: 30 }, does: '+30 health' },
  { id: 'd-baozi', pre: '来两个', word: '包子', post: '。', py: ['bao1', 'zi5'], gloss: 'steamed buns', en: 'Two steamed buns.', price: 6, buff: { hp: 12 }, does: '+12 health',
    trap: { py: ['bao4', 'zi5'], word: '豹子', gloss: 'leopard', en: 'Two LEOPARDS, please.', line: ['两只豹子？你疯了？', 'Liǎng zhī bàozi? Nǐ fēng le?', 'Two leopards? Are you nuts?'], buff: { dmg: 15 }, does: 'He gives you nothing, but you feel dangerous. +15% damage' } },
  { id: 'd-jitang', pre: '来一碗', word: '鸡汤', post: '。', py: ['ji1', 'tang1'], gloss: 'chicken soup', en: 'A bowl of chicken soup.', price: 12, buff: { hp: 15, combo: 15 }, does: '+15 health, a little combo',
    trap: { py: ['ji1', 'tang2'], word: '鸡糖', gloss: 'chicken candy', en: 'A bowl of CHICKEN CANDY.', line: ['鸡糖？我们没有这种东西。', 'Jītáng? Wǒmen méiyǒu zhè zhǒng dōngxi.', 'Chicken candy? We don’t have anything like that.'], buff: { combo: 25 }, does: 'He makes it anyway, out of spite. Sugar rush: combo head start' } },
  { id: 'd-shuijiao', pre: '来一盘', word: '水饺', post: '。', py: ['shui3', 'jiao3'], gloss: 'boiled dumplings', en: 'A plate of dumplings.', price: 16, buff: { combo: 50 }, does: 'Combo meter starts half full',
    trap: { py: ['shui4', 'jiao4'], word: '睡觉', gloss: 'sleep', en: 'A plate of SLEEP.', line: ['睡觉？回家睡！', 'Shuìjiào? Huí jiā shuì!', 'Sleep? Go sleep at home!'], buff: { hp: 10 }, does: 'You nap on his table. +10 health, and a noodle in your hair', art: 'n_nap' } },
  { id: 'd-gongbao', pre: '来一份', word: '宫保鸡丁', post: '。', py: ['gong1', 'bao3', 'ji1', 'ding1'], gloss: 'kung pao chicken', en: 'One kung pao chicken.', price: 28, buff: { dmg: 15 }, does: '+15% damage' },
  { id: 'd-kaoya', pre: '来半只', word: '烤鸭', post: '。', py: ['kao3', 'ya1'], gloss: 'roast duck', en: 'Half a roast duck.', price: 38, buff: { dmg: 20, hp: 15 }, does: '+20% damage, +15 health',
    trap: { py: ['kao3', 'ya2'], word: '烤牙', gloss: 'roast teeth', en: 'Half a set of ROAST TEETH.', line: ['烤牙？你去看牙医！', 'Kǎo yá? Nǐ qù kàn yáyī!', 'Roast teeth? Go see a dentist!'], buff: { hp: 5 }, does: 'You get a toothpick. +5 health' } },
  { id: 'd-jiaozi', pre: '来一盘', word: '饺子', post: '。', py: ['jiao3', 'zi5'], gloss: 'dumplings', en: 'A plate of dumplings.', price: 15, buff: { combo: 40 }, does: 'Combo meter starts 40% full',
    trap: { py: ['jiao4', 'zi5'], word: '轿子', gloss: 'sedan chair', en: 'A plate of SEDAN CHAIR.', line: ['轿子？你要结婚吗？', 'Jiàozi? Nǐ yào jiéhūn ma?', 'A sedan chair? Are you getting married?'], buff: { hp: 5 }, does: 'Nobody carries you anywhere. +5 health, out of pity' } },
  { id: 'd-tang', pre: '来一碗', word: '汤', post: '。', py: ['tang1'], gloss: 'soup', en: 'A bowl of soup.', price: 8, buff: { hp: 12 }, does: '+12 health',
    trap: { py: ['tang2'], word: '糖', gloss: 'sugar', en: 'A bowl of SUGAR.', line: ['一碗糖？你几岁？', 'Yì wǎn táng? Nǐ jǐ suì?', 'A bowl of sugar? How old are you?'], buff: { combo: 20 }, does: 'He pours it anyway. Combo head start, and a dentist’s bill' } },
  { id: 'd-pijiu', pre: '来一瓶', word: '啤酒', post: '。', py: ['pi2', 'jiu3'], gloss: 'beer', en: 'A bottle of beer.', price: 10, buff: { dmg: 10 }, does: 'Liquid courage. +10% damage',
    trap: { py: ['pi4', 'jiu3'], word: '屁酒', gloss: 'fart liquor', en: 'A bottle of FART LIQUOR.', line: ['屁酒？你自己做吧。', 'Pìjiǔ? Nǐ zìjǐ zuò ba.', 'Fart liquor? Make your own.'], buff: { hp: 3 }, does: 'He opens a window. +3 health' } },
  { id: 'd-yan', pre: '多放一点儿', word: '盐', post: '。', py: ['yan2'], gloss: 'salt', en: 'A little extra salt.', price: 1, buff: { hp: 2, dmg: 5 }, does: 'It’s salt. +2 health, and +5% damage from the thirst',
    trap: { py: ['yan1'], word: '烟', gloss: 'cigarette smoke', en: 'A little extra SMOKE.', line: ['这儿不能抽烟！', 'Zhèr bù néng chōu yān!', 'No smoking in here!'], buff: { hp: 1 }, does: 'He points at the sign. +1 health' } },
  { id: 'd-xiangjiao', pre: '来一根', word: '香蕉', post: '。', py: ['xiang1', 'jiao1'], gloss: 'banana', en: 'One banana.', price: 4, buff: { hp: 6 }, does: '+6 health',
    trap: { py: ['xiang4', 'jiao1'], word: '橡胶', gloss: 'rubber', en: 'One RUBBER.', line: ['橡胶？药店在对面。', 'Xiàngjiāo? Yàodiàn zài duìmiàn.', 'A rubber? The pharmacy’s across the street.'], buff: { hp: 2 }, does: 'He is disappointed in you. +2 health' } },
  { id: 'd-xigua', pre: '来一块', word: '西瓜', post: '。', py: ['xi1', 'gua1'], gloss: 'watermelon', en: 'A slice of watermelon.', price: 8, buff: { hp: 10 }, does: '+10 health' },
  { id: 'd-mianbao', pre: '来一个', word: '面包', post: '。', py: ['mian4', 'bao1'], gloss: 'bread', en: 'One bread roll.', price: 6, buff: { hp: 9 }, does: '+9 health' },
  { id: 'd-dangao', pre: '来一块', word: '蛋糕', post: '。', py: ['dan4', 'gao1'], gloss: 'cake', en: 'A slice of cake.', price: 14, buff: { combo: 30 }, does: 'Sugar. Combo meter starts 30% full' },
  { id: 'd-niunai', pre: '来一杯', word: '牛奶', post: '。', py: ['niu2', 'nai3'], gloss: 'milk', en: 'A glass of milk.', price: 7, buff: { hp: 11 }, does: 'Strong bones. +11 health' },
  { id: 'd-jidan', pre: '来两个', word: '鸡蛋', post: '。', py: ['ji1', 'dan4'], gloss: 'eggs', en: 'Two eggs.', price: 5, buff: { hp: 8 }, does: '+8 health' },
  { id: 'd-yinliao', pre: '来一杯', word: '饮料', post: '。', py: ['yin3', 'liao4'], gloss: 'a soft drink', en: 'One soft drink.', price: 6, buff: { combo: 12 }, does: 'A little combo' },
  { id: 'd-xihongshi', pre: '来一份', word: '西红柿', post: '炒鸡蛋。', py: ['xi1', 'hong2', 'shi4'], gloss: 'tomato (and egg)', en: 'One tomato and scrambled egg.', price: 16, buff: { hp: 22 }, does: 'What everybody’s mother makes. +22 health' },
  { id: 'd-xiaochi', pre: '来一份', word: '小吃', post: '。', py: ['xiao3', 'chi1'], gloss: 'street snacks', en: 'One plate of snacks.', price: 9, buff: { hp: 8, combo: 8 }, does: '+8 health, a little combo' },
  { id: 'd-guozhi', pre: '来一杯', word: '果汁', post: '。', py: ['guo3', 'zhi1'], gloss: 'fruit juice', en: 'A glass of juice.', price: 9, buff: { hp: 6, combo: 10 }, does: '+6 health, a little combo' },
  { id: 'd-putao', pre: '来一斤', word: '葡萄', post: '。', py: ['pu2', 'tao5'], gloss: 'grapes', en: 'Half a kilo of grapes.', price: 12, buff: { hp: 14 }, does: '+14 health' },
  { id: 'd-kuangquanshui', pre: '来一瓶', word: '矿泉水', post: '。', py: ['kuang4', 'quan2', 'shui3'], gloss: 'mineral water', en: 'A bottle of mineral water.', price: 3, buff: { hp: 4 }, does: 'It’s water, but you paid. +4 health' },
]
export const OWNER = { weak: ['什么？说清楚一点儿！', 'Shénme? Shuō qīngchu yìdiǎnr!', 'What? Say it clearly!'], miss: ['没有这个。喝水吧。', 'Méiyǒu zhège. Hē shuǐ ba.', 'We don’t have that. Drink some water.'], good: ['好嘞，马上来！', 'Hǎo lei, mǎshàng lái!', 'You got it, coming right up!'], again: ['又吃这个？涨价了。', 'Yòu chī zhège? Zhǎngjià le.', 'This again? Price went up.'] }
// Then he asks something, out loud only. The first answer is the one that makes sense.
export const FOLLOWUPS = [
  { id: 'q-here', ask: ['在这儿吃还是带走？', 'Zài zhèr chī háishi dài zǒu?', 'For here or to go?'], say: [['在这儿吃。', 'For here.'], ['十八块。', 'Eighteen kuai.'], ['我姓安。', 'My last name is An.']] },
  { id: 'q-xiangcai', ask: ['要不要放香菜？', 'Yào bu yào fàng xiāngcài?', 'Do you want cilantro on it?'], say: [['不要香菜，谢谢。', 'No cilantro, thanks.'], ['我不是香菜。', 'I am not cilantro.'], ['在后面。', 'It’s in the back.']] },
  { id: 'q-pay', ask: ['现金还是扫码？', 'Xiànjīn háishi sǎo mǎ?', 'Cash, or scan to pay?'], say: [['我扫码。', 'I’ll scan.'], ['我要冰的。', 'I want it iced.'], ['两个人。', 'Two people.']] },
  { id: 'q-drink', ask: ['喝点儿什么？', 'Hē diǎnr shénme?', 'Anything to drink?'], say: [['来一瓶水。', 'A bottle of water.'], ['坐火车来的。', 'I came by train.'], ['不太辣。', 'Not too spicy.']] },
  { id: 'q-alone', ask: ['你一个人吗？', 'Nǐ yí ge rén ma?', 'Just you?'], say: [['对，一个人。', 'Yes, just me.'], ['我要一个人。', 'I want one person.'], ['太咸了。', 'Too salty.']] },
  { id: 'q-spicy', ask: ['能吃辣吗？', 'Néng chī là ma?', 'Can you handle spicy?'], say: [['能吃一点儿。', 'A little.'], ['我不认识他。', 'I don’t know him.'], ['我是辣的。', 'I am spicy.']] },
]

// ---- 雷总's office. Polite business Chinese; every line moves the price.
export const DEAL = [
  { ask: ['你们的产品有什么用？', 'Nǐmen de chǎnpǐn yǒu shénme yòng?', 'What does your product actually do?'], id: 'k-dongzuo', pre: '它能提前知道对手的', word: '动作', post: '。', py: ['dong4', 'zuo4'], gloss: 'move, movement', en: 'It knows your opponent’s moves in advance.' },
  { ask: ['我凭什么相信你？', 'Wǒ píng shénme xiāngxìn nǐ?', 'Why the hell should I trust you?'], id: 'k-shuju', pre: '我可以给您看', word: '数据', post: '。', py: ['shu4', 'ju4'], gloss: 'data', en: 'I can show you the data.' },
  { ask: ['你们公司有多少人？', 'Nǐmen gōngsī yǒu duōshao rén?', 'How many people are in your company?'], id: 'k-zhuanye', pre: '两个人，但是我们很', word: '专业', post: '。', py: ['zhuan1', 'ye4'], gloss: 'professional', en: 'Two. But we’re very professional.' },
  { ask: ['太贵了！便宜点儿！', 'Tài guì le! Piányi diǎnr!', 'Too expensive! Cheaper!'], id: 'k-jiage', pre: '雷总，这已经是最低的', word: '价格', post: '了。', py: ['jia4', 'ge2'], gloss: 'price', en: 'Mr. Lei, that is already our lowest price.' },
  { ask: ['那我把你们公司买下来。', 'Nà wǒ bǎ nǐmen gōngsī mǎi xiàlái.', 'Then I’ll just buy your whole company.'], id: 'k-mai', pre: '对不起，我们公司不', word: '卖', post: '。', py: ['mai4'], gloss: 'to sell', en: 'Sorry, our company is not for sale.',
    trap: { py: ['mai3'], word: '买', gloss: 'to buy', en: 'Sorry, our company does not BUY.', line: ['不买？那你们吃什么？', 'Bù mǎi? Nà nǐmen chī shénme?', 'You don’t buy things? Then what do you eat?'] } },
  { ask: ['出了问题，谁负责？', 'Chū le wèntí, shéi fùzé?', 'If something goes wrong, who’s responsible?'], id: 'k-baozheng', pre: '我向您', word: '保证', post: '，不会有问题。', py: ['bao3', 'zheng4'], gloss: 'to guarantee', en: 'I guarantee you, there won’t be any problems.' },
  { ask: ['什么时候可以开始？', 'Shénme shíhou kěyǐ kāishǐ?', 'When can you start?'], id: 'k-qianzi', pre: '您今天', word: '签字', post: '，我们明天就开始。', py: ['qian1', 'zi4'], gloss: 'to sign', en: 'You sign today, we start tomorrow.' },
  { ask: ['好！就这么定了！', 'Hǎo! Jiù zhème dìng le!', 'Good! It’s settled!'], id: 'k-yukuai', pre: '合作', word: '愉快', post: '！', py: ['yu2', 'kuai4'], gloss: 'pleasant, happy', en: 'A pleasure doing business! (literally “happy cooperation”)' },
]
export const LEI = { good: ['有意思。', 'Yǒu yìsi.', 'Interesting.'], weak: ['你的声调很奇怪。', 'Nǐ de shēngdiào hěn qíguài.', 'Your tones are weird.'], miss: ['你说什么？', 'Nǐ shuō shénme?', 'What did you say?'], out: ['出去！', 'Chūqu!', 'Get out!'], done: ['成交！', 'Chéngjiāo!', 'Deal!'] }

// ---- the monkey
export const MONKEY = {
  start: ['猴子拿了你的眼镜！快追！', 'Hóuzi ná le nǐ de yǎnjìng! Kuài zhuī!', 'The monkey took your glasses! After him!'],
  lost: ['算了，猴子赢了。', 'Suàn le, hóuzi yíng le.', 'Forget it. The monkey won.'],
  trade: [
    { id: 'm-xiangjiao', pre: '猴哥，我用', word: '香蕉', post: '跟你换。', py: ['xiang1', 'jiao1'], gloss: 'banana', en: 'Brother Monkey, I’ll trade you a banana.', trap: { py: ['xiang4', 'jiao1'], word: '橡胶', gloss: 'rubber', en: 'Brother Monkey, I’ll trade you some RUBBER.', line: ['它不吃橡胶！', 'Tā bù chī xiàngjiāo!', 'He doesn’t eat rubber!'] } },
    { id: 'm-yanjing', pre: '把我的', word: '眼镜', post: '还给我！', py: ['yan3', 'jing4'], gloss: 'glasses', en: 'Give me back my glasses!', trap: { py: ['yan3', 'jing5'], word: '眼睛', gloss: 'eyes', en: 'Give me back my EYES!', line: ['你的眼睛还在！', 'Nǐ de yǎnjing hái zài!', 'You still have your eyes!'] } },
  ],
}

// ---- the two masters
export const TIELAN = { start: ['打。', 'Dǎ.', 'Hit.'], tones: ['声调！', 'Shēngdiào!', 'Tones!'], miss: ['错。', 'Cuò.', 'Wrong.'], good: ['还行。', 'Hái xíng.', 'Not terrible.'], fail: ['回去练。', 'Huíqu liàn.', 'Go home and practice.'] }
export const BAI = { start: ['今天不看，只听。', 'Jīntiān bú kàn, zhǐ tīng.', 'Today, no looking. Only listening.'], good: ['嗯。', 'Ǹg.', 'Mm.'], miss: ['你没听。', 'Nǐ méi tīng.', 'You didn’t listen.'], pass: ['不错。我教你一招。', 'Búcuò. Wǒ jiāo nǐ yì zhāo.', 'Not bad. I’ll teach you a move.'], done: ['我没有什么可以教你了。去吃面吧。', 'Wǒ méiyǒu shénme kěyǐ jiāo nǐ le. Qù chī miàn ba.', 'I have nothing left to teach you. Go eat noodles.'], fail: ['再来。', 'Zài lái.', 'Again.'] }
// His secret techniques: idioms. Once learned, each fight lets you use one, once.
export const MOVES = [
  { id: 'i-duiniu', pre: '跟你说话，真是', word: '对牛弹琴', post: '。', py: ['dui4', 'niu2', 'tan2', 'qin2'], gloss: 'waste your words on someone who can’t get it', lit: 'play the lute to a cow', en: 'Talking to you is like playing the lute to a cow.' },
  { id: 'i-yiya', pre: '你打我，我就', word: '以牙还牙', post: '。', py: ['yi3', 'ya2', 'huan2', 'ya2'], gloss: 'give back exactly what you got', lit: 'repay a tooth with a tooth', en: 'You hit me, so I’ll pay you back, a tooth for a tooth.' },
  { id: 'i-huashe', pre: '你还说话？真是', word: '画蛇添足', post: '。', py: ['hua4', 'she2', 'tian1', 'zu2'], gloss: 'ruin something by overdoing it', lit: 'draw a snake and add feet', en: 'Still talking? You’re drawing feet on a snake.' },
  { id: 'i-yiming', pre: '我平时不说话，一说就', word: '一鸣惊人', post: '。', py: ['yi1', 'ming2', 'jing1', 'ren2'], gloss: 'amaze everyone the first time you speak up', lit: 'one cry that startles everybody', en: 'I don’t say much, but when I do, the whole room jumps.' },
]

// What scripts/voices.mjs records: [file, who, text]
const full = (l, w = l.word) => l.pre + w + l.post
const lines = (ls, who) => ls.flatMap(l => [[l.id + '-reply', 'logan', full(l)], [l.id + '-word', 'siyu', l.word], ...(l.trap ? [[l.id + '-trap', 'logan', full(l, l.trap.word)], [l.id + '-note', who, l.trap.line[0]]] : [])])
const set = (o, name, who) => Object.entries(o).filter(([, v]) => typeof v[0] === 'string').map(([k, v]) => [`${name}-${k}`, who, v[0]])
export const VOICES = [
  ...VOICES3D,
  ...['pang', 'tielan'].flatMap(w => shortCalls(w).map(c => [c.id, w, c.zh])), ...[...CHASE, ...CHASE_FAKES].map(c => [c.id, 'siyu', c.zh]), ...[...COMPASS, ...COMPASS_FAKES].map(c => [c.id, 'tielan', c.zh]),
  ['owner-hello', 'owner', HELLO[0]], ...set(OWNER, 'owner', 'owner'), ...lines(DISHES, 'owner'), ...FOLLOWUPS.flatMap(q => [[q.id, 'owner', q.ask[0]], ...q.say.map((s, i) => [`${q.id}-${i}`, 'logan', s[0]])]),
  ...DEAL.map(d => [d.id + '-ask', 'lei', d.ask[0]]), ...lines(DEAL, 'lei'), ...set(LEI, 'lei', 'lei'),
  ...set(MONKEY, 'monkey', 'siyu'), ...lines(MONKEY.trade, 'siyu'), ...set(TIELAN, 'tielan', 'tielan'), ...set(BAI, 'bai', 'bai'), ...lines(MOVES, 'bai'),
]
