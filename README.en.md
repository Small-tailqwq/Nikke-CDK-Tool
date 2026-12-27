# Nikke CDK Tool

[简体中文](readme.md) | English

Nikke CDK Tool is a browser tool for finding and redeeming codes for GODDESS OF VICTORY: NIKKE. It supports the global, Taiwan/Hong Kong/Macau, and mainland China servers, and provides access to BlaBla daily tasks.

**[Open the tool](https://nikke.hayasa.link/)** · [User manual](https://chalk-quotation-b2d.notion.site/Nikke-20f563f728f180e6ad58e9205a7fa271)

## Getting started

You can browse the code list without adding an account. Add a game account to redeem codes. The interface is in Simplified Chinese.

1. Open **CDK公告** (CDK announcements) and select a server to browse available codes.
2. Open **用户管理** (user management), choose **添加用户** (add user), and select a server. For the global and Taiwan/Hong Kong/Macau servers, follow the prompts to sign in or enter a Cookie. For the mainland China server, enter the game URL. See the [user manual](https://chalk-quotation-b2d.notion.site/Nikke-20f563f728f180e6ad58e9205a7fa271) for help obtaining these details.
3. Select codes in **CDK公告**, choose **批量兑换** (batch redeem), then select an account and redeem. You can also enter codes manually in **CDK兑换** (redeem codes), one per line.
4. View the results in **兑换历史** (redemption history). The mainland China server requires a captcha during redemption.

## BlaBla tasks

For global and Taiwan/Hong Kong/Macau accounts, select the account's BlaBla status in **用户管理** to view daily tasks, points, and available events. If **自动执行** (automatic execution) is enabled in the account settings, the tool attempts the tasks when you visit each day. Some tasks must be completed in the game; check their status on the page.

## Accounts and data

- Account information, including Cookies or a mainland China game URL, and redemption records are stored in the current browser. You will need to add accounts again after clearing site data or changing browsers.
- Global and Taiwan/Hong Kong/Macau accounts can sync official redemption history. For mainland China accounts, only records stored in the current browser are available.
- Redemption and history sync requests pass through the project's Cloudflare Worker. Login data also passes through it when using proxy login; email login sends your email and password to the service. Use these login options only if you trust the service.
- Email login offers an option to save your credentials on the device. The credentials are encrypted, but the decryption key is stored in the same browser.

## Contributing and feedback

To report a missing code, use the [CDK submission form](https://chalk-quotation-b2d.notion.site/210563f728f1801ea74ec231b2359e79?pvs=105). For problems or suggestions, [open an issue](https://github.com/Small-tailqwq/Nikke-CDK-Tool/issues). Pull requests are also welcome.

When editing CDK data directly, change [public/cdk-list.source.json](public/cdk-list.source.json); do not edit the generated `public/cdk-list.json`. Run `npm run validate` after making changes.

<details>
<summary>Local development</summary>

Requires Node.js 20.19 or a later 20.x release, or Node.js 22.12 or later.

```bash
git clone https://github.com/Small-tailqwq/Nikke-CDK-Tool.git
cd Nikke-CDK-Tool
npm install
npm run dev
```

The development server defaults to http://localhost:5173/.

```bash
npm run check             # Lint, tests, CDK validation, and project invariants
npm run build             # Preprocess assets and build
npm run check:generated   # Verify generated declarations have not drifted
```

The frontend uses the project's Worker by default. Set `VITE_API_BASE_URL` to use another address. For Worker configuration and deployment, see [cloudflare-worker/README.md](cloudflare-worker/README.md).

</details>

## Acknowledgments

Thanks to @哥谭下小雪 for help debugging the mainland China CDK redemption parameters, and to @奈何明月不独照我 for suggesting CDK acquisition time information.

Many silicon-based partners have helped and supported this project's development in the past, continue to do so today, and will do so in the future.

## Notice and license

This project is not affiliated with the official GODDESS OF VICTORY: NIKKE team. The redemption codes, promotional images, and other materials included in the project come from the internet; their copyrights belong to their respective owners.

The [MIT License](LICENSE) applies only to this project's code and excludes all images and artwork.
