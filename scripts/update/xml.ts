// SPDX-License-Identifier: MPL-2.0
/**
 * Generate update.xml for Firefox/Noraneko update system
 * Usage: node xml.ts <meta.json path> <output.xml path>
 */

import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

interface MetaData {
  version: string;
  noraneko_version: string;
  noraneko_buildid: string;
  mar_size: string;
  mar_shasum: string;
  buildid: string;
}

async function generateUpdateXML(
  metaJsonPath: string,
  outputXmlPath: string,
): Promise<void> {
  // Read and parse meta.json with error handling
  let meta: MetaData;
  try {
    const metaContent = await readFile(metaJsonPath, "utf8");
    meta = JSON.parse(metaContent);
    
    // Validate required fields
    const requiredFields = ['version', 'noraneko_version', 'noraneko_buildid', 'mar_size', 'mar_shasum', 'buildid'];
    for (const field of requiredFields) {
      if (!(field in meta)) {
        throw new Error(`Missing required field '${field}' in meta.json`);
      }
    }
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new Error(`Invalid JSON in ${metaJsonPath}: ${error.message}`);
    }
    throw error;
  }

  // Determine platform from output path
  // Look for WINNT in the path to determine Windows platform
  const isWindows = outputXmlPath.includes("WINNT");
  const platform = isWindows
    ? "WINNT_x86_64-msvc-x64"
    : "Linux_x86_64-gcc3";

  // Construct MAR file URL (relative to where the XML will be hosted)
  const marFileName = `noraneko-${isWindows ? "windows" : "linux"}-x86_64-full.mar`;

  // Generate update XML
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<updates>
  <update type="minor" displayVersion="${meta.noraneko_version}@${meta.version}" appVersion="${meta.version}" platformVersion="${meta.version}" buildID="${meta.buildid}">
    <patch type="complete" URL="${marFileName}" hashFunction="SHA512" hashValue="${meta.mar_shasum}" size="${meta.mar_size}"/>
  </update>
</updates>
`;

  // Write output XML
  await writeFile(outputXmlPath, xml);
  console.log(`✅ Generated update XML at: ${outputXmlPath}`);
  console.log(`   Platform: ${platform}`);
  console.log(`   Version: ${meta.noraneko_version}@${meta.version}`);
  console.log(`   BuildID: ${meta.buildid}`);
}

// Main execution
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length !== 2) {
    console.error("Usage: node xml.ts <meta.json path> <output.xml path>");
    process.exit(1);
  }

  const [metaJsonPath, outputXmlPath] = args;

  try {
    await generateUpdateXML(metaJsonPath, outputXmlPath);
  } catch (error) {
    console.error("Error generating update XML:", error);
    process.exit(1);
  }
}
