// স্টাফ ম্যানেজমেন্ট (server-only; db ও ইউজার-তৈরির ফাংশন ইনজেক্ট করা, তাই ইন্টিগ্রেশন টেস্টে আলাদা DB তে চলে)।
// Better Auth এর "user" কালেকশন Mongoose মডেল নয়, তাই scoped() নেই: প্রতিটা কোয়েরিতে clinicId স্পষ্ট বাধ্যতামূলক
// (সব অ্যাক্সেস এই ফাইলের findInClinic/countActive দিয়ে; অন্য ক্লিনিকের id দিলে null/404 = IDOR বন্ধ)।
import { ROLES } from "../permissions.js";
import { badRequest, conflict, forbidden, notFound } from "../errors.js";
import { validatePassword } from "../security/password-policy.js";
import { idVariants, isPlausibleId } from "../security/ids.js";

export const ASSIGNABLE_ROLES = ROLES.filter((r) => r !== "super_admin");

export function serializeStaff(u) {
  return {
    id: String(u._id),
    name: u.name || "",
    email: u.email || "",
    role: u.role || "none",
    active: u.disabled !== true,
    createdAt: u.createdAt ?? null,
  };
}

const PROJECTION = { name: 1, email: 1, role: 1, disabled: 1, createdAt: 1, clinicId: 1 };

