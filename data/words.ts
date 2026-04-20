export interface WordItem {
  english: string;
  korean: string;
}

export const WORD_LIST: WordItem[] = [
  { english: "apple", korean: "사과" },
  { english: "brave", korean: "용감한" },
  { english: "cloud", korean: "구름" },
  { english: "dance", korean: "춤추다" },
  { english: "earth", korean: "지구" },
  { english: "flame", korean: "불꽃" },
  { english: "grace", korean: "우아함" },
  { english: "heart", korean: "심장" },
  { english: "ivory", korean: "상아" },
  { english: "judge", korean: "판사" },
  { english: "knife", korean: "칼" },
  { english: "lemon", korean: "레몬" },
  { english: "money", korean: "돈" },
  { english: "night", korean: "밤" },
  { english: "ocean", korean: "바다" },
  { english: "peace", korean: "평화" },
  { english: "queen", korean: "여왕" },
  { english: "river", korean: "강" },
  { english: "storm", korean: "폭풍" },
  { english: "tiger", korean: "호랑이" },
  { english: "uncle", korean: "삼촌" },
  { english: "voice", korean: "목소리" },
  { english: "water", korean: "물" },
  { english: "youth", korean: "청춘" },
  { english: "zebra", korean: "얼룩말" },
  { english: "angry", korean: "화난" },
  { english: "beach", korean: "해변" },
  { english: "candy", korean: "사탕" },
  { english: "dream", korean: "꿈" },
  { english: "eagle", korean: "독수리" },
  { english: "faith", korean: "믿음" },
  { english: "giant", korean: "거인" },
  { english: "honey", korean: "꿀" },
  { english: "image", korean: "이미지" },
  { english: "jewel", korean: "보석" },
  { english: "light", korean: "빛" },
  { english: "magic", korean: "마법" },
  { english: "noise", korean: "소음" },
  { english: "onion", korean: "양파" },
  { english: "piano", korean: "피아노" },
  { english: "quick", korean: "빠른" },
  { english: "radar", korean: "레이더" },
  { english: "salad", korean: "샐러드" },
  { english: "table", korean: "테이블" },
  { english: "urban", korean: "도시의" },
  { english: "valid", korean: "유효한" },
  { english: "whale", korean: "고래" },
  { english: "xenon", korean: "제논" },
  { english: "yacht", korean: "요트" },
  { english: "zones", korean: "구역들" },
];

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function getWrongOptions(correct: WordItem, all: WordItem[], count = 5): WordItem[] {
  const others = all.filter((w) => w.english !== correct.english);
  return shuffle(others).slice(0, count);
}
