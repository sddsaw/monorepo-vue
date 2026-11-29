# PinTable 双向虚拟滚动与自适应高度问题说明

## 1. 需求目标

针对工作台业务组件 `PinTableEditor.vue` 中的管脚表格（`NDataTable`），实现以下能力：

1. **X / Y 双向虚拟化**：同时支持纵向虚拟滚动（大行数）与横向虚拟滚动（大列数），保证在数百上千行、数十列场景下流畅滚动和编辑。
2. **高度随窗口自适应**：取消原先写死的 `:max-height="600"`，表格区域需随以下场景动态填满剩余可用高度，且不出现双层滚动条：
   - 浏览器 / Tauri 桌面窗口放大、缩小
   - 左侧资源树、右侧检查器、底部终端面板展开/收起
   - Dockview 分屏拖拽调整尺寸
   - 应用级界面缩放（`--app-zoom`）与字号变化
3. **表头与表体严格对齐**：无论窗口大于总列宽还是小于总列宽，也不论窗口从大拖小还是从小拖大，表头、表体、固定列、单元格边框与滚动同步均不得错列、空白或丢失表头。
4. **不破坏现有功能**：单元格内联编辑（`PinTableCell`）、勾选批量删除、单行删除确认、列设置（显隐/拖拽排序/固定列）、行选中联动右侧 Inspector、以及工作台 `content` / `wrapper` 两种滚动模式。

---

## 2. 技术栈与关键文件

- **问题报告环境**：macOS（原报告涉及 Tauri WebView / Chrome；本次修复在 Chrome 中复现和回归，尚未验证原生 Tauri WKWebView）
- **依赖版本**：`vue@3.5.34`、`naive-ui@2.44.1`、`vueuc@0.4.66`、`@vueuse/core`
- **相关代码路径**：
  - 表格主组件：`apps/tauri-app/src/views/workbench/components/business/pin-map/PinTableEditor.vue`
  - 单元格编辑：`apps/tauri-app/src/views/workbench/components/business/pin-map/PinTableCell.vue`
  - 表格列宽、`scrollX` 计算与列设置适配：`apps/tauri-app/src/hooks/common/table.ts`
  - 列配置重载：`packages/hooks/src/business/use-table.ts`
  - 高度链路容器：
    - `apps/tauri-app/src/views/workbench/components/basic/MainContent/components/TabPanel.vue`（`.dock-content` 带 `zoom: var(--app-zoom)`，`.dock-content__body` 为 `min-h-0 flex-1`；`wrapper` 模式下为 `flex: 1 0 auto; overflow: visible`）
    - `apps/tauri-app/src/views/workbench/components/basic/MainContent/components/BusinessView.vue`（`h-full min-h-full flex flex-col` → `min-h-0 flex flex-col flex-1`）
    - `apps/tauri-app/src/views/workbench/components/basic/BusinessComponent.vue`（透传动态组件，无额外包裹节点）

---

## 3. 修复前代码状态

以下记录修复前的关键实现，修复后的实现见第 7 节：

- **列定义**：所有列均设置了明确的数值 `width`：
  - `selection`：`width: 42, fixed: 'left'`
  - `#`：`width: 52, fixed: 'left'`
  - 业务列（`groupName` / `pinName` / `type` / 自定义列）：`width: 180`；`comment`：`width: 280`
  - `operate`（操作）：`width: 80, fixed: 'right'`
  - 默认 7 列总宽 `scrollX = 994`
- **布局与属性**：
  - 外层 `<section class="pin-table-editor h-full min-h-320px min-w-0 flex flex-col ...">`
  - 表格容器 `<div ref="tableContainer" class="min-h-0 flex flex-col flex-1">`，通过 `useElementSize(tableContainer)` 读取 `tableWidth`
  - 动态开关：`enableVirtualX = computed(() => tableWidth.value > 0 && (Number(scrollX.value) || 0) > tableWidth.value - 2)`
  - `<NDataTable>` 修复前绑定属性：
    ```html
    <NDataTable
      v-model:checked-row-keys="checkedRowKeys"
      class="min-h-0 flex-1"
      :columns="columns"
      :data="tableRows"
      :row-key="(row: PinRow) => row.key"
      :scroll-x="scrollX"
      flex-height
      virtual-scroll
      :virtual-scroll-x="enableVirtualX"
      :min-row-height="36"
      :single-line="false"
      :bordered="true"
      size="small"
    />
    ```

---

## 4. 已复现的现象与尝试记录

本节保留早期现象和排查记录。其中对库内部状态与 WebKit 兼容性的推测不作为最终根因结论；已确认的根因见第 7 节。

