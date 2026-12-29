// ডেভ প্রোভাইডার: আসল SMS পাঠায় না, শুধু লগে দেখায়। সবসময় সফল।
export function createConsoleProvider({ log = console.log } = {}) {
  return {
    name: "console",
    async send({ to, text }) {
      log(`[sms:console] to=${to} text=${JSON.stringify(text)}`);
      return { ok: true, providerRef: `console-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, error: null };
    },
  };
}

export default createConsoleProvider;
