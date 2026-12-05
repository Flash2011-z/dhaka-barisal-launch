// The supervisor's announcements over the launch's loudspeaker. They are always spoken in Bangla, as on a
// real launch (the device's own Bangla voice reads them; see core/speech.js). The words on screen follow
// the game's language, shortened (short_bn, short_en) so they fit on a phone.
// {to}, {name} and {launch} are filled in by the game.
export const ANNOUNCE = {
  depart: {
    bn: 'সম্মানিত যাত্রী ভাই ও বোনেরা, আসসালামু আলাইকুম। এম ভি {launch} লঞ্চে আপনাদের স্বাগতম। এই লঞ্চটি {to} যাবে। নিজ নিজ মালামাল নিজ দায়িত্বে রাখুন, আর বাচ্চাদের রেলিংয়ের কাছে যেতে দেবেন না। ধন্যবাদ।',
    en: 'Respected passengers, assalamu alaikum. Welcome aboard MV {launch}. This launch is going to {to}. Please look after your own belongings, and keep children away from the railing. Thank you.',
    short_bn: 'এই লঞ্চ {to} যাবে। মালামাল সাবধানে রাখুন, বাচ্চাদের রেলিং থেকে দূরে রাখুন।',
    short_en: "This launch is going to {to}. Mind your belongings, keep children away from the railing."
  },
  night: {
    bn: 'সম্মানিত যাত্রীবৃন্দ, অপরিচিত কারও দেওয়া কোনো খাবার বা পানীয় খাবেন না, আর নিজের মালামালের দিকে খেয়াল রাখুন। লাইফ জ্যাকেট সিটের নিচে আর ছাদে রাখা আছে। ধন্যবাদ।',
    en: 'Respected passengers, do not eat or drink anything a stranger offers you, and keep an eye on your belongings. Life jackets are under the seats and on the roof. Thank you.',
    short_bn: 'অপরিচিত কারও দেওয়া খাবার খাবেন না। লাইফ জ্যাকেট সিটের নিচে ও ছাদে।',
    short_en: "Don't take food or drink from strangers. Life jackets are under the seats and on the roof."
  },
  pass: {
    bn: 'সম্মানিত যাত্রীবৃন্দ, আমরা এখন {name} ঘাট পার হচ্ছি। এই লঞ্চ {name} ঘাটে থামবে না।',
    en: 'Respected passengers, we are now passing {name} ghat. This launch does not stop at {name}.',
    short_bn: '{name} ঘাট পার হচ্ছি। এই লঞ্চ {name} ঘাটে থামবে না।',
    short_en: "Passing {name} ghat. This launch does not stop at {name}."
  },
  arrive: {
    bn: 'সম্মানিত যাত্রীবৃন্দ, কিছুক্ষণের মধ্যেই আমরা {to} ঘাটে পৌঁছাব। যারা {to} নামবেন, নিজ নিজ মালামাল গুছিয়ে নিন। লঞ্চ ঘাটে না ভেড়া পর্যন্ত কেউ নামার চেষ্টা করবেন না। ধন্যবাদ।',
    en: 'Respected passengers, we will shortly reach {to} ghat. If you are getting off at {to}, please gather your belongings. Nobody should try to get off until the launch is tied up. Thank you.',
    short_bn: 'কিছুক্ষণের মধ্যেই {to} ঘাট। মালামাল গুছিয়ে নিন, লঞ্চ না ভেড়া পর্যন্ত নামবেন না।',
    short_en: "{to} ghat shortly. Gather your things; don't get off until she is tied up."
  },
  arrived: {
    bn: 'আমরা {to} ঘাটে পৌঁছে গেছি। সাবধানে নামুন। আমাদের সাথে ভ্রমণ করার জন্য ধন্যবাদ।',
    en: 'We have arrived at {to} ghat. Please get off carefully. Thank you for travelling with us.',
    short_bn: '{to} ঘাটে পৌঁছে গেছি। সাবধানে নামুন।',
    short_en: "We have arrived at {to}. Get off carefully."
  },
  roll: {
    bn: 'যাত্রী ভাইয়েরা, সবাই নিজ নিজ জায়গায় বসে পড়ুন! এক পাশে ভিড় করবেন না!',
    en: 'Everyone, sit down where you are! Do not crowd to one side!',
    short_bn: 'সবাই বসে পড়ুন! এক পাশে ভিড় করবেন না!',
    short_en: "Sit down, everyone! Don't crowd to one side!"
  }
};

// the full announcement (what is spoken), or with short = true the shorter words shown on screen
export function announceText(key, lang, vars = {}, short = false) {
  let s = ANNOUNCE[key][(short ? 'short_' : '') + (lang === 'bn' ? 'bn' : 'en')];
  for (const k in vars) s = s.split('{' + k + '}').join(vars[k]);
  return s;
}
