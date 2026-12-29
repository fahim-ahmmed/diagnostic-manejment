// zod লাগে (npm install এর পর চলে)
import test from "node:test";
import assert from "node:assert/strict";
import { smsSettingsSchema, smsLogQuerySchema, topUpSchema, dueReminderSchema } from "../../src/lib/validators/sms.js";

test("smsSettingsSchema: অপরিচিত প্লেসহোল্ডার/অজানা টেমপ্লেট key/অজানা provider বাতিল", () => {
  assert.equal(smsSettingsSchema.safeParse({ templates: { report_ready: { enabled: true, text: "{foo}" } } }).success, false);
  assert.equal(smsSettingsSchema.safeParse({ templates: { hack: { enabled: true, text: "x" } } }).success, false);
  assert.equal(smsSettingsSchema.safeParse({ provider: "twilio" }).success, false);
  assert.equal(smsSettingsSchema.safeParse({ provider: "greenweb", senderId: "ABC", templates: { report_ready: { enabled: false, text: "{patientName} রিপোর্ট রেডি" } } }).success, true);
});

test("smsLogQuerySchema: পাতা ডিফল্ট ১, অবৈধ status বাতিল", () => {
  assert.equal(smsLogQuerySchema.parse({}).page, 1);
  assert.equal(smsLogQuerySchema.parse({ page: "3" }).page, 3);
  assert.equal(smsLogQuerySchema.safeParse({ status: "weird" }).success, false);
});

test("topUpSchema: শুধু ধনাত্মক পূর্ণসংখ্যা, বৈধ clinicId", () => {
  const id = "a".repeat(24);
  assert.equal(topUpSchema.safeParse({ clinicId: id, amount: 100 }).success, true);
  assert.equal(topUpSchema.safeParse({ clinicId: id, amount: 0 }).success, false);
  assert.equal(topUpSchema.safeParse({ clinicId: id, amount: 1.5 }).success, false);
  assert.equal(topUpSchema.safeParse({ clinicId: id, amount: -5 }).success, false);
  assert.equal(topUpSchema.safeParse({ clinicId: "x", amount: 5 }).success, false);
});

test("dueReminderSchema", () => {
  assert.equal(dueReminderSchema.safeParse({ invoiceId: "b".repeat(24) }).success, true);
  assert.equal(dueReminderSchema.safeParse({ invoiceId: "nope" }).success, false);
});
