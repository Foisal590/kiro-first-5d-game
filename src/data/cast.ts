// Voice casting for build-time edge-tts generation, plus non-story barks.
// Original lines written for this game. No movie dialogue or copyrighted audio.

export interface VoiceSpec {
  voice: string;
  rate: string;
  pitch: string;
}

export const CAST: Record<string, VoiceSpec> = {
  rahim: { voice: 'bn-BD-PradeepNeural', rate: '+0%', pitch: '+0Hz' },
  sumon: { voice: 'bn-BD-PradeepNeural', rate: '+12%', pitch: '-6Hz' },
  mitu: { voice: 'bn-BD-NabanitaNeural', rate: '+12%', pitch: '+8Hz' },
  kalu: { voice: 'bn-IN-BashkarNeural', rate: '-4%', pitch: '-14Hz' },
  oc: { voice: 'bn-IN-BashkarNeural', rate: '-8%', pitch: '-4Hz' },
  murobbi: { voice: 'bn-BD-PradeepNeural', rate: '-18%', pitch: '-12Hz' },
  nani: { voice: 'bn-IN-TanishaaNeural', rate: '-15%', pitch: '-6Hz' },
  krishok: { voice: 'bn-IN-BashkarNeural', rate: '-6%', pitch: '+2Hz' },
  jele: { voice: 'bn-BD-PradeepNeural', rate: '+4%', pitch: '+6Hz' },
  contractor: { voice: 'bn-IN-BashkarNeural', rate: '+8%', pitch: '+10Hz' },
  dudok: { voice: 'bn-BD-PradeepNeural', rate: '-6%', pitch: '-2Hz' },
  bolta: { voice: 'bn-IN-BashkarNeural', rate: '+16%', pitch: '+16Hz' },
  hashem: { voice: 'bn-BD-PradeepNeural', rate: '+6%', pitch: '+12Hz' },
  villager: { voice: 'bn-IN-BashkarNeural', rate: '+2%', pitch: '+4Hz' },
  presiding: { voice: 'bn-BD-PradeepNeural', rate: '-4%', pitch: '-8Hz' },
  narrator: { voice: 'bn-BD-NabanitaNeural', rate: '-6%', pitch: '-2Hz' },
  teacher: { voice: 'bn-IN-BashkarNeural', rate: '-10%', pitch: '-2Hz' },
  kerani: { voice: 'bn-BD-PradeepNeural', rate: '+2%', pitch: '+14Hz' },
  boy: { voice: 'bn-BD-NabanitaNeural', rate: '+14%', pitch: '+22Hz' },
  woman: { voice: 'bn-IN-TanishaaNeural', rate: '+6%', pitch: '+4Hz' },
  elder: { voice: 'bn-BD-PradeepNeural', rate: '-14%', pitch: '-10Hz' },
};

export interface Bark {
  id: string;
  who: keyof typeof CAST;
  bn: string;
  en: string;
}

const B = (id: string, who: keyof typeof CAST, bn: string, en: string): Bark => ({ id, who, bn, en });

export const MEMES: Bark[] = [
  B('meme_salam', 'rahim', 'আসসালামু আলাইকুম, প্রিয় নিজামপুরবাসী!', 'Assalamualaikum, dear people of Nijampur!'),
  B('meme_rag', 'kalu', 'রাগ করলা? রাগ কইরো না, রাগ করলে চেহারা খারাপ হয়!', 'Angry? Don\'t be angry, it ruins your face!'),
  B('meme_maf', 'murobbi', 'আজ প্রথমবার মাফ কইরা দিলাম। দ্বিতীয়বার হইলে... আবার মাফ কইরা দিমু।', 'I forgive you this first time. If it happens again... I\'ll forgive you again.'),
  B('meme_chairman', 'sumon', 'চেয়ারম্যান সাহেব আসতেছেন, রাস্তা ছাড়েন, বাঁশ সরান!', 'Chairman Saheb is coming, clear the road, move the bamboo!'),
  B('meme_live', 'mitu', 'হ্যালো গাইজ! লাইক, কমেন্ট, শেয়ার, আর ভোট!', 'Hello guys! Like, comment, share, and vote!'),
  B('meme_oc', 'oc', 'আমি কিছু দেখি নাই, কিছু শুনি নাই, খালি চা খাইছি।', 'I saw nothing, I heard nothing, I only drank tea.'),
  B('meme_cha', 'hashem', 'চা খান, মাথা ঠান্ডা রাখেন, ভোট গরম রাখেন!', 'Drink tea, keep your head cool, keep the vote hot!'),
  B('meme_kalu', 'kalu', 'এই গ্রামে বাঁশ আমার, সেতু আমার, খালি ভোটটা ওদের!', 'In this village the bamboo is mine, the bridge is mine, only the votes are theirs!'),
];

