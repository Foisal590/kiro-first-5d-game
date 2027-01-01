// All seven chapters of UP Chairman (web prototype), Vote Churi. Fictional village, fictional people, no real parties.
import type { Chapter, Choice, Dialog, Line, Speaker } from './types';

const L = (s: Speaker, bn: string, en: string): Line => ({ s, bn, en });
const D = (id: string, lines: Line[], choices?: Choice[], after?: Line[]): Dialog => ({ id, lines, choices, after });
const T = (bn: string, en: string) => ({ bn, en });


export const CHAPTERS: Chapter[] = [
  // ───────────────────────────── Chapter 1 ─────────────────────────────
  {
    n: 1,
    title: T('গ্রামে ফেরা', 'Return to the Village'),
    tagline: T('বারো বছর পর রহিম ফিরলো নিজামপুরে।', 'After twelve years, Rahim comes home to Nijampur.'),
    season: 'hemonto',
    objectives: [
      {
        id: 'c1_arrive', kind: 'cutscene', at: 'ghat',
        text: T('নদীর ঘাটে নামো', 'Step off at the river ghat'),
        setup: { time: 16.6, rain: 0, fog: 0.15, crowd: 'none', spawnAt: 'ghat' },
        dialog: D('c1_arrive', [
          L('narrator', 'শহরে বারো বছর চাকরি করে রহিম ফিরলো নিজের গ্রাম নিজামপুরে, নিজামপুর ইউনিয়নের ৯ নম্বর ওয়ার্ডে।', 'After twelve years of city jobs, Rahim returns to his village, Nijampur, Ward 9 of Nijampur Union.'),
          L('rahim', 'আহা, সেই নদী, সেই বাতাস! শহরে তো বাতাসও বোতলে কিনে খেতে হয়।', 'Ah, the same river, the same breeze! In the city you buy even air in bottles.'),
          L('rahim', 'এবার ঠিক করেছি, গ্রামের জন্য কিছু করবো। দরকার হলে চেয়ারম্যান হবো!', 'This time I will do something for the village. Even become chairman if I must!'),
        ]),
      },
      {
        id: 'c1_sumon', kind: 'talk', npc: 'sumon', at: [36, 8],
        text: T('ঘাটে সুমনের সাথে দেখা করো (WASD / জয়স্টিক)', 'Meet Sumon at the ghat (WASD / joystick)'),
        dialog: D('c1_sumon', [
          L('sumon', 'রহিম ভাই! আপনে আইছেন! আজকের দিনটা ইতিহাসে লেইখা রাখা লাগবো।', 'Rahim bhai! You came! Today goes into the history books.'),
          L('rahim', 'সুমন! এখনো সেই আগের মতো ফাইটার?', 'Sumon! Still the same old fighter?'),
          L('sumon', 'ফাইটার না ভাই, শান্তিপ্রিয় নাগরিক। খালি কেউ আপনেরে কিছু কইলে হাত একটু নিশপিশ করে।', 'Not a fighter, bhai, a peace-loving citizen. My hands just itch a little when someone insults you.'),
          L('sumon', 'চলেন চায়ের দোকানে। মুরুব্বি চাচা আপনের লাইগা বইসা আছে।', 'Come to the tea stall. Murobbi Chacha is waiting for you.'),
        ]),
        done: { unlock: ['sumon'] },
      },
      {
        id: 'c1_cha', kind: 'goto', at: 'chaDokan', r: 7,
        text: T('চায়ের দোকানে যাও (Shift / দৌড় বোতাম)', 'Go to the tea stall (Shift / run button)'),
      },
      {
        id: 'c1_murobbi', kind: 'talk', npc: 'murobbi', at: [8, 10],
        text: T('মুরুব্বি চাচার দোয়া নাও', 'Get Murobbi Chacha\'s blessing'),
        dialog: D('c1_murobbi', [
          L('murobbi', 'আসসালামু আলাইকুম, বাবা রহিম। শুনলাম তুমি নাকি চেয়ারম্যান হইতে চাও?', 'Assalamualaikum, Rahim. I hear you want to be chairman?'),
          L('rahim', 'জি চাচা। গ্রামের রাস্তা ভাঙা, সেতু নড়বড়ে, স্কুলের চালে ফুটা।', 'Yes, Chacha. The roads are broken, the bridge wobbles, the school roof leaks.'),
          L('murobbi', 'কথা তো ভালো। কিন্তু ভোটের আগে সবাই ফেরেশতা, ভোটের পরে সবাই ঠিকাদার।', 'Fine words. But before the vote everyone is an angel, after the vote everyone is a contractor.'),
          L('murobbi', 'তুমি কোনটা হইবা?', 'Which will you be?'),
        ], [
          { bn: 'চাচা, আমি মানুষের পাহারাদার হবো, মালিক না।', en: 'Chacha, I will be the people\'s watchman, not their master.', fx: { astha: 5, sotota: 5 },
            reply: [L('murobbi', 'মাশাল্লাহ। কথাটা মনে রাইখো, পরীক্ষা আসবে।', 'Mashallah. Remember those words, the test will come.')] },
          { bn: 'আগে জিতি চাচা, পরে দেখা যাবে।', en: 'Let me win first, Chacha, we\'ll see later.', fx: { sotota: -5, bhoy: 3 },
            reply: [L('murobbi', 'হুম। এই কথা কালুও কইছিলো।', 'Hmm. Kalu said the same thing once.')] },
        ], [
          L('murobbi', 'যাও, আগে বাড়ি যাও। তোমার বোন মিতু তো সারাদিন মোবাইলে লাইভ করে।', 'Go home first. Your sister Mitu is live on her phone all day.'),
        ]),
        done: { note: 'unionParishad' },
      },
      {
        id: 'c1_home', kind: 'goto', at: 'rahimHouse', r: 9,
        text: T('৯ নম্বর ওয়ার্ডে, নিজামপুর গ্রামে নিজের বাড়িতে যাও', 'Go home to Nijampur village, Ward 9'),
      },
      {
        id: 'c1_mitu', kind: 'talk', npc: 'mitu', at: [-122, 124],
        text: T('বোন মিতুর সাথে দেখা করো', 'Meet your sister Mitu'),
        dialog: D('c1_mitu', [
          L('mitu', 'ভাইয়া! আমি জানতাম তুমি আসবা! আমার পেজে এখন বারোশো ফলোয়ার!', 'Bhaiya! I knew you would come! My page has twelve hundred followers now!'),
          L('rahim', 'বারোশো? পুরা ইউনিয়নে তো এগারো হাজার ভোটার।', 'Twelve hundred? The whole union has eleven thousand voters.'),
          L('mitu', 'এইজন্যই তো! আমি তোমার প্রচার লাইভ করবো। হ্যাশট্যাগ চেয়ারম্যান সাহেব!', 'Exactly! I will livestream your campaign. Hashtag Chairman Saheb!'),
          L('narrator', 'চরিত্র বদলাতে Tab চাপো, অথবা ডান পাশের চরিত্র বদলের বোতাম ছোঁও।', 'Press Tab, or tap the switch button on the right, to change characters.'),
        ]),
        done: { unlock: ['mitu'] },
      },
      {
        id: 'c1_live', kind: 'minigame', game: 'live', at: 'bazar', as: 'mitu',
        text: T('মিতু হয়ে হাট-বাজারে ফেসবুক লাইভ করো', 'As Mitu, go live on Facebook from the hat-bazar'),
        done: { fx: { astha: 4 }, note: 'socialMedia' },
      },
      {
        id: 'c1_bridge', kind: 'goto', at: [40, 0], r: 8, as: 'rahim',
        text: T('রহিম হয়ে বাঁশের সেতুতে যাও', 'As Rahim, go to the bamboo bridge'),
        arrive: D('c1_kalu', [
          L('kalu', 'আরে আরে! শহরের বাবু গ্রামে আসছে! ইস্ত্রি করা জামা, পালিশ করা জুতা!', 'Well, well! The city babu is back! Ironed shirt, polished shoes!'),
          L('rahim', 'কালু ভাই, আসসালামু আলাইকুম। ভালো আছেন?', 'Kalu bhai, assalamualaikum. Are you well?'),
          L('kalu', 'আমি সবসময় ভালো থাকি। এই সেতুর যত বাঁশ, সব আমার দেওয়া। চেয়ারম্যান হওয়ার শখ? শখ মিটাই দিমু!', 'I am always well. Every bamboo in this bridge came from me. Want to be chairman? I\'ll cure you of that hobby!'),
          L('kalu', 'এই বল্টু! পল্টু! শহরের বাবুরে একটু গ্রাম চিনাও!', 'Boltu! Poltu! Show the city babu how the village works!'),
        ]),
      },
      {
        id: 'c1_fight', kind: 'fight', at: [40, 0], enemies: 2, as: 'sumon',
        text: T('সুমন হয়ে কালুর চামচাদের থামাও (J ঘুষি · K ধাক্কা · L লাঠি)', 'As Sumon, stop Kalu\'s goons (J punch · K push · L lathi)'),
        outro: D('c1_fight_out', [
          L('kalu', 'আজকে ছাইড়া দিলাম। কিন্তু মনে রাখিস, নিজামপুরের আসল চেয়ারম্যান আমি, কালু!', 'I\'ll let it go today. But remember, the real chairman of Nijampur is me, Kalu!'),
          L('sumon', 'আসল চেয়ারম্যান তো ভোটে ঠিক হয়, ভাই। বাঁশে না।', 'The real chairman is decided by votes, bhai. Not by bamboo.'),
        ]),
        done: { fx: { astha: 2, bhoy: 4 }, note: 'nonViolence' },
      },
      {
        id: 'c1_nomination', kind: 'interact', what: 'nomination', spots: [[-42, -15]], as: 'rahim',
        text: T('ইউপি অফিসে মনোনয়নপত্র জমা দাও', 'File your nomination papers at the UP office'),
        arrive: D('c1_kerani', [
          L('kerani', 'মনোনয়নপত্র জমা দিবেন? জামানতের টাকা আর সমর্থকদের তালিকা আনছেন?', 'Filing a nomination? Did you bring the deposit and the list of supporters?'),
          L('rahim', 'সব এনেছি। কাগজ একদম ঠিকঠাক।', 'I brought everything. Papers are in order.'),
          L('kerani', 'বাহ! প্রথম প্রার্থী দেখলাম যার কাগজে চায়ের দাগ নাই।', 'Wow! First candidate I\'ve seen with no tea stains on his papers.'),
        ]),
        done: { fx: { taka: -10000, sotota: 2 }, note: 'nomination' },
      },
      {
        id: 'c1_rickshaw', kind: 'drive', vehicle: 'rickshaw', start: 'rickshawStand', route: [[-42, -14], [-104, -40], [-150, -20], [-120, 10], [-110, 100], [-126, 124]],
        text: T('রিকশা স্ট্যান্ড থেকে রিকশা চালিয়ে বাড়ি ফেরো (F চেপে ওঠো)', 'Ride a rickshaw home from the stand (press F to get on)'),
        setup: { time: 18.2 },
      },
      {
        id: 'c1_sleep', kind: 'interact', what: 'bed', spots: [[-131, 131]],
        text: T('বাড়িতে ঘুমাতে যাও', 'Go to sleep at home'),
        done: { time: 8 },
      },
    ],
  },

  // ───────────────────────────── Chapter 2 ─────────────────────────────
  {
    n: 2,
    title: T('প্রচার', 'The Campaign'),
    tagline: T('মাইক, পোস্টার, আর এক কেটলি চা।', 'Loudspeakers, posters and a kettle of tea.'),
    season: 'sheet',
    objectives: [
      {
        id: 'c2_plan', kind: 'talk', npc: 'sumon', at: [-120, 122], as: 'rahim',
        text: T('সুমনের সাথে প্রচারের পরিকল্পনা করো', 'Plan the campaign with Sumon'),
        setup: { time: 7.6, fog: 0.75, rain: 0, crowd: 'none', spawnAt: [-126, 126] },
        dialog: D('c2_plan', [
          L('sumon', 'ভাই, প্রচার শুরু! নয় ওয়ার্ডে নয়টা পোস্টার, একটা মাইকিং ভ্যান, আর এক কেটলি চা।', 'Bhai, the campaign starts! Nine posters for nine wards, one loudspeaker van and a kettle of tea.'),
          L('rahim', 'পোস্টার লাগাবো, কিন্তু কারো দেয়াল নষ্ট করবো না। অনুমতি নিয়ে।', 'We put up posters, but we don\'t ruin anyone\'s wall. With permission.'),
          L('sumon', 'অনুমতি? ভাই, কালুর লোকেরা তো গরুর গায়েও পোস্টার মারে!', 'Permission? Bhai, Kalu\'s people stick posters on cows!'),
          L('rahim', 'এইজন্যই তো আমরা কালু না।', 'That\'s exactly why we are not Kalu.'),
        ]),
      },
      {
        id: 'c2_posters', kind: 'interact', what: 'poster', spots: 'posters',
        text: T('নয় ওয়ার্ডেই পোস্টার লাগাও (রিকশা/ভ্যান ব্যবহার করো)', 'Put up a poster in all nine wards (use a rickshaw or van)'),
        done: { fx: { astha: 6 }, note: 'codeOfConduct' },
      },
      {
        id: 'c2_miking', kind: 'drive', vehicle: 'van', start: [20, -8], music: 'miking',
        route: [[-8, -60], [-42, -14], [-150, -20], [-100, 110], [4, 150], [2, 52], [60, 0], [120, 12]],
        text: T('মাইকিং ভ্যান চালিয়ে গ্রাম ঘুরে প্রচার করো', 'Drive the loudspeaker van around the village'),
        done: { fx: { astha: 5 }, note: 'noisePolicy' },
      },
      {
        id: 'c2_hashem', kind: 'talk', npc: 'hashem', at: [6, 2],
        text: T('চায়ের দোকানে আড্ডায় বসো', 'Join the adda at the tea stall'),
        setup: { crowd: 'cha', time: 11 },
        dialog: D('c2_hashem', [
          L('hashem', 'আসেন আসেন চেয়ারম্যান সাহেব! এখনো হন নাই? সমস্যা নাই, চায়ের দোকানে সবাই আগেই চেয়ারম্যান।', 'Come in, Chairman Saheb! Not elected yet? No problem, at a tea stall everyone is already chairman.'),
          L('hashem', 'দুধ চা না রং চা? আর ভোট চাইলে বিস্কুট ফ্রি।', 'Milk tea or red tea? Ask for votes and the biscuit is free.'),
        ]),
      },
      {
        id: 'c2_krishok', kind: 'talk', npc: 'krishok', at: [0, 10],
        text: T('কৃষক করিম চাচার কথা শোনো', 'Listen to farmer Karim Chacha'),
        dialog: D('c2_krishok', [
          L('krishok', 'রহিম মিয়া, আমার ক্ষেতে যাওয়ার রাস্তা বর্ষায় নদী হইয়া যায়। রাস্তা পাকা করবা?', 'Rahim, the path to my field turns into a river in the monsoon. Will you pave the road?'),
        ], [
          { bn: 'অবশ্যই! প্রথম বছরেই পাকা রাস্তা, কথা দিলাম।', en: 'Of course! A paved road in the first year, I promise.', promise: 'road', fx: { astha: 6, sotota: -1 } },
          { bn: 'চেষ্টা করবো চাচা, বাজেট দেখে। মিথ্যা কথা দিবো না।', en: 'I\'ll try, Chacha, depending on the budget. I won\'t make a false promise.', fx: { astha: 2, sotota: 4 } },
        ]),
      },
      {
        id: 'c2_nani', kind: 'talk', npc: 'nani', at: [10, 12],
        text: T('জমিলা নানির অভিযোগ শোনো', 'Hear Jamila Nani\'s complaint'),
        dialog: D('c2_nani', [
          L('nani', 'নাতি, স্কুলের চাল দিয়া পানি পড়ে। বাচ্চারা ক্লাসে ছাতা ধইরা পড়ে।', 'Grandson, the school roof leaks. The children study holding umbrellas in class.'),
          L('rahim', 'ছাতা ধরে পড়া, এটা তো নতুন সিলেবাস!', 'Studying under umbrellas, that\'s a new syllabus!'),
        ], [
          { bn: 'নানি, চেয়ারম্যান হলে স্কুলের নতুন চাল দিবো।', en: 'Nani, if I\'m chairman the school gets a new roof.', promise: 'school', fx: { astha: 6 } },
          { bn: 'নানি, আগে হিসাব দেখি, তারপর কথা দিবো।', en: 'Nani, let me check the accounts before I promise.', fx: { astha: 1, sotota: 4 } },
        ]),
      },
      {
        id: 'c2_jele', kind: 'talk', npc: 'jele', at: [-2, 14],
        text: T('জেলে নিতাই দাদার কথা শোনো', 'Hear fisherman Nitai Dada'),
        dialog: D('c2_jele', [
          L('jele', 'দাদা, সেতুটা যেকোনো দিন পইড়া যাইবো। আমার নৌকা এখন সেতুর চেয়ে বেশি নিরাপদ!', 'Dada, that bridge will fall any day. My boat is safer than the bridge now!'),
        ], [
          { bn: 'নতুন পাকা সেতু হবে, দাদা। কথা দিলাম।', en: 'There will be a new concrete bridge, Dada. I promise.', promise: 'bridge', fx: { astha: 6, sotota: -1 } },
          { bn: 'সেতু বড় খরচ, দাদা। পারলে করবো, না পারলে সত্যি বলবো।', en: 'A bridge is expensive, Dada. If I can, I will. If not, I\'ll tell you the truth.', fx: { astha: 2, sotota: 5 } },
        ]),
        done: { note: 'promises' },
      },
      {
        id: 'c2_ward1', kind: 'talk', npc: 'teacher', at: [-146, -146],
        text: T('১ নম্বর ওয়ার্ডে মাস্টার সাহেবের বাড়ি যাও', 'Visit the schoolteacher in Ward 1'),
        dialog: D('c2_ward1', [
          L('teacher', 'রহিম, আমাদের ওয়ার্ডে নলকূপের পানিতে আর্সেনিক। মানুষ পুকুরের পানি খায়।', 'Rahim, the tube-well water in our ward has arsenic. People drink pond water.'),
        ], [
          { bn: 'স্যার, নিরাপদ গভীর নলকূপ বসাবো, কথা দিলাম।', en: 'Sir, I promise safe deep tube-wells.', promise: 'tubewell', fx: { astha: 5 } },
          { bn: 'স্যার, পানি পরীক্ষা করাবো আগে, তারপর পরিকল্পনা।', en: 'Sir, first we test the water, then we plan.', fx: { astha: 2, sotota: 4 } },
        ]),
        done: { flags: ['ward1Visit'], note: 'arsenic' },
      },
      {
        id: 'c2_ward3', kind: 'talk', npc: 'villager', at: [146, -146],
        text: T('নদীর ওপারে ৩ নম্বর ওয়ার্ডে ঘরে ঘরে যাও', 'Go door to door in Ward 3, across the river'),
        dialog: D('c2_ward3', [
          L('villager', 'নদীর এপারে কেউ আসে না, চেয়ারম্যানরা খালি ভোটের আগে নৌকায় আসে!', 'Nobody comes to this side of the river. Chairmen only come by boat before elections!'),
          L('rahim', 'আমি হেঁটে আসছি, ভোটের পরেও হেঁটে আসবো।', 'I came on foot, and I\'ll come on foot after the vote too.'),
        ]),
        done: { flags: ['ward3Visit'], fx: { astha: 3 } },
      },
      {
        id: 'c2_ward9', kind: 'talk', npc: 'boy', at: [-146, 146],
        text: T('নিজের ৯ নম্বর ওয়ার্ডে, নিজামপুরের ছেলেদের সাথে কথা বলো', 'Talk with the kids of Nijampur, your own Ward 9'),
        dialog: D('c2_ward9', [
          L('boy', 'চাচা, আমরা ভোট দিতে পারি না, কিন্তু আব্বারে বলতে পারি! ফুটবল দিবেন?', 'Uncle, we can\'t vote, but we can tell our dads! Will you give us a football?'),
          L('rahim', 'ফুটবল দিবো, কিন্তু খেলায় আমাকে হারাতে হবে। স্কুল মাঠে দেখা হবে!', 'You get a football, but you must beat me first. See you at the school field!'),
        ]),
        done: { flags: ['ward9Visit'], fx: { astha: 2 } },
      },
      {
        id: 'c2_live', kind: 'minigame', game: 'live', at: 'chaDokan', as: 'mitu',
        text: T('মিতু হয়ে চায়ের দোকান থেকে লাইভ করো', 'As Mitu, go live from the tea stall'),
        done: { fx: { astha: 4 } },
      },
      {
        id: 'c2_posterfight', kind: 'fight', at: [1, -75], enemies: 3, as: 'sumon',
        text: T('রাতে ৫ নম্বর ওয়ার্ডে পোস্টার ছেঁড়া থামাও', 'At night, stop the poster-rippers in Ward 5'),
        setup: { time: 21.5, fog: 0.4 },
        arrive: D('c2_bolta', [
          L('bolta', 'ছিঁড়, ছিঁড়! কালু ভাই কইছে রহিমের মুখ দেখলেই ছিঁড়তে।', 'Rip it, rip it! Kalu bhai said rip Rahim\'s face wherever you see it.'),
          L('sumon', 'এই বল্টু! রাত দুপুরে কাগজ খাস নাকি?', 'Hey Boltu! Eating paper at midnight?'),
        ]),
        outro: D('c2_bolta_out', [
          L('sumon', 'পোস্টার ছিঁড়তে পারবি, মানুষের মন ছিঁড়তে পারবি না!', 'You can rip posters, you can\'t rip people\'s hearts!'),
        ]),
        done: { fx: { bhoy: 3, astha: 2 } },
      },
      {
        id: 'c2_botgach', kind: 'talk', npc: 'murobbi', at: [-18, 38], as: 'rahim',
        text: T('বটতলায় মুরুব্বি চাচার পরামর্শ নাও', 'Get Murobbi Chacha\'s advice under the banyan'),
        setup: { time: 8.5, fog: 0.5 },
        dialog: D('c2_botgach', [
          L('murobbi', 'শুনলাম রাতে মারামারি হইছে। মনে রাখো, মাইকের আওয়াজ আর ঘুষির আওয়াজ, দুইটাই বেশি হইলে মানুষ বিরক্ত হয়।', 'I hear there was a fight last night. Remember, too much loudspeaker or too many punches both annoy people.'),
          L('rahim', 'চাচা, ওরা শুরু করে।', 'Chacha, they start it.'),
          L('murobbi', 'শুরু যে-ই করুক, শেষ করা শিখো বুদ্ধি দিয়া।', 'Whoever starts it, learn to finish it with your head.'),
        ]),
        done: { fx: { sotota: 2 } },
      },
    ],
  },

  // ───────────────────────────── Chapter 3 ─────────────────────────────
  {
    n: 3,
    title: T('প্রথম মারামারি', 'The First Brawl'),
    tagline: T('হাটবারে ব্যানার নিয়ে লাঠালাঠি, তারপর থানা আর সালিশ।', 'A banner fight on market day, then the police station and the salish.'),
    season: 'boshonto',
    objectives: [
      {
        id: 'c3_bazar', kind: 'goto', at: 'bazar', r: 10, as: 'rahim',
        text: T('হাটবারে হাট-বাজারে যাও', 'Go to the hat-bazar on market day'),
        setup: { time: 10, rain: 0, fog: 0.05, crowd: 'bazar', spawnAt: 'chaDokan' },
        arrive: D('c3_clash', [
          L('bolta', 'এই বাজারে কালু ভাইয়ের ব্যানার ছাড়া আর কিছু ঝুলবো না!', 'Nothing hangs in this bazar except Kalu bhai\'s banner!'),
          L('sumon', 'বাজার কারো বাপের না, বাজার সবার।', 'The bazar belongs to nobody\'s father, it belongs to everyone.'),
          L('bolta', 'তাইলে তোর বাপরেও ডাক, সে-ও দেখুক!', 'Then call your father too, let him watch!'),
          L('hashem', 'আরে আরে, আমার কেটলি! কেউ আমার কেটলির দিকে আসবা না!', 'Hey, hey, my kettle! Nobody comes near my kettle!'),
        ]),
      },
      {
        id: 'c3_fight', kind: 'fight', at: 'bazar', enemies: 6, allies: 3, as: 'sumon',
        text: T('হাট-বাজারের সংঘর্ষে টিকে থাকো, কালুর লোকদের হটাও', 'Survive the bazar clash and drive Kalu\'s men back'),
        done: { fx: { bhoy: 6, astha: -2, heat: 2 } },
      },
      {
        id: 'c3_escape', kind: 'escape', to: 'rahimHouse', time: 100, as: 'sumon',
        text: T('পুলিশ আসছে! ধরা না খেয়ে রহিমের বাড়ি পালাও', 'Police! Escape to Rahim\'s house without getting caught'),
        intro: D('c3_police', [
          L('oc', 'থামো! সবাই থামো! কে মারামারি শুরু করছে?', 'Stop! Everybody stop! Who started this?'),
          L('bolta', 'স্যার, ওরা!', 'Sir, them!'),
          L('sumon', 'স্যার, ওরা!', 'Sir, them!'),
          L('oc', 'বাহ, দুই পক্ষই নির্দোষ। তাইলে দুই পক্ষই থানায়!', 'Wonderful, both sides are innocent. Then both sides go to the station!'),
        ]),
        done: { note: 'police999' },
      },
      {
        id: 'c3_thana', kind: 'talk', npc: 'oc', at: [26, 98], as: 'rahim',
        text: T('থানায় গিয়ে সুমনের জামিনের ব্যবস্থা করো', 'Go to the thana and arrange Sumon\'s bail'),
        setup: { time: 15 },
        dialog: D('c3_thana', [
          L('oc', 'আসেন, আসেন। থানায় চা আছে, বিস্কুট আছে, খালি ন্যায়বিচারটা একটু স্লো।', 'Come in. The station has tea, it has biscuits, only justice is a bit slow.'),
          L('rahim', 'ওসি সাহেব, সুমন আর আমাদের ছেলেদের জামিন চাই।', 'OC Saheb, I want bail for Sumon and our boys.'),
          L('oc', 'জামিন তো আদালতের ব্যাপার। তবে খরচাপাতি দিলে কাগজ একটু দ্রুত দৌড়ায়।', 'Bail is the court\'s business. But with some expenses, the paperwork runs a little faster.'),
        ], [
          { bn: 'খরচাপাতি মানে ঘুষ? দুঃখিত, আইনের পথেই যাবো।', en: '"Expenses" means a bribe? Sorry, we go the legal way.', fx: { sotota: 7, astha: 2 }, flags: ['legalBail'],
            reply: [
              L('murobbi', 'আমি জামিনদার হবো, ওসি সাহেব। ছেলেটারে আমি চিনি।', 'I\'ll stand guarantor, OC Saheb. I know the boy.'),
              L('oc', 'মুরুব্বি জামিনদার হইলে কাগজ রেডি। আমি এমনিতেই সৎ, খালি মাঝে মাঝে ভুইলা যাই।', 'With Murobbi as guarantor, the papers are ready. I\'m honest anyway, I just forget sometimes.'),
            ] },
          { bn: 'নেন দশ হাজার। তাড়াতাড়ি ছাড়েন।', en: 'Here, ten thousand. Release them quickly.', fx: { taka: -10000, sotota: -10 }, flags: ['paidSpeedMoney'],
            reply: [L('oc', 'বাহ! আপনার মতো নাগরিক থাকলে দেশ... মানে থানা এগিয়ে যাবে।', 'Wonderful! With citizens like you the country... I mean the station will progress.')] },
        ]),
        done: { note: 'bail', unlock: ['oc'] },
      },
      {
        id: 'c3_salish', kind: 'talk', npc: 'murobbi', at: [-18, 38], as: 'rahim',
        text: T('বটতলার সালিশে বসো', 'Sit for the salish under the banyan tree'),
        setup: { time: 17.2, crowd: 'cha' },
        dialog: D('c3_salish', [
          L('murobbi', 'আজকের সালিশ। হাশেমের দোকানের কেটলি ভাঙছে, তিনটা বেঞ্চ উল্টাইছে, আর দুই দলের মান সম্মান গেছে।', 'Today\'s salish. Hashem\'s kettle broke, three benches flipped, and both sides lost their honour.'),
          L('kalu', 'আমার লোক তো খালি ব্যানার ঠিক করতেছিলো।', 'My men were only straightening a banner.'),
          L('hashem', 'ব্যানার ঠিক করতে বেঞ্চ উল্টাইতে লাগে?', 'You flip benches to straighten a banner?'),
          L('murobbi', 'রহিম, তুমি কী বলো?', 'Rahim, what do you say?'),
        ], [
          { bn: 'দুই পক্ষই ক্ষতিপূরণ দিবে। হাশেম মামার কেটলি আমি কিনে দিবো।', en: 'Both sides pay damages. I\'ll buy Hashem Mama a new kettle.', fx: { astha: 8, sotota: 5, taka: -5000 }, flags: ['salishFair'],
            reply: [L('hashem', 'নতুন কেটলি! এইবার চা খাইয়া সবার মাথা ঠান্ডা হইবো।', 'A new kettle! Now the tea will cool everyone\'s heads.')] },
          { bn: 'সব দোষ কালুর। ওকে জরিমানা করেন।', en: 'It\'s all Kalu\'s fault. Fine him.', fx: { bhoy: 5, astha: -3 },
            reply: [L('murobbi', 'এক হাতে তালি বাজে না, রহিম।', 'One hand can\'t clap, Rahim.')] },
          { bn: 'সালিশ লাগবে না, হাত-পা আছে, দেখে নিবো।', en: 'No need for a salish, we have arms and legs, we\'ll settle it.', fx: { bhoy: 10, astha: -8, sotota: -4 },
            reply: [L('murobbi', 'তাইলে তোমার আর কালুর মধ্যে পার্থক্য কী রইলো?', 'Then what is the difference between you and Kalu?')] },
        ]),
        done: { note: 'gramAdalat' },
      },
      {
        id: 'c3_kalu', kind: 'talk', npc: 'bolta', at: [146, -58], as: 'kalu',
        text: T('কালু ভাই হয়ে নিজের বৈঠকখানায় চামচা বল্টুর সাথে ফন্দি আঁটো', 'As Kalu Bhai, plot with your sidekick Boltu at your house'),
        setup: { time: 20.5 },
        dialog: D('c3_kalu', [
          L('kalu', 'বল্টু, মারামারিতে কাম হয় নাই। এখন লাগবে আধুনিক অস্ত্র।', 'Boltu, the fighting didn\'t work. Now we need modern weapons.'),
          L('bolta', 'বন্দুক, ভাই?', 'A gun, bhai?'),
          L('kalu', 'না রে গাধা! ফেসবুক! ছড়াই দে, রহিম শহরে দশটা বাড়ি কিনছে।', 'No, you donkey! Facebook! Spread it that Rahim bought ten houses in the city.'),
          L('bolta', 'ভাই, ছবি কই পামু?', 'Bhai, where do I get a photo?'),
          L('kalu', 'এডিট কর! ক্যামেরা মিথ্যা বলে না, কিন্তু অ্যাপ বলে!', 'Edit one! The camera doesn\'t lie, but the app does!'),
        ]),
        done: { unlock: ['kalu'], flags: ['rumorStarted'] },
      },
    ],
  },

  // ───────────────────────────── Chapter 4 ─────────────────────────────
  {
    n: 4,
    title: T('বড় সভা', 'The Big Rally'),
    tagline: T('ঝুম বৃষ্টিতে মিছিল, মঞ্চে ভাষণ, আর ফেসবুকে গুজব।', 'A procession in pouring rain, a speech on stage and a Facebook rumour.'),
    season: 'borsha',
    objectives: [
      {
        id: 'c4_rumor', kind: 'talk', npc: 'mitu', at: [-122, 124], as: 'rahim',
        text: T('মিতুর কাছে খারাপ খবর শোনো', 'Hear the bad news from Mitu'),
        setup: { time: 9, rain: 0.55, fog: 0.3, crowd: 'none', spawnAt: [-126, 128] },
        dialog: D('c4_rumor', [
          L('mitu', 'ভাইয়া, সর্বনাশ! ফেসবুকে ছড়াইছে তুমি নাকি শহরে দশটা বাড়ি কিনছো! পাঁচ হাজার শেয়ার!', 'Bhaiya, disaster! Facebook says you bought ten houses in the city! Five thousand shares!'),
          L('rahim', 'দশটা? আমার তো একটা মেসের সিটও নিজের ছিলো না!', 'Ten? I didn\'t even own one bed in a mess!'),
          L('mitu', 'আমি গুজব ধরবো। যারা ছড়াইছে তাদের সাথে কথা বলবো, প্রমাণ দেখাবো।', 'I\'ll catch the rumour. I\'ll talk to the people spreading it and show them proof.'),
        ]),
      },
      {
        id: 'c4_hunt', kind: 'interact', what: 'rumor', spots: 'rumors', as: 'mitu',
        text: T('মিতু হয়ে তিনজন গুজব ছড়ানো লোককে খুঁজে বের করো, সত্য দেখাও', 'As Mitu, find the three rumour-spreaders and show them the facts'),
        done: { flags: ['rumorDebunked'], fx: { astha: 6, sotota: 2 }, note: 'misinformation' },
      },
      {
        id: 'c4_live', kind: 'minigame', game: 'live', at: 'upOffice', as: 'mitu', hard: true,
        text: T('ইউপি অফিসের সামনে থেকে সত্যটা লাইভে বলো', 'Tell the truth live from outside the UP office'),
        done: { fx: { astha: 4 } },
      },
      {
        id: 'c4_michil1', kind: 'follow', route: [[4, 0], [30, 0], [44, 0]], radius: 13, as: 'rahim',
        text: T('বৃষ্টির মিছিলে পতাকাওয়ালার কাছাকাছি থাকো', 'Stay close to the flag-bearer in the rain procession'),
        setup: { time: 15.5, rain: 1, fog: 0.45, crowd: 'michil' },
        intro: D('c4_michil', [
          L('sumon', 'বৃষ্টি তো কী হইছে! আমরা ভিজবো, কিন্তু মিছিল থামবো না!', 'So what if it rains! We\'ll get wet, but the procession won\'t stop!'),
          L('rahim', 'সবাই একসাথে থাকো। কেউ পিছলে পড়লে তুলে নিও।', 'Everyone stay together. If someone slips, pick them up.'),
        ]),
      },
      {
        id: 'c4_ambush', kind: 'fight', at: [46, 0], enemies: 3, allies: 2, as: 'sumon',
        text: T('সেতুর মুখে কালুর লোকেরা পথ আটকেছে! সুমন হয়ে পথ খোলো', 'Kalu\'s men block the bridge! As Sumon, clear the way'),
        arrive: D('c4_ambush', [
          L('bolta', 'এই সেতু আজকে বন্ধ! মেরামতের কাজ চলতেছে!', 'This bridge is closed today! Repairs in progress!'),
          L('sumon', 'মেরামত? তোদের হাতে তো ছাতা ছাড়া কিছু নাই!', 'Repairs? You\'ve got nothing but umbrellas!'),
        ]),
        done: { fx: { bhoy: 3 } },
      },
      {
        id: 'c4_michil2', kind: 'follow', route: [[62, 0], [80, 0], [110, 10], [122, 30]], radius: 13, as: 'rahim',
        text: T('মিছিল নিয়ে সেতু পার হয়ে বড় মাঠে চলো', 'Lead the procession across the bridge to the Boro Math'),
        done: { fx: { astha: 4 } },
      },
      {
        id: 'c4_speech', kind: 'minigame', game: 'speech', at: 'stage', as: 'rahim',
        text: T('মঞ্চে উঠে ভাষণ দাও', 'Take the stage and give your speech'),
        setup: { rain: 0.35, crowd: 'rally', time: 17.4 },
        done: { note: 'rally' },
      },
      {
        id: 'c4_after', kind: 'cutscene', at: 'boroMath',
        text: T('সভা শেষ', 'The rally ends'),
        dialog: D('c4_after', [
          L('villager', 'রহিম ভাই এক কথার মানুষ! ভিজা গায়েও ভাষণ শুকনা খটখটে!', 'Rahim bhai is a man of his word! Wet clothes, but a bone-dry speech!'),
          L('kalu', 'হ্যালো বল্টু? মাঠে মানুষ কত? কী? আমাদের সভার চেয়ে বেশি? মাইক বন্ধ কর, শুনতে চাই না!', 'Hello Boltu? How big is the crowd? What? Bigger than ours? Switch off the speaker, I don\'t want to hear it!'),
          L('murobbi', 'মানুষ আসে বৃষ্টি মাথায় নিয়া, তাদের আশা মাথায় রাইখো, রহিম।', 'People came with rain on their heads. Keep their hopes on yours, Rahim.'),
        ]),
        done: { time: 7 },
      },
    ],
  },

  // ───────────────────────────── Chapter 5 ─────────────────────────────
  {
    n: 5,
    title: T('ভোটের দিন', 'Election Day'),
    tagline: T('কেন্দ্রে লাইন, ব্যালট পাহারা, ফলাফল আর বিজয় মিছিল।', 'Queues at the centre, guarding the ballots, the result and the victory march.'),
    season: 'shorat',
    objectives: [
      {
        id: 'c5_kendro', kind: 'goto', at: 'kendroLine', r: 10, as: 'rahim',
        text: T('স্কুলের ভোটকেন্দ্রে যাও', 'Go to the polling centre at the school'),
        setup: { time: 7.2, rain: 0, fog: 0.1, crowd: 'kendro', spawnAt: [-42, -18] },
        intro: D('c5_morning', [
          L('mitu', 'ভাইয়া, আজকে ভোট! ভোটকক্ষে ছবি তোলা নিষেধ, তাই আজ আমার লাইভ বন্ধ।', 'Bhaiya, it\'s voting day! No photos inside the booth, so no livestream from me today.'),
          L('rahim', 'বাহ, আমার বোন আইন মানে! চলো, কেন্দ্রে যাই।', 'My sister follows the law! Let\'s go to the centre.'),
        ]),
        done: { note: 'secretBallot' },
      },
      {
        id: 'c5_line', kind: 'minigame', game: 'line', at: 'kendroLine', as: 'rahim',
        text: T('বয়স্ক ভোটারদের লাইনে পৌঁছে দাও, লাইন ভাঙা ঠেকাও', 'Help elderly voters into the queue and stop line-cutters'),
        done: { flags: ['lineHelped'], fx: { astha: 6 } },
      },
      {
        id: 'c5_presiding', kind: 'talk', npc: 'presiding', at: [-72, -88], as: 'rahim',
        text: T('প্রিসাইডিং অফিসারের সাথে কথা বলো', 'Speak with the presiding officer'),
        dialog: D('c5_presiding', [
          L('presiding', 'প্রার্থী সাহেব, আপনার পোলিং এজেন্ট ভিতরে থাকবেন, আপনি বাইরে। ব্যালট গোপন, কেউ উঁকি দিবে না।', 'Candidate, your polling agent stays inside, you stay outside. The ballot is secret, nobody peeks.'),
          L('rahim', 'ঠিক আছে স্যার। নিয়মই আমার এজেন্ট।', 'Of course, sir. The rules are my agent.'),
          L('presiding', 'শুনলাম কিছু লোক ব্যালট বাক্সের দিকে নজর দিতেছে। ওসি সাহেবকে খবর দিছি।', 'I hear some people are eyeing the ballot boxes. I\'ve informed the OC.'),
        ]),
      },
      {
        id: 'c5_guard', kind: 'minigame', game: 'ballot', at: 'ballotRoom', as: 'oc',
        text: T('ওসি সাহেব হয়ে ব্যালট বাক্স পাহারা দাও, দখলবাজদের ঠেকাও', 'As OC Saheb, guard the ballot box and stop the grabbers'),
        intro: D('c5_oc', [
          L('oc', 'আজকে আমি নিরপেক্ষ। একদম মাপা নিরপেক্ষ। দুই পক্ষরেই সমান ধাক্কা!', 'Today I\'m neutral. Precisely measured neutral. Equal shoves for both sides!'),
        ]),
        done: { flags: ['ballotGuarded'], fx: { astha: 3 }, note: 'electoralOffence' },
      },
      {
        id: 'c5_count', kind: 'minigame', game: 'count', at: 'ballotRoom', as: 'rahim',
        text: T('গণনা দেখো, ফলাফলের অপেক্ষা', 'Watch the count and await the result'),
        setup: { time: 18.5 },
      },
      {
        id: 'c5_recount_guard', kind: 'minigame', game: 'ballot', at: 'ballotRoom', as: 'oc', hard: true,
        when: (s) => !!s.flags.needRecount,
        text: T('পুনর্গণনা! ভুয়া ব্যালট ঢোকানো ঠেকাও', 'Recount! Stop them from stuffing fake ballots'),
      },
      {
        id: 'c5_recount', kind: 'minigame', game: 'count', at: 'ballotRoom', as: 'rahim',
        when: (s) => !!s.flags.needRecount,
        text: T('পুনর্গণনার ফলাফল দেখো', 'Watch the recount result'),
      },
      {
        id: 'c5_bijoy', kind: 'drive', vehicle: 'van', start: [-48, -40], music: 'song',
        route: [[-42, -14], [4, 0], [24, 30], [4, 0], [62, 0], [120, 12], [124, 34]],
        text: T('বিজয় মিছিল! ভ্যানে সমর্থকদের নিয়ে গ্রাম ঘোরো', 'Victory march! Drive the van with your supporters around the village'),
        setup: { time: 19.2, crowd: 'michil' },
        done: { fx: { astha: 3 }, note: 'graciousWinner' },
      },
      {
        id: 'c5_concede', kind: 'cutscene', at: 'boroMath',
        text: T('কালুর প্রতিক্রিয়া', 'Kalu reacts'),
        dialog: D('c5_concede', [
          L('kalu', 'আমি হারি নাই। খালি জিতি নাই। এই দুইটা আলাদা জিনিস!', 'I didn\'t lose. I just didn\'t win. Those are two different things!'),
          L('rahim', 'কালু ভাই, আসেন একসাথে গ্রামের কাজ করি।', 'Kalu bhai, come, let\'s work for the village together.'),
          L('kalu', 'রাগ করলা? না না, আমি রাগ করি নাই। আমি খালি... হিসাব রাখতেছি।', 'Are you angry? No, no, I\'m not angry. I\'m just... keeping count.'),
        ]),
        done: { time: 9 },
      },
    ],
  },

  // ───────────────────────────── Chapter 6 ─────────────────────────────
  {
    n: 6,
    title: T('চেয়ারম্যান', 'Chairman'),
    tagline: T('বাজেট, ঠিকাদারের খাম, বন্যা, আর সেতু বানানো।', 'The budget, the contractor\'s envelope, the flood and building the bridge.'),
    season: 'borsha',
    objectives: [
      {
        id: 'c6_oath', kind: 'goto', at: [-42, -18], r: 7, as: 'rahim',
        text: T('ইউপি অফিসে শপথ নিতে যাও', 'Go to the UP office to take the oath'),
        setup: { time: 10, rain: 0.2, fog: 0.2, crowd: 'cha', spawnAt: [-30, -6] },
        arrive: D('c6_oath', [
          L('kerani', 'চেয়ারম্যান সাহেব, আপনার চেয়ার। ঘুরানো চেয়ার, তবে ঘুরতে ঘুরতে মাথা ঘুরাইবেন না।', 'Chairman Saheb, your chair. It swivels, but don\'t let it go to your head.'),
          L('rahim', 'চেয়ারটা মানুষের, আমি শুধু বসছি পাঁচ বছরের জন্য।', 'The chair belongs to the people, I just sit in it for five years.'),
        ]),
        done: { note: 'upDuties' },
      },
      {
        id: 'c6_budget', kind: 'minigame', game: 'budget', at: [-42, -20], as: 'rahim',
        text: T('ইউনিয়নের এক কোটি টাকার বাজেট ভাগ করো', 'Allocate the union\'s one-crore-taka budget'),
        done: { note: 'openBudget' },
      },
      {
        id: 'c6_contractor', kind: 'talk', npc: 'contractor', at: [-36, -20], as: 'rahim',
        text: T('ঠিকাদার মজনু সাহেব দেখা করতে এসেছেন', 'Contractor Mojnu Saheb has come to see you'),
        dialog: D('c6_contractor', [
          L('contractor', 'চেয়ারম্যান সাহেব, মিষ্টি আনছি। মিষ্টির নিচে একটু খাম আছে, পাঁচ লাখ। সেতুর কাজটা আমারে দেন।', 'Chairman Saheb, I brought sweets. There\'s a small envelope under the sweets, five lakh. Give me the bridge job.'),
          L('contractor', 'রড একটু কম দিবো, সিমেন্ট একটু পাতলা, কেউ টের পাইবো না। সেতু তো পানির নিচেই থাকে!', 'A little less steel, a little thinner cement, nobody will notice. A bridge mostly sits under water anyway!'),
        ], [
          { bn: 'খামটা রাখেন... আচ্ছা দেন, কাউকে বলবেন না।', en: 'Keep the... fine, give it. Tell nobody.', fx: { taka: 500000, sotota: -22, astha: -2 }, flags: ['tookBribe'],
            reply: [L('contractor', 'আপনি বুদ্ধিমান মানুষ! সেতু হবে, একটু নাচবে, কিন্তু হবে!', 'You\'re a smart man! The bridge will happen, it will dance a little, but it will happen!')] },
          { bn: 'মিষ্টি ফেরত নেন, খামও। টেন্ডার হবে খোলাখুলি।', en: 'Take back the sweets and the envelope. The tender will be open.', fx: { sotota: 10, astha: 3 }, flags: ['refusedBribe'],
            reply: [L('contractor', 'মিষ্টিও ফেরত? আপনি তো চেয়ারম্যান না, আপনি পরীক্ষার হলের গার্ড!', 'Even the sweets? You\'re not a chairman, you\'re an exam hall invigilator!')] },
          { bn: 'আপনার কথাগুলো মোবাইলে রেকর্ড হইছে। দুদকে পাঠাচ্ছি।', en: 'Your words were recorded on my phone. I\'m sending them to the ACC.', fx: { sotota: 14, astha: 4, bhoy: 4 }, flags: ['refusedBribe', 'reportedContractor'],
            reply: [L('contractor', 'রেকর্ড? আমি তো খালি মিষ্টির কথা কইছিলাম! মিষ্টি... মিষ্টি খুব ভালো জিনিস!', 'Recorded? I was only talking about sweets! Sweets... sweets are lovely things!')] },
        ]),
        done: { note: 'corruption' },
      },
      {
        id: 'c6_flood', kind: 'talk', npc: 'murobbi', at: [-70, -78], as: 'rahim',
        text: T('বন্যা! স্কুলের আশ্রয়কেন্দ্রে মুরুব্বি চাচার কাছে যাও', 'Flood! Go to Murobbi Chacha at the school shelter'),
        setup: { time: 8, rain: 1, fog: 0.55, flood: 1, crowd: 'none', spawnAt: [-56, -40] },
        dialog: D('c6_flood', [
          L('murobbi', 'রহিম, নদী ঘরে ঢুকছে। নিচু ওয়ার্ডগুলাতে মানুষ চালের উপর বইসা আছে।', 'Rahim, the river is in the houses. In the low wards people are sitting on their roofs.'),
          L('rahim', 'ত্রাণের বস্তা ভ্যানে তুলেন। আমি নিজে যাবো।', 'Load the relief sacks onto the van. I\'m going myself.'),
          L('murobbi', 'আর আমার ছাগল বাহাদুররেও খুঁইজা পাইতেছি না!', 'And I can\'t find my goat Bahadur either!'),
        ]),
        done: { note: 'flood' },
      },
      {
        id: 'c6_relief', kind: 'interact', what: 'relief', spots: 'relief', timeLimit: 330, as: 'rahim',
        text: T('সময় শেষ হওয়ার আগে পাঁচ ওয়ার্ডে ত্রাণ পৌঁছে দাও (ভ্যান নাও)', 'Deliver relief to five wards before time runs out (take the van)'),
        done: { fx: { astha: 8, sotota: 3 } },
      },
      {
        id: 'c6_goat', kind: 'interact', what: 'goat', spots: [[-96, 30]], as: 'murobbi',
        text: T('মুরুব্বি চাচা হয়ে পুকুরপাড়ে আটকে পড়া ছাগল বাহাদুরকে উদ্ধার করো', 'As Murobbi Chacha, rescue Bahadur the goat by the pond'),
        done: { fx: { astha: 3 } },
      },
      {
        id: 'c6_build', kind: 'interact', what: 'inaugurate', spots: 'projects', as: 'rahim',
        text: T('বন্যা নেমেছে। নতুন প্রকল্পগুলো উদ্বোধন করো', 'The flood is gone. Inaugurate the new projects'),
        setup: { time: 10, rain: 0, fog: 0.1, flood: 0, season: 'shorat' },
        done: { note: 'publicWorks' },
      },
      {
        id: 'c6_visit', kind: 'interact', what: 'visit', spots: 'visit', as: 'rahim',
        text: T('নিজের গ্রাম নিজামপুরে যাও: মুরুব্বির সাথে কোলাকুলি, কৃষকের সাথে হাত মেলাও, বাচ্চাদের চকলেট দাও', 'Visit your village, Nijampur: embrace the elder, shake hands with the farmer, give the children chocolate'),
        done: { fx: { astha: 4 }, flags: ['homeVisit'] },
      },
      {
        id: 'c6_promises', kind: 'talk', npc: 'krishok', at: [0, 10], as: 'rahim',
        text: T('চায়ের দোকানে মানুষ তোমার প্রতিশ্রুতি মনে করিয়ে দিচ্ছে', 'At the tea stall, people remind you of your promises'),
        setup: { crowd: 'cha' },
        dialog: D('c6_promises', [
          L('krishok', 'চেয়ারম্যান সাহেব, ভোটের আগে যা কইছিলেন, সব মনে আছে তো?', 'Chairman Saheb, you remember everything you said before the vote, right?'),
        ]),
      },
    ],
  },

  // ───────────────────────────── Chapter 7 ─────────────────────────────
  {
    n: 7,
    title: T('শেষ বিচার', 'The Final Judgment'),
    tagline: T('দুদকের তদন্ত। সৎ চেয়ারম্যান, টাকা মারা চেয়ারম্যান, নাকি জেল?', 'The anti-corruption probe. Honest chairman, money-grabbing chairman, or jail?'),
    season: 'hemonto',
    objectives: [
      {
        id: 'c7_dudok', kind: 'cutscene', at: [-40, -18], as: 'rahim',
        text: T('দুদকের তদন্ত দল এসেছে', 'The anti-corruption team has arrived'),
        setup: { time: 11, rain: 0, fog: 0.15, flood: 0, crowd: 'cha', spawnAt: [-34, -10] },
        dialog: D('c7_dudok', [
          L('dudok', 'দুর্নীতি দমন কমিশন থেকে এসেছি। নিজামপুর ইউনিয়নের প্রকল্পের সব হিসাব দেখবো।', 'We are from the Anti-Corruption Commission. We will inspect every account of Nijampur Union\'s projects.'),
          L('rahim', 'স্বাগতম। ফাইল, রশিদ, সব খোলা।', 'Welcome. Files, receipts, all open.'),
          L('dudok', 'সবাই তাই বলে, চেয়ারম্যান সাহেব। তারপর আলমারির চাবি হারায়।', 'Everyone says that, Chairman Saheb. Then the cupboard key goes missing.'),
        ]),
        done: { note: 'acc' },
      },
      {
        id: 'c7_conscience', kind: 'talk', npc: 'sumon', at: [-30, -14], as: 'rahim',
        when: (s) => !!s.flags.tookBribe,
        text: T('সুমন গোপনে কথা বলতে চায়', 'Sumon wants a private word'),
        dialog: D('c7_conscience', [
          L('sumon', 'ভাই, ঠিকাদারের খামটা... দুদক জানলে সব শেষ।', 'Bhai, the contractor\'s envelope... if the ACC finds out, it\'s over.'),
          L('sumon', 'আমি মারামারি করি, কিন্তু চুরি করি না। আপনে কী করবেন?', 'I fight, but I don\'t steal. What will you do?'),
        ], [
          { bn: 'টাকা ফেরত দিবো, দুদকের কাছে সব স্বীকার করবো।', en: 'I\'ll return the money and confess everything to the ACC.', fx: { taka: -500000, sotota: 28, astha: 4 }, flags: ['returnedBribe'],
            reply: [L('sumon', 'এইটাই আমার রহিম ভাই!', 'That\'s my Rahim bhai!')] },
          { bn: 'রাতে অফিসে গিয়ে কাগজগুলো সরিয়ে ফেলবো।', en: 'I\'ll go to the office tonight and remove the papers.', fx: { sotota: -8 }, flags: ['planHide'],
            reply: [L('sumon', 'ভাই... আমি পাহারা দিবো না। আপনে একাই যান।', 'Bhai... I won\'t stand guard. You go alone.')] },
        ]),
      },
      {
        id: 'c7_stealth', kind: 'minigame', game: 'stealth', at: [-42, -24], as: 'rahim',
        when: (s) => !!s.flags.planHide,
        text: T('রাতে ইউপি অফিস থেকে ফাইল সরাও, তদন্তকারীর টর্চ এড়িয়ে', 'At night, take the files from the UP office without getting caught in the torchlight'),
        setup: { time: 23.2, fog: 0.3 },
      },
      {
        id: 'c7_receipts', kind: 'interact', what: 'receipt', spots: [[-46, -26], [40, -6], [30, 38]], as: 'mitu',
        when: (s) => !s.flags.tookBribe || !!s.flags.returnedBribe,
        text: T('মিতু হয়ে প্রকল্পের রশিদ জোগাড় করে দুদককে দাও', 'As Mitu, collect the project receipts for the ACC'),
        done: { flags: ['evidenceGiven'], fx: { sotota: 6, astha: 3 } },
      },
      {
        id: 'c7_ambush', kind: 'fight', at: [40, 0], enemies: 3, boss: true, allies: 1, as: 'sumon',
        text: T('সেতুতে কালু ভাইয়ের শেষ হামলা! সুমন হয়ে কালুকে থামাও', 'Kalu\'s last ambush on the bridge! As Sumon, stop Kalu'),
        setup: { time: 16.8 },
        arrive: D('c7_kalu', [
          L('kalu', 'চেয়ারম্যান হইছস, এখন দুদকের সামনে নাচবি! তার আগে আমার সাথে একটু নাচ!', 'You became chairman, now you\'ll dance for the ACC! But first, a little dance with me!'),
          L('sumon', 'কালু ভাই, নাচ জানি না, খালি লাঠি ঘুরাইতে জানি।', 'Kalu bhai, I can\'t dance, I can only spin a lathi.'),
        ]),
        outro: D('c7_kalu_out', [
          L('kalu', 'রাগ করলা? আচ্ছা, আজ প্রথমবার মাফ কইরা দিলাম... মানে, আমারে মাফ কইরা দাও!', 'Angry? Fine, I\'ll forgive you this first time... I mean, please forgive me!'),
          L('oc', 'কালু সাহেব, সেতুতে মারামারি আর দুদকের তদন্তে বাধা। চলেন, থানার চা খাইবেন।', 'Mr Kalu, fighting on the bridge and obstructing the ACC. Come, have some station tea.'),
        ]),
        done: { flags: ['kaluArrested'] },
      },
      {
        id: 'c7_verdict', kind: 'cutscene', at: [-40, -16], as: 'rahim',
        text: T('দুদকের রায় শোনো', 'Hear the ACC verdict'),
        setup: { time: 17.4, crowd: 'cha' },
        dialog: D('c7_verdict', [
          L('dudok', 'তদন্ত শেষ। সব হিসাব, সব সাক্ষী, সব রশিদ দেখা হইছে।', 'The investigation is complete. Every account, witness and receipt has been examined.'),
        ]),
      },
    ],
  },
];

