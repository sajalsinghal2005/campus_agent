import fs from "node:fs/promises";
import path from "node:path";

const documentsPath = path.join(
  process.cwd(),
  "src",
  "knowledge",
  "documents"
);

export async function loadKnowledgeDocument(
  fileName: string
): Promise<string> {
  const filePath = path.join(documentsPath, fileName);

  const content = await fs.readFile(filePath, "utf-8"); // POLICY FILE KO READ KAREGA

  return content;
}

export function chunkDocument(
  text: string,
  chunkSize: number = 500
): string[] {
  const words = text.split(/\s+/); // DIVIDE DOCUMENTS INTO WORDS

  const chunks: string[] = [];

  for (let i = 0; i < words.length; i += chunkSize) {
    const chunk = words
      .slice(i, i + chunkSize)
      .join(" ");

    chunks.push(chunk);
  }

  return chunks;

  
}
export function searchKnowledge(
  query: string,
  chunks: string[]
): string[] {
  const queryWords = query
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word.length > 2);

  const scoredChunks = chunks.map((chunk) => {
    const lowerChunk = chunk.toLowerCase();

    let score = 0;

    for (const word of queryWords) {
      if (lowerChunk.includes(word)) {
        score++;
      }
    }

    return {
      chunk,
      score,
    };
  });

  return scoredChunks
  .filter((item) => item.score > 0)
  .sort((a, b) => b.score - a.score)
  .slice(0, 2)
  .map((item) => item.chunk);
}