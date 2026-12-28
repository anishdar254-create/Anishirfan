import type { WeatherKind } from './types';

export type NpcDialogueCategory =
  | 'street'
  | 'market'
  | 'police'
  | 'village'
  | 'driver'
  | 'tourist'
  | 'shopkeeper'
  | 'hotel_staff'
  | 'family'
  | 'guest'
  | 'school'
  | 'sports'
  | 'army'
  | 'construction'
  | 'railway'
  | 'reporter';

export type NewsTopic =
  | 'traffic'
  | 'weather'
  | 'tourism'
  | 'railway'
  | 'market'
  | 'opinion'
  | 'sports'
  | 'festival';

export type NpcVoicePersona =
  | 'man'
  | 'woman'
  | 'elder'
  | 'child'
  | 'police'
  | 'driver'
  | 'tourist'
  | 'shopkeeper'
  | 'hotel_staff'
  | 'family'
  | 'guest'
  | 'teacher'
  | 'student'
  | 'athlete'
  | 'soldier'
  | 'worker'
  | 'rail_staff'
  | 'vendor'
  | 'reporter_male'
  | 'reporter_female'
  | 'cameraman';

export type NpcEmotion =
  | 'warm'
  | 'curious'
  | 'inviting'
  | 'stern'
  | 'urgent'
  | 'cheerful'
  | 'amazed'
  | 'calm';

export interface KoshurLine {
  id: string;
  category: NpcDialogueCategory;
  language?: 'Koshur' | 'Urdu' | 'Hindi';
  koshur: string;
  /** Slightly phonetically guided spelling for crisp Koshur/Urdu/Hindi pronunciation in TTS */
  spoken?: string;
  urdu?: string;
  english: string;
  emotion: NpcEmotion;
  replyPool?: string[];
  tags?: Array<
    | 'weather_snow'
    | 'weather_rain'
    | 'weather_clear'
    | 'traffic'
    | 'wanted'
    | 'player_fast'
    | 'greeting'
    | 'accident'
    | 'train'
  >;
}

export interface KoshurVoiceProfile {
  geminiVoice: 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';
  style: string;
  playbackRateBase: number;
  label: string;
}

export const KOSHUR_VOICE_PROFILES: Record<NpcVoicePersona, KoshurVoiceProfile> = {
  man: {
    geminiVoice: 'Puck',
    style:
      'Authentic native Kashmiri (Koshur) adult man speaking Srinagar dialect naturally, casual warm everyday tone, distinct rounded Kashmiri vowel cadence, human and expressive, never robotic.',
    playbackRateBase: 0.98,
    label: 'Local Man',
  },
  woman: {
    geminiVoice: 'Kore',
    style:
      'Authentic native Kashmiri (Koshur) woman speaking natural Srinagar Koshur, melodic warm polite intonation, soft genuine Kashmiri pronunciation, lively and human.',
    playbackRateBase: 1.0,
    label: 'Kashmiri Woman',
  },
  elder: {
    geminiVoice: 'Charon',
    style:
      'Elderly native Kashmiri grandfather aged 60 speaking gentle, soulful traditional Koshur, slightly slower gravelly warm voice, affectionate local tone, natural breath pauses.',
    playbackRateBase: 0.91,
    label: 'Kashmiri Elder',
  },
  child: {
    geminiVoice: 'Zephyr',
    style:
      'Cheerful young Kashmiri child around 9 years old speaking bright excited natural Koshur, playful energetic tone, clear youthful pronunciation.',
    playbackRateBase: 1.13,
    label: 'Kashmiri Child',
  },
  police: {
    geminiVoice: 'Fenrir',
    style:
      'Authoritative Jammu and Kashmir Police officer speaking crisp, firm, natural Kashmiri (Koshur) on street duty, commanding yet authentic local accent.',
    playbackRateBase: 0.97,
    label: 'J&K Police',
  },
  driver: {
    geminiVoice: 'Puck',
    style:
      'Experienced Kashmiri taxi and Sumo driver speaking animated, friendly street-smart Koshur, brisk conversational rhythm with authentic Srinagar valley inflection.',
    playbackRateBase: 1.03,
    label: 'Valley Driver',
  },
  tourist: {
    geminiVoice: 'Zephyr',
    style:
      'Excited visitor admiring snowy Gulmarg speaking enthusiastic, cheerful, natural Kashmiri-inflected phrases with wonder and warmth.',
    playbackRateBase: 1.02,
    label: 'Gulmarg Visitor',
  },
  shopkeeper: {
    geminiVoice: 'Puck',
    style:
      'Warm, hospitable Kashmiri bazaar shopkeeper fluent in Koshur, Urdu, and Hindi, welcoming customers inside with genuine pride and friendly energy.',
    playbackRateBase: 0.99,
    label: 'Kashmiri Shopkeeper',
  },
  hotel_staff: {
    geminiVoice: 'Charon',
    style:
      'Polite, attentive Kashmiri hotel receptionist and concierge speaking refined Urdu, Hindi, and respectful Koshur with calm hospitality.',
    playbackRateBase: 0.97,
    label: 'Hotel Reception & Staff',
  },
  family: {
    geminiVoice: 'Kore',
    style:
      'Affectionate Kashmiri family host speaking cozy indoor Koshur and warm Urdu at home, offering tea and hospitality.',
    playbackRateBase: 0.98,
    label: 'Kashmiri Household',
  },
  guest: {
    geminiVoice: 'Zephyr',
    style:
      'Relaxed hotel and guesthouse traveler chatting cheerfully in Hindi, Urdu, or gentle Koshur while enjoying the Kashmir stay.',
    playbackRateBase: 1.01,
    label: 'Hotel Guest',
  },
  teacher: {
    geminiVoice: 'Charon',
    style:
      'Respected Kashmiri school teacher and principal speaking warm, articulate Koshur, Urdu, and Hindi in classrooms and labs.',
    playbackRateBase: 0.96,
    label: 'Teacher / Principal',
  },
  student: {
    geminiVoice: 'Zephyr',
    style:
      'Enthusiastic Kashmiri school and college student speaking bright natural Koshur and Hindi with classmates.',
    playbackRateBase: 1.08,
    label: 'Kashmiri Student',
  },
  athlete: {
    geminiVoice: 'Puck',
    style:
      'Energetic Kashmiri stadium footballer, cricketer, or basketball coach shouting upbeat encouragement in Koshur, Hindi, and Urdu.',
    playbackRateBase: 1.04,
    label: 'Player / Coach',
  },
  soldier: {
    geminiVoice: 'Fenrir',
    style:
      'Disciplined, courteous garrison sentry or duty officer speaking firm, clear Hindi and Urdu at checkpoint gates.',
    playbackRateBase: 0.95,
    label: 'Garrison Sentry',
  },
  worker: {
    geminiVoice: 'Puck',
    style:
      'Hardworking Kashmiri mason and site engineer speaking lively local Koshur and Hindi around cranes and scaffolding.',
    playbackRateBase: 1.0,
    label: 'Construction Crew',
  },
  rail_staff: {
    geminiVoice: 'Charon',
    style:
      'Polite, clear Northern Railway station master, ticket clerk, and TTE at Nowgam Kashmir Station speaking crisp Urdu, Hindi, and local Koshur.',
    playbackRateBase: 0.96,
    label: 'Railway Staff / TTE',
  },
  vendor: {
    geminiVoice: 'Puck',
    style:
      'Friendly Kashmiri platform chai and kahwa seller calling out warmly to train passengers in Koshur and Hindi.',
    playbackRateBase: 1.03,
    label: 'Platform Chai Seller',
  },
  reporter_male: {
    geminiVoice: 'Charon',
    style:
      'Articulate Kashmiri male TV news anchor and field correspondent speaking crisp, authentic Srinagar Koshur with engaging broadcast cadence and natural emphasis.',
    playbackRateBase: 0.99,
    label: 'Kashmir TV Reporter',
  },
  reporter_female: {
    geminiVoice: 'Kore',
    style:
      'Poised Kashmiri female television field journalist speaking clear, expressive native Koshur with warm broadcast presence and natural local valley accent.',
    playbackRateBase: 1.0,
    label: 'Kashmir TV Reporter',
  },
  cameraman: {
    geminiVoice: 'Fenrir',
    style:
      'Experienced Srinagar broadcast ENG camera operator speaking practical cues in Kashmiri and Urdu on location.',
    playbackRateBase: 0.98,
    label: 'Broadcast Cameraman',
  },
};

export const KOSHUR_NAMES: Record<NpcVoicePersona, string[]> = {
  man: ['Aamir', 'Bilal', 'Fayaz', 'Irshad', 'Tariq', 'Owais', 'Suhail', 'Zahid', 'Javid', 'Nadeem'],
  woman: ['Saima', 'Mehreen', 'Rubina', 'Shabnam', 'Nusrat', 'Farah', 'Zoya', 'Tabassum', 'Hina', 'Amina'],
  elder: ['Ghulam Nabi', 'Abdul Rehman', 'Bashir Sahib', 'Mohammad Yusuf', 'Haji Aziz', 'Habibullah'],
  child: ['Ayaan', 'Zain', 'Mariyam', 'Hamza', 'Inaya', 'Arsalan'],
  police: ['Insp. Farooq', 'SI Manzoor', 'ASI Showkat', 'HC Imtiyaz', 'Ct. Riyaz'],
  driver: ['Ustad Rafiq', 'Hilal', 'Nazir', 'Shabir', 'Mushtaq'],
  tourist: ['Kabir', 'Ananya', 'Rohan', 'Meera', 'Arjun', 'Diya'],
  shopkeeper: ['Haji Ghulam', 'Yousuf Kiryana', 'Kandur Latif', 'Muneer Attar', 'Altaf Textiles', 'Shafiq Mobiles'],
  hotel_staff: ['Imran Concierge', 'Asma Reception', 'Guard Bashir', 'Housekeeper Farida', 'Manager Sajad'],
  family: ['Bhabhi Yasmeen', 'Chacha Bashir', 'Dadi Zooni', 'Parvez', 'Nadia'],
  guest: ['Vikram', 'Neha', 'Sameer', 'Priya', 'Adil Guest'],
  teacher: ['Prof. Qureshi', 'Principal Razia', 'Ustad Nazir', 'Madam Nighat', 'Dr. Shafi'],
  student: ['Salman', 'Zara', 'Umer', 'Areeba', 'Danish', 'Sana'],
  athlete: ['Coach Parvez', 'Capt. Danish', 'Ref. Iqbal', 'Waseem Striker', 'Karan'],
  soldier: ['Subedar Singh', 'Havildar Verma', 'Maj. Chauhan', 'Sepoy Rana', 'Nk. Qasim'],
  worker: ['Eng. Muzaffar', 'Mistri Javed', 'Foreman Riyaz', 'Basheer Mason', 'Driver Arif'],
  rail_staff: ['SM Abdul Majid', 'TTE Shabir', 'Clerk Bilal', 'RPF Insp. Tariq', 'Guard Showkat'],
  vendor: ['Chacha Ghulam', 'Kahwa Wala Latif', 'Vendor Rafiq', 'Fayaz Snacks'],
  reporter_male: ['Zeeshan Bhat', 'Adil Lone', 'Mir Suhail', 'Firdous Mir', 'Ishfaq Dar'],
  reporter_female: ['Sana Qureshi', 'Hiba Mir', 'Insha Lone', 'Nadia Shah', 'Mehak Jan'],
  cameraman: ['Cam. Tariq', 'Cam. Showkat', 'Cam. Mudasir', 'Cam. Rashid', 'Cam. Waseem'],
};

