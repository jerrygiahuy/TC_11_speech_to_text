import "server-only";
import fs from "node:fs";
import path from "node:path";
import { clearExtractionCache } from "./extraction";

const CLINICAL_RUNTIME_DIRS = [
  "audit",
  "encounters",
  "recording-leases",
  "reviewed-transcripts",
  "revisions",
  "run-index",
  "runs",
  "transcripts",
  "walk-in-contexts",
] as const;

/** Xóa toàn bộ dữ liệu chạy thử của eForm trong `data/clinical/`, giữ lại `.gitkeep`. */
export function resetClinicalData(rootDir = path.join(/*turbopackIgnore: true*/ process.cwd(), "data", "clinical")): void {
  for (const dir of CLINICAL_RUNTIME_DIRS) {
    const target = path.join(rootDir, dir);
    if (!fs.existsSync(target)) continue;
    for (const entry of fs.readdirSync(target)) {
      if (entry === ".gitkeep") continue;
      fs.rmSync(path.join(target, entry), { recursive: true, force: true });
    }
  }
  clearExtractionCache();
}
