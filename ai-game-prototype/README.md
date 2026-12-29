# Lighthouse Keeper: AI-agent prototype

Браузерный платформер, в котором всё содержимое создано open-source ИИ-инструментами или процедурно.

- Отчёт по агентам (итерация 1): `report/AGENT_TEST_REPORT.md`
- Отчёт по итерации 2 (диалоги через LLM и Kokoro на GitHub, доработка игры): `report/ITERATION_2.md`

## Структура

- `game/` — игра (`index.html`, `level.js` с данными уровня, `game.js` — логика, `dialogue.json` — реплики NPC)
- `assets/` — спрайты, SFX, музыка, озвучка (`assets/voice/npc_0*.wav` — Kokoro)
- `tools/voice-pipeline/` — генерация реплик (Qwen2.5-1.5B через llama.cpp) и озвучки (Kokoro-82M), запускается в GitHub Actions
- `tools/` — генераторы спрайтов и звуков, захват трейлера, сборка трейлера
- `tests/level.test.mjs` — статическая проверка уровня: достижимость монет, маяка, чекпоинтов
- `tests/e2e.mjs` — сквозные тесты в браузере (Puppeteer), включая физические прыжки без телепортов
- `trailer/` — `lighthouse_keeper_trailer.mp4` (геймплей), `lighthouse_keeper_promo.mp4` (Hyperframes)
- `report/` — результаты тестов, скриншоты, `voice-run.json` (вывод LLM и TTS из последнего прогона)

## Управление

Стрелки или A/D — движение, Space / W / ↑ — прыжок (держать дольше — выше), P — пауза, M — звук, R — рестарт, Enter — старт. На телефоне внизу появляются экранные кнопки.

## Генерация реплик в GitHub Actions

Workflow `.github/workflows/voice-dialogue.yml` (в корне репозитория) запускается вручную или при изменении `tools/voice-pipeline/`. Работает на стандартном раннере GitHub без GPU, результаты коммитит обратно в ветку.

```bash
gh workflow run voice-dialogue.yml --ref arena/b21d9704-new
```

Если LLM выдаст пустую или некорректную реплику, берётся запасная из `beats.json`, и в `report/voice-run.json` это видно (`source: "fallback"`).

## Локальный запуск

```bash
python3 -m http.server 8000          # игра: http://localhost:8000/game/index.html
node tests/level.test.mjs            # уровень
node tests/e2e.mjs                   # нужен chromium с --remote-debugging-port=9333
node tools/capture_trailer.mjs && python3 tools/make_trailer.py
```

Большие сторонние клоны и окружения хранятся вне репозитория (`/home/user/ai-game-deps/` в песочнице).