export const ENDING_LINES: Record<'soth' | 'takamara' | 'jail', Line[]> = {
  soth: [
    L('dudok', 'হিসাব পরিষ্কার। নিজামপুরের চেয়ারম্যান সৎ। এমন রিপোর্ট লিখতে আমার কলম খুশি।', 'The accounts are clean. Nijampur\'s chairman is honest. My pen is happy to write this report.'),
    L('murobbi', 'রহিম, তুমি পাহারাদার হইছো, মালিক হও নাই। দোয়া রইলো।', 'Rahim, you became the watchman, not the master. My blessings.'),
  ],
  takamara: [
    L('dudok', 'প্রমাণ যথেষ্ট না। কিন্তু হিসাবের খাতায় গন্ধ আছে। আমরা আবার আসবো।', 'Not enough evidence. But the ledger smells. We will be back.'),
    L('mitu', 'ভাইয়া, আমার পেজে কমেন্ট আসতেছে, টাকা মারা চেয়ারম্যান! আমি লাইভ বন্ধ কইরা দিলাম।', 'Bhaiya, my page is full of comments calling you the money-grabbing chairman! I\'ve stopped my lives.'),
  ],
  jail: [
    L('dudok', 'ঘুষের প্রমাণ মিলেছে। চেয়ারম্যান সাহেব, আপনাকে গ্রেপ্তার করা হলো।', 'Evidence of bribery has been found. Chairman Saheb, you are under arrest.'),
    L('oc', 'চেয়ারম্যান সাহেব, থানার চা আপনার জন্য স্পেশাল। আসেন, কালু সাহেব পাশের সেলেই আছেন।', 'Chairman Saheb, the station tea is special for you. Come, Mr Kalu is in the next cell.'),
  ],
};

/** Assign stable voice ids to every scripted line. */
export function indexVoices(): Map<string, Line> {
  const map = new Map<string, Line>();
  const visit = (d: Dialog | undefined) => {
    if (!d) return;
    d.lines.forEach((l, i) => { l.v = `${d.id}_${i}`; map.set(l.v, l); });
    d.after?.forEach((l, i) => { l.v = `${d.id}_a${i}`; map.set(l.v, l); });
    d.choices?.forEach((c, ci) => c.reply?.forEach((l, i) => { l.v = `${d.id}_c${ci}_${i}`; map.set(l.v, l); }));
  };
  for (const ch of CHAPTERS)
    for (const o of ch.objectives) {
      visit(o.intro); visit(o.arrive); visit(o.outro);
      if (o.kind === 'talk' || o.kind === 'cutscene') visit(o.dialog);
    }
  for (const k of Object.keys(ENDING_LINES) as Array<keyof typeof ENDING_LINES>)
    ENDING_LINES[k].forEach((l, i) => { l.v = `end_${k}_${i}`; map.set(l.v, l); });
  return map;
}
