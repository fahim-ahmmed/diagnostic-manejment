// প্যাকেজ ফর্মের টেস্ট-বাছাই তালিকা (client এ পাঠানোর জন্য হালকা ফিল্ড)
export async function loadPickerTests(scopedTests) {
  const docs = await scopedTests.find().select("code name price active").sort({ category: 1, name: 1 }).lean();
  return docs.map((t) => ({ id: String(t._id), code: t.code, name: t.name, price: t.price, active: t.active }));
}
