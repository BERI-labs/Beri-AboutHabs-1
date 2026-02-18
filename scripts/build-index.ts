import { pipeline } from "@huggingface/transformers";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "fs";
import { join, dirname } from "path";

interface Chunk {
  text: string;
  title: string;
  embedding: number[];
  section: string;
  chunkIndex: number;
}

function classifySection(title: string): string {
  const t = title.toLowerCase();
  if (
    t.includes("fee") ||
    t.includes("payment") ||
    t.includes("vat") ||
    t.includes("bursary") ||
    t.includes("scholarship")
  )
    return "Financial";
  if (
    t.includes("admissions") ||
    t.includes("entry") ||
    t.includes("occasional") ||
    t.includes("faq")
  )
    return "Admissions";
  if (
    t.includes("a-level") ||
    t.includes("gcse") ||
    t.includes("sixth form") ||
    t.includes("diploma") ||
    t.includes("senior") ||
    t.includes("prep")
  )
    return "Academic";
  if (t.includes("sport") || t.includes("performance") || t.includes("house"))
    return "Co-Curricular";
  if (
    t.includes("history") ||
    t.includes("leader") ||
    t.includes("vision") ||
    t.includes("strategic") ||
    t.includes("overview")
  )
    return "About";
  return "General";
}

async function buildIndex() {
  console.log("Loading embedding model...");

  const embedder = await pipeline(
    "feature-extraction",
    "Xenova/all-MiniLM-L6-v2",
    {
      dtype: "q8",
    },
  );

  console.log("Embedding model loaded.");

  // Parse dataset
  const datasetPath = join(process.cwd(), "knowledge", "habs.md");
  const raw = readFileSync(datasetPath, "utf-8");
  const sections = raw.split(/\n---\n/).filter((s) => s.trim());

  console.log(`Found ${sections.length} sections.`);

  const chunks: Chunk[] = [];
  let chunkIndex = 0;

  for (const section of sections) {
    const titleMatch = section.match(/^## (.+)$/m);
    const title = titleMatch ? titleMatch[1].trim() : `Chunk ${chunkIndex}`;
    const text = section
      .replace(/^## .+$/m, "")
      .replace(/\*\*Source:\*\*.+$/gm, "")
      .trim();

    if (!text || text.length < 20) continue;

    // Estimate tokens (~1.3 tokens per word)
    const wordCount = text.split(/\s+/).length;
    const estimatedTokens = Math.round(wordCount * 1.3);

    if (estimatedTokens > 350) {
      // Sub-split on paragraph boundaries
      const paragraphs = text.split(/\n\n+/);
      let buffer = "";
      let subIndex = 0;

      for (const para of paragraphs) {
        if (
          buffer &&
          (buffer + "\n\n" + para).split(/\s+/).length * 1.3 > 300
        ) {
          // Flush buffer as a chunk
          const output = await embedder(buffer, {
            pooling: "mean",
            normalize: true,
          });
          chunks.push({
            text: buffer,
            title: subIndex === 0 ? title : `${title} (cont.)`,
            embedding: Array.from(output.data as Float32Array),
            section: classifySection(title),
            chunkIndex: chunkIndex++,
          });
          buffer = para;
          subIndex++;
        } else {
          buffer = buffer ? buffer + "\n\n" + para : para;
        }
      }
      if (buffer) {
        const output = await embedder(buffer, {
          pooling: "mean",
          normalize: true,
        });
        chunks.push({
          text: buffer,
          title: subIndex === 0 ? title : `${title} (cont.)`,
          embedding: Array.from(output.data as Float32Array),
          section: classifySection(title),
          chunkIndex: chunkIndex++,
        });
      }
    } else if (estimatedTokens < 30 && chunks.length > 0) {
      // Merge into previous chunk
      const prev = chunks[chunks.length - 1];
      prev.text += "\n\n" + text;
      // Re-embed merged chunk
      const output = await embedder(prev.text, {
        pooling: "mean",
        normalize: true,
      });
      prev.embedding = Array.from(output.data as Float32Array);
    } else {
      // Normal chunk
      const output = await embedder(text, {
        pooling: "mean",
        normalize: true,
      });
      chunks.push({
        text,
        title,
        embedding: Array.from(output.data as Float32Array),
        section: classifySection(title),
        chunkIndex: chunkIndex++,
      });
    }
  }

  // Ensure output directory exists
  const outputDir = join(process.cwd(), "app", "data");
  if (!existsSync(outputDir)) {
    mkdirSync(outputDir, { recursive: true });
  }

  const outputPath = join(outputDir, "knowledge-index.json");
  const jsonStr = JSON.stringify(chunks);
  writeFileSync(outputPath, jsonStr);

  console.log(`Built ${chunks.length} chunks with embeddings`);
  console.log(`Output: ${(jsonStr.length / 1024).toFixed(1)} KB`);
  console.log(`Saved to: ${outputPath}`);
}

buildIndex().catch((err) => {
  console.error("Build index failed:", err);
  process.exit(1);
});