/**
 * Authentic Kashmiri (Koshur) dialogue bank containing all requested phrases plus
 * natural local conversational, weather, traffic, police, and group-banter lines.
 */
export const KOSHUR_DIALOGUES: KoshurLine[] = [
  // --- 1. STREET NPC DIALOGUES ---
  {
    id: 'st_1',
    category: 'street',
    koshur: 'Yi chukh kath karan?',
    spoken: 'Yee chukh kath karaan?',
    english: 'What are you talking about?',
    emotion: 'curious',
    replyPool: ['Be chus theek, tse chukh kus?'],
  },
  {
    id: 'st_2',
    category: 'street',
    koshur: 'Be chus theek, tse chukh kus?',
    spoken: 'Bay chus theek, tsay chukh kooss?',
    english: 'I am fine, how are you?',
    emotion: 'warm',
    tags: ['greeting'],
  },
  {
    id: 'st_3',
    category: 'street',
    koshur: 'Yeli chukh aasi, salam!',
    spoken: 'Yeli chukh aasi, salaam!',
    english: 'Hello, how are you?',
    emotion: 'warm',
    tags: ['greeting'],
    replyPool: ['Walaikum assalam, be chus theek!'],
  },
  {
    id: 'st_4',
    category: 'street',
    koshur: 'Kyazi chukh yith peth?',
    spoken: 'Kyaa-zi chukh yith peth?',
    english: 'Why are you here?',
    emotion: 'curious',
  },
  {
    id: 'st_5',
    category: 'street',
    koshur: 'Walaikum assalam, be chus theek!',
    spoken: 'Waalaikum assalaam, bay chus theek!',
    english: 'Peace be upon you too, I am doing well!',
    emotion: 'warm',
    tags: ['greeting'],
  },
  {
    id: 'st_6',
    category: 'street',
    koshur: 'Sheheras manz chhu az bada shor.',
    spoken: 'Sheh-ras manz chhu az badda shor.',
    english: 'The city is very lively today.',
    emotion: 'calm',
    tags: ['traffic'],
  },
  {
    id: 'st_7',
    category: 'street',
    koshur: 'Sheen pyevan chhu, pheran thaviv!',
    spoken: 'Sheen pyevan chhu, fheran tha-viv!',
    english: 'It is snowing, keep your pheran on!',
    emotion: 'warm',
    tags: ['weather_snow'],
  },
  {
    id: 'st_8',
    category: 'street',
    koshur: 'Rood pyevan chhu, chaatir niyiv!',
    spoken: 'Rood pyevan chhu, chaatir nee-yiv!',
    english: 'It is raining, take an umbrella!',
    emotion: 'warm',
    tags: ['weather_rain'],
  },
  {
    id: 'st_9',
    category: 'street',
    koshur: 'Arey sahab, aaram saan pakiv!',
    spoken: 'Arey saahab, aaraam saan pa-kiv!',
    english: 'Hey sir, walk carefully!',
    emotion: 'urgent',
    tags: ['player_fast'],
  },

  // --- 2. MARKET NPC DIALOGUES ---
  {
    id: 'mk_1',
    category: 'market',
    koshur: 'Aaw, aaw! Kya chhu pyov?',
    spoken: 'Aaw, aaw! Kyaa chhu pyov?',
    english: 'Come, come! What would you like?',
    emotion: 'inviting',
    tags: ['greeting'],
  },
  {
    id: 'mk_2',
    category: 'market',
    koshur: 'Sahab, kya chhu gazan?',
    spoken: 'Saahab, kyaa chhu gazan?',
    english: 'Sir, what are you looking for?',
    emotion: 'inviting',
    tags: ['greeting'],
  },
  {
    id: 'mk_3',
    category: 'market',
    koshur: 'Yi chhu asal Kashir maal!',
    spoken: 'Yee chhu asal Kaashir maal!',
    english: 'This is genuine Kashmiri craft!',
    emotion: 'warm',
    replyPool: ['Meharbani karith andar aaviv.'],
  },
  {
    id: 'mk_4',
    category: 'market',
    koshur: 'Meharbani karith andar aaviv.',
    spoken: 'Meharbaani karith andar aa-viv.',
    english: 'Please come inside.',
    emotion: 'inviting',
  },
  {
    id: 'mk_5',
    category: 'market',
    koshur: 'Asal pashmina chhu, wuchhiv zara!',
    spoken: 'Asal pashmeena chhu, woo-chhiv zara!',
    english: 'Pure pashmina, come take a look!',
    emotion: 'inviting',
  },
  {
    id: 'mk_6',
    category: 'market',
    koshur: 'Taza zafran ti badam chhu yith!',
    spoken: 'Taaza zaafraan ti baadaam chhu yith!',
    english: 'Fresh saffron and almonds are right here!',
    emotion: 'cheerful',
  },
  {
    id: 'mk_7',
    category: 'market',
    koshur: 'Roodas manz garam kahwa pyov!',
    spoken: 'Roodas manz garam kahwa pyov!',
    english: 'Drink hot kahwa in this rain!',
    emotion: 'warm',
    tags: ['weather_rain'],
  },
  {
    id: 'mk_8',
    category: 'market',
    koshur: 'Sardis manz kangri ti pheran hyiv!',
    spoken: 'Sardis manz kangree ti fheran hee-yiv!',
    english: 'Pick up a kangri and pheran for the cold!',
    emotion: 'warm',
    tags: ['weather_snow'],
  },

  // --- 3. POLICE NPC DIALOGUES ---
  {
    id: 'pl_1',
    category: 'police',
    koshur: 'Rukiv! Aage mat gachiv!',
    spoken: 'Rukiv! Aagay mat gachhiv!',
    english: 'Stop! Do not go ahead!',
    emotion: 'stern',
    tags: ['wanted', 'player_fast'],
  },
  {
    id: 'pl_2',
    category: 'police',
    koshur: 'License dikhaav!',
    spoken: 'License dikhaav!',
    english: 'Show your license!',
    emotion: 'stern',
    tags: ['wanted'],
  },
  {
    id: 'pl_3',
    category: 'police',
    koshur: 'Yeth roadas traffic chhu!',
    spoken: 'Yeth road-as traffic chhu!',
    english: 'There is heavy traffic on this road!',
    emotion: 'urgent',
    tags: ['traffic'],
  },
  {
    id: 'pl_4',
    category: 'police',
    koshur: 'Police stationas manz aaviv!',
    spoken: 'Police station-as manz aa-viv!',
    english: 'Come inside the police station!',
    emotion: 'stern',
    tags: ['wanted'],
  },
  {
    id: 'pl_5',
    category: 'police',
    koshur: 'Kanoon paaliv, sahab!',
    spoken: 'Kanoon paa-liv, saahab!',
    english: 'Follow the rules, sir!',
    emotion: 'stern',
    tags: ['player_fast'],
  },
  {
    id: 'pl_6',
    category: 'police',
    koshur: 'Sheen pyevan chhu, gaadi aaram saan chalaviv.',
    spoken: 'Sheen pyevan chhu, gaadi aaraam saan chalaa-viv.',
    english: 'It is snowing, drive carefully.',
    emotion: 'calm',
    tags: ['weather_snow'],
  },

  // --- 4. VILLAGE NPC DIALOGUES ---
  {
    id: 'vg_1',
    category: 'village',
    koshur: 'Adaab, kya haal chhu?',
    spoken: 'Aadaab, kyaa haal chhu?',
    english: 'Greetings, how are you?',
    emotion: 'warm',
    tags: ['greeting'],
    replyPool: ['Be chus theek, tse chukh kus?'],
  },
  {
    id: 'vg_2',
    category: 'village',
    koshur: 'Aaj mausam chhu khoob!',
    spoken: 'Aaj mausam chhu khoob!',
    english: 'The weather is wonderful today!',
    emotion: 'cheerful',
    tags: ['weather_clear'],
  },
  {
    id: 'vg_3',
    category: 'village',
    koshur: 'Chai pyov, andar aaviv!',
    spoken: 'Chai pyov, andar aa-viv!',
    english: 'Have some tea, please come inside!',
    emotion: 'inviting',
  },
  {
    id: 'vg_4',
    category: 'village',
    koshur: 'Kya chukh karan gaam manz?',
    spoken: 'Kyaa chukh karaan gaam manz?',
    english: 'What brings you to the village?',
    emotion: 'curious',
  },
  {
    id: 'vg_5',
    category: 'village',
    koshur: 'Noon chai tayar chhu, behiv zara!',
    spoken: 'Noon chai tayaar chhu, bay-hiv zara!',
    english: 'Salt tea is ready, sit for a moment!',
    emotion: 'warm',
  },
  {
    id: 'vg_6',
    category: 'village',
    koshur: 'Sheen pyevan chhu, kangri hyith behiv.',
    spoken: 'Sheen pyevan chhu, kangree hith bay-hiv.',
    english: 'It is snowing, sit close with a kangri.',
    emotion: 'calm',
    tags: ['weather_snow'],
  },
  {
    id: 'vg_7',
    category: 'village',
    koshur: 'Baagav manz chhu tsoonth pakimith!',
    spoken: 'Baagav manz chhu tsoonth pakimith!',
    english: 'The apples in the orchards have ripened!',
    emotion: 'cheerful',
    tags: ['weather_clear'],
  },

  // --- 5. DRIVER NPC DIALOGUES ---
  {
    id: 'dr_1',
    category: 'driver',
    koshur: 'Sahab, kith gachiv?',
    spoken: 'Saahab, kith gachhiv?',
    english: 'Sir, where would you like to go?',
    emotion: 'inviting',
    tags: ['greeting'],
  },
  {
    id: 'dr_2',
    category: 'driver',
    koshur: 'Tangmargas gachiv?',
    spoken: 'Tangmarg-as gachhiv?',
    english: 'Heading up to Tangmarg?',
    emotion: 'curious',
  },
  {
    id: 'dr_3',
    category: 'driver',
    koshur: 'Seat belt lagaviv!',
    spoken: 'Seat belt lagaa-viv!',
    english: 'Please fasten your seat belt!',
    emotion: 'urgent',
  },
  {
    id: 'dr_4',
    category: 'driver',
    koshur: 'Raasta dyiv, gaadi chhu yivan!',
    spoken: 'Raasta dee-yiv, gaadi chhu yivaan!',
    english: 'Make way, a vehicle is coming!',
    emotion: 'urgent',
    tags: ['traffic', 'player_fast'],
  },
  {
    id: 'dr_5',
    category: 'driver',
    koshur: 'Lal Chowk ya Hazratbal? Behiv jaldi!',
    spoken: 'Laal Chowk ya Hazratbal? Bay-hiv jaldee!',
    english: 'Lal Chowk or Hazratbal? Hop in quickly!',
    emotion: 'cheerful',
  },

  // --- 6. TOURIST NPC DIALOGUES (GULMARG) ---
  {
    id: 'tr_1',
    category: 'tourist',
    koshur: 'Gondola ticket kya chhu?',
    spoken: 'Gondola ticket kyaa chhu?',
    english: 'How much is the Gondola ticket?',
    emotion: 'curious',
  },
  {
    id: 'tr_2',
    category: 'tourist',
    koshur: 'Yi chhu khoobsurat manzar!',
    spoken: 'Yee chhu khoobsurat manzar!',
    english: 'What a breathtaking view!',
    emotion: 'amazed',
    tags: ['weather_clear'],
  },
  {
    id: 'tr_3',
    category: 'tourist',
    koshur: 'Snowfall chhu shuru!',
    spoken: 'Snowfall chhu shuru!',
    english: 'Snowfall has started!',
    emotion: 'amazed',
    tags: ['weather_snow'],
  },
  {
    id: 'tr_4',
    category: 'tourist',
    koshur: 'Photograph kadhiv!',
    spoken: 'Photograph kad-hiv!',
    english: 'Please take a photograph!',
    emotion: 'cheerful',
  },
  {
    id: 'tr_5',
    category: 'tourist',
    koshur: 'Apharwat peth kyah zabardast sheen chhu!',
    spoken: 'Apharwat peth kyaa zabardast sheen chhu!',
    english: 'What amazing snow up on Apharwat!',
    emotion: 'amazed',
    tags: ['weather_snow'],
  },

  // --- 7. SHOPKEEPER DIALOGUES (KASHMIRI / URDU / HINDI) ---
  {
    id: 'sk_1',
    category: 'shopkeeper',
    language: 'Koshur',
    koshur: 'Andar aaviv janab, taza bakarkhani ti kahwa tayar chhu!',
    spoken: 'Andar aa-viv janaab, taaza baakarkhaani ti kahwa tayaar chhu!',
    english: 'Come inside sir, fresh Bakarkhani bread and saffron Kahwa are ready!',
    emotion: 'inviting',
    tags: ['greeting'],
  },
  {
    id: 'sk_2',
    category: 'shopkeeper',
    language: 'Urdu',
    koshur: 'Khush amdeed sahab! Aapko kya saaman chahiye, sab taza hai.',
    spoken: 'Khush aamdeed saahab! Aapko kyaa saamaan chaa-hiye, sab taaza hai.',
    english: 'Welcome sir! Whatever supplies you need, everything here is fresh.',
    emotion: 'warm',
    tags: ['greeting'],
  },
  {
    id: 'sk_3',
    category: 'shopkeeper',
    language: 'Hindi',
    koshur: 'Namaste bhai sahab! Kashmiri seb, zafran aur dawaaiyan sab mil jayengi.',
    spoken: 'Namaste bhai saahab! Kashmeeri seb, zaafraan aur dawaa-iyaan sab mil jaayengi.',
    english: 'Hello brother! Kashmiri apples, saffron and medicines are all available.',
    emotion: 'cheerful',
    tags: ['greeting'],
  },
  {
    id: 'sk_4',
    category: 'shopkeeper',
    language: 'Koshur',
    koshur: 'Yi chhu asli Sozni Pashmina, hawa ti sheen manz garam thavi!',
    spoken: 'Yee chhu asli Sozni Pashmeena, hawaa ti sheen manz garam tha-vi!',
    english: 'This is genuine Sozni Pashmina, it keeps you warm in wind and snow!',
    emotion: 'warm',
    tags: ['weather_snow'],
  },
  {
    id: 'sk_5',
    category: 'shopkeeper',
    language: 'Urdu',
    koshur: 'Dukaan ke fridge se thanda sharbat ya power bank bhi le lijiye.',
    spoken: 'Dukaan ke fridge se thanda sharbat ya power bank bhi le lee-jiye.',
    english: 'Feel free to grab a chilled drink from the shop fridge or a power bank.',
    emotion: 'inviting',
  },
  {
    id: 'sk_6',
    category: 'shopkeeper',
    language: 'Hindi',
    koshur: 'Garam Tandoori Girda abhi nikla hai, chai ke saath zaroor chakhna!',
    spoken: 'Garam Tandoori Girda abhi nikla hai, chaai ke saath zaroor chakhna!',
    english: 'Hot Tandoori Girda bread just came out, do try it with tea!',
    emotion: 'cheerful',
  },

  // --- 8. HOTEL & MOTEL STAFF DIALOGUES (URDU / HINDI / KOSHUR) ---
  {
    id: 'ht_1',
    category: 'hotel_staff',
    language: 'Urdu',
    koshur: 'Hotel mein khush amdeed sahab! Room book karna hai? Chaabi hazir hai.',
    spoken: 'Hotel mein khush aamdeed saahab! Room book karna hai? Chaabi haazir hai.',
    english: 'Welcome to the hotel, sir! Would you like to book a room? The key is ready.',
    emotion: 'warm',
    tags: ['greeting'],
  },
  {
    id: 'ht_2',
    category: 'hotel_staff',
    language: 'Hindi',
    koshur: 'Namaste sir, upar second floor par aapka deluxe kamra aur garam paani tayyar hai.',
    spoken: 'Namaste sir, oopar second floor par aapka deluxe kamra aur garam paani tayyaar hai.',
    english: 'Hello sir, your deluxe room and hot bath upstairs on the second floor are ready.',
    emotion: 'calm',
    tags: ['greeting'],
  },
  {
    id: 'ht_3',
    category: 'hotel_staff',
    language: 'Koshur',
    koshur: 'Lift ti seerhi donway khule chhi, aaram saan kamar-as manz behiv.',
    spoken: 'Lift ti seerhi donway khulay chhi, aaraam saan kamras manz bay-hiv.',
    english: 'Both the elevator and stairs are open; rest comfortably in your room.',
    emotion: 'inviting',
  },
  {
    id: 'ht_4',
    category: 'hotel_staff',
    language: 'Urdu',
    koshur: 'Bahar parking aur security puri tarah mehfooz hai, aap befikr so jaaiye.',
    spoken: 'Baahar parking aur security poori tarah mehfooz hai, aap befikr so jaa-iye.',
    english: 'Parking and security outside are completely safe; sleep peacefully.',
    emotion: 'calm',
  },

  // --- 9. FAMILY HOUSEHOLD DIALOGUES (KOSHUR / URDU) ---
  {
    id: 'fm_1',
    category: 'family',
    language: 'Koshur',
    koshur: 'Gharas manz aaviv! Kangri taapiv ti garam noon chai pyov.',
    spoken: 'Gharas manz aa-viv! Kangree taa-piv ti garam noon chai pyov.',
    english: 'Welcome into our home! Warm up by the Kangri and drink hot Noon Chai.',
    emotion: 'warm',
    tags: ['greeting'],
  },
  {
    id: 'fm_2',
    category: 'family',
    language: 'Koshur',
    koshur: 'Balkani peth wuchhiv, kyah khoobsurat nazara chhu!',
    spoken: 'Balkaani peth woo-chhiv, kyaa khoobsurat nazaara chhu!',
    english: 'Look out from the wooden balcony, what a lovely neighborhood view!',
    emotion: 'cheerful',
  },
  {
    id: 'fm_3',
    category: 'family',
    language: 'Urdu',
    koshur: 'Rasoi mein taaza pulao pak raha hai, upar kamre mein aaram kar lijiye.',
    spoken: 'Rasoi mein taaza pulao pak raha hai, oopar kamre mein aaraam kar lee-jiye.',
    english: 'Fresh pulao is cooking in the kitchen; feel free to rest in the room upstairs.',
    emotion: 'warm',
  },
  {
    id: 'fm_4',
    category: 'family',
    language: 'Hindi',
    koshur: 'Aaiye bhaiya, sardiyon mein hamare Kashmiri ghar mein chai peete jaiye!',
    spoken: 'Aaiye bhaiya, sardiyon mein hamaare Kashmeeri ghar mein chaai peetay jaa-iye!',
    english: 'Come in brother, stop by for tea in our Kashmiri home during the cold!',
    emotion: 'inviting',
  },

  // --- 10. HOTEL GUEST DIALOGUES (HINDI / URDU / KOSHUR) ---
  {
    id: 'gs_1',
    category: 'guest',
    language: 'Hindi',
    koshur: 'Is hotel ka kamra aur Kashmiri khana bahut hi shaandaar hai!',
    spoken: 'Is hotel ka kamra aur Kashmeeri khaana bahut hi shaandaar hai!',
    english: 'The room and Kashmiri food at this hotel are truly wonderful!',
    emotion: 'cheerful',
  },
  {
    id: 'gs_2',
    category: 'guest',
    language: 'Urdu',
    koshur: 'Subah ki dhup aur balcony se pahadon ka manzar dil jeet leta hai.',
    spoken: 'Subah ki dhoop aur balcony se pahaadon ka manzar dil jeet leta hai.',
    english: 'The morning sunlight and mountain view from the balcony win your heart.',
    emotion: 'amazed',
  },

  // --- 11. SCHOOLS & COLLEGES (KOSHUR / URDU / HINDI) ---
  {
    id: 'sc_1',
    category: 'school',
    language: 'Koshur',
    koshur: 'Ghanti baji gai! Sab ladke ti koori classas manz aaviv.',
    spoken: 'Ghanti baji gai! Sab ladkay ti kooree class-as manz aa-viv.',
    english: 'The school bell has rung! All boys and girls, come into the classroom.',
    emotion: 'inviting',
    tags: ['greeting'],
  },
  {
    id: 'sc_2',
    category: 'school',
    language: 'Urdu',
    koshur: 'Smart board par aaj Kashmir ki tareekh aur science padhayi ja rahi hai.',
    spoken: 'Smart board par aaj Kashmeer ki taareekh aur science padhaayi jaa rahi hai.',
    english: 'Today Kashmiri history and science are being taught on the smart board.',
    emotion: 'calm',
  },
  {
    id: 'sc_3',
    category: 'school',
    language: 'Hindi',
    koshur: 'Library aur science lab khule hain, shaanti se kitaabein padho.',
    spoken: 'Library aur science lab khulay hain, shaanti se kitaabein padho.',
    english: 'The library and science lab are open; study your books peacefully.',
    emotion: 'warm',
  },
  {
    id: 'sc_4',
    category: 'school',
    language: 'Koshur',
    koshur: 'School bus gate peth khadi chhi, bag hyith jaldi nikliv!',
    spoken: 'School bus gate peth khadee chhi, bag hith jaldee nik-liv!',
    english: 'The school bus is parked at the gate, grab your bag and come out!',
    emotion: 'cheerful',
  },

  // --- 12. SPORTS GROUNDS & STADIUMS (KOSHUR / HINDI / URDU) ---
  {
    id: 'sp_1',
    category: 'sports',
    language: 'Koshur',
    koshur: 'Maidaanas manz aaviv! Az chhu final football ti cricket tournament!',
    spoken: 'Maidaanas manz aa-viv! Az chhu final football ti cricket tournament!',
    english: 'Step onto the pitch! Today is the final football and cricket tournament!',
    emotion: 'cheerful',
    tags: ['greeting'],
  },
  {
    id: 'sp_2',
    category: 'sports',
    language: 'Hindi',
    koshur: 'Kya shaandaar shot maara! Stadium mein sab spectators jhoom uthe!',
    spoken: 'Kyaa shaandaar shot maara! Stadium mein sab spectators jhoom uthay!',
    english: 'What a brilliant shot! Everyone in the stadium stands is cheering!',
    emotion: 'amazed',
  },
  {
    id: 'sp_3',
    category: 'sports',
    language: 'Urdu',
    koshur: 'Floodlights roshan ho chuki hain, referee ki seeti par khel shuru karein!',
    spoken: 'Floodlights roshan ho chuki hain, referee ki seetee par khel shuru karein!',
    english: 'The stadium floodlights are glowing; start play on the referee whistle!',
    emotion: 'urgent',
  },
  {
    id: 'sp_4',
    category: 'sports',
    language: 'Koshur',
    koshur: 'Pass dyiv, goal peth shoot kariv!',
    spoken: 'Pass dee-yiv, goal peth shoot kariv!',
    english: 'Pass the ball and shoot straight at the goal!',
    emotion: 'urgent',
  },

  // --- 13. ARMY CAMPS & CHECKPOINTS (HINDI / URDU) ---
  {
    id: 'ar_1',
    category: 'army',
    language: 'Hindi',
    koshur: 'Chinar Camp visitor checkpoint par aapka swagat hai, rules ka paalan karein.',
    spoken: 'Chinar Camp visitor checkpoint par aapka swaagat hai, rules ka paalan karein.',
    english: 'Welcome to the Chinar Camp visitor checkpoint, please follow camp guidelines.',
    emotion: 'calm',
    tags: ['greeting'],
  },
  {
    id: 'ar_2',
    category: 'army',
    language: 'Urdu',
    koshur: 'Duty office khula hai, convoy aur training ground sirf authorized gaadiyon ke liye hai.',
    spoken: 'Duty office khula hai, convoy aur training ground sirf authorized gaadiyon ke liye hai.',
    english: 'The duty office is open; the convoy and obstacle ground are reserved for authorized vehicles.',
    emotion: 'stern',
  },
  {
    id: 'ar_3',
    category: 'army',
    language: 'Hindi',
    koshur: 'Barracks saaf rakho aur subah ki parade ke liye waqt par pahuncho!',
    spoken: 'Barracks saaf rakho aur subah ki parade ke liye waqt par pahuncho!',
    english: 'Keep the barracks tidy and report on time for morning parade!',
    emotion: 'stern',
  },
  {
    id: 'ar_4',
    category: 'army',
    language: 'Urdu',
    koshur: 'Pahadi raaste par barf hai, garrison truck aaram se chalana.',
    spoken: 'Pahaadee raastay par barf hai, garrison truck aaraam se chalaana.',
    english: 'There is snow on the mountain pass, drive the garrison truck steadily.',
    emotion: 'warm',
    tags: ['weather_snow'],
  },

  // --- 14. CONSTRUCTION SITES & WORKERS (KOSHUR / HINDI / URDU) ---
  {
    id: 'cn_1',
    category: 'construction',
    language: 'Hindi',
    koshur: 'Bina yellow helmet aur safety jacket ke site ke andar mat aana!',
    spoken: 'Bina yellow helmet aur safety jacket ke site ke andar mat aana!',
    english: 'Never enter the construction site without a yellow hardhat and safety vest!',
    emotion: 'urgent',
    tags: ['greeting'],
  },
  {
    id: 'cn_2',
    category: 'construction',
    language: 'Koshur',
    koshur: 'Cement mixer chalaviv ti steel saria upar chhatas peth tuliv!',
    spoken: 'Cement mixer chalaa-viv ti steel saria oopar chhatas peth tuliv!',
    english: 'Keep the cement mixer spinning and hoist the steel rebar to the roof slab!',
    emotion: 'urgent',
  },
  {
    id: 'cn_3',
    category: 'construction',
    language: 'Urdu',
    koshur: 'Srinagar aur Tangmarg mein nayi sadak ki marammat aur building ka kaam tez chal raha hai.',
    spoken: 'Srinagar aur Tangmarg mein nayi sadak ki marammat aur building ka kaam tez chal raha hai.',
    english: 'Road repairs and new building construction across Srinagar and Tangmarg are moving fast.',
    emotion: 'warm',
  },
  {
    id: 'cn_4',
    category: 'construction',
    language: 'Koshur',
    koshur: 'Tipper truckas manz bajri ti reet bhariv, site manager intizar karan chhu!',
    spoken: 'Tipper truckas manz bajri ti reet bhariv, site manager intizaar karaan chhu!',
    english: 'Load gravel and sand into the tipper truck, the site manager is waiting!',
    emotion: 'cheerful',
  },

  // --- 15. NOWGAM RAILWAY STATION & TRAINS (KOSHUR / URDU / HINDI) ---
  {
    id: 'rw_1',
    category: 'railway',
    language: 'Koshur',
    koshur: 'Nowgam stationas manz khush amdeed! Baramulla ti Banihal rail ticket yith milan chhu.',
    spoken: 'Nowgam station-as manz khush aamdeed! Baramulla ti Banihal rail ticket yith milan chhu.',
    english: 'Welcome to Nowgam Station! Rail tickets for Baramulla and Banihal are issued right here.',
    emotion: 'warm',
    tags: ['greeting'],
  },
  {
    id: 'rw_2',
    category: 'railway',
    language: 'Urdu',
    koshur: 'Yatriyon kripya dhyan dein: Kashmir Valley Passenger train Platform number ek par aa rahi hai.',
    spoken: 'Yaatriyon kripya dhyaan dein: Kashmeer Valley Passenger train Platform number ek par aa rahi hai.',
    english: 'Passengers please pay attention: Kashmir Valley Passenger train is arriving on Platform 1.',
    emotion: 'calm',
    tags: ['greeting'],
  },
  {
    id: 'rw_3',
    category: 'railway',
    language: 'Hindi',
    koshur: 'Apna ticket dikhaiye sahab! Train rukne ke baad hi aaraam se dibbe mein chadhiye.',
    spoken: 'Apna ticket dikhaa-iye saahab! Train ruknay ke baad hi aaraam se dibbay mein chadhiye.',
    english: 'Show your ticket please, sir! Board the coach calmly only after the train comes to a halt.',
    emotion: 'stern',
  },
  {
    id: 'rw_4',
    category: 'railway',
    language: 'Koshur',
    koshur: 'Garam kahwa, noon chai ti taaza kulcha hyiv! Gaadi yivan chhi!',
    spoken: 'Garam kahwa, noon chai ti taaza kulcha hee-yiv! Gaadi yivaan chhi!',
    english: 'Grab hot saffron kahwa, pink chai and fresh kulcha! The train is arriving!',
    emotion: 'cheerful',
    tags: ['weather_snow', 'weather_rain'],
  },
  {
    id: 'rw_5',
    category: 'railway',
    language: 'Koshur',
    koshur: 'Peli line peth mat gachiv, level crossing phatak band chhu!',
    spoken: 'Pee-li line peth mat gachhiv, level crossing phaatak band chhu!',
    english: 'Stay behind the yellow safety line, the level crossing gate is closed!',
    emotion: 'urgent',
    tags: ['traffic'],
  },
  {
    id: 'rw_6',
    category: 'railway',
    language: 'Urdu',
    koshur: 'Waiting room mein garmaish aur safai hai, Budgam ya Qazigund jaane ke liye platform do par jayein.',
    spoken: 'Waiting room mein garmaaish aur safaai hai, Budgam ya Qazigund jaanay ke liye platform do par jaayein.',
    urdu: 'ویٹنگ روم میں حرارت اور صفائی موجود ہے، بڈگام یا قاضی گنڈ جانے کے لیے پلیٹ فارم دو پر جائیں۔',
    english: 'The waiting room is warm and clean; head to Platform 2 for trains toward Budgam and Qazigund.',
    emotion: 'inviting',
  },

  // --- 16. RANDOM STREET KASHMIRI CONVERSATIONS (AUTHENTIC EVERYDAY PHRASES) ---
  {
    id: 'st_10',
    category: 'street',
    language: 'Koshur',
    koshur: 'Kya chukh karaan?',
    spoken: 'Kyaa chukh karaan?',
    urdu: 'آپ کیا کر رہے ہیں؟',
    english: 'What are you doing?',
    emotion: 'curious',
  },
  {
    id: 'st_11',
    category: 'street',
    language: 'Koshur',
    koshur: 'Be chus yihaan dukaanas manz kaam karaan.',
    spoken: 'Bay chus yihaan dukaanaas manz kaam karaan.',
    urdu: 'میں یہاں دکان میں کام کر رہا ہوں۔',
    english: 'I am working at the shop over here.',
    emotion: 'warm',
  },
  {
    id: 'st_12',
    category: 'street',
    language: 'Koshur',
    koshur: 'Kus gachhukh aaz?',
    spoken: 'Kooss gachhukh aaz?',
    urdu: 'آج آپ کہاں جا رہے ہیں؟',
    english: 'Where are you going today?',
    emotion: 'curious',
  },
  {
    id: 'st_13',
    category: 'street',
    language: 'Koshur',
    koshur: 'Aaz chus bi Lal Chowk ti Nowgam tarf gachhaan.',
    spoken: 'Aaz chus bi Laal Chowk ti Nowgam tarf gachhaan.',
    urdu: 'آج میں لال چوک اور نوگام کی طرف جا رہا ہوں۔',
    english: 'Today I am heading toward Lal Chowk and Nowgam.',
    emotion: 'calm',
  },
  {
    id: 'st_14',
    category: 'street',
    language: 'Koshur',
    koshur: 'Yi raasta Srinagaras gachhaan chhu?',
    spoken: 'Yee raasta Sreenagras gachhaan chhu?',
    urdu: 'کیا یہ راستہ سری نگر کو جاتا ہے؟',
    english: 'Does this road lead to Srinagar?',
    emotion: 'curious',
  },
  {
    id: 'st_15',
    category: 'street',
    language: 'Koshur',
    koshur: 'Aaw sahab, seedha pakiv, yi road Srinagaras gachhaan chhu.',
    spoken: 'Aaw saahab, seedha pa-kiv, yee road Sreenagras gachhaan chhu.',
    urdu: 'جی ہاں صاحب، سیدھے جائیے، یہ سڑک سری نگر جاتی ہے۔',
    english: 'Yes sir, go straight ahead, this road goes straight to Srinagar.',
    emotion: 'warm',
  },
  {
    id: 'st_16',
    category: 'street',
    language: 'Koshur',
    koshur: 'Beyi, chai pyiv?',
    spoken: 'Bay-yi, chaai pyiv?',
    urdu: 'بھائی، چائے پیئیں گے؟',
    english: 'Friend, shall we have some tea?',
    emotion: 'inviting',
  },
  {
    id: 'st_17',
    category: 'street',
    language: 'Koshur',
    koshur: 'Meharbani! Garam noon chai zaroor pyimav.',
    spoken: 'Meharbaani! Garam noon chaai zaroor pyi-mav.',
    urdu: 'مہربانی! گرم نمکین چائے ضرور پیئیں گے۔',
    english: 'Thank you! Let us definitely drink hot noon chai.',
    emotion: 'cheerful',
  },
  {
    id: 'st_18',
    category: 'street',
    language: 'Koshur',
    koshur: 'Aaz mausam boaz sund chhu.',
    spoken: 'Aaz mausam boaz sund chhu.',
    urdu: 'آج موسم بہت خوبصورت ہے۔',
    english: 'The weather is very lovely today.',
    emotion: 'cheerful',
    tags: ['weather_clear'],
  },
  {
    id: 'st_19',
    category: 'street',
    language: 'Koshur',
    koshur: 'Yeli aavakh, andar aaviv.',
    spoken: 'Yeli aa-vakh, andar aa-viv.',
    urdu: 'جب بھی آئیں، اندر ضرور تشریف لائیں۔',
    english: 'Whenever you come by, please come inside.',
    emotion: 'inviting',
  },
  {
    id: 'st_20',
    category: 'street',
    language: 'Koshur',
    koshur: 'Kya haal chhu?',
    spoken: 'Kyaa haal chhu?',
    urdu: 'کیا حال ہے؟',
    english: 'How are you?',
    emotion: 'warm',
    tags: ['greeting'],
  },
  {
    id: 'st_21',
    category: 'street',
    language: 'Koshur',
    koshur: 'Shukar Khodayas, sab theek chhu! Tse kya haal chhu?',
    spoken: 'Shukar Khodayaas, sab theek chhu! Tsay kyaa haal chhu?',
    urdu: 'خدا کا شکر ہے، سب ٹھیک ہے! آپ کا کیا حال ہے؟',
    english: 'Thank God, all is well! How are you doing?',
    emotion: 'warm',
    tags: ['greeting'],
  },
  {
    id: 'st_22',
    category: 'street',
    language: 'Koshur',
    koshur: 'Khodayas hawalay!',
    spoken: 'Khodayaas hawaa-lay!',
    urdu: 'خدا حافظ! اللہ کے حوالے!',
    english: 'Go in God’s care! Goodbye!',
    emotion: 'warm',
  },
  {
    id: 'st_23',
    category: 'street',
    language: 'Koshur',
    koshur: 'Arey bachiv! Gaadi boaz tezi saan yivaan chhi!',
    spoken: 'Arey ba-chiv! Gaadi boaz tezi saan yivaan chhi!',
    urdu: 'ارے بچو! گاڑی بہت تیز آ رہی ہے!',
    english: 'Watch out! That vehicle is coming way too fast!',
    emotion: 'urgent',
    tags: ['accident', 'player_fast'],
  },
  {
    id: 'st_24',
    category: 'street',
    language: 'Koshur',
    koshur: 'Ya Khudaya, takkar gayi! Kanh chhu theek?',
    spoken: 'Yaa Khudaya, takkar gayi! Kanh chhu theek?',
    urdu: 'یا خدایا، ٹکر ہو گئی! کیا سب ٹھیک ہیں؟',
    english: 'Good heavens, a crash! Is everybody alright?',
    emotion: 'urgent',
    tags: ['accident'],
  },
  {
    id: 'st_25',
    category: 'street',
    language: 'Koshur',
    koshur: 'Nowgam stationas peth train yivaan chhi, passenger jaldi platformas gachhaan chhi!',
    spoken: 'Nowgam station-as peth train yivaan chhi, passenger jaldee platform-as gachhaan chhi!',
    urdu: 'نوگام اسٹیشن پر ٹرین آ رہی ہے، مسافر جلدی پلیٹ فارم پر جا رہے ہیں!',
    english: 'The train is pulling into Nowgam Station, passengers are hurrying to the platform!',
    emotion: 'cheerful',
    tags: ['train'],
  },

  // --- 17. KASHMIRI TV REPORTER LIVE NEWS LINES ---
  {
    id: 'rp_nw_1',
    category: 'reporter',
    language: 'Koshur',
    koshur: 'Adaab! Aaz chu yihaan Nawgam manz kya haal?',
    spoken: 'Aadaab! Aaz chu yihaan Nawgam manz kyaa haal?',
    urdu: 'آداب! آج یہاں نوگام میں کیا حال ہے؟',
    english: 'Greetings! What is the situation like here in Nawgam today?',
    emotion: 'warm',
  },
  {
    id: 'rp_nw_2',
    category: 'reporter',
    language: 'Koshur',
    koshur: 'Adaab, saahib! Sab theek chhu, magar traffic boaz zyaadah chhu.',
    spoken: 'Aadaab, saahib! Sab theek chhu, magar traffic boaz zyaadah chhu.',
    urdu: 'آداب، صاحب! سب ٹھیک ہے، مگر ٹریفک بہت زیادہ ہے۔',
    english: 'Greetings, sir! Everything is fine, except there is a lot of traffic.',
    emotion: 'calm',
  },
  {
    id: 'rp_nw_3',
    category: 'reporter',
    language: 'Koshur',
    koshur: 'Aaw, yim raastay manz traffic kyazi chhu?',
    spoken: 'Aaw, yim raastay manz traffic kyaa-zi chhu?',
    urdu: 'ہاں، اس راستے پر اتنا ٹریفک کیوں ہے؟',
    english: 'Yes, why is there so much traffic on this road?',
    emotion: 'curious',
  },
  {
    id: 'rp_nw_4',
    category: 'reporter',
    language: 'Koshur',
    koshur: 'School timeas manz gaadi boaz zyaadah nishan chhi.',
    spoken: 'School time-as manz gaadi boaz zyaadah nishaan chhi.',
    urdu: 'اسکول کے وقت میں گاڑیاں بہت زیادہ نظر آتی ہیں۔',
    english: 'During school hours, many vehicles gather along this stretch.',
    emotion: 'calm',
  },
  {
    id: 'rp_nw_5',
    category: 'reporter',
    language: 'Koshur',
    koshur: 'Shukriya, yi khabar share karna khatir.',
    spoken: 'Shukriya, yee khabar share karna khaatir.',
    urdu: 'شکریہ، یہ خبر شیئر کرنے کے لیے۔',
    english: 'Thank you for sharing this news update.',
    emotion: 'warm',
  },
  {
    id: 'rp_nw_6',
    category: 'reporter',
    language: 'Koshur',
    koshur: 'Khuda haafiz!',
    spoken: 'Khuda haafiz!',
    urdu: 'خدا حافظ!',
    english: 'Goodbye!',
    emotion: 'warm',
  },
  {
    id: 'rp_lc_1',
    category: 'reporter',
    language: 'Koshur',
    koshur: 'Assalamu alaikum nazreen! Asli khabar Lal Chowk Srinagar manz, bazaaras manz bheed boaz chhi.',
    spoken: 'Assalaamu alaikum naazreen! Asli khabar Laal Chowk Sreenagar manz, bazaaras manz bheed boaz chhi.',
    urdu: 'السلام علیکم ناظرین! لال چوک سری نگر سے براہِ راست، بازار میں خوب رونق اور بھیڑ ہے۔',
    english: 'Peace be with you viewers! Live from Lal Chowk Srinagar, the market is bustling today.',
    emotion: 'cheerful',
  },
  {
    id: 'rp_lc_2',
    category: 'reporter',
    language: 'Koshur',
    koshur: 'Aaz karobaar asal chhu, log winter pheran ti pashmina khareedaan chhi!',
    spoken: 'Aaz kaarobaar asal chhu, log winter fheran ti pashmeena khareedaan chhi!',
    urdu: 'آج کاروبار بہت اچھا ہے، لوگ سردیوں کے فیرن اور پشمینہ خرید رہے ہیں!',
    english: 'Business is thriving today; shoppers are buying winter pherans and pashmina!',
    emotion: 'warm',
  },
  {
    id: 'rp_dl_1',
    category: 'reporter',
    language: 'Koshur',
    koshur: 'Dal Lake Boulevard peth boaz sund manzar chhu, shikare ti tourist har taraf nishan chhi!',
    spoken: 'Dal Lake Boulevard peth boaz sund manzar chhu, shikaaray ti tourist har taraf nishaan chhi!',
    urdu: 'ڈل جھیل بلیوارڈ پر نہایت خوبصورت منظر ہے، شکارے اور سیاح ہر طرف نظر آ رہے ہیں!',
    english: 'Dal Lake Boulevard looks stunning; shikaras and tourists are visible all along the water!',
    emotion: 'amazed',
  },
  {
    id: 'rp_dl_2',
    category: 'reporter',
    language: 'Koshur',
    koshur: 'Kashmir ki mehman nawazi ti Dal Lake ki shikaara sair sab se behtareen chhu!',
    spoken: 'Kashmeer ki mehmaan nawaazi ti Dal Lake ki shikaara sair sab se behtareen chhu!',
    urdu: 'کشمیر کی مہمان نوازی اور ڈل جھیل کے شکارے کی سیر سب سے بہترین ہے!',
    english: 'Kashmiri hospitality and a shikara cruise on Dal Lake are second to none!',
    emotion: 'cheerful',
  },
  {
    id: 'rp_gm_1',
    category: 'reporter',
    language: 'Koshur',
    koshur: 'Gulmarg manz taaza sheen pyevan chhu, Gondola cabin pahadan peth chalaan chhi!',
    spoken: 'Gulmarg manz taaza sheen pyevan chhu, Gondola cabin pahaadan peth chalaan chhi!',
    urdu: 'گلمرگ میں تازہ برف باری ہو رہی ہے، گونڈولا کیبن پہاڑوں کے اوپر رواں دواں ہیں!',
    english: 'Fresh snow is falling in Gulmarg, and the Gondola cabins are gliding over the peaks!',
    emotion: 'amazed',
    tags: ['weather_snow'],
  },
  {
    id: 'rp_sp_1',
    category: 'reporter',
    language: 'Koshur',
    koshur: 'Stadiumas manz khel ka josh chhu, jawaan football ti cricket khelith watan ka naam roshan karaan chhi!',
    spoken: 'Stadium-as manz khel ka josh chhu, jawaan football ti cricket khelith watan ka naam roshan karaan chhi!',
    urdu: 'اسٹیڈیم میں کھیل کا زبردست جوش ہے، نوجوان فٹ بال اور کرکٹ کھیل کر وادی کا نام روشن کر رہے ہیں!',
    english: 'Excitement fills the stadium as youth play football and cricket with pride!',
    emotion: 'cheerful',
  },
  {
    id: 'rp_bd_1',
    category: 'reporter',
    language: 'Koshur',
    koshur: 'Budgam ti Baramulla manz subah suhavan chhu, train ti road traffic baqaida chalaan chhu!',
    spoken: 'Budgam ti Baramulla manz subah suhaawan chhu, train ti road traffic baaqaida chalaan chhu!',
    urdu: 'بڈگام اور بارہمولہ میں صبح نہایت خوشگوار ہے، ٹرین اور سڑک کی آمدورفت معمول کے مطابق جاری ہے!',
    english: 'Morning in Budgam and Baramulla is pleasant, with trains and road traffic running smoothly!',
    emotion: 'calm',
  },
  {
    id: 'rp_fs_1',
    category: 'reporter',
    language: 'Koshur',
    koshur: 'Eid ti tyohaar ki tayariyan manz har gharas manz khushbu ti mehman nawazi chhi!',
    spoken: 'Eid ti tyohaaron ki tayyaariyon manz har gharas manz khushboo ti mehmaan nawaazi chhi!',
    urdu: 'عید اور تہوار کی تیاریوں میں ہر گھر میں خوشبو اور مہمان نوازی کا ماحول ہے!',
    english: 'Festive preparations bring warmth, aroma, and hospitality to every Kashmiri home!',
    emotion: 'warm',
  },
  {
    id: 'rp_ac_1',
    category: 'reporter',
    language: 'Koshur',
    koshur: 'Breaking Khabar! Sadkas peth tez gaadi ki wajah se traffic rukimith chhu, police maukay peth pahunchi!',
    spoken: 'Breaking Khabar! Sadkas peth tez gaadi ki wajah se traffic rukimith chhu, police maukay peth pahunchi!',
    urdu: 'بریکنگ نیوز! سڑک پر تیز رفتار گاڑی کے باعث ٹریفک رک گیا ہے، پولیس موقع پر پہنچ گئی ہے!',
    english: 'Breaking News! High-speed driving has slowed traffic here, and police are responding on scene!',
    emotion: 'urgent',
    tags: ['accident', 'wanted'],
  },
];