export function createStaffService({ db, createUser, hashPassword }) {
  const users = () => db.collection("user");
  const cid = (clinicId) => String(clinicId);

  async function findInClinic(clinicId, id) {
    if (!isPlausibleId(String(id))) return null;
    return users().findOne({ _id: { $in: idVariants(id) }, clinicId: cid(clinicId), role: { $ne: "super_admin" } }, { projection: PROJECTION });
  }

  const countActive = (clinicId) => users().countDocuments({ clinicId: cid(clinicId), disabled: { $ne: true }, role: { $ne: "super_admin" } });
  const countActiveAdmins = (clinicId) =>
    users().countDocuments({ clinicId: cid(clinicId), role: "clinic_admin", disabled: { $ne: true } });

  function maxStaffOf(clinic) {
    const n = Number(clinic?.limits?.maxStaff);
    return Number.isFinite(n) && n >= 0 ? n : 5;
  }

  async function killSessions(userId) {
    await db.collection("session").deleteMany({ userId: { $in: idVariants(userId) } });
  }

  async function removeUserCompletely(userDoc) {
    const variants = idVariants(userDoc._id);
    await db.collection("session").deleteMany({ userId: { $in: variants } });
    await db.collection("account").deleteMany({ userId: { $in: variants } });
    await users().deleteOne({ _id: userDoc._id });
  }

  return {
    findInClinic,
    countActive,

    async list(clinicId) {
      const docs = await users().find({ clinicId: cid(clinicId), role: { $ne: "super_admin" } }, { projection: PROJECTION }).sort({ createdAt: 1 }).toArray();
      return docs.map(serializeStaff);
    },

    async create({ clinic, input }) {
      if (!ASSIGNABLE_ROLES.includes(input.role)) throw badRequest("invalid_role", "এই রোল দেওয়া যাবে না");
      const pw = validatePassword(input.password, { email: input.email, name: input.name });
      if (!pw.ok) throw badRequest("weak_password", pw.message);

      const max = maxStaffOf(clinic);
      if ((await countActive(clinic.id)) >= max) {
        throw conflict("staff_limit_reached", `এই প্যাকেজে সর্বোচ্চ ${max} জন সক্রিয় স্টাফ রাখা যায়। নতুন যোগ করতে কাউকে নিষ্ক্রিয় করুন বা প্যাকেজ বাড়ান।`);
      }

      await createUser({ name: input.name, email: input.email, password: input.password, role: input.role, clinicId: clinic.id });
      const created = await users().findOne({ email: String(input.email).toLowerCase() }, { projection: PROJECTION });

      // একসাথে দুটো তৈরি হলে সীমা ছাড়ালে নতুনটা ফেরত নেওয়া (optimistic check)
      if ((await countActive(clinic.id)) > max) {
        if (created) await removeUserCompletely(created);
        throw conflict("staff_limit_reached", `এই প্যাকেজে সর্বোচ্চ ${max} জন সক্রিয় স্টাফ রাখা যায়`);
      }
      return serializeStaff(created);
    },

    /** patch: শুধু { name?, role?, active? } (হোয়াইটলিস্ট) */
    async update({ clinic, actorId, id, patch }) {
      const user = await findInClinic(clinic.id, id);
      if (!user) throw notFound("staff_not_found", "স্টাফ পাওয়া যায়নি");
      const isSelf = String(user._id) === String(actorId);
      const $set = {};
      let events = [];

      if (patch.name !== undefined && patch.name !== user.name) {
        $set.name = patch.name;
        events.push("name");
      }

      if (patch.role !== undefined && patch.role !== user.role) {
        if (!ASSIGNABLE_ROLES.includes(patch.role)) throw badRequest("invalid_role", "এই রোল দেওয়া যাবে না");
        if (isSelf) throw forbidden("self_role_change", "নিজের রোল নিজে বদলানো যাবে না");
        if (user.role === "clinic_admin" && user.disabled !== true && (await countActiveAdmins(clinic.id)) <= 1) {
          throw conflict("last_admin", "শেষ ক্লিনিক অ্যাডমিনের রোল বদলানো যাবে না");
        }
        $set.role = patch.role;
        events.push("role");
      }

      if (patch.active !== undefined && patch.active !== (user.disabled !== true)) {
        if (patch.active === false) {
          if (isSelf) throw forbidden("self_deactivate", "নিজেকে নিষ্ক্রিয় করা যাবে না");
          if (user.role === "clinic_admin" && (await countActiveAdmins(clinic.id)) <= 1) {
            throw conflict("last_admin", "শেষ ক্লিনিক অ্যাডমিনকে নিষ্ক্রিয় করা যাবে না");
          }
          $set.disabled = true;
          $set.disabledAt = new Date();
          events.push("deactivate");
        } else {
          const max = maxStaffOf(clinic);
          if ((await countActive(clinic.id)) >= max) {
            throw conflict("staff_limit_reached", `সক্রিয় স্টাফের সীমা (${max}) পূর্ণ`);
          }
          $set.disabled = false;
          $set.disabledAt = null;
          events.push("reactivate");
        }
      }

      if (!Object.keys($set).length) return { user: serializeStaff(user), events: [] };
      $set.updatedAt = new Date();
      // clinicId শর্ত আবারও দেওয়া (TOCTOU এ অন্য ক্লিনিকে লেখা অসম্ভব)
      const res = await users().updateOne({ _id: user._id, clinicId: cid(clinic.id) }, { $set });
      if (res.matchedCount === 0) throw notFound("staff_not_found", "স্টাফ পাওয়া যায়নি");

      if ($set.disabled === true || $set.role) await killSessions(user._id); // নিষ্ক্রিয়/রোল বদল সঙ্গে সঙ্গে কার্যকর
      const fresh = await findInClinic(clinic.id, id);
      return { user: serializeStaff(fresh), events, before: serializeStaff(user) };
    },

    /** পাসওয়ার্ড বসানো (রিসেট ফ্লো)। ক্লিনিক মিলিয়ে, নিষ্ক্রিয় ইউজারকে নয়। সব সেশন বাতিল। */
    async setPassword({ clinicId, userId, password }) {
      const user = await findInClinic(clinicId, userId);
      if (!user || user.disabled === true) throw notFound("staff_not_found", "স্টাফ পাওয়া যায়নি");
      const pw = validatePassword(password, { email: user.email, name: user.name });
      if (!pw.ok) throw badRequest("weak_password", pw.message);
      const hash = await hashPassword(password);
      const res = await db.collection("account").updateOne(
        { providerId: "credential", userId: { $in: idVariants(user._id) } },
        { $set: { password: hash, updatedAt: new Date() } }
      );
      if (res.matchedCount === 0) throw notFound("account_not_found", "অ্যাকাউন্ট পাওয়া যায়নি");
      await killSessions(user._id);
      return serializeStaff(user);
    },
  };
}
