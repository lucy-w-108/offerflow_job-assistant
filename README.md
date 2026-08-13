# OfferFlow

OfferFlow 是一个本地优先的求职工作台，把岗位筛选、收藏、投递跟踪和模拟面试放在同一个看板里。你可以用自然语言寻找岗位，用清晰的阶段管理每一次投递，并基于真实 JD 进行面试练习与复盘。

## 它解决什么问题

求职信息通常散落在招聘网站、表格、收藏夹和聊天记录里：岗位难筛选、投递进度容易忘、面试准备又缺少与目标岗位相关的反馈。OfferFlow 仅用一个工作台串起三个环节，让求职准备和管理变得更加简单。

## 核心功能

- **智能岗位筛选**：用中文描述城市、届次、行业、企业性质和笔试偏好，自然语言一键筛选满足你要求的岗位，当然你也可以在岗位库里手动筛选。对感兴趣的岗位一键收藏，即可开启闯关之旅。
- **岗位收藏与投递管理**：系统内置投递入口，筛选投递、进度管理在这里闭环。你可以记录下每一次投递，并持续更新投递状态，支持待投递、已投递、笔试、面试和 Offer五个阶段。
- **结构化求职档案**：支持同一家公司下的多个部门与岗位的录入，保存实际岗位名、JD、投递链接、下一步时间和备注。
- **岗位定制模拟面试**：按综合、HR、技术或行为面试练习，支持文字与浏览器语音输入。
- **面试复盘**：结合回答证据生成评分、改进建议和练习任务。
- **本地数据存储**：岗位、投递和面试记录保存在本机 SQLite，保障个人信息的隐私安全。

## 配置教程

项目当前适合在 macOS、Linux 或 Windows 的 WSL 2 环境中运行。除登录授权外，下面的配置都在终端完成。

### 1. 操作系统

- macOS 13 或更高版本
- Ubuntu 22.04 或更高版本
- Windows 11 + WSL 2（Ubuntu 22.04 或更高版本）

### 2. 环境版本

- Git 2.39 或更高版本
- Node.js 22.13.0 或更高版本
- npm 10 或更高版本

### 3. 克隆项目

把下面 URL 中的 `OWNER/REPOSITORY` 替换为本仓库的实际路径：

```bash
git clone https://github.com/OWNER/REPOSITORY.git offer_coming
cd offer_coming
```

后续所有命令都在这个目录中执行。

### 4. 安装并登录 Codex CLI

OfferFlow 使用本机 Codex 完成自然语言筛选和模拟面试。按照 [Codex CLI 官方说明](https://developers.openai.com/codex/cli)安装：

```bash
curl -fsSL https://chatgpt.com/codex/install.sh | sh
```

加载最新的终端配置并发起登录：

```bash
source ~/.zshrc 2>/dev/null || source ~/.bashrc 2>/dev/null || true
codex login
```

浏览器会打开登录页面。没有账号时可在页面中创建 ChatGPT 账号；也可以选择使用 OpenAI API Key（API 用量会单独计费）。完成后检查登录状态：

```bash
codex login status
```

看到有效的登录方式后即可继续。若终端提示找不到 `codex`，请新开一个终端窗口后重试。

### 5. 安装依赖并启动

```bash
npm install
npm run dev
```

浏览器打开 [http://localhost:3000](http://localhost:3000)。首次启动会使用示例岗位初始化本地数据库；以后直接运行 `npm run dev` 即可继续使用。终端窗口需要保持开启，按 `Ctrl + C` 停止服务。

## 可选：导入自己的飞书岗位库

不配置飞书也能使用全部示例岗位和投递管理功能。需要同步自己的飞书多维表格时，再完成以下步骤。

1. 安装飞书官方 CLI：

   ```bash
   npx @larksuite/cli@latest install
   ```

2. 初始化飞书应用并按浏览器提示完成配置：

   ```bash
   lark-cli config init
   ```

3. 授权读取多维表格，并确认登录成功：

   ```bash
   lark-cli auth login --domain base
   lark-cli auth status
   ```

4. 把自己的多维表格或视图链接写入本地配置：

   ```bash
   printf 'FEISHU_BASE_URL=%s\n' 'https://your-domain.feishu.cn/base/...' > .env.local
   ```

5. 导入岗位并启动应用：

   ```bash
   npm run import:feishu
   npm run dev
   ```

后续可在岗位库点击“刷新岗位”，或再次运行 `npm run import:feishu` 做增量同步。需要用飞书当前视图完整校准本地岗位时，运行 `npm run import:feishu:full`。

飞书表至少需要“公司名称”和“招聘岗位”字段；工作地点、届次、学历要求、行业分类、企业性质、批次、是否笔试、截止时间、更新时间、公告链接和投递链接等字段会在存在时一并导入。更多安装与授权说明见 [lark-cli 官方文档](https://github.com/larksuite/cli)。

## 数据与隐私

- 本地数据保存在 `data/offer-coming.db`，不会被 Git 提交。
- `.env.local` 只保存在本机，请勿提交真实飞书链接或凭据。
- Codex 以只读沙箱处理筛选和面试内容，不直接写入数据库，也不会获得网络访问权限。
- Codex 暂时不可用时，岗位筛选和模拟面试会降级为有限的本地规则，已有数据仍可正常查看。

## 常用命令

```bash
npm run dev                 # 启动界面和本地服务
npm run import:feishu       # 增量同步飞书岗位
npm run import:feishu:full  # 全量校准飞书岗位
npm run build               # 检查生产构建
npm test                    # 运行自动化测试
npm run lint                # 检查代码规范
```
