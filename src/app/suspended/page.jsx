export const metadata = { title: "সেবা স্থগিত" };

export default function SuspendedPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-3 px-6">
      <h1 className="text-2xl font-semibold">সেবা সাময়িকভাবে বন্ধ</h1>
      <p className="text-default-600">
        এই ক্লিনিকের সাবস্ক্রিপশনের মেয়াদ শেষ হয়েছে বা অ্যাকাউন্ট স্থগিত আছে। আপনার সব ডেটা নিরাপদে রাখা আছে।
        সেবা আবার চালু করতে সিস্টেম প্রদানকারীর সাথে যোগাযোগ করুন।
      </p>
    </main>
  );
}
