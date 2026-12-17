// Deletes the throwaway e2e database so every Playwright run starts clean.
import { rmSync } from "node:fs";

for (const suffix of ["", "-wal", "-shm", "-journal"]) {
  rmSync(`data/e2e.db${suffix}`, { force: true });
}
