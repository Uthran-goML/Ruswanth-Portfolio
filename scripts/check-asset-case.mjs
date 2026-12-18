import fs from "node:fs";
import path from "node:path";

const sourceDir = path.resolve("src");

const extensions = [
  ".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".json"
];

const importRegex =
  /(?:from\s*|import\s*\(|import\s*)["']([^"']+)["']/g;

let checked = 0;
let errors = 0;

function checkPath(target) {
  const root = path.parse(target).root;
  const parts = path.relative(root, target).split(path.sep);

  let current = root;
  const mismatches = [];

  for (const part of parts) {
    if (!part) continue;

    if (!fs.existsSync(current)) return null;

    const entries = fs.readdirSync(current);

    if (entries.includes(part)) {
      current = path.join(current, part);
      continue;
    }

    const actual = entries.find(
      name => name.toLowerCase() === part.toLowerCase()
    );

    if (!actual) return null;

    mismatches.push({
      expected: part,
      actual
    });

    current = path.join(current, actual);
  }

  if (fs.existsSync(current) && fs.statSync(current).isFile()) {
    return mismatches;
  }

  return null;
}

function resolveImport(importPath, importer) {
  const base = path.resolve(path.dirname(importer), importPath);

  const candidates = path.extname(base)
    ? [base]
    : [
        base,
        ...extensions.map(ext => base + ext),
        ...extensions.map(ext => path.join(base, "index" + ext))
      ];

  for (const candidate of candidates) {
    const result = checkPath(candidate);

    if (result !== null) return result;
  }

  return null;
}

function getFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) return getFiles(fullPath);

    return extensions.includes(path.extname(entry.name))
      ? [fullPath]
      : [];
  });
}

for (const file of getFiles(sourceDir)) {
  const content = fs.readFileSync(file, "utf8");

  for (const match of content.matchAll(importRegex)) {
    const importPath = match[1];

    if (!importPath.startsWith(".")) continue;

    checked++;

    const result = resolveImport(importPath, file);

    if (result === null) {
      errors++;

      console.log("\n❌ Import not found:");
      console.log("File:", path.relative(process.cwd(), file));
      console.log("Import:", importPath);

      continue;
    }

    if (result.length > 0) {
      errors++;

      console.log("\n⚠️ Incorrect filename casing:");
      console.log("File:", path.relative(process.cwd(), file));
      console.log("Import:", importPath);

      for (const mismatch of result) {
        console.log(
          `Expected: ${mismatch.expected} | Actual: ${mismatch.actual}`
        );
      }
    }
  }
}

console.log("\n----------------------------");
console.log(`Imports checked: ${checked}`);
console.log(`Problems found: ${errors}`);
console.log("----------------------------");

if (errors === 0) {
  console.log("✅ No missing imports or casing problems found.");
}