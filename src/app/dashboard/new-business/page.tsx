import { NewBusinessForm } from "./form";

export const metadata = { title: "Set up your business" };

export default function NewBusinessPage() {
  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-1 text-xl font-bold">Set up your business</h1>
      <p className="mb-6 text-sm text-slate-600">You can add locations and QR codes next.</p>
      <NewBusinessForm />
    </div>
  );
}
