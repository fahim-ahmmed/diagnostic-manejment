// হালকা ইভেন্ট বাস। মডিউলগুলো একে অপরকে সরাসরি ইমপোর্ট না করে ইভেন্টে যোগাযোগ করে।
// হ্যান্ডলার অবশ্যই idempotent হবে; এখানে এরর ধরে লগ করা হয় (মূল কাজ থামে না)।

const handlers = (globalThis.__eventHandlers ??= new Map());

export function on(name, handler) {
  const list = handlers.get(name) ?? [];
  if (!list.includes(handler)) list.push(handler);
  handlers.set(name, list);
}

async function ensureRegistered() {
  if (globalThis.__eventsRegistered) return;
  globalThis.__eventsRegistered = true;
  await import("./register.js");
}

export async function emit(name, payload) {
  await ensureRegistered();
  for (const handler of handlers.get(name) ?? []) {
    try {
      await handler(payload);
    } catch (err) {
      console.error(`[events] handler failed for "${name}":`, err);
    }
  }
}

/** শুধু টেস্টের জন্য */
export function __resetEvents() {
  handlers.clear();
  globalThis.__eventsRegistered = false;
}
