import { ClubForm } from "@/components/admin/ClubForm";
import { requireAdmin } from "@/lib/auth";

export default async function NewClubPage() {
  await requireAdmin();
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold tracking-tight">Add a club</h1>
      <ClubForm defaults={{ active: true, category: "other" }} />
    </div>
  );
}
