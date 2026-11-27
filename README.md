# 轨迹中控 · AGV 路线仿真

一个面向厂内 AGV 协同场景的交互式路网与任务调度演示。项目从 openTCS 的车辆控制、路径规划和任务调度思路出发，做成可直接在浏览器运行的单页原型。

[在线演示](https://shizizizi1.github.io/agv-route-operations/) · [GitHub 仓库](https://github.com/shizizizi1/agv-route-operations) · [v0.1.0 发行版](../../releases/tag/v0.1.0)

![轨迹中控桌面端预览](docs/preview.png)

## 可以查看什么

- 六台 AGV 的实时位置、运行状态与选中路线
- 厂区路网、设备节点、会车冲突和事件标记
- 任务队列、异常筛选、车辆与任务联动
- 仿真播放、暂停、+1 分钟、倍速和回放定位
- 桌面端与移动端自适应布局

## 本地运行

项目没有构建步骤，也没有第三方运行时依赖。直接打开 `index.html` 即可，或启动静态服务器：

```powershell
python -m http.server 8080
```

然后访问 `http://localhost:8080/`。

## 数据与来源

页面中的车辆编号、任务、路线、时效和拥堵信息均为仿真示意，不来自真实仓库或车队运营数据。当前版本是前端交互演示，没有接入 openTCS 服务、VDA5050 车辆或生产调度系统。

项目参考了 [openTCS](https://github.com/openTCS/opentcs) 对 AGV 车队控制、路径规划和任务调度的产品思路。openTCS 的源码采用 MIT 许可，文档与原创资产采用 CC-BY-4.0 许可；本项目没有复制其源码、Logo 或品牌资产。

## 部署

推送到 `main` 分支后，`.github/workflows/pages.yml` 会通过 GitHub Pages 自动发布站点。

## 许可

本项目原创代码采用 [MIT License](LICENSE)。页面中的示范数据与界面均为本项目原创。
