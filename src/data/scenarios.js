// Situations for the texting simulator (Texting page). The AI plays `who`; you play `me`.
//   channel:  wechat | sms | email      register: formal | polite | casual | intimate
//   opener:   their first message ([zh, en]) when they write first; leave it out when you start.
//   goals:    three things you have to get done; the grade checks each one.
// Add a situation by adding an object here; nothing else needs to change.

export const CHANNELS = {
  wechat: { label: 'WeChat', zh: '微信', icon: '💬' },
  sms: { label: 'Text', zh: '短信', icon: '📱' },
  email: { label: 'Email', zh: '邮件', icon: '✉️' },
}
export const REGISTERS = {
  formal: { label: 'Formal', zh: '正式', hint: '您, titles, full polite sentences' },
  polite: { label: 'Polite', zh: '客气', hint: 'courteous, 麻烦您 / 不好意思' },
  casual: { label: 'Casual', zh: '随意', hint: '你, relaxed, particles and emoji are fine' },
  intimate: { label: 'Close', zh: '亲密', hint: 'warm and playful, formality sounds cold' },
}

export const SCENARIOS = [
  {
    id: 'boss-day-off', track: 'business', channel: 'wechat', register: 'formal', level: 4,
    title: 'Asking your boss for Friday off', who: '王总', role: 'your department manager, busy and a bit strict',
    me: 'an employee on her team',
    brief: 'You need this Friday off for a family matter, in a week with a project deadline. Message your manager on WeChat and get it approved.',
    goals: ['Open respectfully and ask for Friday off', 'Give a reason and say how your work will be covered', 'Agree on what you will finish before you leave'],
  },
  {
    id: 'hotpot-invite', track: 'social', channel: 'wechat', register: 'casual', level: 4,
    title: 'Hotpot on Saturday', who: '小雨', role: 'a good friend',
    me: 'her friend',
    brief: 'Your friend is organising hotpot. You want to go but you are busy until 8 pm that day.',
    goals: ['Say yes, but explain you can only come later', 'Settle a time and place that works', 'Ask who else is coming or what to bring'],
    opener: ['周六晚上有空吗？我们几个想去吃火锅🍲', 'Are you free Saturday night? A few of us want to go for hotpot.'],
  },
  {
    id: 'partner-late', track: 'social', channel: 'wechat', register: 'intimate', level: 4,
    title: 'Running late for dinner', who: '琪琪', role: 'your girlfriend, who has been looking forward to dinner together',
    me: 'her partner',
    brief: 'A meeting ran over and you will be at least an hour late for dinner. Break the news kindly and make a new plan.',
    goals: ['Tell her you will be late and apologise warmly', 'Suggest a new plan for dinner tonight', 'Make it up to her with something specific'],
    opener: ['你今天几点下班呀？晚饭想吃什么～', 'What time do you finish today? What do you feel like for dinner?'],
  },
  {
    id: 'courier-not-home', track: 'everyday', channel: 'sms', register: 'polite', level: 4,
    title: 'The courier is at your door', who: '快递员', role: 'a delivery courier in a hurry',
    me: 'the customer',
    brief: 'A parcel has arrived but you are at work until 6 pm. Sort out what happens to it.',
    goals: ['Explain that nobody is home right now', 'Ask him to leave it somewhere safe or come back at a set time', 'Confirm the details and thank him'],
    opener: ['您好，您有一个快递到了，现在家里有人吗？', 'Hello, a parcel has arrived for you. Is anyone home right now?'],
  },
  {
    id: 'landlord-ac', track: 'everyday', channel: 'wechat', register: 'polite', level: 4,
    title: 'The air conditioner is broken', who: '李阿姨', role: 'your landlady, friendly but slow to spend money',
    me: 'her tenant',
    brief: 'The air conditioner in your bedroom stopped cooling two days ago. Message your landlady and get it repaired this week.',
    goals: ['Greet her politely and describe the problem', 'Ask her to send someone to repair it', 'Agree on a day and time when you are home'],
  },
  {
    id: 'client-postpone', track: 'business', channel: 'email', register: 'formal', level: 5,
    title: 'Postponing a client meeting', who: '陈经理', role: 'a manager at a client company',
    me: 'the account contact at your company',
    subject: '关于周四会议时间的调整',
    brief: 'You have to move Thursday\'s 2 pm meeting with a client because your director is travelling. Email the client.',
    goals: ['Use a proper email opening and closing', 'Apologise and explain why the meeting must move', 'Offer two new times and confirm the agenda stays the same'],
  },
  {
    id: 'interview-invite', track: 'business', channel: 'email', register: 'formal', level: 5,
    title: 'Replying to an interview invitation', who: '刘女士', role: 'an HR officer at a company you applied to',
    me: 'a job applicant',
    subject: '面试邀请',
    brief: 'HR has invited you to an interview. Reply to accept and find out what you need to know.',
    goals: ['Thank her and confirm you will attend', 'Ask whether it is online or in person', 'Ask what you should prepare or bring'],
    opener: ['您好：\n\n感谢您申请我们公司的职位。我们想邀请您参加面试，时间是下周二上午十点。请回复确认是否方便。\n\n祝好\n刘女士\n人力资源部', 'Hello,\n\nThank you for applying for a position at our company. We would like to invite you to an interview next Tuesday at 10 am. Please reply to confirm whether that suits you.\n\nBest wishes,\nMs Liu, Human Resources'],
  },
  {
    id: 'coworker-report', track: 'business', channel: 'wechat', register: 'casual', level: 4,
    title: 'The report is due tomorrow', who: '阿杰', role: 'a coworker you get along with, who is behind on his half',
    me: 'his teammate',
    brief: 'Your joint report is due tomorrow at noon and his data is not ready. Work out a plan without doing all of it yourself.',
    goals: ['Find out exactly what he still has to do', 'Split the remaining work fairly', 'Set a time tonight to put it together'],
    opener: ['明天的报告你写完了吗？我这边数据还没整理好😭', 'Have you finished tomorrow\'s report? I still haven\'t sorted out the data on my side.'],
  },
  {
    id: 'restaurant-booking', track: 'food', channel: 'sms', register: 'polite', level: 4,
    title: 'Booking a table for six', who: '餐厅前台', role: 'the front desk of a popular restaurant',
    me: 'a customer',
    brief: 'You want a table for six this Saturday at 7 pm, ideally a private room. One of your friends is vegetarian.',
    goals: ['Ask for a table for six on Saturday evening', 'Ask about a private room and deal with whatever they offer', 'Mention the vegetarian guest and confirm the booking'],
  },
  {
    id: 'tutor-reschedule', track: 'culture', channel: 'wechat', register: 'polite', level: 4,
    title: 'Moving your Chinese class', who: '张老师', role: 'your Chinese tutor',
    me: 'her student',
    brief: 'You cannot make Wednesday\'s lesson because of a business trip. Reschedule and ask about the homework.',
    goals: ['Tell her respectfully that you cannot come on Wednesday', 'Find a new time this week or next', 'Ask what to study or hand in before then'],
  },
  {
    id: 'chengdu-trip', track: 'travel', channel: 'wechat', register: 'casual', level: 4,
    title: 'Planning a trip to Chengdu', who: '大伟', role: 'a friend you are travelling with',
    me: 'his travel buddy',
    brief: 'The two of you are going to Chengdu over the May holiday. Sort out the transport and the hotel.',
    goals: ['Decide between the high-speed train and flying, with a reason', 'Agree on a budget for the hotel', 'Decide who books what, and by when'],
    opener: ['五一去成都的事，你想坐高铁还是飞机？', 'About Chengdu over the May holiday: do you want to take the high-speed train or fly?'],
  },
  {
    id: 'wrong-size', track: 'everyday', channel: 'wechat', register: 'polite', level: 4,
    title: 'The jacket is the wrong size', who: '客服小美', role: 'customer service for an online shop',
    me: 'a customer',
    brief: 'You ordered a jacket in L and received an M. You want to exchange it, not get a refund, and you do not want to pay the shipping.',
    goals: ['Explain what you ordered and what arrived', 'Ask for an exchange rather than a refund', 'Sort out who pays for return shipping'],
    opener: ['您好，这里是客服小美，请问有什么可以帮您？', 'Hello, this is Xiaomei from customer service. How can I help you?'],
  },
  {
    id: 'new-year-dinner', track: 'culture', channel: 'wechat', register: 'polite', level: 4,
    title: 'Invited for Spring Festival dinner', who: '阿姨', role: 'your close friend\'s mother, warm and generous',
    me: 'her child\'s friend, a foreigner spending the holiday in China',
    brief: 'Your friend\'s mother has invited you to the family\'s New Year\'s Eve dinner. Accept the way a well-mannered guest would.',
    goals: ['Accept warmly and thank her, using respectful language', 'Ask what time to arrive and whether you can bring something', 'Add a suitable New Year greeting'],
    opener: ['过年来家里吃年夜饭吧，阿姨给你包饺子！', 'Come to our place for New Year\'s Eve dinner. Auntie will make dumplings for you!'],
  },
  {
    id: 'recommendation-letter', track: 'culture', channel: 'email', register: 'formal', level: 5,
    title: 'Asking for a recommendation letter', who: '王教授', role: 'a professor who taught you last year',
    me: 'a former student',
    subject: '推荐信请求',
    brief: 'You are applying for a language programme and need a recommendation letter within three weeks. Email your former professor.',
    goals: ['Open properly and remind the professor who you are', 'Ask for the letter and explain what it is for', 'Give the deadline politely and offer to send materials'],
  },
  {
    id: 'language-exchange', track: 'social', channel: 'wechat', register: 'casual', level: 3,
    title: 'A new language exchange partner', who: '思雨', role: 'someone your age from a language exchange group',
    me: 'a Chinese learner',
    brief: 'Someone from a language exchange group has added you. Get to know her and set up a first call.',
    goals: ['Introduce yourself and say how long you have studied Chinese', 'Find something you have in common', 'Arrange a time for a first video call'],
    opener: ['嗨！我是思雨，在语言交换群里看到你的。你学中文多久了？', 'Hi! I\'m Siyu, I saw you in the language exchange group. How long have you been learning Chinese?'],
  },
  {
    id: 'driver-pickup', track: 'travel', channel: 'sms', register: 'polite', level: 4,
    title: 'Your driver can\'t find you', who: '司机师傅', role: 'a ride-hailing driver waiting outside a big shopping mall',
    me: 'the passenger',
    brief: 'Your driver has arrived but is at a different entrance. Help him find you quickly.',
    goals: ['Say exactly where you are standing', 'Describe yourself or a landmark so he can spot you', 'Ask him to wait a moment or agree where to meet'],
    opener: ['您好，我到了，没看到您，您在哪个门？', 'Hello, I\'ve arrived but I can\'t see you. Which entrance are you at?'],
  },
  {
    id: 'client-follow-up', track: 'business', channel: 'wechat', register: 'formal', level: 5,
    title: 'Following up after a meeting', who: '赵总', role: 'a senior client you met this afternoon',
    me: 'the salesperson who presented to him',
    brief: 'You met this client today and it went well. Follow up on WeChat the same evening and get a next step.',
    goals: ['Thank him for his time, respectfully', 'Summarise the one or two points you agreed on', 'Propose a concrete next step and a date'],
  },
  {
    id: 'roommate-cake', track: 'everyday', channel: 'wechat', register: 'casual', level: 4,
    title: 'Who ate the cake?', who: '小陈', role: 'your roommate, annoyed but trying to be nice about it',
    me: 'the roommate who ate it',
    brief: 'You ate your roommate\'s cake last night, thinking it was for sharing. Smooth it over, and bring up the cleaning rota while you are at it.',
    goals: ['Own up and apologise without making it awkward', 'Offer to replace it', 'Raise the cleaning schedule and agree on something'],
    opener: ['冰箱里的蛋糕是你吃的吗？🙂', 'Was it you who ate the cake in the fridge? 🙂'],
  },
  {
    id: 'hotel-late-checkin', track: 'travel', channel: 'email', register: 'polite', level: 4,
    title: 'Arriving late at the hotel', who: '酒店前台', role: 'the reservations desk of a hotel in Shanghai',
    me: 'a guest with a booking',
    subject: '关于晚到入住和接机',
    brief: 'Your flight lands at 11:30 pm, so you will reach the hotel after midnight. Email to keep your room and ask about an airport pickup.',
    goals: ['Give your booking details and your arrival time', 'Ask them to hold the room for a late check-in', 'Ask whether they offer airport pickup and what it costs'],
  },
  {
    id: 'training-injury', track: 'social', channel: 'wechat', register: 'casual', level: 4,
    title: 'Skipping training tonight', who: '阿龙', role: 'a training partner from your jiu-jitsu gym',
    me: 'his teammate',
    brief: 'You hurt your shoulder at the last session. Tell your training partner you are out tonight and make a plan for later.',
    goals: ['Explain that you are injured and how it happened', 'Turn down tonight but suggest another day', 'Ask him for advice on recovering'],
    opener: ['今晚去训练吗？教练说要练摔跤💪', 'Are you coming to training tonight? Coach says we\'re drilling takedowns.'],
  },
]

