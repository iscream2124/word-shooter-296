import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

const cache = new Map<string, string>();

// Try Gemini image generation first
async function tryGemini(word: string): Promise<string | null> {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-image",
      contents: `Generate a photorealistic image of "${word}". White background, centered, product photo style. No text.`,
      config: { responseModalities: ["TEXT", "IMAGE"] },
    });
    for (const part of response.candidates?.[0]?.content?.parts ?? []) {
      if (part.inlineData?.data) {
        return `data:${part.inlineData.mimeType ?? "image/jpeg"};base64,${part.inlineData.data}`;
      }
    }
  } catch (e: unknown) {
    const msg = String(e);
    if (!msg.includes("RESOURCE_EXHAUSTED") && !msg.includes("spending cap")) {
      console.warn("Gemini image failed:", msg.slice(0, 120));
    }
  }
  return null;
}

// Wikipedia thumbnail fallback — completely free
async function tryWikipedia(word: string): Promise<string | null> {
  try {
    const res = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(word)}`,
      { headers: { "User-Agent": "WordShooterGame/1.0" } }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const src = data?.thumbnail?.source ?? data?.originalimage?.source;
    if (!src) return null;

    // Fetch and convert to base64 so we avoid CORS on canvas
    const imgRes = await fetch(src);
    if (!imgRes.ok) return null;
    const buffer = await imgRes.arrayBuffer();
    const b64 = Buffer.from(buffer).toString("base64");
    const mime = imgRes.headers.get("content-type") ?? "image/jpeg";
    return `data:${mime};base64,${b64}`;
  } catch (e) {
    console.warn("Wikipedia image failed:", e);
    return null;
  }
}

export async function GET(req: NextRequest) {
  const word = req.nextUrl.searchParams.get("word");
  if (!word) return NextResponse.json({ error: "no word" }, { status: 400 });

  if (cache.has(word)) {
    return NextResponse.json({ dataUrl: cache.get(word) });
  }

  // 1. Try Gemini (AI-generated, best quality)
  let dataUrl = await tryGemini(word);

  // 2. Fallback: Wikipedia real photo
  if (!dataUrl) {
    dataUrl = await tryWikipedia(word);
  }

  if (!dataUrl) {
    return NextResponse.json({ error: "no image available" }, { status: 404 });
  }

  cache.set(word, dataUrl);
  return NextResponse.json({ dataUrl });
}
