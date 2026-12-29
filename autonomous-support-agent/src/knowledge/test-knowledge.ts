import {
  loadKnowledgeDocument,
  chunkDocument,
  searchKnowledge,
} from "./knowledge.service.js";

async function main() {
  const document = await loadKnowledgeDocument(
    "delivery-policy.txt"
  );

  const chunks = chunkDocument(document, 50);

  

  console.log("\n===== KNOWLEDGE DOCUMENT =====");
  console.log(document);

  console.log("\n===== CHUNKS =====");

  chunks.forEach((chunk, index) => {
    console.log(`\n--- Chunk ${index + 1} ---`);
    console.log(chunk);
  });
const results = searchKnowledge(
  "My delivery is delayed",
  chunks
);

console.log("\n===== SEARCH RESULTS =====");

results.forEach((result, index) => {
  console.log(`\n--- Result ${index + 1} ---`);
  console.log(result);
});
}

main().catch(console.error);