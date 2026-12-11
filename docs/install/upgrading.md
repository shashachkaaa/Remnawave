---
sidebar_position: 99
---

# Upgrading

:::tip
It is recommended to update the **Wardwave Panel** first, then the **WardNodes**.
Make sure to check the [Changelog](https://docs.rw/changelog) for other changes.
:::

## Wardwave Panel

```bash title="Update and restart"
cd /opt/remnawave && docker compose pull && docker compose down && docker compose up -d && docker compose logs -f
```

```bash title="Clean unused images"
docker image prune
```

## WardNode

```bash title="Update and restart"
cd /opt/remnanode && docker compose pull && docker compose down && docker compose up -d && docker compose logs -f
```

## Wardwave Subscription Page

```bash title="Update and restart"
cd /opt/remnawave/subscription && docker compose pull && docker compose down && docker compose up -d && docker compose logs -f
```
