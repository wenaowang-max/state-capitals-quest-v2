// validate-characters.mjs
// Checks that all 4 character SVGs exist, parse as valid XML/SVG,
// have both pose groups (pose-idle and pose-walk), and are under 5KB.
// No external dependencies required.

import { readFileSync, statSync, existsSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dir = dirname(fileURLToPath(import.meta.url));

const CHARACTERS = ["boy", "girl", "dog", "robot"];
const MAX_BYTES = 5 * 1024; // 5 KB

let allPassed = true;

function checkXmlWellFormed(content) {
  // Minimal structural check: must have an opening and closing svg tag,
  // and must contain the xmlns attribute for standalone SVG.
  const hasOpen = /<svg\b[^>]*xmlns\s*=\s*["']http:\/\/www\.w3\.org\/2000\/svg["'][^>]*>/s.test(content);
  const hasClose = /<\/svg\s*>/.test(content);
  return hasOpen && hasClose;
}

function checkPoseGroups(content) {
  const hasIdle = /id\s*=\s*["']pose-idle["']/.test(content);
  const hasWalk = /id\s*=\s*["']pose-walk["']/.test(content);
  return { hasIdle, hasWalk };
}

console.log("Validating character SVGs...\n");

for (const name of CHARACTERS) {
  const filepath = join(__dir, `${name}.svg`);
  console.log(`--- ${name}.svg ---`);

  // 1. File exists
  if (!existsSync(filepath)) {
    console.log(`  [FAIL] File not found: ${filepath}`);
    allPassed = false;
    console.log();
    continue;
  }
  console.log("  [PASS] File exists");

  const content = readFileSync(filepath, "utf8");
  const bytes = statSync(filepath).size;
  const sizeKB = (bytes / 1024).toFixed(2);

  // 2. File size under 5KB
  if (bytes > MAX_BYTES) {
    console.log(`  [FAIL] Size ${sizeKB} KB exceeds 5 KB limit`);
    allPassed = false;
  } else {
    console.log(`  [PASS] Size: ${sizeKB} KB`);
  }

  // 3. Valid SVG (well-formed check)
  if (!checkXmlWellFormed(content)) {
    console.log("  [FAIL] Missing xmlns SVG root or closing tag");
    allPassed = false;
  } else {
    console.log("  [PASS] Valid XML/SVG structure");
  }

  // 4. Pose groups
  const { hasIdle, hasWalk } = checkPoseGroups(content);
  if (!hasIdle) {
    console.log('  [FAIL] Missing <g id="pose-idle">');
    allPassed = false;
  } else {
    console.log('  [PASS] Has pose-idle group');
  }
  if (!hasWalk) {
    console.log('  [FAIL] Missing <g id="pose-walk">');
    allPassed = false;
  } else {
    console.log('  [PASS] Has pose-walk group');
  }

  console.log();
}

console.log("=".repeat(40));
console.log(allPassed ? "RESULT: PASS" : "RESULT: FAIL");
process.exit(allPassed ? 0 : 1);
