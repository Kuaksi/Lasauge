import { notFound } from "next/navigation";
import { LOCATIONS } from "@/lib/sprites/locations";
import { LocationClient } from "./LocationClient";

export async function generateMetadata({ params }: { params: Promise<{ place: string }> }) {
  const { place } = await params;
  return { title: LOCATIONS[place as keyof typeof LOCATIONS]?.name ?? "Town" };
}

export default async function LocationPage({ params }: { params: Promise<{ place: string }> }) {
  const { place } = await params;
  if (!(place in LOCATIONS) || !LOCATIONS[place as keyof typeof LOCATIONS].ready) notFound();
  return <LocationClient place={place as keyof typeof LOCATIONS} />;
}
