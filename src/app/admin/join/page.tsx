import type { Metadata } from "next";
import StaffAuth from "@/components/StaffAuth";

export const metadata: Metadata = {
  title: "List your shelter — SafeStay",
  description: "Add your shelter to SafeStay for free and show people which beds are open tonight.",
};

export default function Join() {
  return <StaffAuth mode="join" />;
}
