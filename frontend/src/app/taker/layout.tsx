import { TakerShell } from "@/components/taker/TakerShell";

export default function TakerLayout({ children }: { children: React.ReactNode }) {
  return <TakerShell>{children}</TakerShell>;
}