// Complete Urdu translations for every dialogue line in KOSHUR_DIALOGUES
export const URDU_BY_ID: Record<string, string> = {
  st_1: 'آپ کس بارے میں بات کر رہے ہیں؟',
  st_2: 'میں ٹھیک ہوں، آپ کیسے ہیں؟',
  st_3: 'السلام علیکم، آپ کیسے ہیں؟',
  st_4: 'آپ یہاں کس لیے آئے ہیں؟',
  st_5: 'وعلیکم السلام، میں بالکل ٹھیک ہوں!',
  st_6: 'آج شہر میں خوب رونق اور شور ہے۔',
  st_7: 'برف باری ہو رہی ہے، فیرن پہن کر رکھیں!',
  st_8: 'بارش ہو رہی ہے، چھتری ساتھ لے لیں!',
  st_9: 'ارے صاحب، ذرا احتیاط سے چلیں!',
  mk_1: 'آئیے، آئیے! آپ کو کیا چاہیے؟',
  mk_2: 'صاحب، آپ کیا تلاش کر رہے ہیں؟',
  mk_3: 'یہ خالص کشمیری دستکاری ہے!',
  mk_4: 'مہربانی فرما کر اندر تشریف لائیں۔',
  mk_5: 'خالص پشمینہ موجود ہے، ذرا دیکھیں تو سہی!',
  mk_6: 'تازہ زعفران اور بادام یہاں دستیاب ہیں!',
  mk_7: 'بارش میں گرم کشمیری قہوہ پیئیں!',
  mk_8: 'سردی میں کانگڑی اور فیرن ضرور لیں!',
  pl_1: 'رکیے! آگے مت جائیے!',
  pl_2: 'اپنا لائسنس دکھائیں!',
  pl_3: 'اس سڑک پر کافی ٹریفک ہے!',
  pl_4: 'تھانے کے اندر آئیں!',
  pl_5: 'قانون کی پابندی کریں، صاحب!',
  pl_6: 'برف گر رہی ہے، گاڑی آہستہ چلائیں۔',
  vg_1: 'آداب، کیا حال ہے؟',
  vg_2: 'آج موسم بہت شاندار ہے!',
  vg_3: 'چائے پیئیں، اندر آئیں!',
  vg_4: 'گاؤں میں کس کام سے آئے ہیں؟',
  vg_5: 'نمکین چائے تیار ہے، ذرا بیٹھیں!',
  vg_6: 'برف باری ہو رہی ہے، کانگڑی لے کر بیٹھیں۔',
  vg_7: 'باغوں میں سیب پک کر تیار ہو چکے ہیں!',
  dr_1: 'صاحب، کہاں جانا ہے؟',
  dr_2: 'کیا ٹنگمرگ جانا ہے؟',
  dr_3: 'براہِ کرم سیٹ بیلٹ باندھ لیں!',
  dr_4: 'راستہ دیں، گاڑی آ رہی ہے!',
  dr_5: 'لال چوک یا حضرت بل؟ جلدی بیٹھیں!',
  tr_1: 'گونڈولا کا ٹکٹ کتنے کا ہے؟',
  tr_2: 'کتنا خوبصورت منظر ہے!',
  tr_3: 'برف باری شروع ہو گئی ہے!',
  tr_4: 'براہِ کرم ایک تصویر کھینچ دیں!',
  tr_5: 'افروٹ چوٹی پر کتنی زبردست برف ہے!',
  sk_1: 'اندر آئیں جناب، تازہ باقرخانی اور قہوہ تیار ہے!',
  sk_2: 'خوش آمدید صاحب! جو سامان چاہیے سب تازہ ہے۔',
  sk_3: 'نمسکار بھائی صاحب! کشمیری سیب، زعفران اور دوائیاں سب مل جائیں گی۔',
  sk_4: 'یہ اصلی سوزنی پشمینہ ہے، ہوا اور برف میں گرم رکھتا ہے!',
  sk_5: 'دکان کے فریج سے ٹھنڈا شربت یا پاور بینک بھی لے لیجیے۔',
  sk_6: 'گرم تندوری گردا ابھی نکلا ہے، چائے کے ساتھ ضرور چکھیں!',
  ht_1: 'ہوٹل میں خوش آمدید صاحب! کمرہ بک کرنا ہے؟ چابی حاضر ہے۔',
  ht_2: 'آداب سر، اوپر دوسری منزل پر آپ کا ڈیلکس کمرہ اور گرم پانی تیار ہے۔',
  ht_3: 'لفٹ اور سیڑھیاں دونوں کھلی ہیں، آرام سے کمرے میں تشریف رکھیں۔',
  ht_4: 'باہر پارکنگ اور سیکیورٹی مکمل محفوظ ہے، بے فکر ہو کر سو جائیں۔',
  fm_1: 'گھر میں تشریف لائیں! کانگڑی تاپیں اور گرم نمکین چائے پیئیں۔',
  fm_2: 'لکڑی کی بالکونی سے دیکھیں، کتنا دلکش نظارہ ہے!',
  fm_3: 'باورچی خانے میں تازہ پلاؤ پک رہا ہے، اوپر کمرے میں آرام کر لیں۔',
  fm_4: 'آئیے بھائی، سردیوں میں ہمارے کشمیری گھر میں چائے پی کر جائیں!',
  gs_1: 'اس ہوٹل کا کمرہ اور کشمیری کھانا واقعی لاجواب ہے!',
  gs_2: 'صبح کی دھوپ اور بالکونی سے پہاڑوں کا منظر دل جیت لیتا ہے۔',
  sc_1: 'اسکول کی گھنٹی بج گئی! تمام طلبہ کلاس میں آ جائیں۔',
  sc_2: 'اسمارٹ بورڈ پر آج کشمیر کی تاریخ اور سائنس پڑھائی جا رہی ہے۔',
  sc_3: 'لائبریری اور سائنس لیب کھلی ہیں، سکون سے کتابیں پڑھیں۔',
  sc_4: 'اسکول بس گیٹ پر کھڑی ہے، بستہ اٹھائیں اور جلدی نکلیں!',
  sp_1: 'میدان میں آ جائیں! آج فٹ بال اور کرکٹ ٹورنامنٹ کا فائنل ہے!',
  sp_2: 'کیا شاندار شاٹ کھیلا! اسٹیڈیم میں تمام شائقین جھوم اٹھے!',
  sp_3: 'فلڈ لائٹس روشن ہو چکی ہیں، ریفری کی سیٹی پر کھیل شروع کریں!',
  sp_4: 'گیند پاس کریں اور سیدھا گول پر شوٹ لگائیں!',
  ar_1: 'چنار کیمپ وزیٹر چیک پوسٹ پر خوش آمدید، قوانین کی پابندی کریں۔',
  ar_2: 'ڈیوٹی آفس کھلا ہے، قافلہ اور ٹریننگ گراؤنڈ مجاز گاڑیوں کے لیے ہے۔',
  ar_3: 'بیرک صاف رکھیں اور صبح کی پریڈ کے لیے وقت پر پہنچیں!',
  ar_4: 'پہاڑی راستے پر برف ہے، فوجی ٹرک احتیاط سے چلائیں۔',
  cn_1: 'پیلے ہیلمٹ اور حفاظتی جیکٹ کے بغیر تعمیراتی سائٹ میں نہ آئیں!',
  cn_2: 'سیمنٹ مکسر چلاتے رہیں اور اسٹیل سریا چھت پر پہنچائیں!',
  cn_3: 'سری نگر اور ٹنگمرگ میں نئی سڑک کی مرمت اور تعمیرات تیز جاری ہیں۔',
  cn_4: 'ٹپر ٹرک میں بجری اور ریت بھریں، سائٹ مینیجر انتظار کر رہا ہے!',
  rw_1: 'نوگام اسٹیشن میں خوش آمدید! بارہمولہ اور بانہال کے ٹکٹ یہاں ملتے ہیں۔',
  rw_2: 'مسافر حضرات توجہ فرمائیں: کشمیر ویلی پیسنجر ٹرین پلیٹ فارم ایک پر آ رہی ہے۔',
  rw_3: 'اپنا ٹکٹ دکھائیں صاحب! ٹرین رکنے کے بعد ہی آرام سے کوچ میں سوار ہوں۔',
  rw_4: 'گرم قہوہ، نمکین چائے اور تازہ کلچہ لیں! گاڑی آ رہی ہے!',
  rw_5: 'پیلی لائن کے پیچھے رہیں، ریلوے کراسنگ پھاٹک بند ہے!',
};

