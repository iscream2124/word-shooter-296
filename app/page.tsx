import Link from "next/link";
import SpinShootGame from "@/components/SpinShootGame";

export default function Home() {
  return (
    <div className="relative">
      <Link
        href="/multi"
        className="absolute top-4 right-4 z-50 bg-[#FF9600] hover:bg-[#e08800] text-white font-black text-sm px-4 py-2 rounded-full shadow-[0_4px_0_#b56a00] active:shadow-[0_1px_0_#b56a00] active:translate-y-0.5 transition-all"
      >
        ⚔️ 대전 모드
      </Link>
      <SpinShootGame />
    </div>
  );
}
