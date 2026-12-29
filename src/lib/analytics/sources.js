// অ্যানালিটিক্স শুধু পড়ে। ফেজ ৪ মার্জের পর সরাসরি Invoice ও Payment মডেল ব্যবহার করা হয় (সব কোয়েরি scoped() দিয়ে)।
import Invoice from "../models/Invoice.js";
import Payment from "../models/Payment.js";

export const InvoiceView = Invoice;
export const PaymentView = Payment;
