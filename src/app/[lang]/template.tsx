import type { ReactNode } from "react";
import { PageIn } from "@/components/PageIn";

export default function Template({ children }: { children: ReactNode }) {
  return <PageIn>{children}</PageIn>;
}
