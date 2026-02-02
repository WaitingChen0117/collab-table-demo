# Collab Table Demo

基于 [Yjs](https://yjs.dev/) 的实时协作表格示例。多人在同一房间内编辑表格时，数据会通过 WebSocket 实时同步。

## 技术栈

- **客户端**：React 19 + TypeScript + Vite + Yjs + y-websocket
- **服务端**：Node.js + ws + Yjs + y-protocols

## 项目结构

```plaintext
collab-table-demo/
├── client/          # 前端 React 应用
│   └── src/
│       ├── App.tsx   # 协作表格 UI
│       └── yjs.ts    # Yjs 文档与 WebSocket 连接
├── server/          # WebSocket 同步服务
│   └── index.js     # 文档同步与房间管理
└── README.md
```

## 环境要求

- Node.js >= 16
- pnpm

## 安装与运行

### 1. 安装依赖

```bash
# 安装服务端依赖
cd server && pnpm install

# 安装客户端依赖
cd ../client && pnpm install
```

### 2. 启动服务端

```bash
cd server
node index.js
```

服务端默认监听 `ws://localhost:1234`。

### 3. 启动客户端

```bash
cd client
pnpm dev
```

在浏览器打开 Vite 提供的地址（一般为 `http://localhost:5173`）。

### 4. 体验协作

打开多个浏览器标签页或窗口，访问同一地址。在任一页面中增删行或修改单元格，其他页面会实时同步。

## 房间与 URL

- 客户端默认连接房间 `demo-table-room`（在 `client/src/yjs.ts` 中配置）。
- 服务端按 URL 路径区分房间，例如 `ws://localhost:1234/room-name` 对应房间 `room-name`。

## 开发说明

- 服务端使用内存存储文档，重启后数据会清空。
- 客户端通过 `y-websocket` 连接服务端，Yjs 文档中的 `table` 数组在多方之间自动同步。
