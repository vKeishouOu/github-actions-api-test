// ============================================================
// API テストスイート
// 正常系・異常系を網羅し、レスポンス内容と応答時間を記録する
// ============================================================
const axios = require("axios");
const fs = require("fs");
const path = require("path");

const BASE_URL = process.env.API_BASE_URL || "http://localhost:3000";

// --------------------------------------------------
// テスト結果ログを蓄積する配列
// --------------------------------------------------
const testLogs = [];

// テストごとにログを記録するヘルパー
async function loggedRequest(config) {
  const start = Date.now();
  let response;
  let error = null;

  try {
    response = await axios({ ...config, validateStatus: () => true });
  } catch (e) {
    error = e;
    throw e;
  } finally {
    const elapsed = Date.now() - start;
    testLogs.push({
      timestamp: new Date().toISOString(),
      method: config.method?.toUpperCase() || "GET",
      url: config.url,
      status: response?.status ?? "ERROR",
      responseTime_ms: elapsed,
      responseBody: response?.data ?? (error?.message || "N/A"),
    });
  }

  return response;
}

// --------------------------------------------------
// テスト終了後にログをファイル出力
// --------------------------------------------------
afterAll(() => {
  const logDir = path.join(__dirname, "..");
  const logPath = path.join(logDir, "api-test-report.json");

  const report = {
    summary: {
      totalRequests: testLogs.length,
      executedAt: new Date().toISOString(),
      baseUrl: BASE_URL,
    },
    details: testLogs,
  };

  fs.writeFileSync(logPath, JSON.stringify(report, null, 2));
  console.log(`\n[Report] API test report saved to: ${logPath}`);

  // コンソールにも見やすい表を出力
  console.log("\n===== API Test Results =====");
  console.table(
    testLogs.map((l) => ({
      Method: l.method,
      URL: l.url,
      Status: l.status,
      "Time(ms)": l.responseTime_ms,
    }))
  );
});

// ==========================================================
// 正常系テスト
// ==========================================================
describe("正常系: API が期待通りに動作する", () => {
  test("GET /health - ヘルスチェックが status:ok を返す", async () => {
    const res = await loggedRequest({
      method: "get",
      url: `${BASE_URL}/health`,
    });
    expect(res.status).toBe(200);
    expect(res.data).toEqual({ status: "ok" });
  });

  test("GET /users - ユーザー一覧が配列で返る", async () => {
    const res = await loggedRequest({
      method: "get",
      url: `${BASE_URL}/users`,
    });
    expect(res.status).toBe(200);
    expect(Array.isArray(res.data)).toBe(true);
    expect(res.data.length).toBeGreaterThanOrEqual(1);
  });

  test("GET /users/1 - 存在するユーザーの情報が返る", async () => {
    const res = await loggedRequest({
      method: "get",
      url: `${BASE_URL}/users/1`,
    });
    expect(res.status).toBe(200);
    expect(res.data).toMatchObject({
      id: 1,
      name: expect.any(String),
      email: expect.stringContaining("@"),
    });
  });

  test("POST /users - 新しいユーザーを作成できる", async () => {
    const res = await loggedRequest({
      method: "post",
      url: `${BASE_URL}/users`,
      data: { name: "Charlie", email: "charlie@example.com" },
    });
    expect(res.status).toBe(201);
    expect(res.data).toMatchObject({
      id: expect.any(Number),
      name: "Charlie",
      email: "charlie@example.com",
    });
  });

  test("GET /users - 作成後にユーザー数が増えている", async () => {
    const res = await loggedRequest({
      method: "get",
      url: `${BASE_URL}/users`,
    });
    expect(res.status).toBe(200);
    expect(res.data.length).toBeGreaterThanOrEqual(3);
  });
});

// ==========================================================
// 異常系テスト
// ==========================================================
describe("異常系: エラーが適切に返る", () => {
  test("GET /users/999 - 存在しないユーザーで 404 が返る", async () => {
    const res = await loggedRequest({
      method: "get",
      url: `${BASE_URL}/users/999`,
    });
    expect(res.status).toBe(404);
    expect(res.data).toHaveProperty("error");
  });

  test("POST /users (name欠落) - バリデーションエラーで 400 が返る", async () => {
    const res = await loggedRequest({
      method: "post",
      url: `${BASE_URL}/users`,
      data: { email: "noname@example.com" },
    });
    expect(res.status).toBe(400);
    expect(res.data.error).toMatch(/name/i);
  });

  test("POST /users (email欠落) - バリデーションエラーで 400 が返る", async () => {
    const res = await loggedRequest({
      method: "post",
      url: `${BASE_URL}/users`,
      data: { name: "NoEmail" },
    });
    expect(res.status).toBe(400);
    expect(res.data.error).toMatch(/email/i);
  });

  test("POST /users (空ボディ) - バリデーションエラーで 400 が返る", async () => {
    const res = await loggedRequest({
      method: "post",
      url: `${BASE_URL}/users`,
      data: {},
    });
    expect(res.status).toBe(400);
    expect(res.data).toHaveProperty("error");
  });
});

// ==========================================================
// パフォーマンス観点
// ==========================================================
describe("パフォーマンス: 応答時間が許容範囲内", () => {
  test("GET /health - 500ms 以内に応答する", async () => {
    const start = Date.now();
    const res = await loggedRequest({
      method: "get",
      url: `${BASE_URL}/health`,
    });
    const elapsed = Date.now() - start;
    expect(res.status).toBe(200);
    expect(elapsed).toBeLessThan(500);
  });

  test("GET /users - 1000ms 以内に応答する", async () => {
    const start = Date.now();
    const res = await loggedRequest({
      method: "get",
      url: `${BASE_URL}/users`,
    });
    const elapsed = Date.now() - start;
    expect(res.status).toBe(200);
    expect(elapsed).toBeLessThan(1000);
  });
});