export const MIKING: Bark[] = [
  B('mike_1', 'sumon', 'ভাই সব, বোন সব! আসন্ন ইউনিয়ন পরিষদ নির্বাচনে চেয়ারম্যান পদে আপনাদের সৎ প্রার্থী, রহিম ভাই!', 'Brothers and sisters! In the coming Union Parishad election, your honest candidate for chairman, Rahim bhai!'),
  B('mike_2', 'sumon', 'রাস্তা হবে পাকা, সেতু হবে শক্ত, আর চায়ের দাম থাকবে আগের মতো!', 'Roads will be paved, the bridge will be strong, and tea will cost the same as before!'),
  B('mike_3', 'sumon', 'একবার যদি ভোট দেন, পাঁচ বছর হিসাব নেন!', 'Vote once, and hold him to account for five years!'),
  B('mike_4', 'sumon', 'মাইকের আওয়াজে বিরক্ত হইলে মাফ কইরা দিবেন, ভোটের আওয়াজে খুশি হইবেন!', 'Forgive the loudspeaker noise, the sound of the vote will make you happy!'),
];

export const SONG: Bark[] = [
  B('song_1', 'mitu', 'নিজামপুরের মাটি, নিজামপুরের মান, রহিম ভাইয়ের হাতে ভোট, হাসবে সারা গ্রাম!', 'Nijampur\'s soil, Nijampur\'s pride, vote for Rahim bhai and the whole village smiles!'),
  B('song_2', 'sumon', 'ঢোল বাজে ঢাক বাজে, ভোট দিবো সকাল সাঁঝে!', 'The dhol beats, the drum beats, we will vote from dawn to dusk!'),
  B('song_3', 'mitu', 'পাকা রাস্তা, শক্ত সেতু, সৎ মানুষের ভোট হোক হেতু!', 'Paved roads, a strong bridge, let honesty be the reason for the vote!'),
  B('song_4', 'villager', 'জিতবে রহিম, জিতবে আবার, নিজামপুরের নতুন বাহার!', 'Rahim will win, he\'ll win again, Nijampur will bloom again!'),
];

export const REACTIONS: Bark[] = [
  B('r_orebaba', 'villager', 'ওরে বাবা রে!', 'Oh my goodness!'),
  B('r_uff', 'bolta', 'উফ! আমার নাক!', 'Ouch! My nose!'),
  B('r_bachao', 'bolta', 'বাঁচাও! আমি শান্তিপ্রিয়!', 'Help! I\'m peace-loving!'),
  B('r_police', 'oc', 'এই থাম! পুলিশ!', 'Hey, stop! Police!'),
  B('r_wow', 'woman', 'বাহ, চেয়ারম্যান সাহেব তো দেখি হাঁটেনও!', 'Wow, the chairman actually walks!'),
  B('r_vote', 'villager', 'ভোট তো দিমু, চাও খাওয়াইবেন তো?', 'I\'ll vote, but will you buy me tea?'),
  B('r_kalu', 'villager', 'কালুর লোক আসতেছে, দোকান বন্ধ কর!', 'Kalu\'s people are coming, shut the shop!'),
  B('r_rain', 'woman', 'বৃষ্টি নামছে, ধান তোলো, ধান তোলো!', 'Rain is coming, bring the paddy in!'),
  B('r_hello', 'villager', 'রহিম ভাই, সালাম!', 'Rahim bhai, salaam!'),
  B('r_road', 'krishok', 'রাস্তাটা কবে হইবো চেয়ারম্যান সাহেব?', 'When will the road be done, Chairman Saheb?'),
  B('r_kid', 'boy', 'চাচা, চকলেট দেন!', 'Uncle, give us chocolate!'),
  B('r_goat', 'murobbi', 'বাহাদুর! আমার বাহাদুর!', 'Bahadur! My Bahadur!'),
];

export const CROWD: Bark[] = [
  B('crowd_cheer', 'villager', 'রহিম ভাই এগিয়ে চলো, আমরা আছি তোমার সাথে!', 'Rahim bhai forward, we are with you!'),
  B('crowd_chant', 'sumon', 'জিতবে কে? রহিম ভাই! জিতবে কে? রহিম ভাই!', 'Who will win? Rahim bhai! Who will win? Rahim bhai!'),
  B('crowd_boo', 'bolta', 'ভুয়া! ভুয়া!', 'Fake! Fake!'),
];

