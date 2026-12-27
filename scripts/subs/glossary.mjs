// Hand-written glosses for smart subtitles: common words that are not in the course word list.
// word: [pinyin, English, HSK level (HSK 2.0, when it is a standard word)]. Used offline only (scripts/subs/tokenize.mjs).
// Multi-character entries also guide segmentation (longest match wins), so set phrases can be listed whole.
export default {
  // pronouns & people
  我: ['wǒ', 'I; me', 1], 你: ['nǐ', 'you', 1], 您: ['nín', 'you (polite)', 2], 他: ['tā', 'he; him', 1], 她: ['tā', 'she; her', 1],
  它: ['tā', 'it', 2], 我们: ['wǒmen', 'we; us', 1], 你们: ['nǐmen', 'you (plural)', 1], 他们: ['tāmen', 'they; them', 1],
  她们: ['tāmen', 'they (female)', 1], 大家: ['dàjiā', 'everyone', 2], 自己: ['zìjǐ', 'oneself', 3], 谁: ['shéi', 'who', 1],
  妈妈: ['māma', 'mum; mother', 1], 妈: ['mā', 'mum', 1], 爸爸: ['bàba', 'dad; father', 1], 叔叔: ['shūshu', 'uncle; (older man)', 3],
  周: ['Zhōu', 'Zhou (a surname)'], 朋友: ['péngyou', 'friend', 1],

  // grammar words & particles
  的: ['de', "(possessive / descriptive particle)", 1], 了: ['le', '(change / completed action)', 1], 着: ['zhe', '(ongoing state: -ing)', 2],
  过: ['guò', 'to pass; (have done before)', 2], 吗: ['ma', '(yes/no question)', 1], 呢: ['ne', '(and…? / follow-up question)', 1],
  吧: ['ba', '(suggestion: let’s…; …right?)', 2], 啊: ['a', '(exclamation / softener)', 3], 嘛: ['ma', '(it’s obvious; pleading tone)'],
  呀: ['ya', '(exclamation)'], 哎: ['āi', 'hey! oh!'], 哎呀: ['āiyā', 'oh no! ah!'], 咦: ['yí', 'huh? (surprise)'], 哈哈: ['hāha', 'haha'],
  被: ['bèi', '(passive marker: by)', 3], 把: ['bǎ', '(moves the object before the verb)', 3], 给: ['gěi', 'to give; for; to', 2],
  在: ['zài', 'at; in; (be) -ing', 1], 和: ['hé', 'and; with', 1], 都: ['dōu', 'all; both; even', 1], 也: ['yě', 'also; too', 2],
  还: ['hái', 'still; also', 2], 又: ['yòu', 'again; (emphatic: it’s not as if…)', 3], 就: ['jiù', 'just; exactly; then', 2],
  才: ['cái', 'only then; only', 3], 再: ['zài', 'again; then', 2], 先: ['xiān', 'first', 3], 倒: ['dào', 'on the contrary; actually', 5],
  只: ['zhǐ', 'only', 3], 只是: ['zhǐshì', 'it’s just that; only', 4], 只能: ['zhǐ néng', 'can only', 3], 真: ['zhēn', 'really; truly', 2],
  太: ['tài', 'too; so', 1], 很: ['hěn', 'very', 1], 挺: ['tǐng', 'quite; rather', 4], 最: ['zuì', 'most', 2], 多: ['duō', 'many; more', 1],
  全: ['quán', 'entirely; all', 4], 别: ['bié', 'don’t', 2], 没: ['méi', 'not (have); didn’t', 1], 不: ['bù', 'not; no', 1],
  是: ['shì', 'to be; yes', 1], 有: ['yǒu', 'to have; there is', 1], 那: ['nà', 'that; then', 1], 这: ['zhè', 'this', 1],
  这个: ['zhège', 'this (one)', 1], 那个: ['nàge', 'that (one)', 1], 这么: ['zhème', 'so; this (much)', 3], 怎么: ['zěnme', 'how; why', 1],
  什么: ['shénme', 'what', 1], 那边: ['nàbiān', 'over there', 2], 这儿: ['zhèr', 'here', 1], 里: ['lǐ', 'in; inside', 1],
  个: ['ge', '(measure word)', 1], 张: ['zhāng', '(measure word: flat things)', 3], 棵: ['kē', '(measure word: trees)', 5],
  一: ['yī', 'one', 1], 二: ['èr', 'two', 1], 八: ['bā', 'eight', 1], 十: ['shí', 'ten', 1], 零: ['líng', 'zero', 2],
  一个: ['yí ge', 'a; one', 1], 一张: ['yì zhāng', 'a (sheet of)', 3], 一起: ['yìqǐ', 'together', 2], 而且: ['érqiě', 'and also; moreover', 3],
  不过: ['búguò', 'but; however', 4], 对不起: ['duìbuqǐ', 'sorry', 1], 没关系: ['méi guānxi', 'never mind; it’s OK', 1],
  对: ['duì', 'right; correct; yes', 2], 对不对: ['duì bu duì', 'right or not', 2], 好: ['hǎo', 'good; OK', 1], 好啊: ['hǎo a', 'sure! sounds good', 1],
  好吧: ['hǎo ba', 'all right; OK then', 1], 那就好: ['nà jiù hǎo', 'that’s good then', 2], 太好了: ['tài hǎo le', 'great!', 1],
  太美了: ['tài měi le', 'so beautiful!', 2], 您好: ['nín hǎo', 'hello (polite)', 1], 请问: ['qǐngwèn', 'excuse me, may I ask', 1],
  可能: ['kěnéng', 'possible; maybe', 2], 怎么可能: ['zěnme kěnéng', 'how is that possible?!', 2], 好像: ['hǎoxiàng', 'seem; as if', 3],
  能: ['néng', 'can; be able to', 1], 会: ['huì', 'can; will; would', 1], 不会: ['bú huì', 'won’t; can’t', 1], 就是: ['jiù shì', 'is exactly; is precisely', 2],
  以前: ['yǐqián', 'before', 3], 前面: ['qiánmiàn', 'in front; the front', 1], 上面: ['shàngmian', 'on top; on it', 1], 下面: ['xiàmian', 'below; under', 1],
  里面: ['lǐmiàn', 'inside', 1], 有点儿: ['yǒudiǎnr', 'a little; somewhat', 3], 点儿: ['diǎnr', 'a little; some', 1], 还有: ['hái yǒu', 'and also; there’s also', 2],
  好好的: ['hǎohāo de', 'perfectly fine; intact', 2],

  // verbs
  看: ['kàn', 'to look; to watch; to read', 1], 看看: ['kànkan', 'to have a look', 1], 看见: ['kànjiàn', 'to see', 1], 你看: ['nǐ kàn', 'look!', 1],
  听: ['tīng', 'to listen', 1], 说: ['shuō', 'to say; to speak', 1], 写: ['xiě', 'to write', 1], 写着: ['xiězhe', 'it says (written on it)', 1],
  放着: ['fàngzhe', '(has been) placed; is sitting', 3], 放错: ['fàng cuò', 'to put in the wrong place', 3], 送: ['sòng', 'to deliver; to give', 2],
  送错: ['sòng cuò', 'to deliver to the wrong place', 2], 送到: ['sòng dào', 'to deliver (to); arrived', 2], 送下去: ['sòng xiàqu', 'to take (it) down', 2],
  买: ['mǎi', 'to buy', 1], 买东西: ['mǎi dōngxi', 'to shop; buy things', 1], 吃: ['chī', 'to eat', 1], 来: ['lái', 'to come', 1], 去: ['qù', 'to go', 1],
  上去: ['shàngqu', 'up (there)', 2], 下去: ['xiàqu', 'down (there)', 2], 跑: ['pǎo', 'to run', 2], 跑过去: ['pǎo guòqu', 'to run over (there)', 2],
  做: ['zuò', 'to do; to make', 1], 打开: ['dǎkāi', 'to open', 3], 打电话: ['dǎ diànhuà', 'to make a phone call', 1], 告诉: ['gàosu', 'to tell', 2],
  认识: ['rènshi', 'to know (someone); to meet', 1], 觉得: ['juéde', 'to feel; to think', 2], 姓: ['xìng', 'to be surnamed; surname', 2],
  穿: ['chuān', 'to wear; to put on', 2], 穿衣服: ['chuān yīfu', 'to put on clothes', 2], 下雨: ['xià yǔ', 'to rain', 1], 停: ['tíng', 'to stop', 4],
  停了: ['tíng le', 'has stopped', 4], 湿: ['shī', 'wet', 5],

  // nouns & time
  门: ['mén', 'door', 2], 字: ['zì', 'character; writing', 1], 雨: ['yǔ', 'rain', 1], 雨水: ['yǔshuǐ', 'rainwater', 1], 天: ['tiān', 'day; sky; weather', 1],
  天冷: ['tiān lěng', 'the weather is cold', 1], 天气: ['tiānqì', 'weather', 1], 东西: ['dōngxi', 'thing; stuff', 1], 衣服: ['yīfu', 'clothes', 1],
  家: ['jiā', 'home; family', 1], 我家: ['wǒ jiā', 'my home', 1], 电话: ['diànhuà', 'phone (call)', 1], 手机: ['shǒujī', 'mobile phone', 2],
  水果: ['shuǐguǒ', 'fruit', 1], 树: ['shù', 'tree', 3], 大树: ['dà shù', 'big tree', 3], 湖: ['hú', 'lake', 3], 北京: ['Běijīng', 'Beijing', 1],
  杭州: ['Hángzhōu', 'Hangzhou (city by West Lake)'], 八楼: ['bā lóu', 'the eighth floor', 3], 十八楼: ['shíbā lóu', 'the eighteenth floor', 3],
  今天: ['jīntiān', 'today', 1], 明天: ['míngtiān', 'tomorrow', 1], 晚上: ['wǎnshang', 'evening', 2], 早上: ['zǎoshang', 'morning', 2],
  最近: ['zuìjìn', 'recently; lately', 3], 一整天: ['yì zhěng tiān', 'the whole day', 4], 下次: ['xià cì', 'next time', 2],

  // adjectives
  大: ['dà', 'big', 1], 冷: ['lěng', 'cold', 1], 美: ['měi', 'beautiful', 4], 好吃: ['hǎochī', 'delicious', 2], 快: ['kuài', 'quick(ly); hurry', 2],
  错: ['cuò', 'wrong', 2],
}