### 现象 A：固定开启 `virtual-scroll` + `virtual-scroll-x` + `flex-height` 时表头与表体错列
- **触发条件**：始终开启 `virtual-scroll-x`（不判断宽度），且窗口宽度 > 总列宽（例如容器约 `1200px`，`scrollX = 994px`）。
- **视觉现象**：
  - 表头 `<table>` 被拉伸占满整个容器宽度（`~1200px`），各表头列变宽，右侧「操作」列贴在容器最右端；
  - 表体区域按 `virtual-scroll-x` 的精确像素宽渲染，总宽停在 `994px`，右侧留出一大块空白，「删除」按钮停在 `994px` 位置，导致**所有表头与表体全部错列**。
- **根因**：Naive UI 开启 `virtual-scroll-x` 时，`Body.mjs` 改为按每列 `width` 绝对定位 `div`（总宽 = `scrollX`），而默认非虚拟表头（`Header.mjs` 第 356 行）是 `width: 100%; min-width: scrollX` 的原生 `<table>`，在容器宽于 `scrollX` 时表头会拉伸，表体不会拉伸。

### 现象 B：动态同步开启 `virtual-scroll-x` + `virtual-scroll-header` 时，窗口从大变小后表头消失
- **触发条件**：根据 `scrollX > tableWidth` 动态切换 `:virtual-scroll-x="enableVirtualX"` 和 `:virtual-scroll-header="enableVirtualX"`（配 `:header-height="38"`），窗口从宽屏缩小到窄于 `scrollX`。
- **视觉现象**：
  - 缩小触发 `enableVirtualX: false -> true` 后，表头左侧所有非固定列全部消失（呈现一整条深色空白），只剩下右侧 `fixed: 'right'` 的「操作」表头；下方表体竖线可见。
- **早期源码线索（未证实根因）**：Naive UI `TableParts/Header.mjs`（第 261-336 行）在 `virtual-scroll-header` 模式下，在 `<tr style="position: relative">` 内插入了一个 `height: 0; visibility: hidden` 的占位 `<th>`，同时把非固定列渲染成 `position: absolute` 的 `<div>` 直接子元素。本次保留原生表头，未单独验证该历史尝试，也未证实 WebKit 或库内部状态存在缺陷。

### 现象 C：移除 `virtual-scroll-header`、仅动态切换 `virtual-scroll-x` 且左右均配固定列后，表头恢复但中间表体内容全部消失
- **操作**：
  1. 去掉 `:virtual-scroll-header` 与 `:header-height`，在 `scrollX > tableWidth - 2` 时用原生表头（`min-width: scrollX`）对齐 `Body` 的 `virtual-scroll-x`；
  2. 给 `selection` 和 `#` 加上 `fixed: 'left'`，与右侧 `操作` 列的 `fixed: 'right'` 配对，以满足 `Body.mjs` 第 776 行 `if (leftFixedColsCount && rightFixedColsCount)` 插入中间占位 `<td>` 的条件。
- **视觉现象**（窗口从大变小触发 `enableVirtualX: false -> true` 后）：
  - **表头**（勾选、`#`、`Group Name`、`Pin Name`、`Type`、`Comment`、`操作`）全部正常显示；
  - **表体左右固定列**（左侧勾选框、序号 `1..8` 与右侧「删除」按钮）正常显示；
  - **表体中间所有非固定列**（`Group Name`、`Pin Name`、`Type`、`Comment`）全部消失，变成一整块深色空白区域。
- **对比规律**：
  - 现象 B 中开启 `virtual-scroll-header` 时，**表头**里所有被 Naive UI 渲染为 `position: absolute` `<div>` 的非固定列消失，只剩 `fixed` 的 `<th>`；
  - 现象 C 中开启 `virtual-scroll-x` 时，**表体**里所有被 Naive UI 渲染为 `position: absolute` `<div>` 的非固定列消失，只剩 `fixed` 的 `<td>`。
  - 早期据此怀疑库的混合布局或动态切换状态；后续运行时检查确认，现象 C 中普通列被错误传入 `fixed: 'unFixed'`，该真值使普通列进入固定单元格渲染分支。不能仅凭相似现象认定为库内部状态问题。

---

## 5. 早期排查方向（历史假设）

以下为修复前待验证方向，保留供追溯，不代表已确认的库缺陷。本次未引入替代表格库、重挂载 key 或修改应用缩放机制。

