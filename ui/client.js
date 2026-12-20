function boot() {
  const prefix = "qurel.chat.v1.";
  const read = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem(prefix + key)) ?? fallback;
    } catch {
      return fallback;
    }
  };
  const save = (key, value) => {
    try {
      localStorage.setItem(prefix + key, JSON.stringify(value));
    } catch {
      toast("Не удалось сохранить. Проверь свободное место.");
    }
  };
  const native = (action) => window.ipc?.postMessage(action);
  const host = document.createElement("div");
  document.documentElement.append(host);
  const root = host.attachShadow({ mode: "closed" });
  function el(parent, tag, text, cls) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (cls) node.className = cls;
    parent.append(node);
    return node;
  }
  el(root, "style", css);
  const bar = el(root, "nav"),
    panel = el(root, "aside"),
    menu = el(root, "menu"),
    tip = el(root, "div", "", "tip"),
    notice = el(root, "output");
  panel.hidden = menu.hidden = tip.hidden = notice.hidden = true;
  let toastTimer;
  function toast(text) {
    notice.textContent = text;
    notice.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (notice.hidden = true), 4500);
  }
  function button(parent, text, click, cls) {
    const b = el(parent, "button", text, cls);
    b.onclick = click;
    return b;
  }
  function icon(parent, id, title, click) {
    const b = button(parent, "", click);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    for (const [tag, attrs] of icons[id]) {
      const node = document.createElementNS(svg.namespaceURI, tag);
      for (const [name, value] of Object.entries(attrs))
        node.setAttribute(name, value);
      svg.append(node);
    }
    b.append(svg);
    b.setAttribute("aria-label", title);
    b.title = title;
    return b;
  }
  function field(parent, label, value, change, multi = false) {
    const wrap = el(parent, "label", label);
    const input = el(wrap, multi ? "textarea" : "input");
    input.value = value ?? "";
    input.oninput = () => change(input.value);
    return input;
  }
  function select(parent, label, values, value, change) {
    const wrap = el(parent, "label", label),
      input = el(wrap, "select");
    for (const item of values) input.add(new Option(item, item));
    input.value = value;
    input.onchange = () => change(input.value);
    return input;
  }
  function check(parent, label, value, change) {
    const wrap = el(parent, "label"),
      input = el(wrap, "input");
    input.type = "checkbox";
    input.checked = value;
    input.onchange = () => change(input.checked);
    wrap.append(" " + label);
  }
  const tools = {
    mode: [
      "gauge",
      "Режим работы",
      "Определяет задержку сна свёрнутого окна, анимации и частоту фоновых проверок.",
    ],
    pin: [
      "pin",
      "Поверх окон",
      "Закрепляет окно ChatGPT поверх других приложений. Повторное нажатие снимает закрепление.",
    ],
    quick: [
      "zap",
      "Запрос",
      "Проверь текст, сравни сжатую версию и восстанови локальный черновик этого чата.",
    ],
    projects: [
      "folder-open",
      "Проекты",
      "Храни требования, планы и правила проекта. Собери контекст нужной длины перед переходом в новый чат.",
    ],
    prompts: [
      "library",
      "Шаблоны",
      "Выбери категорию, язык и опиши идею. Вставка переносит подготовленный запрос в редактор для проверки.",
    ],
    build: [
      "blocks",
      "Конструктор ТЗ",
      "Опиши результат обычными словами, укажи ограничения и проверки. Для ошибок выбери сценарий исправления.",
    ],
    stats: [
      "chart-no-axes-column",
      "Лимиты",
      "Сверяй локальную историю с показателями аккаунта. Счётчик текста приблизительный и не включает вложения и ответ.",
    ],
    settings: [
      "settings",
      "Настройки",
      "Настрой клавиши, профиль, масштаб, оформление, обновления и очистку кеша.",
    ],
    hide: [
      "panel-right-close",
      "Свернуть панель",
      "Оставляет одну кнопку для возврата инструментов. Клавишу возврата можно выбрать в настройках.",
    ],
  };
  const modes = {
    Экономный:
      "Сон через 1 мин после сворачивания, анимации отключены, проверка активности каждые 5 с.",
    Баланс:
      "Сон через 5 мин после сворачивания, короткие анимации, проверка каждые 2 с.",
    Быстрый: "Без сна, каталог готовится заранее, проверка каждую секунду.",
  };
  const cfg = read("settings", {});
  const set = (key, value) => {
    cfg[key] = value;
    save("settings", cfg);
  };
  const mode = () => cfg.mode || "Баланс";
  let current = "",
    drag = "",
    templates;
  const order = () =>
    [...new Set([...(cfg.order || []), ...Object.keys(tools)])].filter(
      (k) => tools[k],
    );
  function move(key, to) {
    const list = order();
    list.splice(list.indexOf(key), 1);
    list.splice(Math.max(0, to), 0, key);
    set("order", list);
    render();
  }
  function theme() {
    host.classList.toggle(
      "dark",
      cfg.theme === "Тёмная" ||
        ((!cfg.theme || cfg.theme === "Системная") &&
          matchMedia("(prefers-color-scheme:dark)").matches),
    );
    host.classList.toggle("left", !!cfg.left);
    host.classList.toggle(
      "motion",
      mode() !== "Экономный" &&
        !cfg.still &&
        !matchMedia("(prefers-reduced-motion:reduce)").matches,
    );
  }
  function render() {
    theme();
    bar.replaceChildren();
    if (mode() === "Быстрый") templates ??= catalog();
    for (const key of cfg.hidden ? ["hide"] : order()) {
      const [id, title, help] = tools[key];
      const b = icon(bar, id, cfg.hidden ? "Развернуть" : title, () =>
        activate(key),
      );
      if (key === "mode") {
        b.className = "mode";
        el(
          b,
          "div",
          { Баланс: "Баланс", Экономный: "Эко", Быстрый: "Быстро" }[mode()],
        );
      }
      b.classList.toggle(
        "active",
        key === current || (key === "pin" && !!cfg.pin),
      );
      b.draggable = !cfg.hidden;
      b.ondragstart = () => (drag = key);
      b.ondragend = () => (drag = "");
      b.ondragover = (e) => {
        if (drag) e.preventDefault();
      };
      b.ondrop = (e) => {
        if (drag) {
          e.preventDefault();
          move(drag, order().indexOf(key));
          drag = "";
        }
      };
      b.onmouseenter = () => {
        if (!menu.hidden || !panel.hidden) return;
        tip.textContent = cfg.hidden
          ? "Развернуть"
          : title + " · " + (key === "mode" ? modes[mode()] : help);
        tip.hidden = false;
        tip.style.top =
          Math.max(
            0,
            Math.min(
              innerHeight - tip.offsetHeight,
              b.getBoundingClientRect().top,
            ),
          ) + "px";
      };
      b.onmouseleave = () => (tip.hidden = true);
      b.oncontextmenu = (e) => {
        e.preventDefault();
        tip.hidden = true;
        menu.replaceChildren();
        menu.hidden = false;
        const item = (text, fn) =>
          button(menu, text, () => {
            menu.hidden = true;
            fn();
          });
        item("Подробное объяснение", () =>
          open(title, () => {
            el(panel, "p", help);
            el(
              panel,
              "p",
              "Перетащи значок мышью или измени порядок через меню.",
            );
            button(panel, "Открыть", () => activate(key));
          }),
        );
        item("Переместить выше", () => move(key, order().indexOf(key) - 1));
        item("Переместить ниже", () => move(key, order().indexOf(key) + 1));
        item(cfg.left ? "Панель справа" : "Панель слева", () => {
          set("left", !cfg.left);
          render();
        });
        item("Сбросить порядок", () => {
          set("order", []);
          render();
        });
        menu.style.left =
          Math.max(0, Math.min(innerWidth - menu.offsetWidth, e.clientX)) +
          "px";
        menu.style.top =
          Math.max(0, Math.min(innerHeight - menu.offsetHeight, e.clientY)) +
          "px";
      };
    }
    if (!cfg.hidden) el(bar, "small", "", "tokens");
  }
  function close() {
    panel.hidden = true;
    menu.hidden = true;
    current = "";
    render();
  }
  function open(title, body) {
    panel.replaceChildren();
    panel.hidden = false;
    tip.hidden = true;
    panel.scrollTop = 0;
    const header = el(panel, "header");
    el(header, "h2", title);
    icon(header, "x", "Закрыть", close);
    body();
    render();
  }
  function activate(key) {
    tip.hidden = true;
    if (key === "pin") {
      set("pin", !cfg.pin);
      native(cfg.pin ? "pin" : "unpin");
      render();
      return;
    }
    if (key === "hide") {
      set("hidden", !cfg.hidden);
      close();
      return;
    }
    if (current === key) return close();
    current = key;
    refresh();
  }
  function refresh() {
    open(tools[current][1], pages[current]);
  }
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (e.target !== host) menu.hidden = true;
    },
    true,
  );
  root.addEventListener("pointerdown", (e) => {
    if (!menu.contains(e.target)) menu.hidden = true;
  });
  function editor() {
    return document.querySelector(
      "#prompt-textarea,[contenteditable=true][role=textbox],textarea[name=prompt-textarea]",
    );
  }
  function text() {
    const ed = editor();
    return ed?.value ?? ed?.innerText ?? "";
  }
  function tokens(t) {
    return Math.ceil(
      (t.match(/[а-яё]/gi) || []).length * 0.32 + t.length * 0.27,
    );
  }
  function insert(value, replace = false) {
    const ed = editor();
    if (!ed || !value) return toast("Открой чат и проверь текст");
    ed.focus();
    if (ed.isContentEditable) {
      const range = document.createRange();
      range.selectNodeContents(ed);
      if (!replace) range.collapse(false);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    } else ed.setSelectionRange(replace ? 0 : ed.value.length, ed.value.length);
    if (
      document.execCommand(
        "insertText",
        false,
        (!replace && text().trim() ? "\n" : "") + value,
      )
    )
      close();
    else toast("Вставка недоступна. Используй копирование.");
  }
  function result(parent, value) {
    const out = field(parent, "Предпросмотр", value, () => {}, true);
    out.rows = 7;
    button(parent, "Копировать", async () => {
      try {
        await navigator.clipboard.writeText(out.value);
        toast("Скопировано");
      } catch {
        out.select();
        toast("Нажми Ctrl+C");
      }
    });
    button(parent, "Вставить", () => insert(out.value), "primary");
  }
  const projects = read("projects", [{ name: "Мой проект", tasks: [] }]);
  const project = () => projects[cfg.project] || projects[0];
  const persist = () => save("projects", projects);
  const profiles = read("profiles", {
    Вайбкодинг:
      "Сам выбери технологии, реализуй задачу и проверь результат. Объясни простыми словами.",
    Дизайн: "Проверь композицию, адаптивность и доступность.",
    Исследования: "Приложи источники и укажи неопределённость.",
    Экономия: "Дай краткий ответ без повторов.",
    Обычный: "",
  });
  function profile() {
    return project().profile || "Вайбкодинг";
  }
  function instructions() {
    return [profiles[profile()], cfg.rules, project().rules]
      .filter(Boolean)
      .join("\n");
  }
  function chooseProject() {
    select(
      panel,
      "Проект",
      projects.map((p) => p.name),
      project().name,
      (name) => {
        set(
          "project",
          projects.findIndex((p) => p.name === name),
        );
        refresh();
      },
    );
    select(panel, "Профиль", Object.keys(profiles), profile(), (name) => {
      project().profile = name;
      persist();
      refresh();
    });
  }
  function context(level) {
    const p = project();
    return [
      p.name,
      p.repo,
      p.idea,
      p.next,
      level > 0 ? p.done : "",
      level > 0 ? p.decisions : "",
      level > 1 ? p.notes : "",
      level > 1
        ? p.tasks.map((t) => (t.done ? "✓ " : "• ") + t.name).join("\n")
        : "",
      instructions(),
    ]
      .filter(Boolean)
      .join("\n\n");
  }
  function projectsPage() {
    chooseProject();
    button(panel, "Новый проект", () => {
      projects.push({ name: "Проект " + (projects.length + 1), tasks: [] });
      set("project", projects.length - 1);
      persist();
      refresh();
    });
    const p = project();
    for (const [key, label] of Object.entries({
      name: "Название",
      repo: "GitHub",
      idea: "Цель и требования",
      next: "Следующая задача",
      done: "Что уже работает",
      decisions: "Принятые решения",
      notes: "Подробности и проблемы",
      rules: "Правила проекта",
    })) {
      field(
        panel,
        label,
        p[key],
        (v) => {
          p[key] = v;
          persist();
        },
        !["name", "repo"].includes(key),
      );
    }
    el(panel, "h3", "Перенести в новый чат");
    const preview = el(panel, "div");
    ["Кратко", "Стандарт", "Полностью"].forEach((name, i) =>
      button(panel, name, () => {
        preview.replaceChildren();
        result(preview, context(i));
      }),
    );
    el(panel, "h3", "План обновлений");
    const task = field(panel, "Новая задача", "", () => {});
    const priority = select(
      panel,
      "Приоритет",
      ["Высокий", "Средний", "Низкий"],
      "Средний",
      () => {},
    );
    button(panel, "Добавить", () => {
      if (task.value.trim()) {
        p.tasks.push({
          name: task.value,
          priority: priority.value,
          selected: true,
        });
        persist();
        refresh();
      }
    });
    for (const t of p.tasks) {
      const card = el(panel, "section");
      field(card, t.priority, t.name, (v) => {
        t.name = v;
        persist();
      });
      check(card, "Включить в ТЗ", t.selected, (v) => {
        t.selected = v;
        persist();
      });
      check(card, "Готово", t.done, (v) => {
        t.done = v;
        persist();
      });
      button(card, "Удалить", () => {
        p.tasks.splice(p.tasks.indexOf(t), 1);
        persist();
        refresh();
      });
    }
    button(panel, "Сформировать задание", () =>
      result(
        panel,
        context(1) +
          "\nВыполни выбранные задачи и проверь каждую:\n" +
          p.tasks
            .filter((t) => t.selected && !t.done)
            .map((t) => t.priority + " — " + t.name)
            .join("\n"),
      ),
    );
    button(panel, "Собрать исходники", filesPage);
  }
  function filesPage() {
    open("Исходники", () => {
      el(
        panel,
        "p",
        "Выбери папку. Только текстовые файлы до 128 КиБ каждый. Проверь содержимое перед вставкой.",
      );
      const input = el(panel, "input");
      input.type = "file";
      input.webkitdirectory = true;
      const list = el(panel, "div");
      input.onchange = () => {
        list.replaceChildren();
        const files = Array.from(input.files).filter(
          (f) =>
            f.size <= 131072 &&
            !/(^|\/)(\.|node_modules\/|target\/|dist\/|build\/|vendor\/)|secret|password|credential|token|private.key/i.test(
              f.webkitRelativePath,
            ) &&
            /\.(js|ts|jsx|tsx|rs|py|html|css|md|kt|java|swift|dart|go|cpp|cs|toml|vue|svelte)$/i.test(
              f.name,
            ),
        );
        const selected = new Set();
        el(
          list,
          "p",
          files.length + " доступно. Файлы с ключами могут попасть в выборку.",
        );
        const out = el(list, "div");
        button(list, "Собрать выбранное", async () => {
          if ([...selected].reduce((sum, f) => sum + f.size, 0) > 500000)
            return toast("Выбери до 500 КБ");
          const value = (
            await Promise.all(
              [...selected].map(
                async (f) =>
                  "--- " + f.webkitRelativePath + "\n" + (await f.text()),
              ),
            )
          ).join("\n");
          out.replaceChildren();
          el(out, "p", "≈ " + tokens(value) + " токенов");
          result(out, value);
        });
        for (const f of files)
          check(list, f.webkitRelativePath, false, (v) =>
            v ? selected.add(f) : selected.delete(f),
          );
      };
    });
  }
  function promptsPage() {
    chooseProject();
    templates ??= catalog();
    const custom = read("custom", []),
      all = [...custom, ...templates];
    const favorites = read("favorites", []);
    const category = select(
      panel,
      "Категория",
      ["Все", "Избранное", ...new Set(all.map((t) => t.category))],
      cfg.category || "Все",
      (v) => {
        set("category", v);
        draw();
      },
    );
    const search = field(panel, "Поиск", "", () => draw());
    const lang = select(panel, "Язык", ["RU", "EN"], cfg.lang || "RU", (v) => {
      set("lang", v);
      draw();
    });
    const idea = field(panel, "Что требуется?", project().idea, () => {}, true);
    const list = el(panel, "div");
    function draw() {
      list.replaceChildren();
      all
        .filter(
          (t) =>
            (category.value === "Все" ||
              category.value === t.category ||
              (category.value === "Избранное" && favorites.includes(t.name))) &&
            [t.name, t.description, t.ru, t.en]
              .join(" ")
              .toLowerCase()
              .includes(search.value.toLowerCase()),
        )
        .forEach((t) => {
          const card = el(list, "section");
          button(card, favorites.includes(t.name) ? "★" : "☆", () => {
            const i = favorites.indexOf(t.name);
            if (i < 0) favorites.push(t.name);
            else favorites.splice(i, 1);
            save("favorites", favorites);
            draw();
          });
          el(card, "strong", t.name);
          el(card, "p", t.description);
          button(card, "Подготовить", () => {
            const value = (lang.value === "EN" ? t.en : t.ru) || t.ru;
            result(
              card,
              value.replaceAll("{idea}", () => idea.value),
            );
          });
        });
    }
    const add = el(panel, "details");
    el(add, "summary", "Свой шаблон");
    const name = field(add, "Название", "", () => {}),
      ru = field(add, "Текст с {idea}", "", () => {}, true),
      en = field(add, "EN (необязательно)", "", () => {}, true);
    button(add, "Сохранить", () => {
      if (name.value && ru.value) {
        custom.push({
          name: name.value,
          category: "Свои",
          ru: ru.value,
          en: en.value,
        });
        save("custom", custom);
        set("category", "Свои");
        refresh();
      }
    });
    panel.append(list);
    draw();
  }
  function buildPage() {
    chooseProject();
    const scenario = select(
      panel,
      "Сценарий",
      [
        "Создать",
        "Доработать",
        "Исправить ошибку",
        "Изменить дизайн",
        "Оптимизировать",
        "Проверить",
        "Подготовить релиз",
      ],
      cfg.scenario || "Создать",
      (v) => {
        set("scenario", v);
        refresh();
      },
    );
    const platform = select(
      panel,
      "Платформа",
      [
        "Windows",
        "Android",
        "iOS",
        "Сайт для ПК",
        "Мобильный сайт",
        "Адаптивный сайт",
      ],
      project().platform || "Windows",
      (v) => {
        project().platform = v;
        persist();
      },
    );
    const data = {};
    const labels =
      scenario.value === "Исправить ошибку"
        ? ["Что сделал", "Ожидаемый результат", "Что произошло", "Текст ошибки"]
        : ["Идея", "Как это должно работать", "Оформление", "Ограничения"];
    for (const label of labels)
      data[label] = field(
        panel,
        label,
        label === "Идея" ? project().idea : "",
        () => {},
        true,
      );
    const checks = [];
    for (const task of [
      "Проверь запуск и основные сценарии",
      "Сохрани данные и настройки",
      "Проверь потребление ресурсов",
      "Собери готовый пакет",
      "Опубликуй релиз на GitHub",
    ]) {
      const active = checks.length < 2;
      if (active) checks.push(task);
      check(panel, task, active, (v) =>
        v ? checks.push(task) : checks.splice(checks.indexOf(task), 1),
      );
    }
    const out = el(panel, "div");
    button(
      panel,
      "Сформировать ТЗ",
      () => {
        templates ??= catalog();
        const advice =
          templates
            .find((t) => t.category === platform.value)
            ?.ru.split(". ")[1] || "Проверь мобильную и настольную версии";
        out.replaceChildren();
        result(
          out,
          [
            scenario.value + " · " + platform.value,
            project().repo,
            ...labels
              .filter((k) => data[k].value)
              .map((k) => k + ": " + data[k].value),
            advice,
            ...checks,
            instructions(),
          ]
            .filter(Boolean)
            .join("\n"),
        );
      },
      "primary",
    );
  }
  function compact(value) {
    return value
      .split(/(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$))/g)
      .map((part, i) =>
        i % 2
          ? part
          : part
              .replace(/([^\n]*)(\n|$)/g, (line, body, end) =>
                /^(\s|[-*#>])/.test(body) || body.includes("`")
                  ? line
                  : body.replace(/ {2,}(?=\S)/g, " ") + end,
              )
              .replace(/\n{3,}/g, "\n\n"),
      )
      .join("");
  }
  function issues(value) {
    const lines = value
      .split(/\n+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 25);
    const flags = [];
    if (lines.length !== new Set(lines).size)
      flags.push("Есть повторяющиеся строки");
    if (/\{idea\}|\[вставьте|\{\{[^}]+\}\}/i.test(value))
      flags.push("Есть незаполненные поля");
    if (tokens(value) > 8000) flags.push("Длинный запрос, проверь объём");
    return flags;
  }
  const draftKey = () => "draft:" + location.pathname;
  function quickPage() {
    const source = text();
    const value = field(panel, "Исходный текст", source, () => {}, true);
    value.rows = 6;
    const out = el(panel, "div");
    button(panel, "Проверить и сжать", () => {
      const next = compact(value.value);
      out.replaceChildren();
      el(
        out,
        "p",
        issues(value.value).join(" · ") || "Явных повторов и пустых полей нет",
      );
      el(
        out,
        "p",
        "≈ " +
          tokens(value.value) +
          " → " +
          tokens(next) +
          " токенов. Блоки кода с ограждением сохранены.",
      );
      const preview = field(out, "После обработки", next, () => {}, true);
      preview.rows = 7;
      button(out, "Применить", () => {
        if (text() !== source)
          return toast("Текст чата изменился. Открой панель заново.");
        insert(preview.value, true);
      });
      button(out, "Отмена", close);
    });
    const draft = temporary() ? "" : read(draftKey(), "");
    if (draft) {
      el(panel, "h3", "Последний черновик");
      result(panel, draft);
      button(panel, "Удалить черновик", () => {
        save(draftKey(), "");
        refresh();
      });
    }
  }
  const quotaNames = [
    "Codex · 5 часов",
    "Codex · неделя",
    "ChatGPT · 5 часов",
    "ChatGPT · неделя",
  ];
  function warnings() {
    const result = [];
    for (const name of quotaNames) {
      const samples = read(name, []),
        last = samples.at(-1);
      if (!last || last.reset <= Date.now()) continue;
      const costs = samples
        .slice(1)
        .map((s, i) =>
          s.reset === samples[i].reset && s.count > samples[i].count
            ? (samples[i].left - s.left) / (s.count - samples[i].count)
            : 0,
        )
        .filter((n) => n > 0);
      if (
        costs.length >= 3 &&
        costs.reduce((a, b) => a + b, 0) / costs.length > last.left
      )
        result.push(name + " · остаток ниже среднего расхода по замерам");
      else if (last.left <= 25)
        result.push(
          name +
            " · по замеру осталось ≤ " +
            [5, 10, 25].find((n) => last.left <= n) +
            "%",
        );
    }
    return result;
  }
  function statsPage() {
    const gauges = [
      ...document.querySelectorAll('[role="meter"],meter,[role="progressbar"]'),
    ];
    for (const gauge of gauges) {
      const label = gauge.getAttribute("aria-label") || "";
      if (!/usage|limit|remaining|лимит|остал/i.test(label)) continue;
      const value =
        gauge.getAttribute("aria-valuetext") ||
        gauge.getAttribute("aria-valuenow") ||
        gauge.getAttribute("value");
      if (value) el(panel, "p", "На странице · " + label + " · " + value);
    }
    const usage = read("usage", []);
    el(
      panel,
      "p",
      "Отправки в этом клиенте за 5 ч / 7 дней: " +
        [5, 168]
          .map(
            (h) =>
              usage.filter((e) => Date.now() - e.time < h * 3600000).length,
          )
          .join(" / "),
    );
    el(
      panel,
      "p",
      "Текст сейчас ≈ " +
        tokens(text()) +
        " токенов. Вложения, история и ответ не учтены.",
    );
    el(
      panel,
      "p",
      "Внеси остаток и сброс из аккаунта. После трёх интервалов с расходом сравним остаток со средним на задание. Это оценка по твоим замерам.",
    );
    for (const name of quotaNames) {
      const card = el(panel, "section");
      el(card, "strong", name);
      const samples = read(name, []),
        last = samples.at(-1);
      el(
        card,
        "p",
        last && last.reset > Date.now()
          ? last.left + "% · сброс " + new Date(last.reset).toLocaleString()
          : "Нет актуального замера",
      );
      const left = field(card, "Осталось, %", "", () => {});
      left.type = "number";
      const reset = field(card, "Дата и время сброса", last?.date, () => {});
      reset.type = "datetime-local";
      reset.value = last?.date || "";
      const count = field(
        card,
        "Всего заданий с начала периода",
        last?.count || 0,
        () => {},
      );
      count.type = "number";
      button(card, "Записать замер", () => {
        const time = Date.parse(reset.value);
        if (
          !left.value ||
          +left.value < 0 ||
          +left.value > 100 ||
          !(time > Date.now()) ||
          !count.value ||
          +count.value < 0
        )
          return toast("Проверь процент, время и число заданий");
        samples.push({
          date: reset.value,
          reset: time,
          left: +left.value,
          count: +count.value,
          time: Date.now(),
        });
        save(name, samples.slice(-100));
        refresh();
      });
      const history = el(card, "details");
      el(history, "summary", "Замеры");
      for (const item of samples.slice(-10).reverse())
        el(
          history,
          "p",
          new Date(item.time).toLocaleString() + " · " + item.left + "%",
        );
    }
    for (const warning of warnings()) el(panel, "p", warning);
    for (const entry of usage.slice(-15).reverse())
      el(
        panel,
        "p",
        new Date(entry.time).toLocaleString() +
          " · " +
          entry.model +
          " · ≈ " +
          entry.tokens,
      );
  }
  function settings() {
    chooseProject();
    field(
      panel,
      "Инструкции профиля",
      profiles[profile()],
      (v) => {
        profiles[profile()] = v;
        save("profiles", profiles);
      },
      true,
    );
    const name = field(panel, "Новый профиль", "", () => {});
    button(panel, "Создать профиль", () => {
      const n = name.value.trim();
      if (n && !(n in profiles)) {
        profiles[n] = "";
        save("profiles", profiles);
        project().profile = n;
        persist();
        refresh();
      }
    });
    field(
      panel,
      "Общие правила Codex",
      cfg.rules,
      (v) => set("rules", v),
      true,
    );
    button(panel, "Скачать AGENTS.md", () => {
      const a = el(panel, "a");
      a.download = "AGENTS.md";
      a.href = URL.createObjectURL(
        new Blob([instructions()], { type: "text/plain" }),
      );
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    });
    select(
      panel,
      "Тема панели",
      ["Системная", "Тёмная", "Светлая"],
      cfg.theme || "Системная",
      (v) => {
        set("theme", v);
        theme();
      },
    );
    select(
      panel,
      "Масштаб",
      ["75", "90", "100", "110", "125", "150", "175"],
      cfg.zoom || "100",
      (v) => {
        set("zoom", v);
        native("zoom:" + v);
      },
    );
    select(
      panel,
      "Вызов окна",
      ["Alt+Space", "Ctrl+Shift+Space", "Ctrl+Alt+G", "Alt+G", "off"],
      cfg.key || "Alt+Space",
      (v) => {
        set("key", v);
        native("key:" + v);
      },
    );
    select(
      panel,
      "Панель и инструменты · Ctrl+Shift",
      ["L", "K", "J"],
      cfg.panelKey || "L",
      (v) => set("panelKey", v),
    );
    for (const [key, label, def] of [
      ["restore", "Возвращаться в последний чат", true],
      ["notify", "Сигнал и мигание панели задач", true],
      ["drafts", "Хранить черновики локально", true],
      ["warn", "Проверять перед отправкой", true],
      ["still", "Отключить анимации", false],
      ["left", "Панель слева", false],
      ["auto", "Обновлять при выходе", true],
    ])
      check(panel, label, cfg[key] ?? def, (v) => {
        set(key, v);
        theme();
        if (key === "auto") native("updates:" + (v ? "on" : "off"));
      });
    el(
      panel,
      "p",
      "Проекты и черновики хранятся в профиле сайта на этом ПК. Не записывай сюда секреты.",
    );
    select(
      panel,
      "Очистка дискового кеша",
      ["Вручную", "Еженедельно", "Ежемесячно"],
      cfg.cleanup || "Вручную",
      (v) => {
        set("cleanup", v);
        set("lastClean", Date.now());
      },
    );
    button(panel, "Очистить кеш", () => native("cache"));
    el(panel, "h3", "ChatGPT · 1.0.0");
    button(panel, "Проверить обновления", () => native("updates:manual"));
    button(panel, "Откат при выходе", () => native("rollback"));
    const link = el(panel, "a", "История релизов");
    link.href = "https://github.com/qurel666/chatgpt-portable/releases";
    link.target = "_blank";
    link.style.color = "var(--accent)";
  }
  const pages = {
    quick: quickPage,
    projects: projectsPage,
    prompts: promptsPage,
    build: buildPage,
    stats: statsPage,
    settings,
    mode: () => {
      for (const [key, info] of Object.entries(modes)) {
        const card = el(panel, "section");
        button(
          card,
          key,
          () => {
            set("mode", key);
            refresh();
          },
          key === mode() ? "primary" : "",
        );
        el(card, "p", info);
      }
      el(
        panel,
        "p",
        "При замеченной генерации ответа или воспроизведении медиа сон откладывается.",
      );
    },
  };
  let lastSend = 0,
    pending = null,
    wasBusy = false,
    since = 0,
    asleep = false;
  const temporary = () =>
    new URLSearchParams(location.search).get("temporary-chat") === "true";
  if (
    !temporary() &&
    location.pathname === "/" &&
    !location.search &&
    cfg.restore !== false &&
    !sessionStorage.getItem(prefix + "started")
  ) {
    sessionStorage.setItem(prefix + "started", "1");
    const path = read("last", "");
    if (/^\/c\/[\w-]+$/.test(path)) {
      location.replace(path);
      return;
    }
  }
  sessionStorage.setItem(prefix + "started", "1");
  const busy = () =>
    !!document.querySelector(
      '[data-testid="stop-button"],[data-testid="stop-generating-button"],[data-is-streaming="true"]',
    );
  function sending(e) {
    if (!e.isTrusted || busy() || !text().trim() || Date.now() - lastSend < 600)
      return;
    const value = text(),
      alerts = cfg.warn === false ? [] : [...issues(value), ...warnings()];
    if (alerts.length && !confirm(alerts.join("\n") + "\nОтправить?")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    lastSend = Date.now();
    pending = {
      time: lastSend,
      tokens: tokens(value),
      model:
        document.querySelector('[data-testid="model-switcher-dropdown-button"]')
          ?.innerText || "Модель неизвестна",
      key: draftKey(),
    };
  }
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.ctrlKey && e.shiftKey && e.code === "Key" + (cfg.panelKey || "L")) {
        e.preventDefault();
        activate("hide");
      }
      if (e.key === "Escape" && (!panel.hidden || !menu.hidden)) close();
      if (
        e.key === "Enter" &&
        !e.shiftKey &&
        !e.isComposing &&
        editor()?.contains(e.target)
      )
        sending(e);
    },
    true,
  );
  document.addEventListener(
    "click",
    (e) => {
      if (
        e.target.closest?.(
          '[data-testid="send-button"],#composer-submit-button',
        )
      )
        sending(e);
    },
    true,
  );
  document.addEventListener(
    "input",
    (e) => {
      if (!temporary() && cfg.drafts !== false && editor()?.contains(e.target))
        save(draftKey(), text());
    },
    true,
  );
  window.addEventListener("chat-key-error", () =>
    toast("Сочетание занято. Выбери другое в настройках."),
  );
  let minimized = false;
  window.addEventListener("chat-window", (e) => {
    minimized = e.detail;
    if (!minimized) {
      asleep = false;
      since = 0;
    }
  });
  function tick() {
    const active = busy();
    if (pending && (active || (editor() && !text().trim()))) {
      const history = read("usage", []);
      history.push({
        time: pending.time,
        model: pending.model,
        tokens: pending.tokens,
      });
      save(
        "usage",
        history.filter((e) => Date.now() - e.time < 604800000),
      );
      save(pending.key, "");
      pending = null;
    }
    if (pending && Date.now() - lastSend > 30000) pending = null;
    if (wasBusy && !active && cfg.notify !== false && !document.hasFocus())
      native("notify");
    wasBusy = active;
    if (
      !temporary() &&
      /^\/c\/[\w-]+$/.test(location.pathname) &&
      read("last", "") !== location.pathname
    )
      save("last", location.pathname);
    const meter = bar.querySelector(".tokens");
    if (meter) {
      const n = tokens(text());
      meter.textContent = n
        ? "≈" + (n > 999 ? (n / 1000).toFixed(1) + "k" : n)
        : "";
    }
    if (
      (minimized || document.hidden) &&
      !active &&
      !pending &&
      !document.querySelector(
        '[data-testid*="voice-close"],[role=progressbar]',
      ) &&
      ![...document.querySelectorAll("video,audio")].some((n) => !n.paused)
    ) {
      since ||= Date.now();
      const delay = { Экономный: 60000, Баланс: 300000, Быстрый: Infinity }[
        mode()
      ];
      if (!asleep && Date.now() - since >= delay) {
        native("sleep");
        asleep = true;
      }
    } else {
      since = 0;
      asleep = false;
    }
    setTimeout(tick, { Экономный: 5000, Баланс: 2000, Быстрый: 1000 }[mode()]);
  }
  native("key:" + (cfg.key || "Alt+Space"));
  native("zoom:" + (cfg.zoom || 100));
  if (cfg.pin) native("pin");
  setInterval(() => {
    if (cfg.auto !== false) native("updates:check");
  }, 21600000);
  const days = { Еженедельно: 7, Ежемесячно: 30 }[cfg.cleanup];
  if (days && Date.now() - cfg.lastClean > days * 86400000) {
    native("cache");
    set("lastClean", Date.now());
  }
  render();
  tick();
}
if (document.readyState === "loading")
  document.addEventListener("DOMContentLoaded", boot, { once: true });
else boot();
