# 环境变量配置

## 本地配置

在仓库根目录创建 `.env.local`（已被 `.gitignore` 忽略）：

```bash
VITE_API_BASE_URL=https://nikke-cdk-test.hayasa.org
```

默认值为 `https://nikke-cdk.hayasa.org`。修改后重启 Vite 开发服务器。

## 使用范围

`VITE_API_BASE_URL` 被前端 API 模块使用，包括 `src/utils/api.js`、`src/utils/blaSigner.js` 和 `src/utils/tencentCaptcha.js`。它控制前端请求的 Worker 地址，不配置 Worker 自身的上游地址。

不要提交包含真实凭据的环境文件。
