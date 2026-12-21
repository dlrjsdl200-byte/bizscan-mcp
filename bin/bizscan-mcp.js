#!/usr/bin/env node
// bizscan-mcp — BizScan 원격 MCP 서버를 stdio로 쓰게 이어 주는 아주 작은 다리 (의존성 없음)
// 명령 실행형(stdio) MCP만 지원하는 앱에서: npx -y bizscan-mcp
//   BIZSCAN_API_KEY  (선택) 무료 키, 월 1,000 크레딧. 없으면 이 PC의 IP 기준 하루 10회
//   BIZSCAN_MCP_URL  (선택) 기본 https://www.bizscan.kr/api/mcp
// stdout에는 MCP 메시지만 쓴다. 안내·오류는 stderr로. 키는 어디에도 출력하지 않는다.
import { createInterface } from "node:readline";

const VERSION = "1.0.0";
const URL_ = process.env.BIZSCAN_MCP_URL || "https://www.bizscan.kr/api/mcp";
const KEY = (process.env.BIZSCAN_API_KEY || "").trim();
const TIMEOUT_MS = 60_000;

const arg = process.argv[2];
if (arg === "--version" || arg === "-v") {
  process.stdout.write(`${VERSION}\n`);
  process.exit(0);
}
if (arg === "--help" || arg === "-h") {
  process.stdout.write(
    [
      `bizscan-mcp ${VERSION} — 한국 사업자 확인 MCP (BizScan) stdio 다리`,
      "",
      "MCP 클라이언트 설정 예:",
      '  { "mcpServers": { "bizscan": { "command": "npx", "args": ["-y", "bizscan-mcp"],',
      '      "env": { "BIZSCAN_API_KEY": "발급한 키 (선택)" } } } }',
      "",
      "원격 MCP를 바로 넣을 수 있는 앱은 이 패키지 없이 https://api.bizscan.kr/mcp 를 등록하세요.",
      "키 발급: https://www.bizscan.kr/dashboard   문서: https://www.bizscan.kr/docs/guide",
      "",
    ].join("\n"),
  );
  process.exit(0);
}

if (KEY && !/^bscan_(live|test)_[0-9a-f]{20,64}$/.test(KEY)) {
  process.stderr.write("[bizscan-mcp] BIZSCAN_API_KEY 형식이 올바르지 않습니다. 대시보드에서 발급한 키를 넣으세요. 키 없이 계속합니다.\n");
}
const auth = KEY && /^bscan_(live|test)_[0-9a-f]{20,64}$/.test(KEY) ? { Authorization: `Bearer ${KEY}` } : {};

let sessionId = null;
let protocolVersion = null;
let pending = 0;
let inputClosed = false;

function out(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

function rpcError(id, message, code = -32000) {
  if (id === undefined || id === null) return;
  out({ jsonrpc: "2.0", id, error: { code, message } });
}

function remember(msg) {
  const v = msg?.result?.protocolVersion;
  if (typeof v === "string") protocolVersion = v;
}

async function forward(raw) {
  let msg;
  try {
    msg = JSON.parse(raw);
  } catch {
    out({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
    return;
  }
  const id = Array.isArray(msg) ? undefined : msg.id;
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    "User-Agent": `bizscan-mcp/${VERSION} (node ${process.version})`,
    ...auth,
  };
  if (sessionId) headers["Mcp-Session-Id"] = sessionId;
  if (protocolVersion) headers["MCP-Protocol-Version"] = protocolVersion;

  let res;
  try {
    res = await fetch(URL_, { method: "POST", headers, body: raw, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    rpcError(id, `BizScan 서버에 연결하지 못했습니다: ${e?.name === "TimeoutError" ? "시간 초과" : e?.message ?? e}`);
    return;
  }
  const sid = res.headers.get("mcp-session-id");
  if (sid) sessionId = sid;

  if (res.status === 202 || res.status === 204) return;
  const type = res.headers.get("content-type") || "";
  const text = await res.text().catch(() => "");

  if (!res.ok && !type.includes("event-stream") && !text.trim().startsWith("{")) {
    rpcError(id, `BizScan 서버 오류 (HTTP ${res.status})`);
    return;
  }
  if (type.includes("text/event-stream")) {
    for (const block of text.split(/\r?\n\r?\n/)) {
      const data = block
        .split(/\r?\n/)
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trimStart())
        .join("\n");
      if (!data) continue;
      try {
        const m = JSON.parse(data);
        remember(m);
        out(m);
      } catch {
        /* 해석 못 하는 이벤트는 버린다 */
      }
    }
    return;
  }
  if (!text.trim()) {
    if (!res.ok) rpcError(id, `BizScan 서버 오류 (HTTP ${res.status})`);
    return;
  }
  try {
    const body = JSON.parse(text);
    for (const m of Array.isArray(body) ? body : [body]) {
      remember(m);
      // 401 등 HTTP 오류를 JSON 오류 본문으로 받은 경우 JSON-RPC 오류로 바꾼다
      if (m && m.jsonrpc) out(m);
      else rpcError(id, m?.error?.message || m?.error_description || `BizScan 서버 오류 (HTTP ${res.status})`);
    }
  } catch {
    rpcError(id, `BizScan 서버 응답을 해석하지 못했습니다 (HTTP ${res.status})`);
  }
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (line) => {
  if (!line.trim()) return;
  pending++;
  forward(line).finally(() => {
    pending--;
    if (inputClosed && pending === 0) process.exit(0);
  });
});
rl.on("close", () => {
  inputClosed = true;
  if (pending === 0) process.exit(0);
});
