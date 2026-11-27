(() => {
  "use strict";

  const TOTAL_SECONDS = 4 * 60 * 60;
  const INITIAL_SECONDS = 42 * 60 + 18;
  const SIMULATION_RATE = 60;
  const SPEEDS = [1, 2, 4];
  const SVG_NS = "http://www.w3.org/2000/svg";
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const fleet = [
    { id: "AGV-07", status: "running", route: "拣选区 → 缓存位", path: "route-agv-07", offset: 0.08, distance: 42.8, speed: 1.6, eta: 18 },
    { id: "AGV-12", status: "idle", route: "充电位 C2", point: [690, 150], distance: 0, speed: 0, eta: 0 },
    { id: "AGV-03", status: "running", route: "入库口 → 高位库", path: "route-agv-03", offset: 0.54, distance: 31.5, speed: 1.3, eta: 25 },
    { id: "AGV-09", status: "blocked", route: "通道 A3 等待放行", path: "route-agv-09", offset: 0.47, distance: 18.2, speed: 0.2, eta: 46 },
    { id: "AGV-15", status: "running", route: "返程 → 装配区", path: "route-agv-15", offset: 0.34, distance: 67.4, speed: 1.8, eta: 38 },
    { id: "AGV-18", status: "maintenance", route: "维护区 · 例行检查", point: [665, 372], distance: 0, speed: 0, eta: 0 }
  ];

  const tasks = [
    { id: "TASK-0428", agv: "AGV-07", from: "原料库", to: "缓存区", destination: "D03 月台", priority: "高优先级", state: "running", progress: 68, duration: 108 },
    { id: "TASK-0431", agv: "AGV-03", from: "装配区", to: "质检", destination: "充电位", priority: "", state: "running", progress: 31, duration: 126 },
    { id: "TASK-0433", agv: "AGV-09", from: "拣选 A", to: "出库月台", destination: "A3 通道", priority: "路径阻塞", state: "blocked", progress: 14, duration: 180 },
    { id: "TASK-0435", agv: "", from: "质检", to: "成品缓存", destination: "未分配车辆", priority: "", state: "waiting", progress: 0, duration: 150 },
    { id: "TASK-0436", agv: "AGV-15", from: "出库月台", to: "装配区", destination: "A 区入口", priority: "高优先级", state: "running", progress: 43, duration: 114 },
    { id: "TASK-0438", agv: "", from: "原料库", to: "拣选 A", destination: "等待派车", priority: "", state: "waiting", progress: 0, duration: 120 },
    { id: "TASK-0409", agv: "AGV-12", from: "缓存区", to: "充电位", destination: "C2", priority: "", state: "done", progress: 100, duration: 0 },
    { id: "TASK-0412", agv: "AGV-07", from: "装配区", to: "原料库", destination: "西侧入库口", priority: "", state: "done", progress: 100, duration: 0 }
  ];

  const state = {
    elapsed: INITIAL_SECONDS,
    playing: true,
    speed: 1,
    selectedAgv: "AGV-07",
    selectedTask: "TASK-0428",
    filter: "all",
    layers: { routes: true, equipment: true, events: true },
    lastFrame: performance.now()
  };

  const elements = {
    topClock: document.querySelector("#topClock"),
    mapTime: document.querySelector("#mapTime"),
    simTime: document.querySelector("#simTime"),
    playBtn: document.querySelector("#playBtn"),
    playIcon: document.querySelector("#playIcon"),
    stepBtn: document.querySelector("#stepBtn"),
    resetBtn: document.querySelector("#resetBtn"),
    speedBtn: document.querySelector("#speedBtn"),
    playhead: document.querySelector("#playhead"),
    timelineTrack: document.querySelector("#timelineTrack"),
    fleetList: document.querySelector("#fleetList"),
    taskList: document.querySelector("#taskList"),
    vehicleLayer: document.querySelector("#vehicleLayer"),
    routeLayer: document.querySelector("#routeLayer"),
    equipmentLayer: document.querySelector("#equipmentLayer"),
    eventLayer: document.querySelector("#eventLayer"),
    selectedDistance: document.querySelector("#selectedDistance"),
    selectedSpeed: document.querySelector("#selectedSpeed"),
    selectedEta: document.querySelector("#selectedEta"),
    availability: document.querySelector("#availability"),
    availabilityBar: document.querySelector("#availabilityBar"),
    runningCount: document.querySelector("#runningCount"),
    kpiRunning: document.querySelector("#kpiRunning"),
    kpiWaiting: document.querySelector("#kpiWaiting"),
    kpiIssue: document.querySelector("#kpiIssue"),
    centerBtn: document.querySelector("#centerBtn"),
    fullscreenBtn: document.querySelector("#fullscreenBtn"),
    mapShell: document.querySelector("#mapShell"),
    toast: document.querySelector("#toast")
  };

  const markers = new Map();
  let toastTimer = 0;

  function formatTime(totalSeconds, includeSeconds = true) {
    const safe = ((totalSeconds % TOTAL_SECONDS) + TOTAL_SECONDS) % TOTAL_SECONDS;
    const hours = 9 + Math.floor(safe / 3600);
    const minutes = Math.floor((safe % 3600) / 60);
    const seconds = Math.floor(safe % 60);
    const parts = [String(hours).padStart(2, "0"), String(minutes).padStart(2, "0")];
    if (includeSeconds) parts.push(String(seconds).padStart(2, "0"));
    return parts.join(":");
  }

  function formatElapsed(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    return [h, m, s].map(value => String(value).padStart(2, "0")).join(":");
  }

  function showToast(message) {
    window.clearTimeout(toastTimer);
    elements.toast.textContent = message;
    elements.toast.classList.add("show");
    toastTimer = window.setTimeout(() => elements.toast.classList.remove("show"), 2200);
  }

  function statusLabel(status) {
    return { running: "运行", idle: "待命", blocked: "减速", maintenance: "维护" }[status] || status;
  }

  function renderFleet() {
    elements.fleetList.innerHTML = fleet.map(vehicle => `
      <button class="fleet-row ${vehicle.id === state.selectedAgv ? "active" : ""} ${vehicle.status === "blocked" ? "warn" : ""} ${vehicle.status === "idle" || vehicle.status === "maintenance" ? "idle" : ""}" data-agv="${vehicle.id}">
        <span class="robot-icon" aria-hidden="true"></span>
        <span>
          <span class="fleet-name">${vehicle.id}</span>
          <span class="fleet-sub">${vehicle.route}</span>
        </span>
        <span class="fleet-state">${statusLabel(vehicle.status)}</span>
      </button>
    `).join("");

    elements.fleetList.querySelectorAll("[data-agv]").forEach(button => {
      button.addEventListener("click", () => selectVehicle(button.dataset.agv));
    });
  }

  function taskMatchesFilter(task) {
    if (state.filter === "issue") return task.state === "blocked" || task.state === "waiting";
    if (state.filter === "done") return task.state === "done";
    return task.state !== "done";
  }

  function taskProgress(task) {
    if (task.state !== "running") return task.progress;
    const cycle = ((state.elapsed - INITIAL_SECONDS) / (task.duration * 60) + task.progress / 100) % 1;
    return Math.max(1, Math.round(((cycle + 1) % 1) * 100));
  }

  function taskRemaining(task, progress) {
    if (task.state === "blocked") return "等待放行";
    if (task.state === "waiting") return `预计 ${formatTime(state.elapsed + 300, false)}`;
    if (task.state === "done") return "已完成";
    return `剩余 ${String(Math.max(1, Math.round(task.duration * (100 - progress) / 100))).padStart(2, "0")} 分`;
  }

  function renderTasks() {
    const visible = tasks.filter(taskMatchesFilter);
    if (!visible.length) {
      elements.taskList.innerHTML = '<div class="empty-state">当前筛选条件下没有任务</div>';
      return;
    }

    elements.taskList.innerHTML = visible.map(task => {
      const progress = taskProgress(task);
      const priority = task.priority
        ? `<span class="task-priority ${task.state === "blocked" ? "danger" : ""}">${task.priority}</span>`
        : "";
      return `
        <button class="task-item ${task.state === "blocked" ? "blocked" : ""} ${task.id === state.selectedTask ? "active" : ""}" data-task="${task.id}">
          <span class="task-top"><span class="task-id">${task.id}</span>${priority}</span>
          <span class="task-route"><span>${task.from}</span><i></i><span>${task.to}</span><i></i><span>${task.destination}</span></span>
          <span class="task-progress"><i data-progress="${task.id}" style="width:${progress}%"></i></span>
          <span class="task-foot"><span data-task-meta="${task.id}">${task.agv || "未分配车辆"} · ${progress}%</span><span data-task-remaining="${task.id}">${taskRemaining(task, progress)}</span></span>
        </button>
      `;
    }).join("");

    elements.taskList.querySelectorAll("[data-task]").forEach(button => {
      button.addEventListener("click", () => selectTask(button.dataset.task));
    });
  }

  function updateTaskProgress() {
    tasks.forEach(task => {
      const progress = taskProgress(task);
      const bar = document.querySelector(`[data-progress="${task.id}"]`);
      const meta = document.querySelector(`[data-task-meta="${task.id}"]`);
      const remaining = document.querySelector(`[data-task-remaining="${task.id}"]`);
      if (bar) bar.style.width = `${progress}%`;
      if (meta) meta.textContent = `${task.agv || "未分配车辆"} · ${progress}%`;
      if (remaining) remaining.textContent = taskRemaining(task, progress);
    });
  }

  function createMarker(vehicle) {
    const group = document.createElementNS(SVG_NS, "g");
    group.setAttribute("class", "vehicle-marker");
    group.setAttribute("data-marker", vehicle.id);
    group.setAttribute("role", "button");
    group.setAttribute("tabindex", "0");
    group.setAttribute("aria-label", `${vehicle.id}，${statusLabel(vehicle.status)}，${vehicle.route}`);
    group.innerHTML = `
      <rect x="-11" y="-7" width="22" height="14" rx="2" class="marker-body"></rect>
      <circle cx="7" cy="0" r="2" class="marker-light"></circle>
      <path d="M-7 7v4M7 7v4" fill="none" stroke="currentColor" stroke-opacity=".45"></path>
      <text x="0" y="-13" text-anchor="middle" class="marker-label">${vehicle.id}</text>
    `;
    group.addEventListener("click", () => selectVehicle(vehicle.id));
    group.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        selectVehicle(vehicle.id);
      }
    });
    elements.vehicleLayer.appendChild(group);
    markers.set(vehicle.id, group);
  }

  function createMarkers() {
    elements.vehicleLayer.innerHTML = "";
    markers.clear();
    fleet.forEach(createMarker);
  }

  function routeProgress(vehicle) {
    if (vehicle.status === "blocked") return 0.5;
    if (vehicle.status === "idle" || vehicle.status === "maintenance") return vehicle.offset || 0;
    return ((state.elapsed - INITIAL_SECONDS) / 260 + vehicle.offset) % 1;
  }

  function updateVehiclePositions() {
    fleet.forEach(vehicle => {
      const marker = markers.get(vehicle.id);
      if (!marker) return;
      let x = vehicle.point ? vehicle.point[0] : 164;
      let y = vehicle.point ? vehicle.point[1] : 100;
      if (vehicle.path) {
        const path = document.getElementById(vehicle.path);
        if (path) {
          const length = path.getTotalLength();
          const point = path.getPointAtLength(routeProgress(vehicle) * length);
          x = point.x;
          y = point.y;
        }
      }
      marker.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
      marker.classList.toggle("is-selected", vehicle.id === state.selectedAgv);
      marker.classList.toggle("is-blocked", vehicle.status === "blocked");
      marker.classList.toggle("is-idle", vehicle.status === "idle" || vehicle.status === "maintenance");
    });
  }

  function updateSelectedRoute() {
    document.querySelectorAll(".vehicle-route").forEach(route => route.classList.remove("is-selected"));
    const vehicle = fleet.find(item => item.id === state.selectedAgv);
    if (vehicle?.path) document.getElementById(vehicle.path)?.classList.add("is-selected");
  }

  function selectVehicle(id) {
    const vehicle = fleet.find(item => item.id === id);
    if (!vehicle) return;
    state.selectedAgv = id;
    const relatedTask = tasks.find(task => task.agv === id && task.state !== "done");
    if (relatedTask) state.selectedTask = relatedTask.id;
    renderFleet();
    renderTasks();
    updateVehiclePositions();
    updateSelectedRoute();
    elements.selectedDistance.textContent = `${vehicle.distance.toFixed(1)} m`;
    elements.selectedSpeed.textContent = `${vehicle.speed.toFixed(1)} m/s`;
    elements.selectedEta.textContent = vehicle.eta ? `${vehicle.eta} s` : "—";
  }

  function selectTask(id) {
    const task = tasks.find(item => item.id === id);
    if (!task) return;
    state.selectedTask = id;
    if (task.agv) {
      selectVehicle(task.agv);
    } else {
      renderTasks();
      showToast(`${task.id} 尚未分配车辆`);
    }
  }

  function updateSummary() {
    const running = tasks.filter(task => task.state === "running").length;
    const waiting = tasks.filter(task => task.state === "waiting").length;
    const issue = tasks.filter(task => task.state === "blocked").length;
    const online = fleet.filter(vehicle => vehicle.status !== "maintenance").length;
    const availability = Math.round(online / fleet.length * 100);
    elements.kpiRunning.textContent = String(running);
    elements.kpiWaiting.textContent = String(waiting);
    elements.kpiIssue.textContent = String(issue);
    elements.runningCount.textContent = String(fleet.filter(vehicle => vehicle.status === "running").length);
    elements.availability.textContent = `${availability}%`;
    elements.availabilityBar.style.width = `${availability}%`;
  }

  function updateClock() {
    const clock = formatTime(state.elapsed);
    const percent = Math.min(100, state.elapsed / TOTAL_SECONDS * 100);
    elements.topClock.textContent = clock;
    elements.mapTime.textContent = clock.slice(0, 5);
    elements.simTime.textContent = formatElapsed(state.elapsed);
    elements.playhead.style.left = `${percent}%`;
    elements.timelineTrack.setAttribute("aria-valuenow", percent.toFixed(1));
  }

  function setPlaying(playing) {
    state.playing = playing;
    elements.playIcon.textContent = playing ? "Ⅱ" : "▶";
    const label = playing ? "暂停仿真" : "继续仿真";
    elements.playBtn.setAttribute("aria-label", label);
    elements.playBtn.setAttribute("title", label);
  }

  function seekTo(percent) {
    state.elapsed = Math.max(0, Math.min(TOTAL_SECONDS, percent / 100 * TOTAL_SECONDS));
    updateClock();
    updateVehiclePositions();
    updateTaskProgress();
  }

  function tick(now) {
    const delta = Math.min(250, now - state.lastFrame);
    state.lastFrame = now;
    if (state.playing) {
      state.elapsed += delta / 1000 * SIMULATION_RATE * state.speed;
      if (state.elapsed >= TOTAL_SECONDS) {
        state.elapsed = TOTAL_SECONDS;
        setPlaying(false);
        showToast("本轮仿真已结束，可点击重置重新播放");
      }
    }
    updateClock();
    updateVehiclePositions();
    updateTaskProgress();
    window.requestAnimationFrame(tick);
  }

  function focusSelectedVehicle() {
    const vehicle = fleet.find(item => item.id === state.selectedAgv);
    if (!vehicle) return;
    selectVehicle(vehicle.id);
    const marker = markers.get(vehicle.id);
    if (marker) {
      marker.classList.remove("is-focused");
      window.requestAnimationFrame(() => marker.classList.add("is-focused"));
      window.setTimeout(() => marker.classList.remove("is-focused"), 900);
    }
    elements.mapShell.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
    showToast(`已定位 ${vehicle.id} · ${vehicle.route}`);
  }

  function updateFullscreenControl() {
    const active = document.fullscreenElement === elements.mapShell;
    elements.fullscreenBtn.setAttribute("aria-label", active ? "退出全屏" : "全屏查看地图");
    elements.fullscreenBtn.setAttribute("title", active ? "退出全屏" : "全屏查看地图");
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await elements.mapShell.requestFullscreen();
      }
    } catch {
      showToast("当前浏览器未允许全屏，可使用浏览器缩放查看");
    }
  }

  function bindControls() {
    elements.playBtn.addEventListener("click", () => {
      if (!state.playing && state.elapsed >= TOTAL_SECONDS) state.elapsed = 0;
      setPlaying(!state.playing);
    });

    elements.stepBtn.addEventListener("click", () => {
      state.elapsed = Math.min(TOTAL_SECONDS, state.elapsed + 60);
      if (state.elapsed >= TOTAL_SECONDS) setPlaying(false);
      updateClock();
      updateVehiclePositions();
      updateTaskProgress();
      showToast("仿真时间已前进 1 分钟");
    });

    elements.resetBtn.addEventListener("click", () => {
      state.elapsed = INITIAL_SECONDS;
      setPlaying(false);
      updateClock();
      updateVehiclePositions();
      updateTaskProgress();
      showToast("已回到 09:42:18 初始快照");
    });

    elements.speedBtn.addEventListener("click", () => {
      const current = SPEEDS.indexOf(state.speed);
      state.speed = SPEEDS[(current + 1) % SPEEDS.length];
      elements.speedBtn.textContent = `${state.speed.toFixed(1)}x`;
      elements.speedBtn.setAttribute("aria-label", `当前仿真速度 ${state.speed} 倍，点击切换`);
      showToast(`仿真速度 ${state.speed}x`);
    });

    document.querySelectorAll("[data-filter]").forEach(button => {
      button.addEventListener("click", () => {
        state.filter = button.dataset.filter;
        document.querySelectorAll("[data-filter]").forEach(tab => {
          const active = tab === button;
          tab.classList.toggle("active", active);
          tab.setAttribute("aria-selected", String(active));
        });
        renderTasks();
      });
    });

    const layerElements = {
      routes: elements.routeLayer,
      equipment: elements.equipmentLayer,
      events: elements.eventLayer
    };
    document.querySelectorAll("[data-layer]").forEach(button => {
      const layer = button.dataset.layer;
      button.setAttribute("aria-pressed", String(state.layers[layer]));
      button.addEventListener("click", () => {
        state.layers[layer] = !state.layers[layer];
        button.classList.toggle("active", state.layers[layer]);
        button.setAttribute("aria-pressed", String(state.layers[layer]));
        layerElements[layer].classList.toggle("is-hidden", !state.layers[layer]);
      });
    });

    document.querySelectorAll("[data-seek]").forEach(button => {
      button.addEventListener("click", event => {
        event.stopPropagation();
        seekTo(Number(button.dataset.seek));
        showToast(`已定位：${button.title}`);
      });
    });

    elements.timelineTrack.addEventListener("click", event => {
      if (event.target.closest("[data-seek]")) return;
      const rect = elements.timelineTrack.getBoundingClientRect();
      const percent = Math.max(0, Math.min(100, (event.clientX - rect.left) / rect.width * 100));
      seekTo(percent);
    });

    document.querySelectorAll("[data-nav]").forEach(button => {
      button.addEventListener("click", () => {
        const view = button.dataset.nav;
        document.querySelectorAll("[data-nav]").forEach(item => {
          const active = item === button;
          item.classList.toggle("active", active);
          if (active) item.setAttribute("aria-current", "page");
          else item.removeAttribute("aria-current");
        });
        window.dispatchEvent(new CustomEvent("app:view", { detail: { view } }));
      });
    });

    elements.centerBtn.addEventListener("click", focusSelectedVehicle);
    elements.fullscreenBtn.addEventListener("click", toggleFullscreen);
    document.addEventListener("fullscreenchange", updateFullscreenControl);
  }

  function init() {
    elements.timelineTrack.setAttribute("role", "slider");
    elements.timelineTrack.setAttribute("tabindex", "0");
    elements.timelineTrack.setAttribute("aria-label", "仿真时间轴");
    elements.timelineTrack.setAttribute("aria-valuemin", "0");
    elements.timelineTrack.setAttribute("aria-valuemax", "100");
    elements.timelineTrack.setAttribute("aria-valuenow", "17.6");
    elements.timelineTrack.addEventListener("keydown", event => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const direction = event.key === "ArrowRight" ? 1 : -1;
      seekTo(state.elapsed / TOTAL_SECONDS * 100 + direction);
    });

    createMarkers();
    updateSummary();
    renderFleet();
    renderTasks();
    selectVehicle(state.selectedAgv);
    updateClock();
    setPlaying(true);
    updateFullscreenControl();
    bindControls();
    state.lastFrame = performance.now();
    window.requestAnimationFrame(tick);
  }

  init();
})();

