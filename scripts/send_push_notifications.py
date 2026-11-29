import argparse
import json
import os
from datetime import datetime, timedelta, timezone
import requests
from pywebpush import webpush, WebPushException

SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
SERVICE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
VAPID_PRIVATE_KEY = os.environ.get("VAPID_PRIVATE_KEY", "")
VAPID_EMAIL = os.environ.get("VAPID_CLAIMS_EMAIL", "mailto:ralz@zen-deck.app")

# Zona horaria de Honduras (UTC-6 sin horario de verano)
HN_TZ = timezone(timedelta(hours=-6))

HEADERS = {
    "apikey": SERVICE_KEY,
    "Authorization": f"Bearer {SERVICE_KEY}",
    "Content-Type": "application/json",
}


def get_subscribed_users() -> list[str]:
    resp = requests.get(
        f"{SUPABASE_URL}/rest/v1/push_subscriptions?select=user_id",
        headers=HEADERS,
        timeout=15,
    )
    if not resp.ok:
        return []
    return sorted({row["user_id"] for row in resp.json() if row.get("user_id")})


def send_to_user(user_id: str, title: str, body: str, module: str = "dashboard-module", tag: str = "zen-alert"):
    resp = requests.get(
        f"{SUPABASE_URL}/rest/v1/push_subscriptions?user_id=eq.{user_id}&select=id,endpoint,p256dh,auth",
        headers=HEADERS,
        timeout=15,
    )
    if not resp.ok:
        return

    payload = json.dumps({"title": title, "body": body, "module": module, "tag": tag})
    for sub in resp.json():
        sub_info = {
            "endpoint": sub["endpoint"],
            "keys": {"p256dh": sub["p256dh"], "auth": sub["auth"]},
        }
        try:
            webpush(
                subscription_info=sub_info,
                data=payload,
                vapid_private_key=VAPID_PRIVATE_KEY,
                vapid_claims={"sub": VAPID_EMAIL},
            )
        except WebPushException as exc:
            if exc.response is not None and exc.response.status_code in (404, 410):
                requests.delete(
                    f"{SUPABASE_URL}/rest/v1/push_subscriptions?id=eq.{sub['id']}",
                    headers=HEADERS,
                    timeout=10,
                )


def process_due_reminders():
    now = datetime.now(timezone.utc)
    window_end = (now + timedelta(minutes=20)).isoformat()
    resp = requests.get(
        f"{SUPABASE_URL}/rest/v1/reminders?pushed_at=is.null&remind_at=lte.{window_end}&select=id,user_id,title",
        headers=HEADERS,
        timeout=15,
    )
    if not resp.ok:
        return
    for rem in resp.json():
        send_to_user(
            rem["user_id"],
            "Recordatorio · Zen Deck",
            rem["title"],
            module="dashboard-module",
            tag=f"rem-{rem['id']}",
        )
        requests.patch(
            f"{SUPABASE_URL}/rest/v1/reminders?id=eq.{rem['id']}",
            headers=HEADERS,
            json={"pushed_at": now.isoformat()},
            timeout=10,
        )


def send_morning_digest():
    today_hn = datetime.now(HN_TZ).date().isoformat()
    user_ids = get_subscribed_users()

    for uid in user_ids:
        todos_resp = requests.get(
            f"{SUPABASE_URL}/rest/v1/todos?user_id=eq.{uid}&completed=eq.false&select=title",
            headers=HEADERS,
            timeout=15,
        )
        pending_todos = [r["title"] for r in (todos_resp.json() if todos_resp.ok else []) if r.get("title")]

        prof_resp = requests.get(
            f"{SUPABASE_URL}/rest/v1/profiles?id=eq.{uid}&select=habits,habits_date",
            headers=HEADERS,
            timeout=15,
        )
        pending_habits = []
        if prof_resp.ok and prof_resp.json():
            prof = prof_resp.json()[0]
            habits = prof.get("habits") or []
            habits_date = str(prof.get("habits_date") or "")
            for h in habits:
                is_done_today = bool(h.get("done")) and habits_date == today_hn
                if not is_done_today and h.get("title"):
                    pending_habits.append(h["title"])

        if not pending_todos and not pending_habits:
            continue

        parts = []
        if pending_todos:
            preview = ", ".join(pending_todos[:2])
            parts.append(f"{len(pending_todos)} tarea(s): {preview}")
        if pending_habits:
            parts.append(f"{len(pending_habits)} hábito(s) por cumplir")

        send_to_user(
            uid,
            "Resumen matutino · Zen Deck",
            " · ".join(parts),
            module="dashboard-module",
            tag=f"morning-{today_hn}",
        )


def process_planned_payments_24h():
    now_hn = datetime.now(HN_TZ)
    today_str = now_hn.date().isoformat()
    tomorrow_str = (now_hn.date() + timedelta(days=1)).isoformat()

    resp = requests.get(
        f"{SUPABASE_URL}/rest/v1/finance_planned?type=eq.expense&next_date=eq.{tomorrow_str}&select=id,user_id,title,amount,currency,next_date,last_notified_date",
        headers=HEADERS,
        timeout=15,
    )
    if not resp.ok:
        return

    for item in resp.json():
        if item.get("last_notified_date") == today_str:
            continue

        amount = float(item.get("amount") or 0)
        currency = item.get("currency") or "HNL"
        title = item.get("title") or "Pago planificado"
        send_to_user(
            item["user_id"],
            "Pago vence mañana · Finanzas",
            f"{title} ({amount:,.2f} {currency}) vence mañana {tomorrow_str}.",
            module="finance-module",
            tag=f"planned-{item['id']}-{tomorrow_str}",
        )
        requests.patch(
            f"{SUPABASE_URL}/rest/v1/finance_planned?id=eq.{item['id']}",
            headers=HEADERS,
            json={"last_notified_date": today_str},
            timeout=10,
        )


def notify_parleys_update():
    if not os.path.exists("data/parleys.json"):
        return
    with open("data/parleys.json", "r", encoding="utf-8") as f:
        pdata = json.load(f)
    if pdata.get("stale") or not pdata.get("matches"):
        return

    total = len(pdata["matches"])
    updated_tag = str(pdata.get("updated_at") or datetime.now(HN_TZ).date().isoformat())[:16]
    for uid in get_subscribed_users():
        send_to_user(
            uid,
            "Cuotas actualizadas · Zen Deck",
            f"{total} partidos y pronósticos listos para revisar hoy.",
            module="parleys-module",
            tag=f"parleys-{updated_tag}",
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", choices=["all", "morning", "parleys"], default="all")
    args = parser.parse_args()

    if not (SUPABASE_URL and SERVICE_KEY and VAPID_PRIVATE_KEY):
        print("Faltan variables de entorno VAPID / Supabase; omitiendo envío Push.")
    else:
        process_due_reminders()
        if args.mode in ("all", "morning"):
            send_morning_digest()
            process_planned_payments_24h()
        if args.mode in ("all", "parleys"):
            notify_parleys_update()