export const SCENARIO_BY_ID = Object.fromEntries(SCENARIOS.map(s => [s.id, s]))

// The first conversation, straight after signing up (components/Welcome.jsx). `track` is where lessons continue
// afterwards: Food & Dining opens at HSK 3, Everyday Life at HSK 4. `short` asks the server for a quick,
// friendly exchange that closes after about three messages, and `starters` are replies the learner can tap to begin with.
export const FIRST_CHATS = [
  {
    pick: 'new', track: 'food', zh: '初', label: 'I know some basics', hint: 'You get replies to tap and send', after: 'lesson',
    chat: {
      id: 'first-dinner', short: true, track: 'everyday', channel: 'wechat', register: 'casual', level: 2,
      title: 'Dinner this weekend?', who: '小雨', role: 'a friendly new friend', me: 'her friend, who is learning Chinese',
      brief: 'Your friend wants to have dinner with you this weekend.',
      goals: ['Say yes to dinner', 'Say what you want to eat'],
      opener: ['你好！这个周末一起吃饭吗？', 'Hi! Shall we have dinner together this weekend?'],
      starters: [['好啊！我想吃面条。', 'Hǎo a! Wǒ xiǎng chī miàntiáo.', 'Sure! I want to eat noodles.'], ['可以，星期六怎么样？', 'Kěyǐ, xīngqīliù zěnmeyàng?', 'OK, how about Saturday?']],
    },
  },
  {
    pick: 'chat', track: 'food', zh: '中', label: 'I can hold a simple chat', hint: 'Around HSK 3', after: 'placement',
    chat: {
      id: 'first-hotpot', short: true, track: 'social', channel: 'wechat', register: 'casual', level: 3,
      title: 'Hotpot on Saturday', who: '小雨', role: 'a good friend', me: 'her friend',
      brief: 'Your friend is organising hotpot. You want to go, but you are busy until 8 pm.',
      goals: ['Say yes, but explain you will be late', 'Ask what you should bring'],
      opener: ['周六晚上有空吗？我们几个想去吃火锅🍲', 'Are you free Saturday night? A few of us want to go for hotpot.'],
      starters: [['有空！不过我八点才下班，可以晚点到吗？', 'Yǒu kòng! Búguò wǒ bā diǎn cái xiàbān, kěyǐ wǎn diǎn dào ma?', 'I’m free! But I only finish work at 8. Can I come a bit later?']],
    },
  },
  {
    pick: 'strong', track: 'everyday', zh: '高', label: 'I’m comfortable texting', hint: 'HSK 4 and up', after: 'placement',
    chat: {
      id: 'first-boss', short: true, track: 'business', channel: 'wechat', register: 'formal', level: 4,
      title: 'Your boss needs you on Friday', who: '王总', role: 'your department manager, busy and a bit strict', me: 'an employee on her team',
      brief: 'Your manager wants you in a meeting on Friday afternoon, but you have a family matter and need that afternoon off. Mind your tone.',
      goals: ['Explain politely why you cannot make it', 'Offer another way to cover the meeting'],
      opener: ['周五下午两点有个客户会议，你也来参加一下。', 'There’s a client meeting at 2 on Friday afternoon. Please join us.'],
    },
  },
]
