import { TealMistShader } from "@/components/TealMistShader";
import { HomeClient } from "@/components/HomeClient";

export default function HomePage() {
  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#06212B]">
      <TealMistShader />
      <HomeClient />
    </div>
  );
}
