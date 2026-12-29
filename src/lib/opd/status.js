export const APPOINTMENT_STATUSES = ["booked", "arrived", "seen", "cancelled", "no_show"];

export const STATUS_LABELS_BN = {
  booked: "বুকড",
  arrived: "উপস্থিত",
  seen: "দেখা হয়েছে",
  cancelled: "বাতিল",
  no_show: "আসেনি",
};

// এই অবস্থায় সিরিয়াল আসন দখল করে আছে বলে ধরা হয়
export const ACTIVE_STATUSES = ["booked", "arrived"];

const TRANSITIONS = {
  booked: ["arrived", "cancelled", "no_show"],
  arrived: ["seen", "cancelled"],
  seen: [],
  cancelled: [],
  no_show: ["arrived"], // দেরিতে এলে আবার উপস্থিত করা যায়
};

export function nextStatuses(from) {
  return TRANSITIONS[from] ?? [];
}

export function canTransition(from, to) {
  return nextStatuses(from).includes(to);
}
