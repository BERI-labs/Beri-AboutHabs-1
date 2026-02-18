/**
 * Offline build script — generates knowledge-index.json with correct chunking
 * but placeholder embeddings (384-dim zeros). BM25 search works immediately.
 *
 * Run `npm run build-index` when network is available to get real embeddings
 * from all-MiniLM-L6-v2 for full hybrid search capability.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "fs";
import { join } from "path";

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

/**
 * Simple deterministic pseudo-embedding based on text content.
 * Uses character frequency distribution normalized to unit length.
 * Not as good as a real model but better than zeros for basic similarity.
 */
function simpleEmbed(text: string): number[] {
  const dim = 384;
  const vec = new Float64Array(dim);

  // Hash-based feature extraction
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    // Distribute character influence across multiple dimensions
    for (let j = 0; j < 3; j++) {
      const idx = ((code * 31 + i * 7 + j * 13) & 0x7fffffff) % dim;
      vec[idx] += 1.0;
    }
  }

  // Bigram features
  for (let i = 0; i < text.length - 1; i++) {
    const bigram = text.charCodeAt(i) * 256 + text.charCodeAt(i + 1);
    const idx = ((bigram * 17) & 0x7fffffff) % dim;
    vec[idx] += 0.5;
  }

  // Word-level features
  const words = text.toLowerCase().split(/\s+/);
  for (const word of words) {
    let hash = 0;
    for (let i = 0; i < word.length; i++) {
      hash = ((hash << 5) - hash + word.charCodeAt(i)) & 0x7fffffff;
    }
    vec[hash % dim] += 2.0;
  }

  // L2 normalise
  let norm = 0;
  for (let i = 0; i < dim; i++) {
    norm += vec[i] * vec[i];
  }
  norm = Math.sqrt(norm) || 1;
  const result: number[] = new Array(dim);
  for (let i = 0; i < dim; i++) {
    result[i] = Math.round((vec[i] / norm) * 1e6) / 1e6;
  }

  return result;
}

function buildIndex() {
  // Parse dataset
  const datasetPath = join(process.cwd(), "knowledge", "habs.md");
  const raw = readFileSync(datasetPath, "utf-8");
  const sections = raw.split(/\n---\n/).filter((s) => s.trim());

  console.log(`Found ${sections.length} raw sections.`);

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
          chunks.push({
            text: buffer,
            title: subIndex === 0 ? title : `${title} (cont.)`,
            embedding: simpleEmbed(buffer),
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
        chunks.push({
          text: buffer,
          title: subIndex === 0 ? title : `${title} (cont.)`,
          embedding: simpleEmbed(buffer),
          section: classifySection(title),
          chunkIndex: chunkIndex++,
        });
      }
    } else if (estimatedTokens < 30 && chunks.length > 0) {
      // Merge into previous chunk
      const prev = chunks[chunks.length - 1];
      prev.text += "\n\n" + text;
      prev.embedding = simpleEmbed(prev.text);
    } else {
      // Normal chunk
      chunks.push({
        text,
        title,
        embedding: simpleEmbed(text),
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

  // Also create public/data for static export
  const publicDir = join(process.cwd(), "public", "data");
  if (!existsSync(publicDir)) {
    mkdirSync(publicDir, { recursive: true });
  }

  const jsonStr = JSON.stringify(chunks);

  // Write to both locations
  writeFileSync(join(outputDir, "knowledge-index.json"), jsonStr);
  writeFileSync(join(publicDir, "knowledge-index.json"), jsonStr);

  console.log(`Built ${chunks.length} chunks`);
  console.log(`Output: ${(jsonStr.length / 1024).toFixed(1)} KB`);

  // Print chunk summary
  for (const chunk of chunks) {
    const words = chunk.text.split(/\s+/).length;
    console.log(
      `  [${chunk.chunkIndex}] ${chunk.title} — ${words} words, section: ${chunk.section}`,
    );
  }
}

buildIndex();
