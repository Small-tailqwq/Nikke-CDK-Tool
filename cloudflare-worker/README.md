# Cloudflare Worker 运行手册

Worker 代码位于 `cloudflare-worker/`，由维护者手动部署，不由 GitHub Actions 部署。线上文件是 `Nikke-CDK-Combined.js`；`Nikke-CDK-Combined_Dev.js` 用于测试。`Nikke-CDK.js` 与 `Nikke-CDK-list.js` 是拆分前的旧版本。

路由与请求/响应契约以 `Nikke-CDK-Combined.js` 和 `tests/` 为准。本文件只保留部署步骤和不容易从代码看出的操作边界。

## 部署

1. 在 Cloudflare Dashboard 创建 Worker。
2. 创建 KV命名空间，并在 Worker 中绑定为 `TOKEN_KV`。认证/token 流程依赖此绑定。
3. 将 `Nikke-CDK-Combined.js` 的内容粘贴到 Worker 编辑器并保存部署。
4. 按需配置自定义域名（当前使用 `nikke-cdk.hayasa.org`）。
5. 验证服务：

```bash
curl https://nikke-cdk.hayasa.org/health
```

## 路由族

- `/global/*`：国际服兑换、历史、角色和 BlaBla 任务。
- `/cn/*`：国服验证码与 CDK 兑换。
- `/api/*`：登录、验证码完整性和 token 端点。

前端默认请求 `https://nikke-cdk.hayasa.org`，可通过 `VITE_API_BASE_URL` 覆盖。BlaBla 请求必须经过 Worker 代理，不要在浏览器端直连上游。

## 登录与续期边界

`/global/cookie-renewal` 只会回写现有 `game_token`，通常不会签发新的游戏令牌，不能视为真实续签。真实续签走 `/api/login` 的官方登录链路。

回调 token 是 5分钟一次性 KV token；前端通过 `/api/auth/token-data` 换取加密 Cookie 后清理 URL hash。Cookie 加密使用 PBKDF2 派生的 SID、Token、Salt 材料和一个 AES-GCM-256 加密层，不是多次独立加密。

## 变更验证

修改 Worker 后至少运行相关 Node 测试，例如：

```bash
node --test tests/bla-tasks.test.mjs tests/global-cookie-auth.test.mjs
```

涉及前端与 Worker 的路由集成时，再运行 `npm run check` 和 `npm run build`。本仓库没有 Worker 的 CI 部署步骤。
