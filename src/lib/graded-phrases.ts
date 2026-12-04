/**
 * Rating-graded phrases for each topic (owner request 2026-12-04).
 * The topic chips show the phrase that matches the star rating, e.g. Cleanliness:
 * 5★ "Spotless", 4★ "Neatly cleaned", 3★ "Clean, needs improvement", 2★ "Needs cleaning", 1★ "Very dirty".
 * Note: this departs from PRD 19.14 / 19.18 (same neutral chips for every rating). The phrases are
 * graded so each one stays honest to its rating. Malayalam wording needs a native-speaker check.
 */
export type Phrase = { en: string; ml: string };
type Five = [Phrase, Phrase, Phrase, Phrase, Phrase]; // index 0 = 1 star ... 4 = 5 stars

const P = (en: string, ml: string): Phrase => ({ en, ml });

export const PHRASES: Record<string, Five> = {
  ambience: [P("Very unpleasant", "വളരെ അരോചകം"), P("Not comfortable", "സുഖകരമല്ല"), P("Okay, could be nicer", "കുഴപ്പമില്ല, മെച്ചപ്പെടാം"), P("Pleasant", "സുഖകരം"), P("Wonderful atmosphere", "മനോഹരമായ അന്തരീക്ഷം")],
  appointment_experience: [P("Very hard to book", "ബുക്ക് ചെയ്യാൻ വളരെ പ്രയാസം"), P("Hard to book", "ബുക്ക് ചെയ്യാൻ പ്രയാസം"), P("Fine, some delay", "കുഴപ്പമില്ല, ചെറിയ താമസം"), P("Easy to book", "ബുക്ക് ചെയ്യാൻ എളുപ്പം"), P("Effortless and on time", "വളരെ എളുപ്പം, കൃത്യസമയത്ത്")],
  checkout_experience: [P("Very confusing", "വളരെ ആശയക്കുഴപ്പം"), P("Slow and confusing", "പതുക്കെ, ആശയക്കുഴപ്പം"), P("Okay, a bit slow", "കുഴപ്പമില്ല, അൽപ്പം പതുക്കെ"), P("Smooth", "എളുപ്പം"), P("Quick and effortless", "വേഗത്തിൽ, വളരെ എളുപ്പം")],
  cleanliness: [P("Very dirty", "വളരെ വൃത്തിഹീനം"), P("Needs cleaning", "വൃത്തിയാക്കണം"), P("Clean, but needs improvement", "വൃത്തിയുണ്ട്, പക്ഷേ മെച്ചപ്പെടണം"), P("Neatly cleaned", "വൃത്തിയായി സൂക്ഷിച്ചിരിക്കുന്നു"), P("Spotless", "തികച്ചും വൃത്തിയുള്ളത്")],
  communication: [P("Very poor communication", "ആശയവിനിമയം വളരെ മോശം"), P("Hard to reach", "ബന്ധപ്പെടാൻ പ്രയാസം"), P("Okay, could be clearer", "കുഴപ്പമില്ല, കൂടുതൽ വ്യക്തമാകാം"), P("Clear and responsive", "വ്യക്തവും പ്രതികരണശേഷിയും"), P("Very clear and prompt", "വളരെ വ്യക്തം, പെട്ടെന്നുള്ള മറുപടി")],
  consultation: [P("Very rushed, unhelpful", "വളരെ തിടുക്കം, സഹായകരമല്ല"), P("Rushed", "തിടുക്കത്തിൽ"), P("Okay, could be more thorough", "കുഴപ്പമില്ല, കൂടുതൽ വിശദമാകാം"), P("Helpful", "സഹായകരം"), P("Thorough and caring", "വിശദവും കരുതലോടെയും")],
  explanation_clarity: [P("Nothing was explained", "ഒന്നും വിശദീകരിച്ചില്ല"), P("Confusing", "ആശയക്കുഴപ്പം"), P("Mostly clear", "ഏറെക്കുറെ വ്യക്തം"), P("Easy to follow", "മനസ്സിലാക്കാൻ എളുപ്പം"), P("Very clear", "വളരെ വ്യക്തം")],
  food_quality: [P("Very poor", "വളരെ മോശം"), P("Not fresh", "പുതിയതല്ല"), P("Average", "ശരാശരി"), P("Tasty and fresh", "രുചികരവും പുതിയതും"), P("Delicious", "അതിരുചികരം")],
  location: [P("Very hard to reach", "എത്തിച്ചേരാൻ വളരെ പ്രയാസം"), P("Inconvenient", "അസൗകര്യം"), P("Okay location", "കുഴപ്പമില്ലാത്ത സ്ഥലം"), P("Convenient", "സൗകര്യപ്രദം"), P("Very easy to find", "കണ്ടെത്താൻ വളരെ എളുപ്പം")],
  overall_experience: [P("Terrible", "വളരെ മോശം"), P("Disappointing", "നിരാശാജനകം"), P("Average", "ശരാശരി"), P("Good", "നല്ലത്"), P("Excellent", "മികച്ചത്")],
  parking: [P("No parking at all", "പാർക്കിംഗ് ഒട്ടും ഇല്ല"), P("Very limited", "വളരെ പരിമിതം"), P("Limited but manageable", "പരിമിതം, എങ്കിലും ശരിയാക്കാം"), P("Easy to park", "പാർക്ക് ചെയ്യാൻ എളുപ്പം"), P("Plenty of space", "ധാരാളം സ്ഥലം")],
  portion_size: [P("Far too small", "വളരെ കുറവ്"), P("Small", "കുറവ്"), P("Okay", "കുഴപ്പമില്ല"), P("Just right", "ആവശ്യത്തിന്"), P("Generous", "ധാരാളം")],
  pricing: [P("Overpriced", "അമിത വില"), P("Expensive", "ചെലവേറിയത്"), P("A little high", "അൽപ്പം കൂടുതൽ"), P("Fair", "ന്യായമായത്"), P("Very affordable", "വളരെ താങ്ങാവുന്നത്")],
  product_availability: [P("Mostly out of stock", "മിക്കതും സ്റ്റോക്കില്ല"), P("Limited choice", "തിരഞ്ഞെടുപ്പ് കുറവ്"), P("Some items missing", "ചില സാധനങ്ങൾ ഇല്ല"), P("Good range", "നല്ല ശേഖരം"), P("Everything in stock", "എല്ലാം സ്റ്റോക്കുണ്ട്")],
  product_quality: [P("Very poor", "വളരെ മോശം"), P("Poor", "മോശം"), P("Average", "ശരാശരി"), P("Good", "നല്ലത്"), P("Excellent", "മികച്ചത്")],
  room_comfort: [P("Very uncomfortable", "വളരെ അസൗകര്യം"), P("Needs upkeep", "പരിപാലനം വേണം"), P("Okay, could be better", "കുഴപ്പമില്ല, മെച്ചപ്പെടാം"), P("Comfortable", "സൗകര്യപ്രദം"), P("Very comfortable", "വളരെ സുഖകരം")],
  service_quality: [P("Very poor", "വളരെ മോശം"), P("Poor", "മോശം"), P("Inconsistent", "സ്ഥിരതയില്ല"), P("Professional", "പ്രൊഫഷണൽ"), P("Excellent", "മികച്ചത്")],
  staff_assistance: [P("No help at all", "ഒരു സഹായവും ഇല്ല"), P("Unhelpful", "സഹായകരമല്ല"), P("Okay, hard to find staff", "കുഴപ്പമില്ല, ജീവനക്കാരെ കിട്ടാൻ പ്രയാസം"), P("Helpful", "സഹായകരം"), P("Very helpful", "വളരെ സഹായകരം")],
  staff_behaviour: [P("Rude", "പരുഷം"), P("Indifferent", "ശ്രദ്ധയില്ലാത്തവർ"), P("Okay, could be warmer", "കുഴപ്പമില്ല, കൂടുതൽ സൗഹൃദമാകാം"), P("Polite", "മര്യാദയുള്ളവർ"), P("Warm and friendly", "ഊഷ്മളവും സൗഹൃദപരവും")],
  staff_service: [P("Very inattentive", "ഒട്ടും ശ്രദ്ധയില്ല"), P("Slow, inattentive", "പതുക്കെ, ശ്രദ്ധയില്ല"), P("Okay, could be quicker", "കുഴപ്പമില്ല, വേഗം കൂടാം"), P("Attentive", "ശ്രദ്ധയോടെ"), P("Prompt and attentive", "വേഗത്തിലും ശ്രദ്ധയോടെയും")],
  timeliness: [P("Very late", "വളരെ വൈകി"), P("Delayed", "വൈകി"), P("A little late", "അൽപ്പം വൈകി"), P("On time", "കൃത്യസമയത്ത്"), P("Early and quick", "നേരത്തെ, വേഗത്തിൽ")],
  value_for_money: [P("Not worth it at all", "ഒട്ടും വിലയ്ക്കൊത്തതല്ല"), P("Not worth it", "വിലയ്ക്കൊത്തതല്ല"), P("Slightly overpriced", "അൽപ്പം വില കൂടുതൽ"), P("Worth it", "വിലയ്ക്കൊത്തത്"), P("Great value", "മികച്ച മൂല്യം")],
  waiting_time: [P("Extremely long wait", "അത്യധികം കാത്തിരിപ്പ്"), P("Long wait", "ഏറെ കാത്തിരിപ്പ്"), P("A bit of a wait", "കുറച്ച് കാത്തിരിപ്പ്"), P("Short wait", "ചെറിയ കാത്തിരിപ്പ്"), P("No wait", "കാത്തിരിപ്പില്ല")],
};

const GENERIC: Five = [
  P("Very poor", "വളരെ മോശം"),
  P("Poor", "മോശം"),
  P("Average", "ശരാശരി"),
  P("Good", "നല്ലത്"),
  P("Very good", "വളരെ നല്ലത്"),
];

/** The phrase for a topic at a star rating (1-5). Out-of-range ratings fall back to the middle. */
export function phraseFor(tagKey: string, rating: number, language: "en" | "ml"): string {
  const set = PHRASES[tagKey] ?? GENERIC;
  const r = Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : 3;
  return set[r - 1][language];
}
