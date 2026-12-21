import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { resetClinicalData } from "./reset";

test("resetClinicalData xoa file du lieu nhung giu lai .gitkeep", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "clinical-reset-"));
  try {
    const encounters = path.join(root, "encounters");
    const runs = path.join(root, "runs");
    fs.mkdirSync(encounters, { recursive: true });
    fs.mkdirSync(runs, { recursive: true });
    fs.writeFileSync(path.join(encounters, ".gitkeep"), "");
    fs.writeFileSync(path.join(encounters, "abc.json"), "{}");
    fs.writeFileSync(path.join(runs, "run-1.json"), "{}");

    resetClinicalData(root);

    assert.equal(fs.existsSync(path.join(encounters, ".gitkeep")), true);
    assert.equal(fs.existsSync(path.join(encounters, "abc.json")), false);
    assert.equal(fs.existsSync(path.join(runs, "run-1.json")), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
