"use client";

import Link from "next/link";
import SpinShootGame from "@/components/SpinShootGame";
import { useState } from "react";

export default function Home() {
  const [showGame, setShowGame] = useState(false);

  if (showGame) {
    return (
      <div className="relative">
        <button
          onClick={() => setShowGame(false)}
          className="absolute top-4 left-4 z-50 text-[#6b87a8] hover:text-[#1d3e6e] text-sm font-bold px-3 py-2 rounded-full bg-white/80 border border-[#e0ecf8] shadow-sm transition-all"
        >
          ← 홈
        </button>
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

  return (
    <div className="min-h-screen bg-[#f7f9fc] flex flex-col items-center justify-center px-4">
      {/* Background blobs */}
      <div className="fixed top-0 left-0 w-96 h-96 rounded-full bg-[#1CB0F6]/10 -translate-x-1/2 -translate-y-1/2 blur-3xl pointer-events-none" />
      <div className="fixed bottom-0 right-0 w-96 h-96 rounded-full bg-[#58CC02]/10 translate-x-1/2 translate-y-1/2 blur-3xl pointer-events-none" />
      <div className="fixed top-1/2 left-1/2 w-64 h-64 rounded-full bg-[#FF9600]/8 -translate-x-1/2 -translate-y-1/2 blur-3xl pointer-events-none" />

      {/* Logo */}
      <div className="mb-10 text-center">
        <div className="text-5xl mb-3">🎯</div>
        <h1 className="text-3xl font-black text-[#1d3e6e] tracking-tight">WORD SHOOTER</h1>
        <p className="text-[#6b87a8] text-sm mt-1">영단어 슈팅 게임</p>
      </div>

      {/* Mode cards */}
      <div className="w-full max-w-sm space-y-4">

        {/* 대전 모드 — HERO CARD */}
        <Link href="/multi" className="block group">
          <div className="relative overflow-hidden bg-gradient-to-br from-[#FF9600] to-[#e07000] rounded-3xl p-6 shadow-[0_8px_0_#b55200] active:shadow-[0_3px_0_#b55200] active:translate-y-1 transition-all cursor-pointer">
            {/* Sheen */}
            <div className="absolute inset-0 bg-gradient-to-br from-white/20 to-transparent rounded-3xl pointer-events-none" />
            {/* Background pattern */}
            <div className="absolute top-0 right-0 text-[120px] leading-none opacity-10 -mt-4 -mr-4 select-none">⚔️</div>

            <div className="relative">
              <div className="flex items-center gap-2 mb-1">
                <span className="bg-white/25 text-white text-xs font-black px-2 py-0.5 rounded-full uppercase tracking-wide">멀티플레이어</span>
                <span className="bg-white/25 text-white text-xs font-black px-2 py-0.5 rounded-full animate-pulse">🔴 실시간</span>
              </div>
              <div className="flex items-center gap-3 mt-3 mb-4">
                <span className="text-5xl">⚔️</span>
                <div>
                  <h2 className="text-white font-black text-2xl leading-tight">대전 모드</h2>
                  <p className="text-white/80 text-sm">친구와 실시간 배틀!</p>
                </div>
              </div>
              <div className="flex gap-2 text-xs text-white/70 mb-4">
                <span>👥 2~4명</span>
                <span>•</span>
                <span>💥 실시간 슈팅</span>
                <span>•</span>
                <span>🏆 랭킹</span>
              </div>
              <div className="bg-white text-[#FF9600] font-black text-base rounded-2xl py-3 text-center shadow-sm group-hover:bg-[#fff8f0] transition-colors">
                지금 바로 대전 시작 →
              </div>
            </div>
          </div>
        </Link>

        {/* 혼자하기 */}
        <button onClick={() => setShowGame(true)} className="block w-full group">
          <div className="relative overflow-hidden bg-gradient-to-br from-[#1CB0F6] to-[#0e8fc4] rounded-3xl p-6 shadow-[0_8px_0_#0a6a93] active:shadow-[0_3px_0_#0a6a93] active:translate-y-1 transition-all cursor-pointer">
            <div className="absolute inset-0 bg-gradient-to-br from-white/20 to-transparent rounded-3xl pointer-events-none" />
            <div className="absolute top-0 right-0 text-[120px] leading-none opacity-10 -mt-4 -mr-4 select-none">🎯</div>

            <div className="relative">
              <div className="flex items-center gap-2 mb-1">
                <span className="bg-white/25 text-white text-xs font-black px-2 py-0.5 rounded-full uppercase tracking-wide">싱글플레이어</span>
              </div>
              <div className="flex items-center gap-3 mt-3 mb-4">
                <span className="text-5xl">🎯</span>
                <div>
                  <h2 className="text-white font-black text-2xl leading-tight">혼자하기</h2>
                  <p className="text-white/80 text-sm">내 페이스로 연습!</p>
                </div>
              </div>
              <div className="flex gap-2 text-xs text-white/70 mb-4">
                <span>👤 1인</span>
                <span>•</span>
                <span>🎮 싱글 모드</span>
                <span>•</span>
                <span>📈 실력 향상</span>
              </div>
              <div className="bg-white text-[#1CB0F6] font-black text-base rounded-2xl py-3 text-center shadow-sm group-hover:bg-[#f0f8ff] transition-colors">
                혼자 시작하기 →
              </div>
            </div>
          </div>
        </button>
      </div>

      <p className="mt-10 text-[#b0c4d8] text-xs">스페이스바 또는 클릭으로 발사</p>
    </div>
  );
}
