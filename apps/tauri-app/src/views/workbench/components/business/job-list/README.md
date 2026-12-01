# Job Composer（`joblist`）组件需求说明

## 1. 组件定位

`Job Composer` 用于可视化编辑与管理测试程序的装配清单（`DefFileType: "joblist"`）。  
`joblist.json` 不直接存储管脚、通道或时序等测试明细数据，而是记录每个 `job`（一套测试配置）由哪些定义文件（Sheet）装配而成，以及当前激活的 `activeJob`。

---

## 2. 技术选型

- **图画布引擎**：`@vue-flow/core`
- **画布辅助插件**：`@vue-flow/background`（点阵背景）、`@vue-flow/controls`（缩放 / Fit View / 交互控制）
- **组件形式**：通过自定义节点组件 `JobSheetNode.vue` 挂载在 Vue Flow 画布中，样式与主题变量保持一致。

---

## 3. 依赖图布局与连线规范

画布采用固定的 **5 列从左到右分层结构**，消除跨列飞线穿过中间卡片的问题：

| 列序号 | 包含节点 | 说明 |
| --- | --- | --- |
| 第 1 列 | `DIB (DUT)`、`Device Spec` | 硬件接口板与器件规格入口 |
| 第 2 列 | `Pin Table`、`Channel Map`、`Global Specs`、`AC Specs`、`DC Specs` | 同列上下排列；`Pin Table → Channel Map` 为**底部→顶部垂直连线** |
| 第 3 列 | `Levels`、`Time Sets` | 电平与时序配置 |
| 第 4 列 | `Test Instance`、`Pattern List` | `Pattern List → Test Instance` 为**顶部→底部垂直连线** |
| 第 5 列 | `Flow Table` | 最终测试流程表 |

### 依赖边连接关系
- `DIB (DUT)` → `Pin Table`、`Channel Map`
- `Device Spec` → `Pin Table`、`Channel Map`、`Global Specs`、`AC Specs`、`DC Specs`
- `Pin Table` → `Channel Map`（垂直）、`Levels`、`Time Sets`
- `Channel Map` → `Levels`、`Time Sets`
- `Global Specs` → `Levels`、`Time Sets`
- `AC Specs` → `Time Sets`
- `DC Specs` → `Levels`
- `Levels`、`Time Sets`、`Pattern List`（垂直） → `Test Instance`
- `Test Instance` → `Flow Table`

---

## 4. 节点卡片内容与状态规则

每个节点卡片展示：
1. **顶部标题栏**：模块图标 + 模块名称 + 可选标记（`OPT`，如 `Global Specs`、`AC Specs`、`DC Specs`）+ 右上角操作图标（已关联文件时显示 `↗` 打开按钮；Sheet 类型节点显示 `⇄` 文件切换按钮）。
2. **文件关联区**：显示当前激活 `Job` 关联的文件名（如 `pinmap.json`），未关联时显示 `No file assigned`。
3. **底部状态栏**：
   - 左侧：对应定义文件的记录数（`N records`，未关联时显示 `—`）。
   - 右侧：实时状态圆点与文案，计算规则如下：

| 状态 | 标识颜色 | 判定条件 |
| --- | --- | --- |
| `Not assigned` | 灰色 | 当前激活 `Job` 未给该节点关联文件 |
| `Ready` | 绿色 | 已关联文件，且对应表的规则校验问题数为 `0` |
| `N issue(s)` | 红色 | 已关联文件，且对应表的规则校验存在 `N` 个问题 |
| `Unchecked` | 蓝色 | 已关联文件，但该节点类型暂未配置自动校验器（如 `AC Specs` / `DC Specs` 等） |

当前已接入实时校验的 8 类定义表：`pinmap`、`channelmap`、`flowtable`、`testinstance`、`pinlevels`、`mtstimeset`、`patternset`、`globalspec`。

---

## 5. 交互需求

1. **顶部工具栏**
   - 展示已关联节点统计（`X / 12 已关联`）。
   - 提供 `Active Job` 下拉切换器，切换后同步更新 `activeJob` 与 `jobs[].isActive` 并刷新画布节点。
2. **单击卡片（查看详情 + 链路高亮）**
   - 选中卡片并在右侧 `Inspector` 面板展示节点状态说明、记录数、关联文件下拉选择器及打开按钮。
   - **连线高亮流动**：与当前选中卡片相连的所有入边与出边开启 `animated: true` 流动虚线动画、加粗线宽并置顶；未相连的边自动降低透明度弱化；点击画布空白处或「取消选中」恢复默认静态展示。
   - 高亮箭头使用 `markerUnits: 'userSpaceOnUse'`（固定 `12 × 12`），避免随线宽放大遮挡节点连接点。
3. **跳转到对应组件页签**
   - **双击卡片**：直接打开该节点关联的 Sheet 组件页签（未关联文件时提示先点击右上角 `⇄` 选择）。
   - **点击卡片右上角 `↗` 图标**或**卡片内蓝色文件名**或**右侧 Inspector 的「打开 xxx.json」按钮**：打开对应组件页签。
4. **卡片右上角 `⇄` 切换悬浮弹窗**
   - 点击 Sheet 类型卡片右上角 `⇄` 图标弹出悬浮窗：
     - 列出工程中匹配的已配置 JSON 文件（含文件名与记录数），当前已关联文件高亮打勾，点击可切换或取消关联。
     - 底部预留两个待实现操作项（当前置灰禁用）：「新增文件（待实现）」、「设为 Active 文件（待实现）」。

---

## 6. 右侧辅助栏（Inspector / Overview）

- **未选中节点（`JobListOverview.vue`）**：
  - `Common Properties`：当前 `Active Job`、Jobs 数量、最后修改时间、文件路径（支持复制与外部打开）。
  - `Assembly Status`：已关联 Sheet 数、总节点数，以及 `Not assigned` / `Ready` / `N issues` / `Unchecked` 状态说明图例。
  - `Related`：工程内其他定义文件快捷入口。
- **选中节点（`JobListInspector.vue`）**：
  - 顶部返回「概览」按钮与节点标题。
  - 状态徽标及中文解释说明、记录数、关联 Sheet 文件下拉选择器、一键打开组件按钮。

---

## 7. 组件文件结构

- `job-list.types.ts`：节点、Job 记录与选中态类型定义
- `job-list-model.ts`：5 列坐标排布、依赖边高亮/流动配置、定义文件记录数与实时校验汇总
- `JobSheetNode.vue`：自定义节点卡片与右上角 `⇄` 悬浮切换弹窗
- `index.vue`：`JobListGraphView` 主画布与交互事件处理
- `JobListInspector.vue`：右侧节点详情编辑面板
- `JobListOverview.vue`：右侧装配概览与状态说明面板
