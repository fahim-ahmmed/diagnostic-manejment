// Phase 4 বিলিং সার্ভিসের সাথে একমাত্র সংযোগ-বিন্দু (Single Seam)।
// চুক্তি ৫.২ অনুযায়ী createInvoice(ctx, payload) কল করা হয়।
// টেস্টে mock করার জন্য setFinalBillCreator() আছে।
import { badRequest } from "../errors.js";

let mockCreator = null;

/** শুধু টেস্টের জন্য: Phase 4 createInvoice সিম মক করা */
export function setFinalBillCreator(fn) {
  mockCreator = fn;
}

export function resetFinalBillCreator() {
  mockCreator = null;
}

/**
 * ডিসচার্জের সময় Phase 4 এর createInvoice কল করে চূড়ান্ত ইনভয়েস তৈরি করে।
 * payload: { patientId, items:[{ type:'service', name, unitPrice, qty }], discountPercent, discountDoctorId, discountReason, payments:[{ amount, method, txnRef }], note }
 */
export async function createFinalBillInvoice(ctx, payload) {
  if (typeof mockCreator === "function") {
    return mockCreator(ctx, payload);
  }
  let billingService;
  try {
    billingService = await import("../billing/service.js");
  } catch {
    throw badRequest(
      "billing_service_unavailable",
      "বিলিং সার্ভিস (ফেজ ৪) এখনো যুক্ত হয়নি; চূড়ান্ত ইনভয়েস তৈরি করা যাচ্ছে না"
    );
  }
  if (typeof billingService?.createInvoice !== "function") {
    throw badRequest("billing_service_invalid", "বিলিং সার্ভিসে createInvoice পাওয়া যায়নি");
  }
  return billingService.createInvoice(ctx, payload);
}