export function getLineUrdu(line: KoshurLine): string {
  return line.urdu || URDU_BY_ID[line.id] || line.english;
}

export interface ReporterBroadcastScript {
  id: string;
  topic: NewsTopic;
  turns: Array<{
    speaker: 'reporter' | 'guest';
    line: KoshurLine;
  }>;
}

const byId = (id: string): KoshurLine =>
  KOSHUR_DIALOGUES.find((l) => l.id === id) || KOSHUR_DIALOGUES[0];

export const REPORTER_BROADCAST_SCRIPTS: ReporterBroadcastScript[] = [
  {
    id: 'script_nawgam_traffic',
    topic: 'traffic',
    turns: [
      { speaker: 'reporter', line: byId('rp_nw_1') },
      { speaker: 'guest', line: byId('rp_nw_2') },
      { speaker: 'reporter', line: byId('rp_nw_3') },
      { speaker: 'guest', line: byId('rp_nw_4') },
      { speaker: 'reporter', line: byId('rp_nw_5') },
      { speaker: 'guest', line: byId('rp_nw_6') },
    ],
  },
  {
    id: 'script_lal_chowk_market',
    topic: 'market',
    turns: [
      { speaker: 'reporter', line: byId('rp_lc_1') },
      { speaker: 'guest', line: byId('rp_lc_2') },
      { speaker: 'reporter', line: byId('rp_nw_5') },
      { speaker: 'guest', line: byId('rp_nw_6') },
    ],
  },
  {
    id: 'script_dal_tourism',
    topic: 'tourism',
    turns: [
      { speaker: 'reporter', line: byId('rp_dl_1') },
      { speaker: 'guest', line: byId('rp_dl_2') },
      { speaker: 'reporter', line: byId('rp_nw_5') },
      { speaker: 'guest', line: byId('st_22') },
    ],
  },
  {
    id: 'script_gulmarg_weather',
    topic: 'weather',
    turns: [
      { speaker: 'reporter', line: byId('rp_gm_1') },
      { speaker: 'guest', line: byId('st_7') },
      { speaker: 'reporter', line: byId('rp_nw_5') },
      { speaker: 'guest', line: byId('rp_nw_6') },
    ],
  },
  {
    id: 'script_railway_news',
    topic: 'railway',
    turns: [
      { speaker: 'reporter', line: byId('st_25') },
      { speaker: 'guest', line: byId('rw_1') },
      { speaker: 'reporter', line: byId('rp_nw_5') },
      { speaker: 'guest', line: byId('rp_nw_6') },
    ],
  },
  {
    id: 'script_public_opinion',
    topic: 'opinion',
    turns: [
      { speaker: 'reporter', line: byId('st_20') },
      { speaker: 'guest', line: byId('st_21') },
      { speaker: 'reporter', line: byId('st_18') },
      { speaker: 'guest', line: byId('rp_bd_1') },
      { speaker: 'reporter', line: byId('rp_nw_5') },
      { speaker: 'guest', line: byId('rp_nw_6') },
    ],
  },
  {
    id: 'script_sports_update',
    topic: 'sports',
    turns: [
      { speaker: 'reporter', line: byId('rp_sp_1') },
      { speaker: 'guest', line: byId('sp_1') },
      { speaker: 'reporter', line: byId('rp_nw_5') },
      { speaker: 'guest', line: byId('rp_nw_6') },
    ],
  },
  {
    id: 'script_festival_coverage',
    topic: 'festival',
    turns: [
      { speaker: 'reporter', line: byId('rp_fs_1') },
      { speaker: 'guest', line: byId('st_17') },
      { speaker: 'reporter', line: byId('rp_nw_5') },
      { speaker: 'guest', line: byId('st_22') },
    ],
  },
];

