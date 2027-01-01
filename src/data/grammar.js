// What the Grammar page adds to each unit's guide (`tip` in data/tracks/*.js), by unit id:
//   form   the pattern as a formula
//   uses   does a sentence contain the pattern? Only a rough look, for when the AI teacher is not available: it must never be
//          shown as a verdict on the grammar. No lookbehind: older iPhones cannot read it and the whole app would fail to open.
//   more   more example sentences, [zh, pinyin, en]
//   slip   a common mistake, [wrong, right, why]
//   mark   what to highlight in the examples, when it is not simply the Chinese in the guide's title
// Shared with api/homework.js: keep it free of browser code and of imports.
const JIRAN = /既然.+(就|那|也|还)/, LIAN = /连.+[都也]/, ZHIYAO = /只要.+(就|都|便)/, BA = /把(?!握|手).{2,}/, DE = /[^觉记值不认获取懂晓]得(?!到|了|奖)/
const RESULT = /(听|看|写|做|找|说|吃|买|学|想|记|卖|用|打|洗|准备|修|关|拿|收|读|喝|弄|办|换|放|开|送|讲|考)[得不]?(清楚|完|到|见|懂|好|错|会|干净|住|掉|开|上|走|光|满|坏|明白|对|够|饱)/

export const EXTRA = {
  'everyday-4a': {
    form: '既然 + known fact，(subject) 就 + conclusion', uses: JIRAN,
    more: [
      ['既然你来了，就一起吃饭吧。', 'Jìrán nǐ lái le, jiù yìqǐ chī fàn ba.', 'Since you’re here, let’s eat together.'],
      ['既然答应了他，你就应该去。', 'Jìrán dāying le tā, nǐ jiù yīnggāi qù.', 'Since you promised him, you should go.'],
      ['既然下雨了，我们就在家看电影吧。', 'Jìrán xià yǔ le, wǒmen jiù zài jiā kàn diànyǐng ba.', 'Since it’s raining, let’s watch a film at home.'],
    ],
    slip: ['既然你累了，就你早点儿睡吧。', '既然你累了，你就早点儿睡吧。', '就 goes after the subject of the second half, right before what they should do.'],
  },
  'everyday-4b': {
    form: '连 + extreme case + 都/也 + verb　·　甚至 + verb phrase', uses: /连.+[都也]|甚至/,
    more: [
      ['他连早饭都没吃就走了。', 'Tā lián zǎofàn dōu méi chī jiù zǒu le.', 'He left without even eating breakfast.'],
      ['这么简单的问题，连孩子都会。', 'Zhème jiǎndān de wèntí, lián háizi dōu huì.', 'It’s such a simple question that even a child can answer it.'],
      ['他很忙，甚至周末也要上班。', 'Tā hěn máng, shènzhì zhōumò yě yào shàngbān.', 'He’s very busy; he even has to work at weekends.'],
    ],
    slip: ['我连他的名字不知道。', '我连他的名字都不知道。', '连 needs 都 or 也 before the verb.'],
  },
  'everyday-5a': {
    form: '幸亏 + lucky fact，不然/否则 + bad result', uses: /幸亏.+(不然|否则|要不)/,
    more: [
      ['幸亏我们来得早，不然就没有座位了。', 'Xìngkuī wǒmen lái de zǎo, bùrán jiù méiyǒu zuòwèi le.', 'Luckily we came early, or there’d have been no seats left.'],
      ['幸亏医生来得及时，否则就危险了。', 'Xìngkuī yīshēng lái de jíshí, fǒuzé jiù wēixiǎn le.', 'Luckily the doctor came in time, or it would have been dangerous.'],
      ['幸亏手机没丢，不然麻烦就大了。', 'Xìngkuī shǒujī méi diū, bùrán máfan jiù dà le.', 'Good thing the phone wasn’t lost, or it would have been real trouble.'],
    ],
    slip: ['我很幸亏，没有迟到。', '我很幸运，没有迟到。', '幸亏 opens a clause. To call a person lucky, use the adjective 幸运.'],
  },
  'everyday-5b': {
    form: '宁可 A，也不 B　·　宁可 A，也要 B', uses: /宁[可愿].+也/,
    more: [
      ['我宁可走路，也不坐他的车。', 'Wǒ nìngkě zǒulù, yě bú zuò tā de chē.', 'I’d rather walk than ride in his car.'],
      ['她宁可饿着，也不吃辣的。', 'Tā nìngkě èzhe, yě bù chī là de.', 'She’d rather go hungry than eat anything spicy.'],
      ['他宁可少赚点儿钱，也要多陪家人。', 'Tā nìngkě shǎo zhuàn diǎnr qián, yě yào duō péi jiārén.', 'He’d rather earn a bit less so he can spend more time with his family.'],
    ],
    slip: ['我宁可在家，不去酒吧。', '我宁可在家，也不去酒吧。', 'The second half needs 也: 也不 for what you refuse, 也要 for what you insist on.'],
  },
  'everyday-5c': {
    form: 'A 不如 B (+ adjective)　·　(与其 A，) 不如 B 吧', uses: /不如/,
    more: [
      ['我的中文不如她。', 'Wǒ de Zhōngwén bùrú tā.', 'My Chinese isn’t as good as hers.'],
      ['与其在家等，不如出去走走。', 'Yǔqí zài jiā děng, bùrú chūqu zǒuzou.', 'Rather than wait at home, we’d be better off going for a walk.'],
      ['现在堵车，不如坐地铁吧。', 'Xiànzài dǔchē, bùrú zuò dìtiě ba.', 'The traffic’s bad now; we might as well take the metro.'],
    ],
    slip: ['骑车不如坐地铁不快。', '骑车不如坐地铁快。', '不如 already means “not as … as”, so there is no second 不.'],
  },
  'everyday-5d': {
    form: '原来 + reason，难怪 + what puzzled you　·　subject + 居然 + surprise', uses: /难怪|居然/,
    more: [
      ['原来他们是兄弟，难怪长得这么像。', 'Yuánlái tāmen shì xiōngdì, nánguài zhǎng de zhème xiàng.', 'So they’re brothers. No wonder they look so alike.'],
      ['难怪你这么困，原来昨晚没睡好。', 'Nánguài nǐ zhème kùn, yuánlái zuówǎn méi shuìhǎo.', 'No wonder you’re so sleepy; you didn’t sleep well last night.'],
      ['他居然忘了自己的生日。', 'Tā jūrán wàng le zìjǐ de shēngrì.', 'He actually forgot his own birthday.'],
    ],
    slip: ['难怪他生病了，所以没来上班。', '难怪他没来上班，原来他生病了。', 'What puzzled you follows 难怪. The reason you just found out goes with 原来.'],
  },
  'everyday-5e': {
    form: 'A 都/也 …，何况 B (呢)？', uses: /何况/,
    more: [
      ['大人都搬不动，何况小孩子呢？', 'Dàren dōu bān bu dòng, hékuàng xiǎoháizi ne?', 'Even adults can’t move it, let alone a child.'],
      ['他连饭都不会做，何况做蛋糕呢？', 'Tā lián fàn dōu bú huì zuò, hékuàng zuò dàngāo ne?', 'He can’t even cook a meal, let alone make a cake.'],
      ['时间还早，何况外面很冷，再坐一会儿吧。', 'Shíjiān hái zǎo, hékuàng wàimiàn hěn lěng, zài zuò yíhuìr ba.', 'It’s still early, and besides it’s cold outside. Stay a bit longer.'],
    ],
    slip: ['何况小孩子，大人都搬不动。', '大人都搬不动，何况小孩子呢？', 'Say the first case first. The one that is even more obvious comes second, after 何况.'],
  },
  'everyday-5f': {
    form: '一旦 + turning point，就 + result', uses: /一旦.+[就便会]/,
    more: [
      ['一旦决定了，就不要后悔。', 'Yídàn juédìng le, jiù búyào hòuhuǐ.', 'Once you’ve decided, don’t regret it.'],
      ['一旦错过这个机会，就很难再有了。', 'Yídàn cuòguò zhège jīhuì, jiù hěn nán zài yǒu le.', 'Once you miss this chance, it’ll be hard to get another.'],
      ['手机一旦没电，我就找不到路了。', 'Shǒujī yídàn méi diàn, wǒ jiù zhǎo bu dào lù le.', 'Once my phone dies, I can’t find my way.'],
    ],
  },
  'food-3a': {
    form: '来 + number + measure word + dish', uses: /来[一两三四五六七八九十几半点个份盘碗杯瓶]/,
    more: [
      ['来两个包子和一杯豆浆。', 'Lái liǎng ge bāozi hé yì bēi dòujiāng.', 'Two steamed buns and a cup of soy milk, please.'],
      ['服务员，来一份饺子。', 'Fúwùyuán, lái yí fèn jiǎozi.', 'Excuse me, a portion of dumplings, please.'],
      ['我要一碗面，再来一瓶水。', 'Wǒ yào yì wǎn miàn, zài lái yì píng shuǐ.', 'I’ll have a bowl of noodles, and a bottle of water too.'],
    ],
    slip: ['来二杯茶。', '来两杯茶。', 'Before a measure word, “two” is 两, not 二.'],
  },
  'food-3b': {
    form: 'A 比 B + adjective (+ 一点儿 / 得多)', uses: /.比(?!赛|如|较)./,
    more: [
      ['今天比昨天冷。', 'Jīntiān bǐ zuótiān lěng.', 'Today is colder than yesterday.'],
      ['这家饭馆比那家便宜得多。', 'Zhè jiā fànguǎn bǐ nà jiā piányi de duō.', 'This restaurant is much cheaper than that one.'],
      ['我弟弟比我高一点儿。', 'Wǒ dìdi bǐ wǒ gāo yìdiǎnr.', 'My younger brother is a bit taller than me.'],
    ],
    slip: ['他比我很高。', '他比我高得多。', 'No 很 or 非常 in a 比 sentence. For “much taller”, add 得多 after the adjective.'],
  },
  'food-3c': {
    form: 'subject + 应该 / 必须 + verb　·　不用 + verb', uses: /应该|必须|不用/, mark: ['应该', '必须', '不用'],
    more: [
      ['生病的时候应该多喝水。', 'Shēngbìng de shíhou yīnggāi duō hē shuǐ.', 'You should drink more water when you’re ill.'],
      ['明天八点必须到公司。', 'Míngtiān bā diǎn bìxū dào gōngsī.', 'You must be at the office at eight tomorrow.'],
      ['你不应该喝这么多咖啡。', 'Nǐ bù yīnggāi hē zhème duō kāfēi.', 'You shouldn’t drink so much coffee.'],
    ],
    slip: ['你不必须来。', '你不用来。', '“Don’t have to” is 不用, never 不必须.'],
  },
  'food-3d': {
    form: 'subject + 一边 + verb 1 + 一边 + verb 2', uses: /一边.+一边/,
    more: [
      ['别一边走路一边看手机。', 'Bié yìbiān zǒulù yìbiān kàn shǒujī.', 'Don’t look at your phone while you’re walking.'],
      ['妈妈一边做饭一边听音乐。', 'Māma yìbiān zuò fàn yìbiān tīng yīnyuè.', 'Mum listens to music while she cooks.'],
      ['他一边吃早饭一边看新闻。', 'Tā yìbiān chī zǎofàn yìbiān kàn xīnwén.', 'He watches the news while he eats breakfast.'],
    ],
    slip: ['一边我吃饭，一边我看电视。', '我一边吃饭，一边看电视。', 'Say the subject once, at the front. Each 一边 goes right before its verb.'],
  },
  'food-4a': {
    form: '有点儿 + adjective (complaint)　·　adjective + 一点儿 (request)', uses: /有一?点|一点|点儿/,
    more: [
      ['这杯咖啡有点儿苦。', 'Zhè bēi kāfēi yǒudiǎnr kǔ.', 'This coffee is a bit bitter.'],
      ['能便宜一点儿吗？', 'Néng piányi yìdiǎnr ma?', 'Could it be a little cheaper?'],
      ['我今天有点儿累，想早一点儿睡。', 'Wǒ jīntiān yǒudiǎnr lèi, xiǎng zǎo yìdiǎnr shuì.', 'I’m a bit tired today and want to go to bed a little earlier.'],
    ],
    slip: ['今天一点儿冷。', '今天有点儿冷。', 'Before an adjective, use 有点儿. 一点儿 comes after it.'],
  },
  'food-4b': {
    form: '先 + step 1，再/然后 + step 2，最后 + last step', uses: /先.+(再|然后|最后)/, mark: ['先', '再', '然后', '最后'],
    more: [
      ['先洗手，再吃饭。', 'Xiān xǐ shǒu, zài chī fàn.', 'Wash your hands first, then eat.'],
      ['先把水烧开，再放面条，最后放盐。', 'Xiān bǎ shuǐ shāokāi, zài fàng miàntiáo, zuìhòu fàng yán.', 'First boil the water, then add the noodles, and add salt last.'],
      ['我们先点菜，然后聊天吧。', 'Wǒmen xiān diǎn cài, ránhòu liáotiān ba.', 'Let’s order first and then chat.'],
    ],
    slip: ['先我洗菜，再我切肉。', '我先洗菜，再切肉。', '先 and 再 go after the subject, right before the verb.'],
  },
  'food-4c': {
    form: 'time + 就 + verb + 了 (early)　·　time + 才 + verb (late)', uses: /就|才/,
    more: [
      ['他六点就起床了。', 'Tā liù diǎn jiù qǐchuáng le.', 'He was already up at six.'],
      ['我昨天十二点才睡觉。', 'Wǒ zuótiān shí’èr diǎn cái shuìjiào.', 'I didn’t go to bed until twelve last night.'],
      ['我们等了半个小时，菜才来。', 'Wǒmen děng le bàn ge xiǎoshí, cài cái lái.', 'We waited half an hour before the food finally came.'],
    ],
    slip: ['他十点才来了。', '他十点才来。', 'A 才 sentence about something being late does not end in 了.'],
  },
  'food-4d': {
    form: '为 + what you are toasting + 干杯！', uses: /为.+干杯/,
    more: [
      ['为我们的友谊干杯！', 'Wèi wǒmen de yǒuyì gānbēi!', 'To our friendship!'],
      ['让我们为新的一年干杯！', 'Ràng wǒmen wèi xīn de yì nián gānbēi!', 'Let’s drink to the new year!'],
      ['来，为你的生日干杯！', 'Lái, wèi nǐ de shēngrì gānbēi!', 'Come on, here’s to your birthday!'],
    ],
    slip: ['干杯为大家的健康！', '为大家的健康干杯！', 'What you are toasting goes before 干杯.'],
  },
  'travel-3a': {
    form: '往 / 向 + direction + verb', uses: /[往向]./,
    more: [
      ['到了路口往左拐。', 'Dào le lùkǒu wǎng zuǒ guǎi.', 'Turn left when you get to the junction.'],
      ['你往前走五分钟就能看到银行。', 'Nǐ wǎng qián zǒu wǔ fēnzhōng jiù néng kàndào yínháng.', 'Walk straight ahead for five minutes and you’ll see the bank.'],
      ['请向右看，那就是火车站。', 'Qǐng xiàng yòu kàn, nà jiù shì huǒchēzhàn.', 'Please look to the right. That’s the train station.'],
    ],
    slip: ['请走往前。', '请往前走。', 'The direction comes before the verb.'],
  },
  'travel-3b': {
    form: '坐 / 骑 + vehicle (+ 去 + place)', uses: /坐(?!下|在|着|一会)|骑/,
    more: [
      ['从这儿坐公共汽车要二十分钟。', 'Cóng zhèr zuò gōnggòng qìchē yào èrshí fēnzhōng.', 'It takes twenty minutes by bus from here.'],
      ['她骑摩托车去买菜。', 'Tā qí mótuōchē qù mǎi cài.', 'She goes grocery shopping by motorbike.'],
      ['坐出租车去机场很贵。', 'Zuò chūzūchē qù jīchǎng hěn guì.', 'Taking a taxi to the airport is expensive.'],
    ],
    slip: ['我坐自行车去学校。', '我骑自行车去学校。', 'You straddle a bike, so it is 骑. 坐 is for sitting inside or being a passenger.'],
  },
  'travel-3c': {
    form: 'subject + 把 + thing + verb + result', uses: BA,
    more: [
      ['请把护照给我看看。', 'Qǐng bǎ hùzhào gěi wǒ kànkan.', 'Please let me have a look at your passport.'],
      ['别忘了把票带上。', 'Bié wàng le bǎ piào dàishang.', 'Don’t forget to bring the tickets.'],
      ['我把钥匙放在桌子上了。', 'Wǒ bǎ yàoshi fàng zài zhuōzi shang le.', 'I put the keys on the table.'],
    ],
    slip: ['我把空调关。', '我把空调关了。', 'The verb cannot stand alone after 把. Say what happened to the thing.'],
  },
  'travel-3d': {
    form: 'verb + 过　·　没 + verb + 过', uses: /[^不经通超难路]过(?!去|来|年|节|生日|程|马路|街)/,
    more: [
      ['你坐过中国的高铁吗？', 'Nǐ zuòguo Zhōngguó de gāotiě ma?', 'Have you ever taken a high-speed train in China?'],
      ['我吃过两次北京烤鸭。', 'Wǒ chīguo liǎng cì Běijīng kǎoyā.', 'I’ve had Peking duck twice.'],
      ['他从来没坐过飞机。', 'Tā cónglái méi zuòguo fēijī.', 'He has never been on a plane.'],
    ],
    slip: ['我不去过北京。', '我没去过北京。', 'The negative of 过 is always 没, never 不.'],
  },
  'travel-4a': {
    form: '推迟 / 提前 + length of time', uses: /推迟|提前/,
    more: [
      ['比赛推迟了三天。', 'Bǐsài tuīchí le sān tiān.', 'The match was put off for three days.'],
      ['火车提前十分钟到了。', 'Huǒchē tíqián shí fēnzhōng dào le.', 'The train arrived ten minutes early.'],
      ['你最好提前一个星期买票。', 'Nǐ zuìhǎo tíqián yí ge xīngqī mǎi piào.', 'You’d better buy tickets a week ahead.'],
    ],
    slip: ['飞机两个小时推迟了。', '飞机推迟了两个小时。', 'The length of time comes after 推迟, not before it.'],
  },
  'travel-4b': {
    form: '来得及 / 来不及 (+ verb)', uses: /来[得不]及/,
    more: [
      ['别着急，还来得及。', 'Bié zháojí, hái láidejí.', 'Don’t worry, there’s still time.'],
      ['早上起晚了，来不及吃早饭。', 'Zǎoshang qǐwǎn le, láibují chī zǎofàn.', 'I got up late this morning and there was no time for breakfast.'],
      ['离起飞还有三个小时，来得及买礼物。', 'Lí qǐfēi hái yǒu sān ge xiǎoshí, láidejí mǎi lǐwù.', 'It’s three hours until take-off, so there’s time to buy presents.'],
    ],
    slip: ['我不来得及吃饭。', '我来不及吃饭。', 'The 不 goes inside: 来不及.'],
  },
  'travel-4c': {
    form: 'thing + (很 / 不) 值得 + verb', uses: /值得/,
    more: [
      ['这本书值得再看一遍。', 'Zhè běn shū zhídé zài kàn yí biàn.', 'This book is worth reading again.'],
      ['长城很有名，值得去看看。', 'Chángchéng hěn yǒumíng, zhídé qù kànkan.', 'The Great Wall is famous and worth going to see.'],
      ['这么贵的票不值得买。', 'Zhème guì de piào bù zhídé mǎi.', 'Tickets this expensive aren’t worth buying.'],
    ],
    slip: ['这个地方去值得。', '这个地方值得去。', 'The verb comes after 值得.'],
  },
  'travel-4d': {
    form: 'thing + 被 (+ doer) + verb + result', uses: /被(?!子)./,
    more: [
      ['我的手机被偷了。', 'Wǒ de shǒujī bèi tōu le.', 'My phone was stolen.'],
      ['窗户被风吹开了。', 'Chuānghu bèi fēng chuīkāi le.', 'The window was blown open by the wind.'],
      ['我的票被弟弟弄丢了。', 'Wǒ de piào bèi dìdi nòngdiū le.', 'My little brother lost my ticket.'],
    ],
    slip: ['护照被他没拿走。', '护照没被他拿走。', '没 goes before 被, not before the verb.'],
  },
  'business-3a': {
    form: 'subject + 把 + object + verb + something extra', uses: BA,
    more: [
      ['请把名字写在这儿。', 'Qǐng bǎ míngzi xiě zài zhèr.', 'Please write your name here.'],
      ['他把电脑带回家了。', 'Tā bǎ diànnǎo dài huí jiā le.', 'He took the computer home.'],
      ['我想把这件事告诉经理。', 'Wǒ xiǎng bǎ zhè jiàn shì gàosu jīnglǐ.', 'I want to tell the manager about this.'],
    ],
    slip: ['我把邮件没发出去。', '我没把邮件发出去。', '没, 想, 能 and similar words go before 把.'],
  },
  'business-3b': {
    form: '如果 + condition，(subject) 就 + result', uses: /(如果|要是).+(就|那)/,
    more: [
      ['如果你有问题，就给我打电话。', 'Rúguǒ nǐ yǒu wèntí, jiù gěi wǒ dǎ diànhuà.', 'If you have any questions, give me a call.'],
      ['如果太累，就休息一会儿。', 'Rúguǒ tài lèi, jiù xiūxi yíhuìr.', 'If you’re too tired, take a short break.'],
      ['如果会议早点儿结束，我就去找你。', 'Rúguǒ huìyì zǎo diǎnr jiéshù, wǒ jiù qù zhǎo nǐ.', 'If the meeting ends early, I’ll come and find you.'],
    ],
    slip: ['如果明天下雨，就我们不去了。', '如果明天下雨，我们就不去了。', '就 goes after the subject, never before it.'],
  },
  'business-3c': {
    form: 'A + 对 + person/thing + (很) + attitude', uses: /对(?!不起|了|吗|吧|啊|面|话)./,
    more: [
      ['老板对大家很客气。', 'Lǎobǎn duì dàjiā hěn kèqi.', 'The boss is polite to everyone.'],
      ['他对工作很认真。', 'Tā duì gōngzuò hěn rènzhēn.', 'He takes his work seriously.'],
      ['客人对我们的服务不太满意。', 'Kèrén duì wǒmen de fúwù bú tài mǎnyì.', 'The guests aren’t very happy with our service.'],
    ],
    slip: ['他很热情对我。', '他对我很热情。', 'The 对 phrase comes before the adjective, not after it as in English.'],
  },
  'business-3d': {
    form: 'verb + result (完 / 到 / 懂 / 清楚 …)　·　没 + verb + result', uses: RESULT, mark: ['听清楚', '写完', '看见', '找到', '看懂'],
    more: [
      ['你看见我的手机了吗？', 'Nǐ kànjiàn wǒ de shǒujī le ma?', 'Have you seen my phone?'],
      ['我找到新工作了。', 'Wǒ zhǎodào xīn gōngzuò le.', 'I’ve found a new job.'],
      ['这些字我没看懂。', 'Zhèxiē zì wǒ méi kàndǒng.', 'I didn’t understand these characters.'],
    ],
    slip: ['对不起，我不听清楚。', '对不起，我没听清楚。', 'A result that did not happen takes 没, not 不.'],
  },
  'business-4a': {
    form: '只要 + condition，(subject) 就 + result', uses: ZHIYAO,
    more: [
      ['只要准备好了，就不用紧张。', 'Zhǐyào zhǔnbèi hǎo le, jiù bú yòng jǐnzhāng.', 'As long as you’re prepared, there’s no need to be nervous.'],
      ['只要价格合适，我们就买。', 'Zhǐyào jiàgé héshì, wǒmen jiù mǎi.', 'As long as the price is right, we’ll buy it.'],
      ['只要你给他打个电话，他就会来帮忙。', 'Zhǐyào nǐ gěi tā dǎ ge diànhuà, tā jiù huì lái bāngmáng.', 'You only have to call him and he’ll come and help.'],
    ],
    slip: ['只要努力，才会成功。', '只要努力，就会成功。', '只要 pairs with 就. 才 belongs to 只有 (“only if”).'],
  },
  'business-4b': {
    form: '既然 + shared fact，(subject) 就 + conclusion', uses: JIRAN,
    more: [
      ['既然计划已经改了，我们就重新开始吧。', 'Jìrán jìhuà yǐjīng gǎi le, wǒmen jiù chóngxīn kāishǐ ba.', 'Since the plan has already changed, let’s start over.'],
      ['既然你不喜欢这个工作，就换一个吧。', 'Jìrán nǐ bù xǐhuan zhège gōngzuò, jiù huàn yí ge ba.', 'Since you don’t like this job, find another one.'],
      ['既然没有别的问题，会议就到这儿吧。', 'Jìrán méiyǒu bié de wèntí, huìyì jiù dào zhèr ba.', 'Since there are no other questions, let’s end the meeting here.'],
    ],
    slip: ['既然他生病了，所以没来。', '因为他生病了，所以没来。', 'To simply give a reason, use 因为…所以. 既然 leads to a suggestion or conclusion, with 就.'],
  },
  'business-4c': {
    form: '随着 + X 的 + change，result', uses: /随着./,
    more: [
      ['随着公司的发展，员工越来越多。', 'Suízhe gōngsī de fāzhǎn, yuángōng yuè lái yuè duō.', 'As the company grows, there are more and more employees.'],
      ['随着收入的提高，大家的要求也高了。', 'Suízhe shōurù de tígāo, dàjiā de yāoqiú yě gāo le.', 'As incomes rose, people’s expectations rose too.'],
      ['随着顾客的增加，他的工作越来越忙。', 'Suízhe gùkè de zēngjiā, tā de gōngzuò yuè lái yuè máng.', 'As the number of customers grows, his work is getting busier and busier.'],
    ],
    slip: ['随着他长大了，他的爱好变了。', '随着年龄的增长，他的爱好变了。', 'After 随着 comes a noun phrase (X 的 + change), not a sentence with 了.'],
  },
  'business-4d': {
    form: '关于 + topic，comment　·　关于 + topic + 的 + noun', uses: /关于./,
    more: [
      ['关于这次会议，大家有什么意见？', 'Guānyú zhè cì huìyì, dàjiā yǒu shénme yìjiàn?', 'What does everyone think about this meeting?'],
      ['我看了几篇关于中国历史的文章。', 'Wǒ kàn le jǐ piān guānyú Zhōngguó lìshǐ de wénzhāng.', 'I read a few articles about Chinese history.'],
      ['关于价格，您可以和王经理谈谈。', 'Guānyú jiàgé, nín kěyǐ hé Wáng jīnglǐ tántan.', 'As for the price, you can talk to Manager Wang.'],
    ],
    slip: ['我们关于工资谈了很久。', '关于工资，我们谈了很久。', 'As a topic, 关于 goes before the subject, at the very start.'],
  },
  'social-3a': {
    form: 'A + 对 + person/thing + (很) + feeling', uses: /对(?!不起|了|吗|吧|啊|面|话)./,
    more: [
      ['妈妈对我的成绩很满意。', 'Māma duì wǒ de chéngjì hěn mǎnyì.', 'Mum is pleased with my grades.'],
      ['奶奶对邻居很关心。', 'Nǎinai duì línjū hěn guānxīn.', 'Grandma cares a lot about her neighbours.'],
      ['你为什么对他这么生气？', 'Nǐ wèishénme duì tā zhème shēngqì?', 'Why are you so angry with him?'],
    ],
    slip: ['我很生气他。', '我对他很生气。', '生气 cannot take a person directly. Put 对 + person in front.'],
  },
  'social-3b': {
    form: 'A + 跟 + person (+ 一起) + verb', uses: /跟./,
    more: [
      ['我想跟你聊聊天。', 'Wǒ xiǎng gēn nǐ liáoliao tiān.', 'I’d like to chat with you.'],
      ['周末你跟谁一起去爬山？', 'Zhōumò nǐ gēn shéi yìqǐ qù pá shān?', 'Who are you going hiking with this weekend?'],
      ['他从来不跟别人借钱。', 'Tā cónglái bù gēn biéren jiè qián.', 'He never borrows money from other people.'],
    ],
    slip: ['我明天见面朋友。', '我明天跟朋友见面。', '见面 already has an object inside it (面), so the person needs 跟.'],
  },
  'social-3c': {
    form: 'subject + 一边 + action 1 + 一边 + action 2', uses: /一边.+一边/,
    more: [
      ['孩子们一边跑一边笑。', 'Háizimen yìbiān pǎo yìbiān xiào.', 'The children laughed as they ran.'],
      ['我们一边喝茶一边玩游戏。', 'Wǒmen yìbiān hē chá yìbiān wán yóuxì.', 'We played games while drinking tea.'],
      ['他喜欢一边洗澡一边唱歌。', 'Tā xǐhuan yìbiān xǐzǎo yìbiān chànggē.', 'He likes to sing in the shower.'],
    ],
    slip: ['我一边看电视，他一边做饭。', '我看电视的时候，他在做饭。', '一边…一边… is one person doing two things. For two people, use …的时候.'],
  },
  'social-3d': {
    form: 'verb + 得 + description', uses: DE,
    more: [
      ['他今天来得很早。', 'Tā jīntiān lái de hěn zǎo.', 'He came very early today.'],
      ['你的中文说得真好！', 'Nǐ de Zhōngwén shuō de zhēn hǎo!', 'You speak Chinese really well!'],
      ['我昨晚睡得不太好。', 'Wǒ zuówǎn shuì de bú tài hǎo.', 'I didn’t sleep very well last night.'],
    ],
    slip: ['他说中文得很好。', '他说中文说得很好。', '得 must follow the verb itself, so say the verb again after the object.'],
  },
  'social-4a': {
    form: 'subject + 既 A 又 B', uses: /既(?!然).+[又也]/,
    more: [
      ['这个房间既干净又安静。', 'Zhège fángjiān jì gānjìng yòu ānjìng.', 'This room is both clean and quiet.'],
      ['骑车上班既省钱又能锻炼身体。', 'Qí chē shàngbān jì shěng qián yòu néng duànliàn shēntǐ.', 'Cycling to work saves money and keeps you fit.'],
      ['她既会唱歌又会跳舞。', 'Tā jì huì chànggē yòu huì tiàowǔ.', 'She can both sing and dance.'],
    ],
    slip: ['他既聪明又懒。', '他很聪明，但是很懒。', 'A and B should point the same way, both good or both bad. For a contrast, use 但是.'],
  },
  'social-4b': {
    form: '只要 A，(subject) 就 B', uses: ZHIYAO,
    more: [
      ['只要你给我发短信，我就去接你。', 'Zhǐyào nǐ gěi wǒ fā duǎnxìn, wǒ jiù qù jiē nǐ.', 'Just text me and I’ll come and pick you up.'],
      ['只要大家在一起，我就很快乐。', 'Zhǐyào dàjiā zài yìqǐ, wǒ jiù hěn kuàilè.', 'As long as we’re all together, I’m happy.'],
      ['只要你不生气，我就告诉你。', 'Zhǐyào nǐ bù shēngqì, wǒ jiù gàosu nǐ.', 'As long as you don’t get angry, I’ll tell you.'],
    ],
    slip: ['只要你开心，就我开心。', '只要你开心，我就开心。', '就 goes after the subject of the second half.'],
  },
  'social-4c': {
    form: 'cause + 让 + person + (很) + feeling', uses: /[让使]./,
    more: [
      ['这个故事让我很难过。', 'Zhège gùshi ràng wǒ hěn nánguò.', 'This story made me very sad.'],
      ['你这么晚回家，让父母很担心。', 'Nǐ zhème wǎn huí jiā, ràng fùmǔ hěn dānxīn.', 'Coming home this late makes your parents worry.'],
      ['跟你聊天总是让我很开心。', 'Gēn nǐ liáotiān zǒngshì ràng wǒ hěn kāixīn.', 'Talking to you always makes me happy.'],
    ],
    slip: ['这个消息很吃惊我。', '这个消息让我很吃惊。', '吃惊 describes how someone feels, so it cannot take an object. Use 让 + person + feeling.'],
  },
  'social-4d': {
    form: '(subject) + 连 + extreme case + 都/也 + verb', uses: LIAN,
    more: [
      ['他连一句话也没说。', 'Tā lián yí jù huà yě méi shuō.', 'He didn’t say a single word.'],
      ['我忙得连朋友的生日都忘了。', 'Wǒ máng de lián péngyou de shēngrì dōu wàng le.', 'I was so busy I even forgot my friend’s birthday.'],
      ['连我妈妈都喜欢他。', 'Lián wǒ māma dōu xǐhuan tā.', 'Even my mum likes him.'],
    ],
    slip: ['连他来了。', '连他都来了。', '连 cannot work alone. 都 or 也 has to follow, before the verb.'],
  },
  'culture-3a': {
    form: 'verb + 得 + comment　·　verb + 得 + 不 + adjective', uses: DE,
    more: [
      ['这次考试你准备得怎么样？', 'Zhè cì kǎoshì nǐ zhǔnbèi de zěnmeyàng?', 'How well have you prepared for this exam?'],
      ['老师讲得很清楚。', 'Lǎoshī jiǎng de hěn qīngchu.', 'The teacher explains things very clearly.'],
      ['他汉字写得不太好看。', 'Tā Hànzì xiě de bú tài hǎokàn.', 'His handwriting in Chinese isn’t very pretty.'],
    ],
    slip: ['他不考得好。', '他考得不好。', 'The 不 goes after 得, with the comment.'],
  },
  'culture-3b': {
    form: '越来越 + adjective / feeling verb (+ 了)', uses: /越来越./,
    more: [
      ['天气越来越冷了。', 'Tiānqì yuè lái yuè lěng le.', 'The weather is getting colder and colder.'],
      ['我越来越喜欢学习汉字。', 'Wǒ yuè lái yuè xǐhuan xuéxí Hànzì.', 'I enjoy studying characters more and more.'],
      ['学中文的人越来越多。', 'Xué Zhōngwén de rén yuè lái yuè duō.', 'More and more people are learning Chinese.'],
    ],
    slip: ['天气越来越很冷。', '天气越来越冷。', 'No 很 or 非常 after 越来越. It already says how much.'],
  },
  'culture-3c': {
    form: 'A + 对 + topic + (很 / 不) 感兴趣', uses: /对.+兴趣/,
    more: [
      ['你对什么感兴趣？', 'Nǐ duì shénme gǎn xìngqù?', 'What are you interested in?'],
      ['我哥哥对历史特别感兴趣。', 'Wǒ gēge duì lìshǐ tèbié gǎn xìngqù.', 'My older brother is especially interested in history.'],
      ['她从小就对画画儿感兴趣。', 'Tā cóngxiǎo jiù duì huà huàr gǎn xìngqù.', 'She has been interested in drawing since she was little.'],
    ],
    slip: ['我感兴趣音乐。', '我对音乐感兴趣。', '感兴趣 cannot take an object. The topic goes in front, with 对.'],
  },
  'culture-3d': {
    form: 'time or event + 的时候，what happens', uses: /.的时候/,
    more: [
      ['吃饭的时候别看手机。', 'Chī fàn de shíhou bié kàn shǒujī.', 'Don’t look at your phone while you’re eating.'],
      ['我上大学的时候住在北京。', 'Wǒ shàng dàxué de shíhou zhù zài Běijīng.', 'I lived in Beijing when I was at university.'],
      ['下雨的时候，我喜欢在家看书。', 'Xià yǔ de shíhou, wǒ xǐhuan zài jiā kàn shū.', 'When it rains, I like to read at home.'],
    ],
    slip: ['的时候下雨，我在家看书。', '下雨的时候，我在家看书。', '的时候 comes at the end of the “when” part, not at the start like English “when”.'],
  },
  'culture-4a': {
    form: '只要 A，就 B　(compare: 只有 A，才 B)', uses: ZHIYAO,
    more: [
      ['只要认真学习，就能通过考试。', 'Zhǐyào rènzhēn xuéxí, jiù néng tōngguò kǎoshì.', 'As long as you study hard, you can pass the exam.'],
      ['只要每天写一点儿，汉字就不难。', 'Zhǐyào měi tiān xiě yìdiǎnr, Hànzì jiù bù nán.', 'If you just write a little every day, characters aren’t hard.'],
      ['只要你愿意学，我就教你。', 'Zhǐyào nǐ yuànyì xué, wǒ jiù jiāo nǐ.', 'As long as you’re willing to learn, I’ll teach you.'],
    ],
    slip: ['只有多练习，就能说好。', '只要多练习，就能说好。', '就 pairs with 只要 (“as long as”). 只有 (“only if”) pairs with 才.'],
  },
  'culture-4b': {
    form: '(subject) + 连 X 都/也 + verb', uses: LIAN,
    more: [
      ['这本书太有意思了，我连饭都忘了吃。', 'Zhè běn shū tài yǒu yìsi le, wǒ lián fàn dōu wàng le chī.', 'This book is so interesting that I even forgot to eat.'],
      ['他连这么难的字也会写。', 'Tā lián zhème nán de zì yě huì xiě.', 'He can even write characters as hard as this.'],
      ['教室里连一个人都没有。', 'Jiàoshì li lián yí ge rén dōu méiyǒu.', 'There isn’t a single person in the classroom.'],
    ],
    slip: ['我忘了连他的名字。', '我连他的名字都忘了。', 'The 连 phrase goes before the verb, followed by 都 or 也.'],
  },
  'culture-4c': {
    form: '随着 + X 的 + 发展 / 提高 / 变化，result', uses: /随着./,
    more: [
      ['随着互联网的发展，看报纸的人越来越少。', 'Suízhe hùliánwǎng de fāzhǎn, kàn bàozhǐ de rén yuè lái yuè shǎo.', 'As the internet has developed, fewer and fewer people read newspapers.'],
      ['随着季节的变化，树叶的颜色也变了。', 'Suízhe jìjié de biànhuà, shùyè de yánsè yě biàn le.', 'As the seasons changed, the leaves changed colour too.'],
      ['随着中文水平的提高，我能看懂中文电影了。', 'Suízhe Zhōngwén shuǐpíng de tígāo, wǒ néng kàndǒng Zhōngwén diànyǐng le.', 'As my Chinese has improved, I’ve become able to understand Chinese films.'],
    ],
    slip: ['科学随着发展，生活更方便了。', '随着科学的发展，生活更方便了。', '随着 comes first, then what is changing, then 的 + the change.'],
  },
  'culture-4d': {
    form: '为了 + goal，subject + action', uses: /为了./,
    more: [
      ['为了学好中文，她每天听中文歌。', 'Wèile xuéhǎo Zhōngwén, tā měi tiān tīng Zhōngwén gē.', 'To learn Chinese well, she listens to Chinese songs every day.'],
      ['为了身体健康，他不抽烟了。', 'Wèile shēntǐ jiànkāng, tā bù chōuyān le.', 'For the sake of his health, he has stopped smoking.'],
      ['为了不迟到，我坐出租车去学校。', 'Wèile bù chídào, wǒ zuò chūzūchē qù xuéxiào.', 'So as not to be late, I take a taxi to school.'],
    ],
    slip: ['为了我病了，我没去上课。', '因为我病了，所以没去上课。', '为了 gives a goal. To give a cause, use 因为.'],
  },
  'school-3a': {
    form: 'number + 加 / 减 / 乘以 / 除以 + number + 等于 + answer', uses: /等于/,
    more: [
      ['七加八等于十五。', 'Qī jiā bā děngyú shíwǔ.', 'Seven plus eight equals fifteen.'],
      ['一百减一等于九十九。', 'Yìbǎi jiǎn yī děngyú jiǔshíjiǔ.', 'A hundred minus one equals ninety-nine.'],
      ['九乘以九等于八十一。', 'Jiǔ chéngyǐ jiǔ děngyú bāshíyī.', 'Nine times nine equals eighty-one.'],
      ['二十除以五等于几？', 'Èrshí chúyǐ wǔ děngyú jǐ?', 'What is twenty divided by five?'],
    ],
    slip: ['三次四等于十二。', '三乘以四等于十二。', '次 counts how many times something happens. In a sum, “times” is 乘以 (or just 乘).'],
  },
  'school-3b': {
    form: 'thing + 有 + number + unit + 长 / 宽 / 高 / 重　·　有 + 多 + 长 / 宽 / 高？', uses: /有.+[长宽高重远深厚]/,
    more: [
      ['这座山有三千米高。', 'Zhè zuò shān yǒu sānqiān mǐ gāo.', 'This mountain is three thousand metres high.'],
      ['长城有两万多公里长。', 'Chángchéng yǒu liǎngwàn duō gōnglǐ cháng.', 'The Great Wall is more than twenty thousand kilometres long.'],
      ['这个西瓜有五公斤重。', 'Zhège xīguā yǒu wǔ gōngjīn zhòng.', 'This watermelon weighs five kilos.'],
      ['从我家到学校有两公里远。', 'Cóng wǒ jiā dào xuéxiào yǒu liǎng gōnglǐ yuǎn.', 'It is two kilometres from my home to school.'],
    ],
    slip: ['这条河有多少长？', '这条河有多长？', 'To ask about size, use 多 + adjective (多长, 多高, 多重). 多少 asks how many things there are.'],
  },
  'school-3c': {
    form: 'A + 在 + B + 的 + 东 / 南 / 西 / 北 + 边', uses: /在.+的.*[东南西北]/,
    more: [
      ['加拿大在美国的北边。', 'Jiānádà zài Měiguó de běibian.', 'Canada is to the north of the United States.'],
      ['非洲在欧洲的南边。', 'Fēizhōu zài Ōuzhōu de nánbian.', 'Africa is to the south of Europe.'],
      ['上海在北京的东南边。', 'Shànghǎi zài Běijīng de dōngnánbian.', 'Shanghai is to the south-east of Beijing.'],
      ['图书馆在教学楼的西边。', 'Túshūguǎn zài jiàoxuélóu de xībian.', 'The library is to the west of the teaching building.'],
    ],
    slip: ['日本在东边的中国。', '日本在中国的东边。', 'The place you measure from comes first, then 的, then the direction.'],
  },
  'school-3d': {
    form: '越 + A，越 + B　·　subject + 越 + verb + 越 + adjective', uses: /越(?!来越).+越/,
    more: [
      ['你越往北走，天气越冷。', 'Nǐ yuè wǎng běi zǒu, tiānqì yuè lěng.', 'The further north you go, the colder the weather.'],
      ['风越刮越大。', 'Fēng yuè guā yuè dà.', 'The wind is blowing harder and harder.'],
      ['星星离我们越远，看起来越小。', 'Xīngxing lí wǒmen yuè yuǎn, kàn qǐlai yuè xiǎo.', 'The further a star is from us, the smaller it looks.'],
      ['这道题我越想越不明白。', 'Zhè dào tí wǒ yuè xiǎng yuè bù míngbai.', 'The more I think about this question, the less I understand it.'],
    ],
    slip: ['山越高，气温越很低。', '山越高，气温越低。', 'No 很 after 越. 越 already says that the amount keeps changing.'],
  },
  'school-4a': {
    form: 'whole + 分之 + part　·　百分之 + number', uses: /分之/,
    more: [
      ['地球表面大约百分之七十一是海洋。', 'Dìqiú biǎomiàn dàyuē bǎifēnzhī qīshíyī shì hǎiyáng.', 'About seventy-one percent of the earth’s surface is ocean.'],
      ['他花了二分之一的零花钱。', 'Tā huā le èr fēn zhī yī de línghuāqián.', 'He spent half of his pocket money.'],
      ['这个月的雨量下降了百分之三十。', 'Zhège yuè de yǔliàng xiàjiàng le bǎifēnzhī sānshí.', 'Rainfall this month fell by thirty percent.'],
      ['五分之二写成小数是零点四。', 'Wǔ fēn zhī èr xiě chéng xiǎoshù shì líng diǎn sì.', 'Two fifths written as a decimal is 0.4.'],
    ],
    slip: ['二十百分之的学生迟到了。', '百分之二十的学生迟到了。', '百分之 comes first and the number follows it, the reverse of “twenty percent”.'],
  },
  'school-4b': {
    form: 'A + 是 + B + 的 + number + 倍', uses: /.倍/, mark: ['倍'],
    more: [
      ['中国的面积大约是日本的二十五倍。', 'Zhōngguó de miànjī dàyuē shì Rìběn de èrshíwǔ bèi.', 'China’s area is about twenty-five times Japan’s.'],
      ['太阳的直径大约是地球的一百零九倍。', 'Tàiyáng de zhíjìng dàyuē shì dìqiú de yìbǎi líng jiǔ bèi.', 'The sun’s diameter is about 109 times the earth’s.'],
      ['我哥哥的年龄是我的两倍。', 'Wǒ gēge de niánlíng shì wǒ de liǎng bèi.', 'My older brother is twice my age.'],
      ['这个城市的人口是十年前的三倍。', 'Zhège chéngshì de rénkǒu shì shí nián qián de sān bèi.', 'This city has three times the population it had ten years ago.'],
    ],
    slip: ['中国的人口是四倍美国的。', '中国的人口是美国的四倍。', 'The thing you compare with comes first, then 的, then the number and 倍.'],
  },
  'school-4c': {
    form: 'whole + 由 + parts + 组成', uses: /由.+组成/,
    more: [
      ['空气主要由氮气和氧气组成。', 'Kōngqì zhǔyào yóu dànqì hé yǎngqì zǔchéng.', 'Air is made up mainly of nitrogen and oxygen.'],
      ['一个星期由七天组成。', 'Yí ge xīngqī yóu qī tiān zǔchéng.', 'A week is made up of seven days.'],
      ['这支球队由十一个人组成。', 'Zhè zhī qiúduì yóu shíyī ge rén zǔchéng.', 'This team is made up of eleven people.'],
      ['植物的细胞由很多部分组成。', 'Zhíwù de xìbāo yóu hěn duō bùfen zǔchéng.', 'A plant cell is made up of many parts.'],
    ],
    slip: ['水组成由氢和氧。', '水由氢和氧组成。', '由 introduces the parts, and 组成 goes at the very end.'],
  },
  'school-4d': {
    form: 'cause + 使 + thing or person + result　(spoken: 让)', uses: /(^|[^即大天促])使(?!用|劲|馆|者)./,
    more: [
      ['太阳的能量使植物生长。', 'Tàiyáng de néngliàng shǐ zhíwù shēngzhǎng.', 'The sun’s energy makes plants grow.'],
      ['运动使心脏跳得更快。', 'Yùndòng shǐ xīnzàng tiào de gèng kuài.', 'Exercise makes the heart beat faster.'],
      ['这次失败使他明白了很多。', 'Zhè cì shībài shǐ tā míngbai le hěn duō.', 'This failure taught him a great deal.'],
      ['电使我们的生活方便多了。', 'Diàn shǐ wǒmen de shēnghuó fāngbiàn duō le.', 'Electricity has made our lives much more convenient.'],
    ],
    slip: ['老师使我们回家。', '老师让我们回家。', '使 gives a cause and its result. To tell or allow someone to do something, use 让.'],
  },
}
