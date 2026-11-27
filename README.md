# 轨迹中控 · AGV 路线仿真

一个面向厂内 AGV 协同场景的交互式路网与任务调度演示。项目从 openTCS 的车辆控制、路径规划和任务调度思路出发，做成可直接在浏览器运行的单页原型。

[在线演示](https://shizizizi1.github.io/agv-route-operations/) · [GitHub 仓库](https://github.com/shizizizi1/agv-route-operations) · [v0.1.0 发行版](../../releases/tag/v0.1.0)

![轨迹中控桌面端预览](docs/preview.png)

## 可以查看什么

- 仿真总览：六台 AGV 的位置、状态、选中路线、会车冲突和事件回放
- 路网编排：7 个站点、9 条连接，可切换维护状态并检查连通性
- 任务计划：按待分配、已排程、执行中、已完成流转任务，支持新增任务和备注
- 实验对比：调整 AGV 数量、订单强度和调度策略，查看基准与优化指标变化
- 桌面端与移动端自适应，四个入口均可直接切换

### 运营工作台

![路网编排](docs/route-editor.png)

![任务计划](docs/task-planner.png)

![实验对比](docs/experiment-compare.png)

## 本地运行

项目没有构建步骤，也没有第三方运行时依赖。直接打开 `index.html` 即可，或启动静态服务器：

```powershell
python -m http.server 8080
```

然后访问 `http://localhost:8080/`。

## 数据与来源

页面中的车辆编号、任务、路线、时效、拥堵和实验指标均为仿真示意，不来自真实仓库或车队运营数据。当前版本是前端交互演示，没有接入 openTCS 服务、VDA5050 车辆或生产调度系统。路网维护、任务流转和实验参数只保存在当前页面内，刷新后会恢复默认数据。

项目参考了 [openTCS](https://github.com/openTCS/opentcs) 对 AGV 车队控制、路径规划和任务调度的产品思路。openTCS 的源码采用 MIT 许可，文档与原创资产采用 CC-BY-4.0 许可；本项目没有复制其源码、Logo 或品牌资产。

## 部署

推送到 `main` 分支后，`.github/workflows/pages.yml` 会通过 GitHub Pages 自动发布站点。

## 许可

本项目原创代码采用 [MIT License](LICENSE)。页面中的示范数据与界面均为本项目原创。
