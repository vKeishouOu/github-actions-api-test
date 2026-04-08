// ============================================================
// モックAPIサーバー
// テスト用に固定レスポンスを返すシンプルなExpressサーバー
// ============================================================
const express = require("express");
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// --------------------------------------------------
// ヘルスチェック
// --------------------------------------------------
app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

// --------------------------------------------------
// ユーザー一覧取得 (GET /users)
// --------------------------------------------------
const users = [
  { id: 1, name: "Alice", email: "alice@example.com" },
  { id: 2, name: "Bob", email: "bob@example.com" },
];

app.get("/users", (_req, res) => {
  res.json(users);
});

// --------------------------------------------------
// ユーザー取得 (GET /users/:id)
// --------------------------------------------------
app.get("/users/:id", (req, res) => {
  const user = users.find((u) => u.id === Number(req.params.id));
  if (!user) {
    return res.status(404).json({ error: "User not found" });
  }
  res.json(user);
});

// --------------------------------------------------
// ユーザー作成 (POST /users)
// --------------------------------------------------
app.post("/users", (req, res) => {
  const { name, email } = req.body;

  if (!name || !email) {
    return res.status(400).json({ error: "name and email are required" });
  }

  const newUser = { id: users.length + 1, name, email };
  users.push(newUser);
  res.status(201).json(newUser);
});

// --------------------------------------------------
// サーバー起動
// --------------------------------------------------
app.listen(PORT, () => {
  console.log(`Mock API server running on http://localhost:${PORT}`);
});
