// tsc does not copy the icon: put it next to the compiled node.
const fs = require("fs");
fs.copyFileSync("nodes/Leashgate/leashgate.svg", "dist/nodes/Leashgate/leashgate.svg");
fs.copyFileSync("nodes/Leashgate/leashgate.svg", "dist/credentials/leashgate.svg");
fs.copyFileSync("nodes/Leashgate/Leashgate.node.json", "dist/nodes/Leashgate/Leashgate.node.json");
