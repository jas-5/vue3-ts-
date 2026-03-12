# 电商商品精细化管理后台（Vue3 + TS）

面向中小电商企业的**精细化商品管理后台**示例项目，聚焦解决传统后台常见痛点：

- **复杂业务表单**：商品规格（颜色 × 尺码）联动、SKU 自动补齐/裁剪、强校验
- **文件上传体验**：图片裁剪 + 5MB 分片上传 + 并发控制 + 自动重试（演示版 Mock，可替换真实接口）
- **操作行为可追溯**：全局操作日志记录 + Top10/热力图可视化 + 导出（CSV，Excel 可直接打开）
- **大数据渲染优化**：商品列表集成虚拟滚动，适配 1000+ 条数据不卡顿

> 说明：当前仓库以“可运行 + 可讲清楚”为目标，部分接口为 Mock 逻辑，便于你快速演示与扩展到真实后端。

---

## 技术栈

- **框架**：Vue 3（Composition API + `<script setup>`）、TypeScript
- **路由**：Vue Router 4（路由守卫 + 动态路由注入）
- **状态管理**：Pinia（user / goods / logger 分模块）
- **UI**：Element Plus、@element-plus/icons-vue
- **请求**：Axios（二次封装：重试/去重取消/GET 缓存/统一错误）
- **可视化**：ECharts（Top10 / 热力图 / 看板）
- **图片处理**：vue-cropper（裁剪）
- **长列表**：vue-virtual-scroller（虚拟滚动）
- **工程化**：ESLint + Prettier（已配置脚本）

---

## 快速开始

### 1）安装依赖

```bash
npm install
```

### 2）启动开发环境

```bash
npm run dev
```

### 3）构建生产包

```bash
npm run build
```

---

## 演示账号与权限

本项目内置 Mock 登录逻辑（便于演示路由/权限）：

- **管理员**：用户名包含 `admin`（如 `admin`）
  - 拥有：商品删除、查看操作日志等敏感权限
- **运营**：用户名不包含 `admin`（如 `op`）
  - 不拥有：商品删除、操作日志分析页面入口
- **密码**：任意（演示用）

权限控制分两层：

- **路由级（菜单/页面可见性）**：`meta.roles` + 动态路由注入
- **按钮级（细粒度操作权限）**：`v-permission` 指令（无权限直接移除 DOM）

---

## 核心功能模块一览

### 1）鉴权与基础框架

- **JWT token 持久化**：刷新不丢登录态（localStorage）
- **token 过期自动登出**：路由守卫校验 + 接口 401 清理登录态
- **动态路由**：按角色过滤异步路由树并注入 Router，菜单同步按角色生成
- **后台布局**：侧边栏/顶栏/面包屑/折叠

关键文件：

- `src/stores/user.ts`
- `src/router/index.ts`
- `src/router/routes.ts`
- `src/layouts/AdminLayout.vue`

### 2）商品精细化管理（核心）

- **商品列表**：
  - 虚拟滚动（1000+ 数据不卡顿）
  - 多条件筛选（分类/状态/价格/库存）+ 模糊搜索
  - 批量操作（上架/下架/删除），并写入操作日志
- **商品规格配置**（核心差异化）：
  - 颜色/尺码增删
  - SKU 笛卡尔积自动补齐/裁剪，避免错位
  - 价格/库存必填、非负、价格>0 校验并汇总提示
- **商品图片管理**（核心差异化）：
  - 图片裁剪（比例/尺寸可配置）
  - 分片上传（默认 5MB/片）+ 并发控制（最多 4）+ 失败重试 2 次

关键文件：

- `src/views/goods/GoodsListView.vue`
- `src/views/goods/GoodsEditView.vue`
- `src/stores/goods.ts`
- `src/components/goods/GoodsSpecForm.vue`
- `src/components/upload/UploadImageCropper.vue`

### 3）数据可视化与日志分析

- **看板**：销量趋势（Mock）、分类占比、库存预警 Top8
- **操作日志分析**（核心差异化）：
  - 全局记录：登录/退出/访问页面/商品操作等
  - Top10 柱状图、周×小时热力图
  - 导出 CSV（Excel 可直接打开）

关键文件：

- `src/views/dashboard/DashboardView.vue`
- `src/stores/logger.ts`
- `src/views/logger/LoggerAnalyticsView.vue`

### 4）请求封装（工程化与可维护性）

`src/services/http.ts` 实现：

- **自动重试**：默认 2 次（仅对无响应/5xx）
- **重复请求取消**：`dedupe: true` 时相同请求 key 会取消上一次
- **GET 缓存**：`cacheTTL` 控制（内存缓存，刷新失效）
- **统一错误提示**：可用 `silenceError: true` 静默

---

## 目录结构（关键部分）

```text
src/
  layouts/                 # 后台通用布局
  router/                  # 路由配置/守卫/动态注入
  stores/                  # Pinia stores（user/goods/logger）
  services/                # http 封装
  components/
    goods/                 # 商品业务组件（规格联动）
    upload/                # 上传业务组件（裁剪/分片）
  views/
    login/                 # 登录页
    dashboard/             # 数据看板
    goods/                 # 商品列表/编辑
    logger/                # 日志分析页
    system/                # 404 等
  utils/                   # 本地存储等工具
  types/                   # TypeScript 类型定义
```

---

## 环境变量

`.env.development` / `.env.production`：

- `VITE_API_BASE`：接口 baseURL（默认 `/api`）
- `VITE_USE_MOCK`：是否启用 Mock（当前主要用于说明，可按需扩展）

---

## 如何替换 Mock 为真实后端接口（建议路径）

### 1）登录接口

把 `src/stores/user.ts` 中的 `login()` Mock 改为真实接口，例如：

- `const payload = await http.post<LoginResponse>('/auth/login', req)`
- `persistSession(payload)`

### 2）分片上传接口

把 `src/components/upload/UploadImageCropper.vue` 中的：

- `mockUploadChunk`
- `mockMergeAndGetUrl`

替换为后端分片上传/合并接口即可（建议后端返回分片 etag/hash 便于校验与断点续传）。

### 3）商品/分类/库存等数据

目前 `src/stores/goods.ts` 用的是本地 mock 列表（适合演示虚拟滚动与筛选）。
接入真实接口后建议：

- 列表：分页 + 滚动到底加载
- 分类：GET 缓存（`cacheTTL: 5 * 60 * 1000`）

---

## 开发脚本

- `npm run dev`：启动开发
- `npm run type-check`：类型检查（vue-tsc）
- `npm run lint`：ESLint
- `npm run format`：Prettier 格式化
- `npm run build`：生产构建

---

## IDE 推荐

- VS Code + Vue (Official / Volar)
