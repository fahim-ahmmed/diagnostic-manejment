// ভবিষ্যতের ফেজগুলো এখানে ইভেন্ট হ্যান্ডলার নিবন্ধনের জন্য শুধু এক লাইন import যোগ করবে:
//   import "../<module>/handlers.js";
// (হ্যান্ডলার ফাইল নিজে on("invoice.created", fn) দিয়ে নিবন্ধন করে)
export {};

import "../referral/handlers.js"; // ফেজ ৫: কমিশন (invoice.created / invoice.cancelled / payment.refunded)
import "../lab/handlers.js";      // ফেজ ৬: ল্যাব অর্ডার (invoice.created)
import "../sms/handlers.js";      // ফেজ ৭: SMS (appointment.created / lab.report_approved)
