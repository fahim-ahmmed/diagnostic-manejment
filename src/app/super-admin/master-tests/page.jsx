import { connectDB } from "@/lib/db/connect.js";
import MasterTest from "@/lib/models/MasterTest.js";
import { serializeDoc } from "@/lib/serialize.js";
import MasterTestsManager from "@/components/MasterTestsManager.jsx";

export const metadata = { title: "মাস্টার টেস্ট" };

export default async function MasterTestsPage() {
  await connectDB();
  const docs = await MasterTest.find().sort({ category: 1, name: 1 }).lean();
  const tests = JSON.parse(JSON.stringify(docs.map(serializeDoc)));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">মাস্টার টেস্ট তালিকা</h1>
        <p className="mt-1 text-sm text-default-500">
          এই তালিকা থেকে নতুন ক্লিনিক নিজের টেস্ট কপি করে নেয় (নিষ্ক্রিয় অবস্থায়), তারপর নিজের দাম বসায়।
        </p>
      </div>
      <MasterTestsManager tests={tests} />
    </div>
  );
}
