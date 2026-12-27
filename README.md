# 森林钓鱼游戏 Forest Fishing Game

周末休闲的 3D 森林钓鱼游戏（V2.2.5）。第一人称在森林湖边自由探索：
四季与昼夜生态、水网（主湖 / 溪流 / 瀑布潭 / 湿地 / 出水口小河 / 林间池塘）
与水下结构（水草、沉木、礁石、陡坎……）、11 个钓点、12 种鱼各有各的上鱼动画、
动物行为与生态观察图鉴。存档保存在浏览器 localStorage。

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

- **左键点击地面**：自动行走过去（点水面走到最近岸边）；WASD / 虚拟摇杆也可移动，Shift 疾跑
- **右键按住拖动**：转动视角（手机：拖动画面）
- **水边左键长按**：蓄力抛竿，松开抛出；短按不会误抛
- **等待时看鱼线**：垂弧是没动静，浮漂轻点是试探，鱼线绷直抖动、竿尖压弯就是真咬钩——
  没有文字时机提示，靠线和浮漂判断
- **咬钩后左键按下**提竿；**溜鱼时按住左键收线**，左右移动鼠标 / A、D 控竿，
  张力条别冲红也别太松
- **点小地图**打开大地图，直接点地图任意位置定位过去（钓鱼中只能看不能定位）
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
    models.ts        下载模型加载、鱼种模型映射与 12 种鱼上鱼动画档案（FISH_ANIM）
    habitat.ts       水下结构区定义（几何与咬口/挂底玩法共用同一坐标）
    audio.ts         WebAudio 合成音效与三路空间水声（溪流/瀑布/湖面，距离衰减）
    textures.ts      程序化纹理（树皮、草叶卡、碳素竿身、皮肤……）
    data.ts          鱼种、鱼饵、钓竿、成就、生态图鉴数据
  assets/models/     42 个 CC0 GLB 模型（树木、鱼、动物）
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

按 VX.Y.Z 规则：X = 阶段，Y = 阶段内轮次，Z = 返修次数。当前 V2.2.5（自验收完善轮）：
性能预算实测面板、12 种鱼上鱼动画逐种验证触发、源码导出。


## 模型资源说明

GLB 模型以 base64 文本存放在 `assets-b64/`（GitHub 连接器快照推送不支持二进制），`npm install` 时 postinstall 自动解码到 `src/assets/models/`。手动解码：`node scripts/decode-assets.mjs`。
