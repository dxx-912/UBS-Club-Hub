import { notFound } from "next/navigation";
import { z } from "zod";
import { ClubForm } from "@/components/admin/ClubForm";
import { getClub } from "@/lib/admin-data";

export default async function EditClubPage({ params }: PageProps<"/admin/clubs/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const club = await getClub(id);
  if (!club) notFound();

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold tracking-tight">Edit {club.name}</h1>
      <ClubForm
        defaults={{
          id: club.id,
          name: club.name,
          slug: club.slug,
          category: club.category,
          description: club.description ?? "",
          website_url: club.website_url ?? "",
          instagram_handle: club.instagram_handle ?? "",
          linktree_url: club.linktree_url ?? "",
          application_form_url: club.application_form_url ?? "",
          active: club.active,
        }}
      />
    </div>
  );
}
