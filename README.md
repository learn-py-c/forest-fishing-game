# 森林钓鱼游戏 Forest Fishing Game

周末休闲的 3D 森林钓鱼游戏（V2.5.0）。第一人称在森林湖边自由探索：
四季与昼夜生态、水网（主湖 / 溪流 / 瀑布潭 / 湿地 / 出水口小河 / 林间池塘）
与水下结构（水草、沉木、礁石、陡坎……）、11 个钓点、21 种鱼各有独立下载模型
与各自的上鱼/挣扎动画、13 种饵 / 13 款线 / 9 款杆、主页面钓具方案栏
（方案一键切换 + 杆/线/饵分类单换）、环境干扰抛投与三档难度、动物行为与生态观察图鉴。
电脑优先：桌面/Electron 最高档像素比 2、2048 阴影、近清远简距离分级渲染。
存档保存在浏览器 localStorage（exe 版同理，保存在本机应用数据里）。

## 本地运行

需要 Node.js 18+（推荐 20+）。

```bash
npm install
npm run dev        # 开发运行，浏览器打开 http://localhost:5173
```

局域网手机测试：`npm run dev` 已监听全部网卡，用电脑的局域网 IP + `:5173` 打开即可。

## 构建

```bash
npm run build      # 类型检查 + 打包到 dist/
npm run preview    # 本地预览构建产物 http://localhost:4173
```

`dist/` 是纯静态文件，可部署到任意静态托管（GitHub Pages、Netlify、自己的服务器等）。

## 操作说明

- **左键点击地面**：自动行走过去（点水面走到最近岸边）；WASD 也可移动，Shift 疾跑
- **右键按住拖动**：转动视角（手机：拖动画面）
- **水边左键长按**：蓄力抛竿，松开抛出；短按不会误抛
- **等待时看鱼线**：垂弧是没动静，浮漂轻点是试探，鱼线绷直抖动、竿尖压弯就是真咬钩——
  没有文字时机提示，靠线和浮漂判断
- **咬钩后左键按下**提竿；**溜鱼时按住左键收线**，左右移动鼠标 / A、D 控竿，
  张力条别冲红也别太松
- **点小地图**打开大地图，直接点地图任意位置定位过去（钓鱼中只能看不能定位）
- **主页面下方钓具方案栏**：「方案」一键切换台钓/路亚/溪流等整套搭配（可保存
  自己的方案），「杆 / 线 / 饵」分类单换，栏上显示搭配总评与目标鱼；抛竿后锁定，
  收竿后才能换。底部没有方向键和大按钮，移动靠左键点击/WASD，抛竿靠水边长按左键
- 设置里可切换季节、时段、天气、画质与环境声音量；画质自动档按帧率调分辨率与密度，
  手动最高也有帧率保护。设置页会显示实时帧率与性能实测（三角面 / 绘制次数 / 纹理 / 阴影）

## 工程结构

```
src/
  App.tsx            游戏状态机与全部 UI（图鉴、任务、设置、大地图……）
  api.ts             存档读写（localStorage；Muse Space 版走 server actions）
  game/
    world3d.ts       3D 世界：地形、水面/溪流着色器、植被分块 LOD、持竿鱼线、溜鱼表现
    animals.ts       动物行为与生态（鹿群、兔、松鼠、鸟、鸭、龟、狐、鸮、鱼群……）
    models.ts        下载模型加载、21 种鱼独立模型映射/形态变形与上鱼动画档案（FISH_ANIM）
    habitat.ts       水下结构区定义（几何与咬口/挂底玩法共用同一坐标）
    audio.ts         WebAudio 合成音效与三路空间水声（溪流/瀑布/湖面，距离衰减）
    textures.ts      程序化纹理（树皮、草叶卡、碳素竿身、皮肤……）
    data.ts          鱼种、鱼饵、钓竿、成就、生态图鉴数据
  assets/models/     55 个 CC0 GLB 模型（树木、21 种鱼独立模型、动物）
  assets/textures/   地面 PBR 纹理（CC0）
```

## 素材来源与许可

全部下载素材均为 CC0 1.0（https://creativecommons.org/publicdomain/zero/1.0/），
游戏内设置「素材来源」也有逐项致谢：

- Quaternius「Stylized Nature MegaKit」树木/灌木/蕨类/花丛/蘑菇/岩石
  （经 Poly Pizza：https://poly.pizza/bundle/Stylized-Nature-MegaKit-T34GZFA0fm ）
- Mint CC0 模型库：写实鱼类、森林动物、英雄松树/橡树
  （https://mint.gg/free-3d-models ，如 https://mint.gg/free-3d-models/pine-tree ）
- ambientCG Grass004 地面 PBR 纹理（https://ambientcg.com/view?id=Grass004 ）

模型经减面与纹理降采样后打包在仓库内，运行时不加载任何外链资源。

## 版本

按 VX.Y.Z 规则：X = 阶段，Y = 阶段内轮次，Z = 返修次数。当前 V2.5.0：
21 种鱼各用独立下载模型（新增红鲷/鲱鱼/石斑/鲯鳅/鲟鱼/梭鱼/孔雀鱼/霓虹灯鱼/
皇带鱼/石鱼/鳕鱼/欧洲鳗 12 个 Mint CC0 模型，欧洲鳗折叠姿态已程序化拉直），
加顶点形态变形（腹深/头型/尾形）逐种区分；主页面钓具方案栏（方案/杆/线/饵分类、
总评与目标鱼、预设保存、抛竿后锁定），删除底部大按钮与虚拟方向键；
导出源码与 package-lock 同步（含 electron / electron-builder，`npm ci` 可用）。


## Windows exe（便携版）

免安装、双击即玩的便携 exe 由 Electron + electron-builder 打包，产物名
`ForestFishing-<版本>-portable.exe`（如 `ForestFishing-2.5.0-portable.exe`），
体积约 80–150MB（Chromium 内核 + 模型资源）。

本地 Windows 打包：

```bash
npm install        # 或 npm ci（lock 已同步，含 electron/electron-builder）
npm run dist       # 构建网页 + 打包便携 exe 到 release/
```

GitHub Actions 自动打包：仓库 `.github/workflows/build-exe.yml` 在每次推送到
`main`（或手动触发）时于 `windows-latest` 上运行 `npm ci` → `npm run build` →
`npx electron-builder --win portable`，在运行记录的 Artifacts 里下载
`ForestFishing-exe` 即可。exe 内按电脑桌面预算运行（默认高画质、像素比最高 2、
2048 阴影），存档保存在本机，F11 全屏、Esc 退出全屏。

## 模型资源说明

GLB 模型以 base64 文本存放在 `assets-b64/`（GitHub 连接器快照推送不支持二进制），`npm install` 时 postinstall 自动解码到 `src/assets/models/`。手动解码：`node scripts/decode-assets.mjs`。