export const SPEECH: Bark[] = [
  B('sp_road', 'rahim', 'আমরা গড়বো পাকা রাস্তা, যাতে বর্ষায় কৃষকের পা কাদায় না আটকায়!', 'We will build paved roads so no farmer\'s feet get stuck in monsoon mud!'),
  B('sp_school', 'rahim', 'স্কুলের চাল হবে নতুন, ছাতা থাকবে বাড়িতে, বই থাকবে হাতে!', 'The school gets a new roof, umbrellas stay at home, books stay in hand!'),
  B('sp_honest', 'rahim', 'প্রতিটা টাকার হিসাব থাকবে ইউপি অফিসের দেয়ালে!', 'Every taka will be accounted for on the UP office wall!'),
  B('sp_youth', 'rahim', 'তরুণদের জন্য খেলার মাঠ, মেয়েদের জন্য নিরাপদ পথ!', 'Playgrounds for the young, safe paths for our girls!'),
  B('sp_water', 'rahim', 'প্রতি ওয়ার্ডে নিরাপদ পানি, আর্সেনিক মুক্ত নলকূপ!', 'Safe water in every ward, arsenic-free tube-wells!'),
  B('sp_together', 'rahim', 'নিজামপুর কারো একার না, নিজামপুর আমাদের সবার!', 'Nijampur belongs to no one person, Nijampur belongs to us all!'),
  B('sp_gaffe1', 'rahim', 'আমি জিতলে প্রত্যেক বাড়িতে একটা করে হেলিকপ্টার!', 'If I win, a helicopter for every house!'),
  B('sp_gaffe2', 'rahim', 'নদীর উপর সেতু না, নদীটাই সরিয়ে দিবো!', 'Not a bridge over the river, I\'ll move the river itself!'),
  B('sp_gaffe3', 'rahim', 'চাঁদেও একটা ইউনিয়ন পরিষদ খুলবো!', 'I\'ll open a Union Parishad on the moon!'),
];

export const SIDE: Bark[] = [
  B('tea_milk', 'villager', 'মামা, এক কাপ দুধ চা, চিনি কম!', 'One milk tea, less sugar!'),
  B('tea_red', 'woman', 'একটা রং চা দেন, আদা দিয়া!', 'A red tea please, with ginger!'),
  B('tea_lemon', 'boy', 'লেবু চা! লেবু চা!', 'Lemon tea! Lemon tea!'),
  B('tea_malai', 'krishok', 'মালাই চা দেও, আজকা মন ভালো!', 'Give me malai tea, I\'m in a good mood today!'),
  B('fish_catch', 'jele', 'ধরছে! ধরছে! বড় মাছ!', 'Got one! Got one! A big fish!'),
  B('race_go', 'hashem', 'রেডি, স্টেডি, প্যাডেল মারো!', 'Ready, steady, pedal!'),
  B('goal', 'boy', 'গোওওওল!', 'Gooooal!'),
  B('caught', 'oc', 'ধরা পড়ছো! চলো থানায়।', 'Caught! Off to the station.'),
];

/** Chairman's visit: kolakuli with elders, handshakes with farmers, chocolate for the children, salaam with women. */
export const GREET: Bark[] = [
  B('g_elder_0', 'elder', 'চেয়ারম্যান হইয়াও তুমি আমাগো রহিমই রইলা, বাবা!', 'Chairman now, and still our own Rahim, son!'),
  B('g_elder_1', 'elder', 'আসো, বুকে আসো! ঈদের মতো লাগতেছে।', 'Come here, embrace me! It feels like Eid.'),
  B('g_farmer_0', 'krishok', 'হাত মিলাইলা, এখন কথাও রাখবা তো, চেয়ারম্যান সাব?', 'You shook my hand. Now keep your word too, Chairman saab?'),
  B('g_farmer_1', 'villager', 'আপনের হাত শক্ত, আমাগো ভরসাও শক্ত!', 'A firm hand, and our trust is firm too!'),
  B('g_kid_0', 'boy', 'চকলেট! চেয়ারম্যান চাচা জিন্দাবাদ!', 'Chocolate! Long live Chairman Uncle!'),
  B('g_kid_1', 'boy', 'আমারে একটা বেশি দেন, আমি ক্যাপ্টেন!', 'Give me one extra, I am the captain!'),
  B('g_woman_0', 'woman', 'ওয়ালাইকুম আসসালাম, চেয়ারম্যান ভাই। রাস্তাটা কিন্তু মনে রাখবেন।', 'Walaikum assalam, Chairman bhai. Do remember the road.'),
  B('g_rahim_0', 'rahim', 'আসসালামু আলাইকুম! দোয়া রাখবেন।', 'Assalamualaikum! Keep me in your prayers.'),
];

export const ALL_BARKS: Bark[] = [...MEMES, ...MIKING, ...SONG, ...REACTIONS, ...CROWD, ...SPEECH, ...SIDE, ...GREET];