// Spontaneous two-NPC Kashmiri group conversation pairs (never repetitive)
export const KOSHUR_GROUP_BANTER: Array<[KoshurLine, KoshurLine]> = [
  [byId('st_20'), byId('st_21')],
  [byId('st_10'), byId('st_11')],
  [byId('st_12'), byId('st_13')],
  [byId('st_14'), byId('st_15')],
  [byId('st_16'), byId('st_17')],
  [byId('st_18'), byId('st_19')],
  [byId('st_3'), byId('st_2')],
  [byId('vg_1'), byId('vg_2')],
  [byId('mk_3'), byId('mk_4')],
  [byId('tr_2'), byId('tr_4')],
  [byId('dr_2'), byId('dr_3')],
  [byId('st_19'), byId('st_22')],
];

export interface NewsInterviewPromptConfig {
  topic: NewsTopic;
  topicLabel: string;
  question: KoshurLine;
  replies: Array<{
    id: string;
    tone: string;
    line: KoshurLine;
  }>;
  closingReporterLine: KoshurLine;
  farewellLine: KoshurLine;
}

export const NEWS_INTERVIEW_PROMPTS: Record<NewsTopic, NewsInterviewPromptConfig> = {
  traffic: {
    topic: 'traffic',
    topicLabel: 'Live Traffic & Commute Report',
    question: byId('rp_nw_1'),
    replies: [
      { id: 'tr_1', tone: 'Report Heavy Traffic', line: byId('rp_nw_2') },
      { id: 'tr_2', tone: 'Explain School Rush', line: byId('rp_nw_4') },
      { id: 'tr_3', tone: 'All Smooth', line: byId('st_21') },
    ],
    closingReporterLine: byId('rp_nw_5'),
    farewellLine: byId('rp_nw_6'),
  },
  weather: {
    topic: 'weather',
    topicLabel: 'Kashmir Valley Weather Watch',
    question: {
      id: 'iv_q_weather',
      category: 'reporter',
      language: 'Koshur',
      koshur: 'Adaab! Aaz Gulmarg ti wadi manz mausam kya rang chhu?',
      spoken: 'Aadaab! Aaz Gulmarg ti waadi manz mausam kyaa rang chhu?',
      urdu: 'آداب! آج گلمرگ اور وادی میں موسم کیسا ہے؟',
      english: 'Greetings! How is the weather looking across Gulmarg and the valley today?',
      emotion: 'curious',
    },
    replies: [
      { id: 'wt_1', tone: 'Praise Pleasant Weather', line: byId('st_18') },
      { id: 'wt_2', tone: 'Note Snowfall', line: byId('st_7') },
      { id: 'wt_3', tone: 'Suggest Noon Chai', line: byId('st_17') },
    ],
    closingReporterLine: byId('rp_nw_5'),
    farewellLine: byId('rp_nw_6'),
  },
  tourism: {
    topic: 'tourism',
    topicLabel: 'Dal Lake & Tourism Live',
    question: {
      id: 'iv_q_tourism',
      category: 'reporter',
      language: 'Koshur',
      koshur: 'Adaab! Dal Lake ti Kashmir tourism peth kya kehna chahiv?',
      spoken: 'Aadaab! Dal Lake ti Kashmeer tourism peth kyaa kehna chaahiv?',
      urdu: 'آداب! ڈل جھیل اور کشمیر سیاحت کے بارے میں آپ کیا کہنا چاہیں گے؟',
      english: 'Greetings! What would you like to say about Dal Lake and Kashmir tourism?',
      emotion: 'warm',
    },
    replies: [
      { id: 'tm_1', tone: 'Praise Hospitality', line: byId('rp_dl_2') },
      { id: 'tm_2', tone: 'Admire Scenery', line: byId('tr_2') },
      { id: 'tm_3', tone: 'Invite Guests', line: byId('st_19') },
    ],
    closingReporterLine: byId('rp_nw_5'),
    farewellLine: byId('rp_nw_6'),
  },
  railway: {
    topic: 'railway',
    topicLabel: 'Nowgam Railway Station Bulletin',
    question: byId('rp_nw_1'),
    replies: [
      { id: 'rw_a', tone: 'Traffic Report', line: byId('rp_nw_2') },
      { id: 'rw_b', tone: 'Train Arrival Update', line: byId('st_25') },
      { id: 'rw_c', tone: 'Smooth Commute', line: byId('rp_bd_1') },
    ],
    closingReporterLine: byId('rp_nw_5'),
    farewellLine: byId('rp_nw_6'),
  },
  market: {
    topic: 'market',
    topicLabel: 'Lal Chowk Bazaar Live',
    question: {
      id: 'iv_q_market',
      category: 'reporter',
      language: 'Koshur',
      koshur: 'Adaab! Aaz bazaaras manz karobaar ti khareedari kaisi chal rahi chhi?',
      spoken: 'Aadaab! Aaz bazaaras manz kaarobaar ti khareedaari kaisi chal rahi chhi?',
      urdu: 'آداب! آج بازار میں کاروبار اور خریداری کیسی چل رہی ہے؟',
      english: 'Greetings! How are business and shopping going in the bazaar today?',
      emotion: 'curious',
    },
    replies: [
      { id: 'mk_a', tone: 'Thriving Winter Trade', line: byId('rp_lc_2') },
      { id: 'mk_b', tone: 'Praise Kashmiri Craft', line: byId('mk_3') },
      { id: 'mk_c', tone: 'Offer Tea', line: byId('st_16') },
    ],
    closingReporterLine: byId('rp_nw_5'),
    farewellLine: byId('rp_nw_6'),
  },
  opinion: {
    topic: 'opinion',
    topicLabel: 'Public Voice Kashmir',
    question: {
      id: 'iv_q_opinion',
      category: 'reporter',
      language: 'Koshur',
      koshur: 'Adaab! Shahr ki sadkon ti rozmarra haalat peth aapka kya khayal chhu?',
      spoken: 'Aadaab! Shahr ki sadkon ti rozmarra haalaat peth aapka kyaa khayaal chhu?',
      urdu: 'آداب! شہر کی سڑکوں اور روزمرہ حالات پر آپ کا کیا خیال ہے؟',
      english: 'Greetings! What are your thoughts on the city roads and daily life today?',
      emotion: 'curious',
    },
    replies: [
      { id: 'op_a', tone: 'Positive Outlook', line: byId('st_21') },
      { id: 'op_b', tone: 'Note Busy Streets', line: byId('st_6') },
      { id: 'op_c', tone: 'Warm Farewell', line: byId('st_22') },
    ],
    closingReporterLine: byId('rp_nw_5'),
    farewellLine: byId('rp_nw_6'),
  },
  sports: {
    topic: 'sports',
    topicLabel: 'Kashmir Sports Ground Live',
    question: {
      id: 'iv_q_sports',
      category: 'reporter',
      language: 'Koshur',
      koshur: 'Adaab! Aaz stadiumas manz tournament ti khiladiyon ka josh kaisa chhu?',
      spoken: 'Aadaab! Aaz stadium-as manz tournament ti khilaadiyon ka josh kaisa chhu?',
      urdu: 'آداب! آج اسٹیڈیم میں ٹورنامنٹ اور کھلاڑیوں کا جوش کیسا ہے؟',
      english: 'Greetings! How is the tournament and player spirit at the stadium today?',
      emotion: 'cheerful',
    },
    replies: [
      { id: 'sp_a', tone: 'Cheer Final Match', line: byId('sp_1') },
      { id: 'sp_b', tone: 'Praise Crowd', line: byId('sp_2') },
      { id: 'sp_c', tone: 'All Doing Great', line: byId('st_21') },
    ],
    closingReporterLine: byId('rp_nw_5'),
    farewellLine: byId('rp_nw_6'),
  },
  festival: {
    topic: 'festival',
    topicLabel: 'Kashmir Cultural & Festival Desk',
    question: {
      id: 'iv_q_festival',
      category: 'reporter',
      language: 'Koshur',
      koshur: 'Adaab! Aaz gharav ti muhallav manz tyohaar ki tayyariyan kaisi chhi?',
      spoken: 'Aadaab! Aaz gharav ti muhallav manz tyohaar ki tayyaariyan kaisi chhi?',
      urdu: 'آداب! آج گھروں اور محلوں میں تہوار کی تیاریاں کیسی چل رہی ہیں؟',
      english: 'Greetings! How are festive preparations going across homes and neighborhoods today?',
      emotion: 'warm',
    },
    replies: [
      { id: 'fs_a', tone: 'Share Festive Spirit', line: byId('rp_fs_1') },
      { id: 'fs_b', tone: 'Invite Over', line: byId('st_19') },
      { id: 'fs_c', tone: 'Offer Tea', line: byId('st_17') },
    ],
    closingReporterLine: byId('rp_nw_5'),
    farewellLine: byId('rp_nw_6'),
  },
};

