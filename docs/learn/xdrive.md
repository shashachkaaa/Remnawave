---
sidebar_position: 4
title: XDRIVE – трафик через облачный диск
---

**XDRIVE** – транспорт Xray-core, который передаёт трафик VLESS через папку в облачном хранилище: Яндекс Диск, S3 (Yandex Object Storage, VK Cloud и др.), Google Drive и любой сервис с REST/WebDAV API. Клиент и нода обмениваются небольшими файлами-сегментами в общей папке. Клиент обращается **только к API хранилища**, до IP ноды его трафик не доходит. Поэтому XDRIVE работает там, где открыт только «белый список» сервисов.

<!-- truncate -->

:::warning Это не XHTTP

XDRIVE – отдельный транспорт: `"network": "xdrive"` и блок `xdriveSettings`. Режима «через диск» у XHTTP нет. Общий у них только формат блока `xmux`.

:::

:::info Поддержка в панели

Официальная сборка Remnawave пока отклоняет профили с `xdrive` («Invalid network type»). Поддержка XDRIVE есть в сборке из форка `shashachkaaa/RemnawaveBackend` (версии `*-xdrive.*`). Установка на новый сервер и переход с официальной сборки описаны в [шаге 1](#step-1).

:::

## Требования и ограничения {#limits}

| Что                    | Как                                                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Xray-core              | **26.11.9** или новее, и на ноде, и у клиентов. Лучше одна и та же версия: транспорт активно меняется.                                                 |
| Протокол               | Только **VLESS**.                                                                                                                                      |
| Шифрование             | Обязательно **VLESS Encryption**: в инбаунде указывается `decryption`, `encryption` для клиентов панель вычисляет сама.                                |
| `flow`                 | Не поддерживается. Панель не добавит его для XDRIVE.                                                                                                   |
| Mux                    | Обязателен на клиенте. Панель включает его сама.                                                                                                       |
| `security`             | `none` или `tls`. **REALITY нельзя.**                                                                                                                  |
| Порт                   | Один порт и никаких диапазонов. Нода на этом порту ничего не слушает: порт – просто метка.                                                             |
| Подписки               | **XRAY_JSON** и ссылки `vless://…?type=xdrive&xdrive=…` (формат Hiddify). В Clash, Mihomo, Stash и sing-box XDRIVE нет, такие хосты панель пропускает. |
| Одна папка – одна нода | Если две ноды слушают одну папку, они перехватывают сессии друг у друга. Для каждой ноды нужен свой инбаунд со своей папкой.                           |

:::danger Ключи от хранилища получит каждый пользователь

Клиент и нода работают с одной папкой, поэтому ключи доступа к хранилищу попадают в подписку каждого пользователя. Любой подписчик может читать, удалять и засорять файлы в этом хранилище.

- Заведите **отдельный аккаунт или бакет** только под XDRIVE и не храните там ничего ценного.
- По возможности выдавайте клиентам **отдельные ключи**, а не серверные, через [маппер хоста](#client-secrets). Тогда утёкший ключ можно отозвать, не трогая ноду.

:::

## Шаг 1. Панель с поддержкой XDRIVE {#step-1}

Образ панели собирается в GitHub Actions форка и публикуется как `ghcr.io/shashachkaaa/remnawave-backend`.

| Тег               | Что это                                                                                               |
| ----------------- | ----------------------------------------------------------------------------------------------------- |
| `latest`          | Последняя сборка из `main`.                                                                           |
| `3.4.11-xdrive.1` | Конкретная версия: `<версия основного Remnawave>-xdrive.<номер нашей сборки>`. Она же видна в панели. |
| `sha-<коммит>`    | Сборка конкретного коммита.                                                                           |

Чтобы пересобрать образ, откройте в форке **Actions → Build Fork Image (GHCR) → Run workflow**, ветка `main`. Для панели на ARM выберите `linux/arm64`. При пуше в `main` образ пересобирается сам.

:::tip Доступ к образу

Образ `ghcr.io/shashachkaaa/remnawave-backend` публичный, `docker login` не нужен. Если в другом форке `docker compose pull` отвечает `denied` или `unauthorized`, пакет приватный. Сделайте его публичным: **профиль GitHub → Packages → remnawave-backend → Package settings → Change visibility → Public**. Либо выполните на сервере `docker login ghcr.io -u <логин GitHub>` с токеном, у которого есть право `read:packages`.

:::

### Новый сервер {#new-server}

Шаги те же, что в [официальной установке](/install/remnawave-panel), но файлы берутся из форка: в его `docker-compose-prod.yml` уже прописан образ с XDRIVE.

1. Установите Docker:

```bash
sudo curl -fsSL https://get.docker.com | sh
```

2. Скачайте `docker-compose.yml` и `.env`:

```bash title="Файлы панели из форка"
mkdir -p /opt/remnawave && cd /opt/remnawave
curl -o docker-compose.yml https://raw.githubusercontent.com/shashachkaaa/RemnawaveBackend/refs/heads/main/docker-compose-prod.yml
curl -o .env https://raw.githubusercontent.com/shashachkaaa/RemnawaveBackend/refs/heads/main/.env.sample
```

3. Сгенерируйте секреты и пароль Postgres:

```bash title="Секреты"
sed -i "s/^APP_SECRET=.*/APP_SECRET=$(openssl rand -hex 64)/" .env
sed -i "s/^METRICS_PASS=.*/METRICS_PASS=$(openssl rand -hex 64)/" .env
sed -i "s/^WEBHOOK_SECRET_HEADER=.*/WEBHOOK_SECRET_HEADER=$(openssl rand -hex 64)/" .env
pw=$(openssl rand -hex 24) && sed -i "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$pw/" .env && sed -i "s|^\(DATABASE_URL=\"postgresql://postgres:\)[^\@]*\(@.*\)|\1$pw\2|" .env
```

4. Укажите домены панели в `.env`: `nano .env`.
   - `FRONT_END_DOMAIN=panel.example.com`
   - `SUB_PUBLIC_DOMAIN=panel.example.com/api/sub`

5. Запустите контейнеры:

```bash
docker compose up -d && docker compose logs -f -t
```

6. Настройте обратный прокси по [официальной инструкции](/install/reverse-proxies/). Панель слушает только `127.0.0.1:3000`, наружу её открывает прокси.

7. Откройте `https://panel.example.com` и создайте администратора. В разделе с информацией о панели должна отображаться версия `3.4.11-xdrive.1` или новее.

8. Установите ноду по [официальной инструкции](/install/remnawave-node): образ ноды стандартный, `remnawave/node:latest`. Затем проверьте версию Xray на ноде ([шаг 2](#step-2)).

### Уже установленная панель {#existing-panel}

Меняется только образ. База данных, `.env`, ноды и пользователи остаются как есть: миграций БД в этой сборке нет.

```bash title="Переход на сборку с XDRIVE"
cd /opt/remnawave
cp docker-compose.yml docker-compose.yml.bak
sed -i 's#image: remnawave/backend:.*#image: ghcr.io/shashachkaaa/remnawave-backend:latest#' docker-compose.yml
docker compose pull && docker compose down && docker compose up -d && docker compose logs -f -t
```

### Сборка прямо на сервере (без GHCR) {#local-build}

```bash title="Локальная сборка образа"
git clone -b main https://github.com/shashachkaaa/RemnawaveBackend.git /opt/remnawave-src
cd /opt/remnawave-src && docker build -t remnawave-backend:xdrive .

cd /opt/remnawave
sed -i 's#image: .*remnawave[/-]backend:.*#image: remnawave-backend:xdrive#' docker-compose.yml
docker compose down && docker compose up -d && docker compose logs -f -t
```

Сборка занимает заметное время и память. На слабом сервере удобнее образ из GHCR.

### Обновления и откат

- **Обновление.** Влейте свежий `remnawave/backend` в форк и поднимите версию в `package.json`, например до `3.4.12-xdrive.1`. После пуша в `main` образ соберётся сам. На сервере: `docker compose pull && docker compose up -d`.
- **Откат.** Верните `image: remnawave/backend:3` или восстановите `docker-compose.yml.bak` и выполните `docker compose pull && docker compose up -d`. Профили с `xdrive` официальная сборка снова начнёт отклонять, поэтому сначала уберите такие инбаунды.

## Шаг 2. Обновите Xray-core на ноде {#step-2}

Версия Xray видна в карточке ноды: **Nodes → Management**, в центре карточки. Нужна **26.11.9** или новее.

Сначала просто обновите ноду:

```bash
cd /opt/remnanode && docker compose pull && docker compose down && docker compose up -d
```

Если версия всё ещё ниже, подложите в контейнер свой бинарник Xray:

```bash title="Свой бинарник Xray для ноды"
cd /opt/remnanode
# путь к xray внутри контейнера (обычно /usr/local/bin/xray)
docker exec remnanode sh -c 'command -v xray && xray version | head -1'

mkdir -p xray-core && cd xray-core
# для ARM: Xray-linux-arm64-v8a.zip
curl -L -o xray.zip https://github.com/XTLS/Xray-core/releases/download/v26.11.9/Xray-linux-64.zip
unzip -o xray.zip xray && chmod +x xray && rm xray.zip
```

Подключите его в `docker-compose.yml` ноды. Путь справа – тот, что вывела команда `command -v xray`:

```yaml
services:
  remnanode:
    # ...
    volumes:
      - './xray-core/xray:/usr/local/bin/xray'
```

```bash
docker compose down && docker compose up -d
```

## Шаг 3. Подготовьте хранилище {#step-3}

Выберите **один** вариант. Для каждого ниже приведён готовый блок `xdriveSettings`.

### Яндекс Диск (WebDAV) {#yandex-disk}

1. Заведите **отдельный** аккаунт Яндекса под XDRIVE.
2. Откройте [id.yandex.ru](https://id.yandex.ru) → **Безопасность → Пароли приложений**, создайте пароль для **«Файлы (WebDAV)»** и сохраните его.
3. На Диске создайте папку, например `xdrive-node1`. Для каждой ноды нужна своя папка.

Яндекс Диск подключается через сервис `template`: шаблон описывает запросы WebDAV, логин и пароль подставляются из `secrets`.

```json title="xdriveSettings – Яндекс Диск"
"xdriveSettings": {
    "service": "template",
    "remoteFolder": "xdrive-node1",
    "secrets": ["ЛОГИН_ЯНДЕКСА", "ПАРОЛЬ_ПРИЛОЖЕНИЯ"],
    "template": {
        "flatten": true,
        "auth": { "type": "basic", "username": "{secret0}", "password": "{secret1}" },
        "put": { "method": "PUT", "url": "https://webdav.yandex.ru/{folder}/{name}" },
        "get": { "method": "GET", "url": "https://webdav.yandex.ru/{folder}/{name}" },
        "delete": { "method": "DELETE", "url": "https://webdav.yandex.ru/{folder}/{name}" },
        "list": {
            "method": "PROPFIND",
            "url": "https://webdav.yandex.ru/{folder}/",
            "headers": { "Depth": "1" },
            "namesRegex": "<d:href>[^<]*/([^/<]+)</d:href>"
        },
        "retry": { "status": [429, 500, 502, 503] }
    }
}
```

`{secret0}`, `{secret1}`, `{folder}` и `{name}` – подстановки Xray, их нужно оставить как есть. Этот шаблон взят из тестов Xray-core (`transport/internet/xdrive/yandex_live_test.go`).

### S3: Yandex Object Storage, VK Cloud и другие {#s3}

1. **Yandex Cloud:** в консоли откройте **Object Storage → Создать бакет** с приватным доступом. Создайте сервисный аккаунт с ролью `storage.editor` и выпустите ему **статический ключ доступа**: идентификатор ключа и секрет.
2. Префикс внутри бакета (`remoteFolder`) задайте свой для каждой ноды.

```json title="xdriveSettings – Yandex Object Storage"
"xdriveSettings": {
    "service": "s3",
    "remoteFolder": "node1",
    "secrets": ["ИДЕНТИФИКАТОР_КЛЮЧА", "СЕКРЕТНЫЙ_КЛЮЧ"],
    "s3": {
        "endpoint": "https://storage.yandexcloud.net",
        "region": "ru-central1",
        "bucket": "my-xdrive-bucket"
    }
}
```

Для других S3-хранилищ поменяйте `endpoint`, `region` и `bucket`. Например, для VK Cloud: `https://hb.ru-msk.vkcloud-s3.ru` и регион `ru-msk`. Поле `pathStyle` по умолчанию `true`. Ставьте `false`, только если хранилище требует адресацию вида `bucket.endpoint`.

### Google Drive {#google-drive}

1. В [Google Cloud Console](https://console.cloud.google.com/) создайте проект и включите **Google Drive API**.
2. **OAuth consent screen:** тип External, добавьте свой аккаунт в тестовые пользователи. Пока приложение в статусе **Testing**, refresh token живёт **7 дней**. Чтобы токен не истекал, переведите приложение в **In production**: для себя оно работает и без проверки Google.
3. **Credentials → Create credentials → OAuth client ID**, тип **Web application**. В Authorized redirect URIs добавьте `https://developers.google.com/oauthplayground`.
4. Откройте [OAuth 2.0 Playground](https://developers.google.com/oauthplayground). В настройках (шестерёнка) включите **Use your own OAuth credentials** и введите Client ID и Client Secret. Выберите scope `https://www.googleapis.com/auth/drive`, нажмите **Authorize APIs**, затем **Exchange authorization code for tokens** и скопируйте `refresh_token`.
5. Создайте на Диске папку. Её ID – последняя часть ссылки: `drive.google.com/drive/folders/ID_ПАПКИ`.

```json title="xdriveSettings – Google Drive"
"xdriveSettings": {
    "service": "google-drive",
    "remoteFolder": "ID_ПАПКИ",
    "secrets": ["CLIENT_ID", "CLIENT_SECRET", "REFRESH_TOKEN"]
}
```

Секреты для Google Drive указываются строго в таком порядке.

## Шаг 4. Ключи VLESS Encryption {#step-4}

Сгенерируйте ключи на ноде:

```bash
docker exec remnanode xray vlessenc
```

Команда выведет пары `decryption` / `encryption`: на X25519 и на ML-KEM-768 (постквантовую). Возьмите значение **`decryption`** нужного варианта. Оно выглядит как `mlkem768x25519plus.native.600s.…`. Значение `encryption` для клиентов панель вычислит из него сама.

## Шаг 5. Инбаунд в профиле конфигурации {#step-5}

Откройте **Config Profiles** и добавьте инбаунд в профиль ноды. В `xdriveSettings` вставьте блок из шага 3.

```json title="Инбаунд XDRIVE"
{
  "tag": "XDRIVE_NODE1",
  "listen": "127.0.0.1",
  "port": 20001,
  "protocol": "vless",
  "settings": {
    "clients": [],
    "decryption": "mlkem768x25519plus.native.600s.ВАШ_КЛЮЧ_ИЗ_ШАГА_4"
  },
  "streamSettings": {
    "network": "xdrive",
    "security": "none",
    "xdriveSettings": {
      "service": "template",
      "remoteFolder": "xdrive-node1",
      "secrets": ["ЛОГИН_ЯНДЕКСА", "ПАРОЛЬ_ПРИЛОЖЕНИЯ"],
      "template": { "...": "шаблон из шага 3" }
    }
  }
}
```

- `port` – любой свободный и уникальный. Нода на нём **ничего не слушает**, открывать порты в файрволе не нужно. Ноде нужен только **исходящий** доступ к API хранилища.
- `clients` оставьте пустым: пользователей панель добавит сама.
- `flow` не указывайте.
- **Несколько нод.** Сделайте по инбаунду на каждую ноду с **разными** `tag` и `remoteFolder`. В настройках каждой ноды включите только её инбаунд.

Если панель отклоняет профиль, текст ошибки подскажет причину. Например: `needs VLESS "decryption"`, `can only be used by VLESS`, `doesn't support VLESS "flow"`, `can only listen on one port`, `service is required`.

:::tip Подсветка в редакторе

Редактор профиля может подчёркивать `"xdrive"`: в его JSON-схеме подсказок этого транспорта пока нет. Это предупреждение схемы, сам Xray-валидатор панели XDRIVE понимает.

:::

## Шаг 6. Хост {#step-6}

Откройте **Hosts → Create** и выберите инбаунд `XDRIVE_NODE1`.

- **Address / Port** – любые, например домен ноды и `443`. Для XDRIVE клиент никуда по этому адресу не подключается: Xray использует только хранилище.
- **SNI** оставьте пустым. Иначе TLS-запросы к API хранилища уйдут с чужим именем.
- **Mux** включится автоматически. При желании в настройках Mux хоста можно задать `concurrency`.
- **Security layer.** Оставьте `Default`. Чтобы клиенты ходили к хранилищу через uTLS с нужным fingerprint или по HTTP/3 (ALPN `h3`), выберите `TLS` и задайте Fingerprint или ALPN. Инбаунд при этом можно оставить с `security: none`.

### Отдельные ключи для клиентов {#client-secrets}

В **маппере** хоста (раздел для XRAY_JSON) замените секреты, которые уйдут клиентам:

```json title="Маппер хоста – XRAY_JSON"
[
  {
    "op": "set",
    "to": "streamSettings.xdriveSettings.secrets",
    "value": ["ЛОГИН_ЯНДЕКСА", "ВТОРОЙ_ПАРОЛЬ_ПРИЛОЖЕНИЯ"]
  }
]
```

- **Яндекс Диск:** создайте второй пароль приложения на том же аккаунте. Если он утёк, удалите его: нода продолжит работать на своём пароле.
- **S3:** выпустите второй статический ключ на тот же бакет.
- **Google Drive:** заведите второй OAuth-клиент в том же проекте и получите для него свой refresh token.

Для ссылок (Base64) весь `xdriveSettings` лежит в параметре `xdrive` одной JSON-строкой. Его можно целиком заменить операцией `set` в маппере Base64.

## Шаг 7. Клиенты {#step-7}

Клиенту нужен **Xray-core 26.11.9+** и один из форматов:

- **XRAY_JSON** – полный JSON-конфиг Xray. Панель отдаёт готовый outbound: `"network": "xdrive"`, `xdriveSettings`, `encryption`, `"mux": {"enabled": true}`.
- **Ссылка** `vless://…?type=xdrive&xdrive=<JSON>&encryption=…` – формат hiddify-core. Mux клиент должен включить сам: ссылка его не передаёт.

Проверить конфиг можно на компьютере: скачайте Xray 26.11.9, сохраните один конфиг из XRAY_JSON-подписки в `config.json` и выполните `xray run -c config.json`. Затем проверьте прокси на `socks5://127.0.0.1:10808` или на тех inbounds, что заданы в вашем шаблоне.

## Тонкая настройка {#tuning}

Все поля необязательны. `0` или отсутствие поля означает значение по умолчанию; для Google Drive у Xray свои значения по умолчанию.

| Поле                                   | Что задаёт                                                                                           |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `segmentBytes`                         | Размер сегмента-файла.                                                                               |
| `flushIntervalMs`                      | Как часто отправлять накопленные данные.                                                             |
| `pollIntervalMs` / `maxPollIntervalMs` | Минимальный и максимальный интервал опроса папки.                                                    |
| `concurrency`                          | Сколько запросов к хранилищу выполняется параллельно.                                                |
| `sessionTtlSeconds`                    | Сколько живёт неактивная сессия.                                                                     |
| `eagerWindowMs`                        | Окно быстрого опроса после последних данных.                                                         |
| `holeTimeoutMs`                        | Сколько ждать пропавший сегмент перед ошибкой.                                                       |
| `xmux`                                 | Переиспользование соединений к API, формат как у XHTTP (`maxConnections`, `hMaxReusableSecs` и др.). |

Меняйте эти поля одинаково на сервере и у клиента. Панель передаёт клиентам `xdriveSettings` из инбаунда как есть, поэтому достаточно поменять их в профиле.

## Неполадки {#troubleshooting}

| Симптом                                                  | Причина                                                                               |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `Invalid network type "xdrive"` при сохранении профиля   | Панель на официальном образе. См. [шаг 1](#step-1).                                   |
| Нода не стартует: `unknown transport protocol: xdrive`   | На ноде старый Xray. См. [шаг 2](#step-2).                                            |
| `Google Drive needs 3 secrets…`, `S3 needs AccessKeyID…` | Неверные `secrets`: проверьте количество и порядок.                                   |
| Клиент: `the xdrive transport needs "mux" enabled`       | В клиентском конфиге выключен mux. Проверьте маппер хоста: не удаляет ли он `mux`.    |
| Клиент: `needs VLESS "encryption"`                       | В инбаунде нет `decryption`, или клиент взял ссылку без параметра `encryption`.       |
| Подключается, но трафик не идёт                          | Одну папку слушают две ноды, или у клиента и ноды разные `remoteFolder` или аккаунты. |
| В Clash, Mihomo или sing-box подписке нет сервера        | Так и задумано: эти клиенты не поддерживают XDRIVE.                                   |

Логи ноды: `docker compose -f /opt/remnanode/docker-compose.yml logs -f`.

## Ссылки

- [XTLS/Xray-core#5645 – XDRIVE transport](https://github.com/XTLS/Xray-core/pull/5645)
- [XTLS/Xray-core#7182 – обязательные Mux и VLESS Encryption](https://github.com/XTLS/Xray-core/pull/7182)
- [XTLS/Xray-core#7231 – S3](https://github.com/XTLS/Xray-core/pull/7231)
- [XTLS/Xray-core#7188 – двухшаговые шаблоны](https://github.com/XTLS/Xray-core/pull/7188)
- [Xray-core v26.11.9](https://github.com/XTLS/Xray-core/releases/tag/v26.11.9)