1. **动态切换 `virtual-scroll-x` 时 Naive UI 内部状态未重置**：
   - 检查 `Body.mjs`（第 830-883 行）与 `vueuc/es/virtual-list/src/VirtualList.js`：在同一个 `VirtualList` 实例上动态把 `renderItemWithCols` 从 `undefined` 切到函数（以及把 `itemResizable` 从 `true` 切到 `false`），`itemsStyle`、`totalWidthRef`、`listWidthRef`、`finweckTree` 及滚动位置同步是否存在脏状态？尝试给 `NDataTable` 绑定 `:key` 或深入检查运行期 DOM（`.v-vl`、`.v-vl-items`、`.n-data-table-base-table-header`、`table` 实际计算宽度）。
2. **`Body.mjs` 在 `virtual-scroll-x` 下 `<tr>` 内混用 `<td>` 和 `position: absolute` `<div>` 的兼容性**：
   - 查看 `Body.mjs` 第 707-798 行：固定列渲染为 `<td>`（`position: sticky`），非固定列渲染为 `<div>`（`position: absolute; left: getLeft(colIndex)`），共同挂在 `<tr>` 下。
   - 在 macOS Tauri WKWebView（WebKit）或特定 `table-layout: fixed` 样式下，`tr` 作为 `position: absolute` 的包含块（containing block）和 `colspan` 占位行为经常出现错位/重叠/不可见，**必须在真实页面中审查 DOM 与计算样式**。
3. **CSS `zoom: var(--app-zoom)` 对测量与虚拟滚动的影响**：
   - 祖先 `.dock-content`（`TabPanel.vue` 第 34 行）设置了 `zoom: var(--app-zoom)`，检查 `useElementSize`、`VResizeObserver`、`scrollLeft` 与 `scrollX` 在 `zoom !== 1` 及 `zoom === 1` 时是否存在单位或舍入偏差。
4. **`flex-height` 与 `NDataTable` 内部高度 / `min-row-height`**：
   - 检查在窗口放大、缩小以及 `scrollMode === 'wrapper'` 模式下，`.n-data-table-base-table-body` 的实际计算高度是否正确更新并触发 `VirtualList` 的 `handleListResize`。
5. **备选架构评估**：
   - 如果确认 `naive-ui@2.44.1` 的 `virtual-scroll-x` 在当前固定列 + 可编辑单元格 + 窗口动态缩放场景下存在库自身 Bug，请明确给出最小复现结论，并评估可行替代方案（例如：
     - 方案 1：始终保证 `scrollX` 语义一致的固定列宽模式，或用动态计算的列宽保证 `sum(col.width) >= containerWidth` 后始终启用 `virtual-scroll-x` 并修复其表头/表体 CSS；
     - 方案 2：仅对 Y 轴使用 `NDataTable` `virtual-scroll` + `flex-height`，X 轴仅在列数超过阈值（如 > 20 列）时启用；
     - 方案 3：引入成熟的高性能虚拟表格组件如 `@tanstack/vue-table` + `@tanstack/vue-virtual` 或 `vxe-table` 替代 `NDataTable` 的 X/Y 双向虚拟化）。

---

## 6. 验收清单

以下勾选项表示本次 Chrome 自动回归通过，原生 Tauri 验证单列：

- [x] **大窗口（宽度 > 总列宽）**：表头、表体与固定列对齐，表格填充剩余高度。
- [x] **小窗口（宽度 < 总列宽）**：表头完整，横向滚动到两端后，表头与表体各列坐标、宽度一致。
- [x] **窗口连续缩放（大 → 小 → 大）**：反复切换 1900 / 1100 / 1000 / 1600px 宽度，表头保留，单元格边界对齐。
- [x] **大数据量（2000 行 × 30 个业务列，另含 3 个辅助列）**：横纵虚拟化有效，滚动到最右下角可访问第 2000 行的最后业务列；行内编辑、必填校验、勾选与删除确认通过。
- [x] **列设置**：显隐、左右固定、取消固定、重排及仅左固定 / 仅右固定 / 无固定 / 多列混合固定布局通过；显式取消固定后重载配置不会恢复默认固定。
- [x] **工作台联动**：侧边栏 / 底部面板切换、实际 Dockview 上下分屏和分隔条拖拽、缩放 0.8 / 1 / 1.2 后，表格对齐正常。
- [x] **高度与字号**：`content` / `wrapper` 模式在 1100 × 500px 视口、字号 10 / 14 / 16 下，PinTable 自身及其 Tab 容器无额外纵向溢出。
- [x] **工程校验**：应用 typecheck、修改文件 ESLint、45 项 Node 回归及现有 business-runtime 浏览器回归通过。
- [ ] **原生 Tauri WKWebView**：尚未执行桌面端回归。
- [ ] **性能基准**：本次验证渲染节点数量有界及滚动功能，未采集帧率 / 掉帧数据。

