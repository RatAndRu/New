# Lighthouse Keeper: AI-agent prototype

Первый прототип игры, собранный и протестированный пайплайном из open-source инструментов. Подробный отчёт по каждому агенту: `report/AGENT_TEST_REPORT.md`.

## Структура

- `game/` — браузерная игра (`index.html`, `game.js`)
- `assets/` — сгенерированные спрайты, SFX, музыка, озвучка
- `tools/` — генераторы ассетов, захват трейлера, сборка трейлера, аудит Claude-Code-Game-Studios
- `tests/e2e.mjs` — 19 сквозных проверок (Puppeteer)
- `trailer/` — готовые трейлеры и исходник промо-композиции Hyperframes (`trailer/promo/`)
- `report/` — результаты тестов, скриншоты, отчёт

## Запуск

```bash
# статический сервер (игра на http://localhost:8000/game/index.html)
python3 -m http.server 8000

# генерация ассетов (нужен numpy, soundfile, pillow)
python3 tools/make_audio.py
python3 tools/make_sprites.py
node tools/make_voice.mjs            # требует пакет espeak-ng в game/node_modules

# тесты (нужен chromium с --remote-debugging-port=9333 и сервер на :8000)
node tests/e2e.mjs

# трейлер
node tools/capture_trailer.mjs && python3 tools/make_trailer.py
```

Сторонние клоны (`repos/`) и окружения вынесены за пределы репозитория, в `/home/user/ai-game-deps/`, из-за размера.
