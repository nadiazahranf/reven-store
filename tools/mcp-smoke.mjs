// mcp-smoke.mjs — smoke test MCP server (stdio) tanpa dependency.
// Menjalankan binary MCP, mengirim request JSON-RPC, dan memeriksa hasilnya.
//
// Pakai: node tools/mcp-smoke.mjs [path-ke-binary]
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { existsSync } from "node:fs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
let binary = process.argv[2] ?? resolve(root, "backend/bin/reven-mcp.exe");
if (!existsSync(binary) && existsSync(`${binary}.exe`)) {
  binary = `${binary}.exe`;
}
const catalog = resolve(root, "data/catalog.json");

if (!existsSync(binary)) {
  console.error(`binary tidak ditemukan: ${binary}\njalankan: cd backend && go build -o bin/reven-mcp ./cmd/mcp`);
  process.exit(2);
}

const child = spawn(binary, [], {
  env: { ...process.env, CATALOG_PATH: catalog, LOG_LEVEL: "error" },
  stdio: ["pipe", "pipe", "pipe"],
});

let buffer = "";
const pending = new Map();
const failures = [];

child.stdout.setEncoding("utf8");
child.stdout.on("data", (chunk) => {
  buffer += chunk;
  let idx;
  while ((idx = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, idx).trim();
    buffer = buffer.slice(idx + 1);
    if (!line) continue;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      failures.push(`response bukan JSON: ${line.slice(0, 120)}`);
      continue;
    }
    const resolveFn = pending.get(String(msg.id));
    if (resolveFn) {
      pending.delete(String(msg.id));
      resolveFn(msg);
    }
  }
});

child.stderr.setEncoding("utf8");
child.stderr.on("data", (d) => process.stderr.write(`[mcp] ${d}`));

let seq = 0;
function request(method, params) {
  const id = ++seq;
  const payload = { jsonrpc: "2.0", id, method };
  if (params !== undefined) payload.params = params;
  child.stdin.write(`${JSON.stringify(payload)}\n`);
  return new Promise((res, rej) => {
    pending.set(String(id), res);
    setTimeout(() => rej(new Error(`timeout menunggu response ${method}`)), 5000);
  });
}

function check(name, condition, extra) {
  if (condition) console.log(`  ok   ${name}`);
  else {
    console.log(`  FAIL ${name}${extra ? ` → ${JSON.stringify(extra).slice(0, 300)}` : ""}`);
    failures.push(name);
  }
}

const payloadOf = (msg) => {
  const text = msg?.result?.content?.[0]?.text;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

async function main() {
  const init = await request("initialize", {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "smoke", version: "1.0.0" },
  });
  check("initialize → protocolVersion", init.result?.protocolVersion === "2024-11-05", init);
  check("initialize → tools capability", Boolean(init.result?.capabilities?.tools), init.result);

  const tools = await request("tools/list");
  const names = (tools.result?.tools ?? []).map((t) => t.name);
  check("tools/list → 4 tool", names.length === 4, names);
  for (const want of ["catalog_search", "product_get", "category_list", "catalog_stats"]) {
    check(`tools/list → ${want}`, names.includes(want), names);
  }

  const stats = payloadOf(await request("tools/call", { name: "catalog_stats", arguments: {} }));
  check("catalog_stats → total 83", stats?.total_products === 83, stats);
  check("catalog_stats → tanpa gambar 0", stats?.missing_image === 0, stats);
  check("catalog_stats → rentang harga wajar", stats?.price_min > 0 && stats?.price_max > stats?.price_min, stats);

  const cats = payloadOf(await request("tools/call", { name: "category_list", arguments: {} }));
  check("category_list → 10 kategori", cats?.count === 10, cats?.count);
  const totalCount = (cats?.categories ?? []).reduce((n, c) => n + c.product_count, 0);
  check("category_list → total hitungan = 83", totalCount === 83, totalCount);

  const search = payloadOf(
    await request("tools/call", {
      name: "catalog_search",
      arguments: { category: "dompet", max_price: 200000, limit: 3 },
    }),
  );
  check("catalog_search → ada hasil", (search?.count ?? 0) > 0, search);
  check(
    "catalog_search → semua ≤ max_price",
    (search?.products ?? []).every((p) => p.price <= 200000),
    search?.products?.map((p) => p.price),
  );
  check("catalog_search → limit dipatuhi", (search?.products ?? []).length <= 3, search?.count);

  const product = payloadOf(
    await request("tools/call", { name: "product_get", arguments: { slug: "marque-slingbag" } }),
  );
  check("product_get → slug benar", product?.product?.slug === "marque-slingbag", product?.product?.slug);
  check("product_get → harga sesuai sumber", product?.product?.price === 711000, product?.product?.price);
  check("product_get → ada related", (product?.related ?? []).length > 0, product?.related?.length);

  const missing = await request("tools/call", { name: "product_get", arguments: { slug: "tidak-ada" } });
  check("product_get (tidak ada) → isError", missing.result?.isError === true, missing.result);

  const badCat = payloadOf(
    await request("tools/call", { name: "catalog_search", arguments: { category: "sepatu" } }),
  );
  check("catalog_search (kategori asing) → error jelas", Boolean(badCat?.error), badCat);

  const resList = await request("resources/list");
  check("resources/list → ≥2 resource", (resList.result?.resources ?? []).length >= 2, resList.result);

  const summary = await request("resources/read", { uri: "reven://catalog/summary" });
  const summaryText = summary.result?.contents?.[0]?.text ?? "";
  check("resources/read summary → JSON", summaryText.includes('"total_products"'), summaryText.slice(0, 120));

  const one = await request("resources/read", { uri: "reven://catalog/product/marque-slingbag" });
  check("resources/read product → JSON", (one.result?.contents?.[0]?.text ?? "").includes("marque-slingbag"));

  const unknown = await request("resources/read", { uri: "reven://catalog/entah" });
  check("resources/read (asing) → JSON-RPC error", unknown.error?.code === -32602, unknown);

  child.stdin.end();
  await new Promise((r) => child.on("exit", r));

  if (failures.length) {
    console.error(`\n${failures.length} pemeriksaan GAGAL`);
    process.exit(1);
  }
  console.log("\nsemua pemeriksaan MCP lulus");
}

main().catch((err) => {
  console.error(err);
  child.kill();
  process.exit(1);
});
