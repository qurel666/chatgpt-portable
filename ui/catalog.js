function catalog() {
  const domains = [
    [
      "Windows",
      "Создай портативный EXE, сохрани настройки после обновления и проверь запуск на чистой Windows",
      "Build a portable EXE, preserve settings across upgrades and test on clean Windows",
    ],
    [
      "Android",
      "Подготовь APK, проверь разрешения, поворот экрана, системную кнопку Назад и восстановление после сворачивания",
      "Produce an APK, verify permissions, rotation, system Back and resume",
    ],
    [
      "iOS",
      "Учти Safe Area, Dynamic Type, разрешения и ограничения подписи. Укажи доступные проверки на симуляторе",
      "Account for safe areas, Dynamic Type, permissions and signing. Report simulator coverage",
    ],
    [
      "Сайт для ПК",
      "Проверь навигацию мышью и клавиатурой, широкие экраны, прямые ссылки и перезагрузку страницы",
      "Check mouse and keyboard navigation, wide screens, deep links and page reloads",
    ],
    [
      "Мобильный сайт",
      "Проверь ширины от 320 до 430 px, экранную клавиатуру, жесты и отсутствие горизонтальной прокрутки",
      "Test 320–430 px widths, soft keyboard, gestures and horizontal overflow",
    ],
    [
      "Интерфейс",
      "Покажи основной сценарий, пустые состояния, загрузку и ошибки. Проверь контрастность и фокус",
      "Show the main flow, empty states, loading and errors. Check contrast and focus",
    ],
    [
      "Rust",
      "Проверь обработку ошибок, владение ресурсами, cargo fmt и clippy, собери release",
      "Check error paths and resource ownership, run fmt and clippy and build release",
    ],
    [
      "Python",
      "Изолируй зависимости, задай версию Python, проверь запуск с пробелами и кириллицей в путях",
      "Isolate dependencies, specify Python version and test spaces and Unicode paths",
    ],
    [
      "GitHub",
      "Проверь права workflow, воспроизводимость сборки, состав архива и доступность релиза",
      "Check workflow permissions, reproducibility, archive contents and release availability",
    ],
    [
      "Codex",
      "Изучи репозиторий, выдели затронутые файлы, сохрани пользовательские изменения и проверь через обычный сценарий",
      "Inspect the repository, identify affected files, retain user edits and verify through normal usage",
    ],
    [
      "Оптимизация",
      "Измерь CPU и память до и после при одинаковой нагрузке. Отдели холодный запуск от повторного",
      "Measure CPU and RAM under identical load before and after. Separate cold and warm starts",
    ],
    [
      "Отладка",
      "Воспроизведи сбой, локализуй причину, устрани её и проверь соседние сценарии",
      "Reproduce the bug, isolate and fix its cause and verify adjacent flows",
    ],
    [
      "Рефакторинг",
      "Сохрани публичные контракты и старые данные. Сравни поведение до и после",
      "Preserve public contracts and legacy data. Compare behavior before and after",
    ],
    [
      "Базы данных",
      "Проверь миграцию на копии, транзакции, индексы, повторный запуск и откат",
      "Verify migration on a copy, transactions, indexes, retries and rollback",
    ],
    [
      "API",
      "Опиши входы и ответы, обработай тайм-ауты, ошибки доступа и повторные запросы",
      "Define inputs and responses, handle timeouts, access errors and retries",
    ],
    [
      "Windows • система",
      "Укажи совместимые версии и обратимые шаги. Проверь результат штатными средствами",
      "List compatible versions and reversible steps. Verify using built-in tools",
    ],
    [
      "Игры",
      "Опиши игровой цикл, управление, баланс сложности и сохранение прогресса",
      "Describe the gameplay loop, controls, difficulty curve and saved progress",
    ],
    [
      "Изображения",
      "Определи композицию, формат, освещение и перечень деталей, которые важно сохранить",
      "Specify composition, aspect ratio, lighting and details to preserve",
    ],
    [
      "Документы",
      "Уточни аудиторию, структуру и формат выдачи. Проверь ссылки, таблицы и переносы",
      "Define audience, structure and output format. Check links, tables and pagination",
    ],
    [
      "Исследования",
      "Сопоставь первичные источники, даты и расхождения. Отметь непроверенные утверждения",
      "Compare primary sources, dates and discrepancies. Flag unverified claims",
    ],
    [
      "Промпты",
      "Опиши ожидаемый результат, ограничения, входные данные и критерии приёмки",
      "Define deliverables, constraints, inputs and acceptance criteria",
    ],
    [
      "Бизнес",
      "Раздели затраты и выручку, перечисли допущения и рассчитай три сценария",
      "Separate costs and revenue, list assumptions and calculate three scenarios",
    ],
    [
      "Обучение",
      "Объясни простыми словами, дай пример, упражнение и способ проверить ответ",
      "Explain plainly and provide an example, exercise and self-check",
    ],
  ];
  const tasks = [
    [
      "С нуля",
      "Для первого результата по описанию идеи",
      "Реализуй задачу с нуля. Сам выбери подход и объясни результат простым языком",
      "Deliver this from scratch. Choose the approach and explain the result in plain language",
    ],
    [
      "Доработка",
      "Для изменения готового результата",
      "Внеси изменение, сохрани совместимость с уже работающими сценариями и покажи разницу",
      "Implement the requested change, preserve compatible workflows and show the difference",
    ],
    [
      "Проверка",
      "Для выявления слабых мест перед выпуском",
      "Проверь результат по требованиям. Для каждого дефекта укажи влияние, способ воспроизведения и приоритет",
      "Audit against requirements. Give impact, reproduction steps and priority for each defect",
    ],
    [
      "Исправление",
      "Когда результат отличается от ожиданий",
      "Сравни ожидаемое и фактическое поведение. Исправь причину расхождения и повтори проверку",
      "Compare expected and actual outcomes. Fix the underlying discrepancy and verify again",
    ],
    [
      "Сравнение",
      "Для выбора решения до начала работы",
      "Сравни два осуществимых подхода по стоимости, времени и рискам. Выбери один и обоснуй выбор",
      "Compare two feasible approaches by cost, time and risk. Recommend one with reasons",
    ],
  ];
  return domains.flatMap(([category, ru, en]) =>
    tasks.map(([name, description, r, e]) => ({
      category,
      name: category + " · " + name,
      description,
      ru: r + ". " + ru + ".\nЗадача: {idea}",
      en: e + ". " + en + ".\nTask: {idea}",
    })),
  );
}
