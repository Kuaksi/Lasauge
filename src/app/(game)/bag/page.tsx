import { redirect } from "next/navigation";

/** The Bag is now the Wardrobe (on the Hero page). */
export default function BagPage() {
  redirect("/hero");
}
