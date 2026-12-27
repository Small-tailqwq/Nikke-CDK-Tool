# Nikke CDK Tool

简体中文 | [English](README.en.md)

查看和兑换《胜利女神：NIKKE》CDK，支持国际服、港澳台服和国服。工具也提供 BlaBla 每日任务的操作入口。

**[在线使用](https://nikke.hayasa.link/)** · [使用手册](https://chalk-quotation-b2d.notion.site/Nikke-20f563f728f180e6ad58e9205a7fa271)

## 开始使用

浏览 CDK 公告不需要添加账号；兑换时请先添加游戏账号。

1. 在「CDK公告」中选择服务器，查看可用 CDK。
2. 前往「用户管理」，点击「添加用户」并选择服务器。国际服和港澳台服可按页面提示登录或填写 Cookie；国服需要填写游戏 URL。获取方法见[使用手册](https://chalk-quotation-b2d.notion.site/Nikke-20f563f728f180e6ad58e9205a7fa271)。
3. 在「CDK公告」中选择 CDK 并点击「批量兑换」，选择账号后兑换。也可以在「CDK兑换」中手动输入，每行一个。
4. 在「兑换历史」中查看结果。国服兑换时需要完成验证码。

## BlaBla 任务

国际服和港澳台服账号可在「用户管理」中点击账号对应的 BlaBla 状态，查看每日任务、积分和可用的活动入口。开启账号设置中的「自动执行」后，每日访问网站时会尝试执行任务；部分任务需要在游戏内手动完成，请查看页面上的任务状态。

## 账号与数据

- 账号信息（包括 Cookie 或国服游戏 URL）和兑换记录保存在当前浏览器。清除站点数据或更换浏览器后，需要重新添加账号。
- 国际服和港澳台服可以同步官方兑换历史；国服只能查看保存在本浏览器中的兑换记录。
- 兑换和历史同步等请求会经过项目的 Cloudflare Worker。官方代理登录的登录数据也会经过该服务；邮箱登录会向该服务发送邮箱和密码，请在使用前确认信任该服务。
- 邮箱登录时可以选择在本机保存账号密码。凭证会加密保存，但解密密钥也在同一浏览器中。

## 贡献与反馈

发现遗漏的 CDK，可以[提交 CDK](https://chalk-quotation-b2d.notion.site/210563f728f1801ea74ec231b2359e79?pvs=105)。遇到问题或有建议，可以[提交 Issue](https://github.com/Small-tailqwq/Nikke-CDK-Tool/issues)，也欢迎提交 Pull Request。

直接修改 CDK 数据时，请编辑 [public/cdk-list.source.json](public/cdk-list.source.json)，不要手动修改生成的 `public/cdk-list.json`。修改后运行 `npm run validate`。

<details>
<summary>本地开发</summary>

需要 Node.js 20.19 或更新的 20.x 版本，或 Node.js 22.12 及以上版本。

```bash
git clone https://github.com/Small-tailqwq/Nikke-CDK-Tool.git
cd Nikke-CDK-Tool
npm install
npm run dev
```

开发服务器默认地址为 http://localhost:5173/。

```bash
npm run check             # lint、测试、CDK 校验和项目不变量
npm run build             # 预处理资源并构建
npm run check:generated   # 确认生成声明未漂移
```

前端默认使用项目的 Worker，可通过 `VITE_API_BASE_URL` 指定其他地址。Worker 的配置和部署说明见 [cloudflare-worker/README.md](cloudflare-worker/README.md)。

</details>

## 致谢

感谢 @哥谭下小雪 对国服 CDK 兑换参数调试的支持，以及 @奈何明月不独照我 提出的 CDK 获取时间需求。

本项目开发由大量硅基伙伴提供帮助与支持，过去如此、现在如此、未来如此。

## 声明与许可证

本项目与《胜利女神：NIKKE》官方不存在任何关联。项目收录的 CDK、宣传图等资料来源于互联网，相关版权归各自权利人所有。

[MIT 许可证](LICENSE)仅适用于本项目代码，不包含任何图片或美术作品。
