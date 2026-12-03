export const BUSINESS_CATEGORIES = [
  { value: "restaurant", label: "Restaurant or café" },
  { value: "salon", label: "Salon or spa" },
  { value: "retail", label: "Retail shop" },
  { value: "clinic", label: "Clinic or healthcare" },
  { value: "hotel", label: "Hotel or homestay" },
  { value: "service", label: "Service business" },
  { value: "other", label: "Other" },
] as const;

export function categoryLabel(value: string): string {
  return BUSINESS_CATEGORIES.find((c) => c.value === value)?.label ?? value;
}
