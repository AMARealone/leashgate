// tsc does not copy icons or the codex file: put them next to the compiled files.
const fs = require("fs");
for (const f of ["leashgate.svg", "leashgate.dark.svg"]) {
  fs.copyFileSync("nodes/Leashgate/" + f, "dist/nodes/Leashgate/" + f);
  fs.copyFileSync("credentials/" + f, "dist/credentials/" + f);
}
fs.copyFileSync("nodes/Leashgate/Leashgate.node.json", "dist/nodes/Leashgate/Leashgate.node.json");
