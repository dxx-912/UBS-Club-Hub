import type { Metadata } from "next";
import { ClubDirectory } from "@/components/ClubDirectory";
import { getClubDirectory } from "@/lib/data";

export const metadata: Metadata = { title: "Clubs" };

export default async function ClubsPage() {
  const clubs = await getClubDirectory();

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-medium sm:text-3xl">Clubs</h1>
        <p className="text-stone-600">UCLA business clubs, what they focus on, and their next recruiting dates.</p>
      </header>
      <ClubDirectory clubs={clubs} />
    </div>
  );
}
