# Таза Есіл

## Какую задачу решаем

«Таза Есіл» помогает жителям Астаны заботиться о реке Есиль и превращать экологичные привычки в понятные действия. На сайте представлена идея проекта, а Telegram-бот уже проверяет фото чистого сухого вторсырья с помощью Gemini и начисляет баллы за зачтённые задания. Проверка оценивает только содержимое фотографии и не подтверждает, что отходы действительно сданы или что снимок сделан у реки.

## Демо

- [Telegram-бот @esilReka_bot](https://t.me/esilReka_bot) — отправьте `/start`, примите условия обработки фото, затем отправьте снимок чистого сухого вторсырья.
- [Публичный сайт](https://taza-esil.onrender.com/).
- [Видео проекта на YouTube](https://www.youtube.com/watch?v=mMsWFS2UQJ0).
- Сайт также можно запустить локально по инструкции ниже.

## Стек

- **Сайт:** HTML, CSS, JavaScript, Three.js (3D-сцены).
- **Бот:** Python 3.12, aiogram 3.
- **Проверка фото:** Google Gemini API (`gemini-3.5-flash-lite`), структурированный ответ валидируется Pydantic.
- **Хранение:** SQLite — согласие пользователя, баланс, результаты заданий и хеши фотографий. Сами фотографии бот не сохраняет.
- **Деплой:** Render Blueprint для статического сайта и фонового процесса бота; GitHub Actions для тестов.

## Как запустить

### Telegram-бот

Нужны токен Telegram-бота от [@BotFather](https://t.me/BotFather) и API-ключ из [Google AI Studio](https://aistudio.google.com/apikey).

**Windows (PowerShell):**

```powershell
git clone https://github.com/hackathon-kz/orleu-hack-2026-281-solo.git
cd orleu-hack-2026-281-solo
py -m venv .venv
Copy-Item .env.example .env
# Заполните TELEGRAM_BOT_TOKEN и GEMINI_API_KEY в файле .env
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe bot.py
```

**macOS / Linux:**

```bash
git clone https://github.com/hackathon-kz/orleu-hack-2026-281-solo.git
cd orleu-hack-2026-281-solo
python3 -m venv .venv
cp .env.example .env
# Заполните TELEGRAM_BOT_TOKEN и GEMINI_API_KEY в файле .env
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python bot.py
```

### Сайт

Откройте `index.html` в браузере или запустите в корне проекта локальный сервер:

```bash
python -m http.server 8000
```

Затем откройте <http://localhost:8000>. Для работы сайта не нужны API-ключи; кнопка присоединения ведёт в Telegram-бот.

### Тесты

```bash
python -m unittest discover -s tests -v
```

## Переменные окружения

Скопируйте `.env.example` в `.env`. Не публикуйте `.env` и не добавляйте секреты в репозиторий.

| Переменная | Назначение |
| --- | --- |
| `TELEGRAM_BOT_TOKEN` | Токен бота от BotFather. |
| `GEMINI_API_KEY` | Ключ Google Gemini API для проверки фотографий. |
| `DATABASE_PATH` | Путь к SQLite-файлу; по умолчанию `data/taza_esil.sqlite3`. |

Перед проверкой фото бот запрашивает согласие: изображение отправляется в Google Gemini API. Не отправляйте фотографии с лицами, документами и другими личными данными. Баллы пока нельзя потратить на награды — интеграция с партнёрами ещё не подключена.

## Структура проекта

| Файл / папка | Назначение |
| --- | --- |
| `index.html`, `styles.css`, `script.js`, `three-scene.js` | Статический сайт и интерактивные 3D-сцены. |
| `bot.py` | Telegram-бот, меню, обработка фото и начисление баллов. |
| `vision.py` | Проверка фото через Gemini и валидация результата. |
| `storage.py` | Работа с SQLite, профилями и заданиями. |
| `tests/` | Автоматические тесты бота, проверки фото и хранилища. |
| `render.yaml` | Конфигурация сервисов Render. |
| `.env.example` | Шаблон переменных окружения без секретов. |
| `НАСТРОЙКА_БОТА.md` | Подробная памятка по настройке токенов и бота. |

## Команда

- Аминов Тагир Ришатович
- Гринько Михаил Сергеевич
- Султанғазы Ельнура Маратқызы
- Канатов Данияр Дулатович
