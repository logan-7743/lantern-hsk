// The texting guide (/learn/texting-in-chinese/). Original example messages: [who, 中文, pinyin, English].
export const EXAMPLES = [
  { id: 'boss', title: 'Asking your boss for a day off (WeChat)', tone: 'Formal: 您, their title, a reason, and a plan for your work.',
    chat: [
      ['me', '王总您好，不好意思打扰您。我家里有点事，这周五想请一天假，您看可以吗？', 'Wáng zǒng nín hǎo, bù hǎoyìsi dǎrǎo nín. Wǒ jiālǐ yǒu diǎn shì, zhè zhōuwǔ xiǎng qǐng yì tiān jià, nín kàn kěyǐ ma?', 'Hello Ms Wang, sorry to bother you. Something has come up at home and I would like to take this Friday off. Would that be all right?'],
      ['them', '周五？那报告怎么办？', 'Zhōuwǔ? Nà bàogào zěnme bàn?', 'Friday? What about the report?'],
      ['me', '报告我周四下班前发给您，有急事您随时给我打电话。', 'Bàogào wǒ zhōusì xiàbān qián fā gěi nín, yǒu jíshì nín suíshí gěi wǒ dǎ diànhuà.', 'I will send you the report before the end of Thursday. If anything urgent comes up, call me any time.'],
    ],
    slip: ['你好，我周五不来。', 'Nǐ hǎo, wǒ zhōuwǔ bù lái.', 'The grammar is fine, but it announces a decision instead of asking, uses 你 with a superior, and gives no reason.'] },
  { id: 'landlord', title: 'Telling your landlord something is broken (WeChat)', tone: 'Polite and warm: a respectful form of address, the problem, then 麻烦您.',
    chat: [
      ['me', '李阿姨您好，卧室的空调坏了，这两天一直不制冷。麻烦您找人来看一下，可以吗？', 'Lǐ āyí nín hǎo, wòshì de kōngtiáo huài le, zhè liǎng tiān yìzhí bú zhìlěng. Máfan nín zhǎo rén lái kàn yíxià, kěyǐ ma?', 'Hello Auntie Li, the bedroom air conditioner is broken and has not been cooling for two days. Could you please get someone to look at it?'],
      ['them', '好的，你什么时候在家？', 'Hǎo de, nǐ shénme shíhou zài jiā?', 'OK. When are you home?'],
      ['me', '我明天下午两点以后都在家。谢谢您！', 'Wǒ míngtiān xiàwǔ liǎng diǎn yǐhòu dōu zài jiā. Xièxie nín!', 'I am home any time after two tomorrow afternoon. Thank you!'],
    ] },
  { id: 'courier', title: 'Answering a courier who is at your door (text message)', tone: 'Short and practical, still polite.',
    chat: [
      ['them', '您好，您的快递到了，家里有人吗？', 'Nín hǎo, nín de kuàidì dào le, jiālǐ yǒu rén ma?', 'Hello, your parcel is here. Is anyone home?'],
      ['me', '不好意思，我现在不在家。麻烦您放在门口就行，谢谢！', 'Bù hǎoyìsi, wǒ xiànzài bú zài jiā. Máfan nín fàng zài ménkǒu jiù xíng, xièxie!', 'Sorry, I am not home right now. Please just leave it at the door, thanks!'],
    ] },
  { id: 'friend', title: 'Making plans with a friend (WeChat)', tone: 'Casual: 你, short messages, particles such as 呀, 啊 and 吧.',
    chat: [
      ['them', '周六晚上有空吗？一起吃火锅呀', 'Zhōuliù wǎnshang yǒu kòng ma? Yìqǐ chī huǒguō ya', 'Free Saturday night? Let’s get hotpot'],
      ['me', '好啊！不过我八点才下班，你们先吃，我晚点到', 'Hǎo a! Búguò wǒ bā diǎn cái xiàbān, nǐmen xiān chī, wǒ wǎn diǎn dào', 'Sure! But I don’t finish work until eight. You start, I’ll come a bit later'],
    ],
    slip: ['您好，非常感谢您的邀请。', 'Nín hǎo, fēicháng gǎnxiè nín de yāoqǐng.', 'Correct Chinese, but far too stiff. A friend would wonder whether you are annoyed.'] },
  { id: 'client', title: 'Moving a meeting with a client (email)', tone: 'Formal email: greeting with a title, an apology, new times, and a closing line.',
    chat: [
      ['me', '陈经理，您好：\n非常抱歉，因为我们总监临时出差，周四下午的会议需要改期。您看下周二上午十点或者下周三下午两点方便吗？会议内容不变。\n给您带来不便，请您谅解。\n祝好\n大卫', 'Chén jīnglǐ, nín hǎo: Fēicháng bàoqiàn, yīnwèi wǒmen zǒngjiān línshí chūchāi, zhōusì xiàwǔ de huìyì xūyào gǎiqī. Nín kàn xià zhōu’èr shàngwǔ shí diǎn huòzhě xià zhōusān xiàwǔ liǎng diǎn fāngbiàn ma? Huìyì nèiróng bú biàn. Gěi nín dàilái búbiàn, qǐng nín liàngjiě. Zhù hǎo, Dàwèi', 'Dear Manager Chen, I am very sorry, but our director has to travel at short notice, so Thursday afternoon’s meeting needs to be rescheduled. Would next Tuesday at 10 am or next Wednesday at 2 pm suit you? The agenda stays the same. We apologise for the inconvenience. Best wishes, David'],
    ] },
]
export const TONE = [
  ['Boss, client, official', '您', '王总您好 / 陈经理，您好：', '请您… · 您看可以吗？', 'Slang, most emoji, bare commands'],
  ['Landlord, courier, shop', '您 or 你', '您好 / 李阿姨您好', '麻烦您… · 不好意思', 'Long formal set phrases'],
  ['Friend, close colleague', '你', '在吗？ / no greeting at all', '…吧 · …呀 · 哈哈', '您, 尊敬的, 此致敬礼'],
  ['Partner', '你, a nickname', '宝贝 / no greeting at all', '…嘛 · …啦 · 想你', 'Anything that sounds like work'],
]
