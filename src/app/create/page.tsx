import { requireUser } from "@/lib/auth/session";

export default async function CreatePage() {
  await requireUser();
  return <main className="p-6 font-pixel text-gold-300">Create your hero</main>;
}