export function getReactiveEventLine(
  event: 'accident' | 'player_fast' | 'snow' | 'rain' | 'train' | 'wanted',
): KoshurLine {
  if (event === 'accident') return byId('st_24');
  if (event === 'player_fast') return byId('st_23');
  if (event === 'snow') return byId('st_7');
  if (event === 'rain') return byId('st_8');
  if (event === 'train') return byId('st_25');
  return byId('rp_ac_1');
}

export class KoshurDialoguePicker {
  private recentIds: string[] = [];
  private recentPairIdx: number[] = [];

  pickLine(
    category: NpcDialogueCategory,
    ctx: {
      weather: WeatherKind;
      wantedLevel: number;
      playerSpeedKmh: number;
      forceGreet?: boolean;
    },
  ): KoshurLine {
    const pool = KOSHUR_DIALOGUES.filter((l) => l.category === category);
    const candidates = pool.length > 0 ? pool : KOSHUR_DIALOGUES;

    let prioritized: KoshurLine[] = [];
    if (ctx.wantedLevel > 0 && category === 'police') {
      prioritized = candidates.filter((l) => l.tags?.includes('wanted'));
    } else if (ctx.playerSpeedKmh > 32) {
      prioritized = candidates.filter((l) => l.tags?.includes('player_fast') || l.tags?.includes('traffic'));
    } else if (ctx.weather === 'snow') {
      prioritized = candidates.filter((l) => l.tags?.includes('weather_snow'));
    } else if (ctx.weather === 'rain') {
      prioritized = candidates.filter((l) => l.tags?.includes('weather_rain'));
    } else if (ctx.forceGreet) {
      prioritized = candidates.filter((l) => l.tags?.includes('greeting'));
    }

    const activePool = prioritized.length > 0 ? prioritized : candidates;
    const fresh = activePool.filter((l) => !this.recentIds.includes(l.id));
    const finalPool = fresh.length > 0 ? fresh : activePool;
    const chosen = finalPool[Math.floor(Math.random() * finalPool.length)];

    this.recentIds.push(chosen.id);
    if (this.recentIds.length > 28) {
      this.recentIds.shift();
    }
    return chosen;
  }

  pickGroupPair(): [KoshurLine, KoshurLine] {
    const indices = KOSHUR_GROUP_BANTER.map((_, i) => i).filter(
      (i) => !this.recentPairIdx.includes(i),
    );
    const pool = indices.length > 0 ? indices : KOSHUR_GROUP_BANTER.map((_, i) => i);
    const chosenIdx = pool[Math.floor(Math.random() * pool.length)];
    this.recentPairIdx.push(chosenIdx);
    if (this.recentPairIdx.length > Math.max(4, KOSHUR_GROUP_BANTER.length - 2)) {
      this.recentPairIdx.shift();
    }
    return KOSHUR_GROUP_BANTER[chosenIdx];
  }
}
