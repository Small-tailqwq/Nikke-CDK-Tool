# Pull Request

## 变更类型

请选择你的PR类型：

- [ ] 🖼️ 添加/更新CDK图像
- [ ] 📝 添加/更新CDK数据
- [ ] 🐛 Bug修复
- [ ] ✨ 新功能
- [ ] 📚 文档更新
- [ ] 🔧 其他

## 变更说明

<!-- 请简要描述你的变更内容 -->

### 如果是添加图像，请确认：

- [ ] 图像文件名与对应的 CDK code 或 groupId 一致（不要上传生成的 WebP）
- [ ] 图像已放置在 `public/announcement-images/` 目录
- [ ] 图像格式不为WebP，可以是PNG或JPG
- [ ] 图像大小不超过2MB
- [ ] 已运行 `npm run build` 和 `npm run check:generated`

### 如果是更新CDK数据，请确认：

- [ ] 只修改了 `public/cdk-list.source.json`（没有手动修改 `cdk-list.json`）
- [ ] 已运行 `npm run validate` 校验源数据

## 验证

- [ ] 代码改动已通过 `npm run check`
- [ ] UI、路由、配置或资源管线改动已运行 `npm run build` 和 `npm run check:generated`
<!-- 说明未验证的行为；纯文档或指令改动只检查内容和 diff。 -->

## 其他说明

<!-- 任何额外的说明或注意事项 -->
