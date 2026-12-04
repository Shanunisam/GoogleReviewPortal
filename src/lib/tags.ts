/**
 * Neutral experience attributes (PRD §6.2): the same set for every rating, never preselected.
 * Labels name an aspect, not an opinion, so the customer explains whether it was good or poor.
 * Malayalam labels should be checked by a native speaker before launch.
 */
export type Tag = { key: string; en: string; ml: string };

const T = (key: string, en: string, ml: string): Tag => ({ key, en, ml });

const common = {
  staffService: T("staff_service", "Staff service", "ജീവനക്കാരുടെ സേവനം"),
  staffBehaviour: T("staff_behaviour", "Staff behaviour", "ജീവനക്കാരുടെ പെരുമാറ്റം"),
  waiting: T("waiting_time", "Waiting time", "കാത്തിരിപ്പ് സമയം"),
  clean: T("cleanliness", "Cleanliness", "വൃത്തി"),
  pricing: T("pricing", "Pricing", "വില"),
  value: T("value_for_money", "Value for money", "പണത്തിനൊത്ത മൂല്യം"),
  parking: T("parking", "Parking facility", "പാർക്കിംഗ് സൗകര്യം"),
  ambience: T("ambience", "Ambience", "അന്തരീക്ഷം"),
  overall: T("overall_experience", "Overall experience", "മൊത്തത്തിലുള്ള അനുഭവം"),
};

export const TAGS: Record<string, Tag[]> = {
  restaurant: [
    T("food_quality", "Food quality", "ഭക്ഷണത്തിന്റെ ഗുണനിലവാരം"),
    T("portion_size", "Portion size", "ഭക്ഷണത്തിന്റെ അളവ്"),
    common.staffService,
    common.waiting,
    common.clean,
    common.ambience,
    common.parking,
    common.value,
  ],
  salon: [
    T("service_quality", "Service quality", "സേവനത്തിന്റെ ഗുണനിലവാരം"),
    common.staffBehaviour,
    common.clean,
    common.waiting,
    common.pricing,
    T("appointment_experience", "Appointment experience", "അപ്പോയിന്റ്മെന്റ് അനുഭവം"),
  ],
  retail: [
    T("product_quality", "Product quality", "ഉൽപ്പന്നത്തിന്റെ ഗുണനിലവാരം"),
    T("staff_assistance", "Staff assistance", "ജീവനക്കാരുടെ സഹായം"),
    T("product_availability", "Product availability", "ഉൽപ്പന്ന ലഭ്യത"),
    common.pricing,
    T("checkout_experience", "Checkout experience", "ബില്ലിംഗ് അനുഭവം"),
    common.parking,
  ],
  clinic: [
    T("consultation", "Consultation", "കൺസൾട്ടേഷൻ"),
    common.staffBehaviour,
    common.waiting,
    common.clean,
    T("explanation_clarity", "Clarity of explanation", "വിശദീകരണത്തിന്റെ വ്യക്തത"),
    common.pricing,
  ],
  hotel: [
    T("room_comfort", "Room comfort", "മുറിയുടെ സൗകര്യം"),
    common.clean,
    common.staffService,
    T("food_quality", "Food quality", "ഭക്ഷണത്തിന്റെ ഗുണനിലവാരം"),
    T("location", "Location", "സ്ഥലം"),
    common.value,
  ],
  service: [
    T("service_quality", "Service quality", "സേവനത്തിന്റെ ഗുണനിലവാരം"),
    T("timeliness", "Timeliness", "സമയനിഷ്ഠ"),
    T("communication", "Communication", "ആശയവിനിമയം"),
    common.staffBehaviour,
    common.pricing,
  ],
  other: [
    T("service_quality", "Service quality", "സേവനത്തിന്റെ ഗുണനിലവാരം"),
    common.staffBehaviour,
    common.waiting,
    common.clean,
    common.value,
    common.overall,
  ],
};

export function tagsFor(category: string): Tag[] {
  return TAGS[category] ?? TAGS.other;
}

export function isValidTag(category: string, key: string): boolean {
  return tagsFor(category).some((t) => t.key === key);
}
