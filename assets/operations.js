(() => {
  "use strict";

  const workspace = document.querySelector(".workspace");
  const timeline = document.querySelector(".timeline");
  const opsView = document.querySelector("#opsView");
  const toast = document.querySelector("#toast");

  const routeNodes = [
    { id: "WH-01", name: "原料库", type: "入库站", x: 112, y: 94, status: "online", inbound: 12, outbound: 4 },
    { id: "AS-02", name: "装配区", type: "作业区", x: 372, y: 92, status: "online", inbound: 8, outbound: 11 },
    { id: "QA-03", name: "质检口", type: "检查站", x: 668, y: 92, status: "maintenance", inbound: 6, outbound: 5 },
    { id: "CV-05", name: "缓存交汇", type: "交汇点", x: 390, y: 250, status: "online", inbound: 15, outbound: 13 },
    { id: "PK-06", name: "拣选 A", type: "作业区", x: 144, y: 338, status: "online", inbound: 9, outbound: 8 },
    { id: "DK-07", name: "出库月台", type: "出库站", x: 674, y: 372, status: "online", inbound: 4, outbound: 14 },
    { id: "CH-08", name: "充电位 C2", type: "充电站", x: 804, y: 338, status: "online", inbound: 0, outbound: 3 }
  ];

  const routeEdges = [
    ["WH-01", "AS-02"], ["AS-02", "QA-03"], ["WH-01", "CV-05"], ["AS-02", "CV-05"],
    ["CV-05", "QA-03"], ["CV-05", "DK-07"], ["PK-06", "CV-05"], ["QA-03", "CH-08"], ["DK-07", "CH-08"]
  ];

  const stageMeta = [
    { key: "waiting", label: "待分配", action: "分配车辆", next: "scheduled" },
    { key: "scheduled", label: "已排程", action: "开始执行", next: "running" },
    { key: "running", label: "执行中", action: "完成任务", next: "done" },
    { key: "done", label: "已完成", action: "已完成", next: "" }
  ];

  let planTasks = [
    { id: "TASK-0441", from: "原料库", to: "拣选 A", priority: "高优先级", stage: "waiting", agv: "" },
    { id: "TASK-0442", from: "质检口", to: "出库月台", priority: "", stage: "waiting", agv: "" },
    { id: "TASK-0446", from: "装配区", to: "缓存交汇", priority: "", stage: "scheduled", agv: "AGV-12" },
    { id: "TASK-0447", from: "原料库", to: "装配区", priority: "高优先级", stage: "running", agv: "AGV-03" },
    { id: "TASK-0439", from: "缓存交汇", to: "充电位 C2", priority: "", stage: "running", agv: "AGV-15" },
    { id: "TASK-0428", from: "原料库", to: "D03 月台", priority: "", stage: "done", agv: "AGV-07" }
  ];

  let nextTaskId = 452;
  let selectedNode = "CV-05";
  let toastTimer = 0;
  const experiment = { agvs: 6, demand: "normal", strategy: "balanced" };

  const demandLabels = { low: "低位", normal: "常规", surge: "高峰" };
  const strategyLabels = { priority: "优先级优先", shortest: "最短路径", balanced: "负载均衡" };
  const demandFactor = { low: 0.82, normal: 1, surge: 1.28 };
  const strategyFactor = { priority: 0.93, shortest: 0.89, balanced: 0.84 };

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, character => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function notify(message) {
    window.clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.add("show");
    toastTimer = window.setTimeout(() => toast.classList.remove("show"), 2200);
  }

  function kpis(items) {
    return `<div class="ops-kpis">${items.map(item => `
      <div class="ops-kpi ${item.tone || ""}">
        <span>${item.label}</span><strong>${item.value}</strong><small>${item.note}</small>
      </div>`).join("")}</div>`;
  }

  function nodeById(id) {
    return routeNodes.find(node => node.id === id);
  }

  function connectedNodeCount() {
    const available = new Set(routeNodes.filter(node => node.status === "online").map(node => node.id));
    if (!available.size) return 0;
    const seen = new Set(["WH-01"].filter(id => available.has(id)));
    const queue = [...seen];
    while (queue.length) {
      const current = queue.shift();
      routeEdges.forEach(([from, to]) => {
        const next = from === current ? to : to === current ? from : "";
        if (next && available.has(next) && !seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      });
    }
    return seen.size;
  }

  function networkSvg() {
    const lines = routeEdges.map(([from, to], index) => {
      const a = nodeById(from);
      const b = nodeById(to);
      const active = a.status === "online" && b.status === "online" && index % 2 === 0;
      return `<line class="network-edge ${active ? "active" : ""}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"></line>`;
    }).join("");

    const nodes = routeNodes.map(node => `
      <g class="network-node ${node.status === "maintenance" ? "maintenance" : ""} ${node.id === selectedNode ? "selected" : ""}" transform="translate(${node.x} ${node.y})">
        <rect x="-52" y="-24" width="104" height="48" rx="2"></rect>
        <circle cx="-38" cy="0" r="4"></circle>
        <text class="node-code" y="-5">${node.id}</text>
        <text y="12">${node.name}</text>
      </g>`).join("");

    return `<svg class="network-svg" viewBox="0 0 900 470" role="img" aria-label="厂区 A 区路网节点示意图">
      <defs><filter id="routeGlow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" result="blur"></feGaussianBlur><feMerge><feMergeNode in="blur"></feMergeNode><feMergeNode in="SourceGraphic"></feMergeNode></feMerge></filter></defs>
      <g aria-hidden="true">${lines}</g><g aria-hidden="true">${nodes}</g>
    </svg>`;
  }

  function renderNetwork() {
    const current = nodeById(selectedNode);
    const online = routeNodes.filter(node => node.status === "online").length;
    const maintenance = routeNodes.length - online;
    const connected = connectedNodeCount();

    opsView.innerHTML = `<div class="ops-shell">
      <header class="ops-header">
        <div><p class="ops-eyebrow">Network Editor</p><h1>路网编排</h1><p>检查站点状态、连通性与当前通行能力。</p></div>
        <div class="ops-actions"><button class="ops-button primary" data-action="check-network">检查连通性</button></div>
      </header>
      ${kpis([
        { label: "路网节点", value: routeNodes.length, note: `${routeEdges.length} 条连接`, tone: "good" },
        { label: "可通行节点", value: online, note: "在线设备已同步" },
        { label: "维护中", value: maintenance, note: "需调度绕行", tone: maintenance ? "warn" : "good" },
        { label: "连通覆盖", value: `${Math.round(connected / routeNodes.length * 100)}%`, note: `${connected} 个节点可达`, tone: connected === online ? "good" : "warn" }
      ])}
      <div class="network-grid">
        <section class="network-canvas" aria-label="路网拓扑">${networkSvg()}</section>
        <aside class="ops-panel network-side">
          <div class="node-inspector">
            <span class="inspector-code">${current.id}</span>
            <h3>${current.name}</h3>
            <p>${current.type} · 当前${current.status === "online" ? "允许车辆通行" : "处于维护状态，调度将自动绕行"}。</p>
            <div class="inspector-meta"><span>计划入站</span><b>${current.inbound} 次/时</b><span>计划出站</span><b>${current.outbound} 次/时</b><span>运行状态</span><b class="node-status ${current.status === "maintenance" ? "maintenance" : ""}">${current.status === "online" ? "可通行" : "维护中"}</b></div>
            <button class="ops-button" data-action="toggle-node" data-node-id="${current.id}">${current.status === "online" ? "设为维护状态" : "恢复通行"}</button>
          </div>
          <div class="node-list" aria-label="路网节点">
            ${routeNodes.map(node => `<button class="${node.id === selectedNode ? "active" : ""}" data-action="select-node" data-node-id="${node.id}"><span>${node.id} · ${node.name}</span><span class="node-status ${node.status === "maintenance" ? "maintenance" : ""}">${node.status === "online" ? "可通行" : "维护中"}</span></button>`).join("")}
          </div>
        </aside>
      </div>
      <p class="ops-note">维护状态只影响本页的仿真路网展示，不会改动真实 openTCS 路网模型。</p>
    </div>`;
  }

  function plannerTasks(stage) {
    return planTasks.filter(task => task.stage === stage);
  }

  function renderPlanner() {
    const doneCount = plannerTasks("done").length;
    opsView.innerHTML = `<div class="ops-shell">
      <header class="ops-header">
        <div><p class="ops-eyebrow">Task Planning</p><h1>任务计划</h1><p>从待分配、已排程到执行完成，查看任务流转。</p></div>
        <div class="ops-actions"><button class="ops-button" data-action="clear-done" ${doneCount ? "" : "disabled"}>清空已完成</button></div>
      </header>
      ${kpis(stageMeta.map(stage => ({
        label: stage.label,
        value: plannerTasks(stage.key).length,
        note: stage.key === "done" ? "今日已闭环" : "点击卡片按钮流转",
        tone: stage.key === "waiting" ? "warn" : stage.key === "done" ? "good" : ""
      })))}
      <section class="ops-panel">
        <div class="ops-panel-head"><h2>任务流转看板</h2><span>演示数据 · 变更保存在当前页面</span></div>
        <div class="planner-board">
          ${stageMeta.map(stage => {
            const tasks = plannerTasks(stage.key);
            return `<div class="plan-column">
              <div class="plan-column-head"><span>${stage.label}</span><b>${tasks.length}</b></div>
              <div class="plan-cards">${tasks.length ? tasks.map(task => `
                <article class="plan-card">
                  <div class="plan-card-top"><strong>${task.id}</strong>${task.priority ? `<span class="plan-priority">${task.priority}</span>` : ""}</div>
                  <p class="plan-route">${task.from} → ${task.to}</p>
                  ${task.note ? `<p class="plan-note">${task.note}</p>` : ""}
                  <div class="plan-meta"><span>${task.agv || "未分配车辆"}</span><span>${stage.label}</span></div>
                  <button class="ops-button ${stage.key !== "done" ? "primary" : ""}" data-action="move-task" data-task-id="${task.id}" ${stage.key === "done" ? "disabled" : ""}>${stage.action}</button>
                </article>`).join("") : `<div class="plan-empty">暂无任务</div>`}</div>
            </div>`;
          }).join("")}
        </div>
        <form class="planner-form" id="plannerForm">
          <div class="field"><label for="taskFrom">起点</label><select id="taskFrom" name="from"><option>原料库</option><option>拣选 A</option><option>装配区</option><option>缓存交汇</option><option>质检口</option></select></div>
          <div class="field"><label for="taskTo">终点</label><select id="taskTo" name="to"><option>出库月台</option><option>充电位 C2</option><option>装配区</option><option>缓存交汇</option><option>质检口</option></select></div>
          <div class="field"><label for="taskPriority">优先级</label><select id="taskPriority" name="priority"><option value="">常规</option><option value="高优先级">高优先级</option></select></div>
          <div class="field"><label for="taskNote">备注</label><input id="taskNote" name="note" maxlength="24" placeholder="可选"></div>
          <button class="ops-button primary" type="submit">新增任务</button>
        </form>
      </section>
    </div>`;
  }

  function calculateExperiment() {
    const demand = demandFactor[experiment.demand];
    const strategy = strategyFactor[experiment.strategy];
    const baseline = {
      time: Math.round(70 * demand + (experiment.agvs - 4) * 2.2),
      wait: Math.round(18 * demand + Math.max(0, experiment.agvs - 6) * 1.4),
      distance: Math.round(2450 * demand + (experiment.agvs - 6) * 24),
      conflict: Math.max(1, Math.round(7 * demand + Math.max(0, experiment.agvs - 6) * 0.9))
    };
    const optimized = {
      time: Math.round(baseline.time * strategy * 0.86),
      wait: Math.round(baseline.wait * 0.58),
      distance: Math.round(baseline.distance * 0.89),
      conflict: Math.max(0, Math.round(baseline.conflict * 0.38))
    };
    return { baseline, optimized };
  }

  function renderExperiment() {
    const results = calculateExperiment();
    const metrics = [
      { key: "time", label: "平均完成时间", unit: "分钟" },
      { key: "wait", label: "平均等待时间", unit: "分钟" },
      { key: "distance", label: "总行驶距离", unit: "米" },
      { key: "conflict", label: "路线冲突", unit: "次" }
    ];
    opsView.innerHTML = `<div class="ops-shell">
      <header class="ops-header">
        <div><p class="ops-eyebrow">Scenario Lab</p><h1>实验对比</h1><p>观察车队规模、订单压力和调度策略对仿真指标的影响。</p></div>
      </header>
      <div class="experiment-grid">
        <section class="ops-panel experiment-controls">
          <h2>实验参数</h2><p>调整参数后重新运行，对比当前策略与基准方案。</p>
          <div class="range-value"><span>AGV 数量</span><b id="agvValue">${experiment.agvs} 台</b></div>
          <input id="agvRange" type="range" min="4" max="10" step="1" value="${experiment.agvs}" aria-label="AGV 数量">
          <div class="field"><label for="demandSelect">订单强度</label><select id="demandSelect">${Object.entries(demandLabels).map(([key, label]) => `<option value="${key}" ${experiment.demand === key ? "selected" : ""}>${label}</option>`).join("")}</select></div>
          <div class="field"><label for="strategySelect">调度策略</label><select id="strategySelect">${Object.entries(strategyLabels).map(([key, label]) => `<option value="${key}" ${experiment.strategy === key ? "selected" : ""}>${label}</option>`).join("")}</select></div>
          <button class="ops-button primary" data-action="run-experiment">运行对比</button>
        </section>
        <section class="ops-panel compare-result">
          <div class="ops-panel-head"><h2>${demandLabels[experiment.demand]}订单 · ${strategyLabels[experiment.strategy]}</h2><span>${experiment.agvs} 台 AGV</span></div>
          <div class="compare-summary">
            ${metrics.map(metric => {
              const base = results.baseline[metric.key];
              const optimized = results.optimized[metric.key];
              const change = base ? Math.round((base - optimized) / base * 100) : 0;
              return `<div class="compare-card"><span>${metric.label}</span><strong>${optimized} ${metric.unit}</strong><em>较基准减少 ${change}%</em></div>`;
            }).join("")}
          </div>
          <div class="compare-chart">
            ${metrics.map(metric => {
              const base = results.baseline[metric.key];
              const optimized = results.optimized[metric.key];
              const percent = base ? Math.round(optimized / base * 100) : 0;
              return `<div class="compare-row"><span>${metric.label}</span><div class="compare-bars"><div class="compare-bar"><i style="--value:100%"></i></div><div class="compare-bar optimized"><i style="--value:${percent}%"></i></div></div><strong>${percent}%</strong></div>`;
            }).join("")}
          </div>
          <div class="legend"><span>基准方案</span><span class="optimized">优化方案</span></div>
        </section>
      </div>
      <p class="ops-note">以上为参数化仿真示意，用于比较趋势，不代表真实项目性能或生产承诺。</p>
    </div>`;
  }

  function renderView(view) {
    if (view === "路网编排") renderNetwork();
    else if (view === "任务计划") renderPlanner();
    else if (view === "实验对比") renderExperiment();
  }

  function setView(view) {
    const overview = view === "仿真总览";
    workspace.hidden = !overview;
    timeline.hidden = !overview;
    opsView.hidden = overview;
    if (!overview) {
      renderView(view);
      opsView.dataset.view = view;
      opsView.scrollTop = 0;
    }
  }

  window.addEventListener("app:view", event => setView(event.detail.view));

  opsView.addEventListener("click", event => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const action = button.dataset.action;

    if (action === "select-node") {
      selectedNode = button.dataset.nodeId;
      renderNetwork();
      return;
    }

    if (action === "toggle-node") {
      const node = nodeById(button.dataset.nodeId);
      node.status = node.status === "online" ? "maintenance" : "online";
      renderNetwork();
      notify(`${node.name}已${node.status === "online" ? "恢复通行" : "设为维护状态"}`);
      return;
    }

    if (action === "check-network") {
      const connected = connectedNodeCount();
      const available = routeNodes.filter(node => node.status === "online").length;
      notify(connected === available ? `连通检查通过：${connected} 个可通行节点全部可达` : `连通检查完成：${connected}/${available} 个可通行节点可达`);
      return;
    }

    if (action === "move-task") {
      const task = planTasks.find(item => item.id === button.dataset.taskId);
      const stage = stageMeta.find(item => item.key === task.stage);
      if (!task || !stage || !stage.next) return;
      task.stage = stage.next;
      if (task.stage === "scheduled" && !task.agv) {
        const vehicles = ["AGV-12", "AGV-03", "AGV-15", "AGV-07"];
        const assigned = planTasks.filter(item => item.stage === "scheduled" || item.stage === "running").length;
        task.agv = vehicles[assigned % vehicles.length];
      }
      renderPlanner();
      notify(`${task.id}已进入${stageMeta.find(item => item.key === task.stage).label}`);
      return;
    }

    if (action === "clear-done") {
      const count = plannerTasks("done").length;
      planTasks = planTasks.filter(task => task.stage !== "done");
      renderPlanner();
      notify(`已清空 ${count} 条已完成任务`);
      return;
    }

    if (action === "run-experiment") {
      experiment.agvs = Number(document.querySelector("#agvRange").value);
      experiment.demand = document.querySelector("#demandSelect").value;
      experiment.strategy = document.querySelector("#strategySelect").value;
      renderExperiment();
      notify("对比实验已重新运行");
    }
  });

  opsView.addEventListener("input", event => {
    if (event.target.id !== "agvRange") return;
    const value = document.querySelector("#agvValue");
    if (value) value.textContent = `${event.target.value} 台`;
  });

  opsView.addEventListener("submit", event => {
    if (event.target.id !== "plannerForm") return;
    event.preventDefault();
    const form = new FormData(event.target);
    planTasks.push({
      id: `TASK-${String(nextTaskId++).padStart(4, "0")}`,
      from: escapeHtml(form.get("from")),
      to: escapeHtml(form.get("to")),
      priority: escapeHtml(form.get("priority")),
      note: escapeHtml(form.get("note").trim()),
      stage: "waiting",
      agv: ""
    });
    renderPlanner();
    notify("新任务已加入待分配队列");
  });

  document.querySelector('[data-nav="仿真总览"]').setAttribute("aria-current", "page");
})();
