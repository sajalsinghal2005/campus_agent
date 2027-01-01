import { cp } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);
const sourcePath = path.join(
  projectRoot,
  "src",
  "knowledge",
  "documents"
);
const destinationPath = path.join(
  projectRoot,
  "dist",
  "knowledge",
  "documents"
);

await cp(sourcePath, destinationPath, { recursive: true });