---

## 7. 已确认根因与修复（2026-11-30）

### 7.1 普通列消失：列设置值泄漏到组件 API

列设置用 `'unFixed'` 表示取消固定；Naive UI 的 `fixed` 只接受 `'left'` / `'right'` / `undefined`。运行时发现普通列被传入 `fixed: 'unFixed'`，Naive UI 将这个真值判为固定列，渲染为 `<td>`，而不是横向虚拟列使用的绝对定位 `<div>`。

在 `src/hooks/common/table.ts` 的适配边界将 `'unFixed'` 转为 `undefined`。同时，`packages/hooks/src/business/use-table.ts` 重载列设置时保留 `'unFixed'`，避免先转成 `undefined` 后通过 `?? col.fixed` 恢复默认固定状态。

### 7.2 截图中的行边框错位：虚拟行高与实际单元格高度不同

横向虚拟化采用固定行高，原配置为 36px，而包含删除按钮 / 编辑器的固定单元格可达到 45px，导致固定列与中间列底边不齐。长文本换行和行内校验提示也会撑高单元格。

`PinTableEditor.vue` 从现有字号主题读取 `heightSmall`，加上编辑器内边距、表格内边距及边框共 17px，统一 `row-props.style.height` 与 `min-row-height`。表格使用局部 `tdPaddingSmall: '4px 8px'`。`PinTableCell.vue` 长文本单行省略、保留完整 title，校验错误改为浮层提示，不再增加行高。

### 7.3 横向滚动到底后偏移：原生表格匿名单元格增加滚动范围

大量列时曾测得表头滚动宽度 5674px、表体 5754px，相差 80px，滚到最右侧后表头与表体产生偏移。原因是虚拟表体的 `<tr>` 同时包含绝对定位 `<div>` 和固定 `<td>`，原生表格布局产生匿名单元格。

仅在横向虚拟化开启时，将虚拟表体布局改为 block / flex，隐藏表体 colgroup，并显式处理占位与右固定列位置，消除多余滚动范围。样式限定于当前 PinTable 的虚拟表体，保留原生表头布局。

Naive UI 的虚拟占位还假设固定列连续位于两端，因此渲染前按左固定 / 普通 / 右固定稳定分组，各组内部保留列设置顺序，支持用户固定任意业务列。

### 7.4 小视口高度溢出：组件最小高度限制

移除 PinTable 外层 `min-h-320px`，沿用 `min-h-0`、`flex-1` 和 `flex-height` 链路，让表格在小视口与分屏中收缩。横向虚拟化继续仅在总列宽超过可用宽度时开启，避免宽屏下原生表头伸展而虚拟表体保持固定像素宽的差异。

## 8. 回归方式与范围

本次环境：macOS、Google Chrome 158.0.8127.88、Node.js v22.18.0。新增回归脚本 `apps/tauri-app/tests/pin-table-virtual.browser.mjs`，检查每个已渲染单元格与表头的 X 坐标 / 宽度、与所在行的 Y 坐标 / 高度，以及相邻行连续性（允许小于 1px 的浮点误差）。脚本通过真实应用入口载入工程，再执行上述验收操作。

先启动应用：

```sh
pnpm --filter @apps/tauri-app dev --host 127.0.0.1
```

另开终端运行（需要可用的 Playwright 与本机 Chrome）：

```sh
PROJECT_FIXTURE=/path/to/project \
PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs \
WORKBENCH_URL=http://127.0.0.1:9530 \
node apps/tauri-app/tests/pin-table-virtual.browser.mjs
```

`PROJECT_FIXTURE` 应指向可由工作台载入、含 `DefFiles` 目录的工程。脚本默认使用 `/Users/zhouenbo/Desktop/93k`，先复制到临时目录后写入测试数据，不修改源工程，结束时清理临时副本；`PLAYWRIGHT_MODULE` 不设置时使用可解析的 `playwright` 包。对齐截图输出到 `/tmp/pin-table-fixed.png`。

本次也通过 `pnpm --filter @apps/tauri-app typecheck`、修改文件的 ESLint、`business-runtime.browser.mjs`，以及 `business-runtime.test.mjs` / `workbench-tabs.test.mjs` / `project-bundle.test.mjs` / `project-load.test.mjs` 共 45 项 Node 测试。上述结果不能替代原生 WKWebView 和帧率基准验证。
