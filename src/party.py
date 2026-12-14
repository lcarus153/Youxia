"""Local, per-Steam-profile roster updates. No Steam Web API access required."""

import json
import secrets
import time

import inventory
import library
import paths
import share
from inventory import Invalid


def read(path):
    if not path.exists():
        return dict(members=[], active=[], overrides={}, stamp="")
    try:
        obj = json.loads(path.read_text("utf-8-sig"))
        if (
            not isinstance(obj, dict)
            or not isinstance(obj["members"], list)
            or not isinstance(obj["overrides"], dict)
            or not isinstance(obj["active"], list)
        ):
            raise ValueError
        for m in obj["members"]:
            if (
                not isinstance(m["uid"], str)
                or len(m["uid"]) != 16
                or not all(c in "0123456789abcdef" for c in m["uid"])
            ):
                raise ValueError
            m["card"] = inventory.friend_card(m["card"])
        return obj
    except (ValueError, KeyError, TypeError, RecursionError):
        raise Invalid("联机档案无法读取，已保留原文件。请检查「联机好友」文件。")


def view(state):
    if state.inventory is None:
        state.inventory = state.scan_inventory()
    plans = {app: dict(p, title=p.get("title") or app) for app, p in library.CATALOG.items()}
    for g in state.data["games"]:
        if g["id"] in plans:
            plans[g["id"]]["title"] = g["name"]
    return dict(
        roster=read(state.party_file),
        mine=state.inventory,
        catalog=plans,
        resources={app: len(share.suggestions(app)) for app in plans},
    )


def valid_count(n):
    return type(n) == int and 2 <= n <= 100


def handle(state, raw, store):
    with state.lock:
        if not isinstance(raw, dict) or raw.get("rev") != state.rev:
            raise Invalid("游戏库已经刷新，请再试一次。")
        action = raw.get("action")
        if action == "view":
            return view(state)
        if state.inventory is None:
            raise Invalid("请先重新打开好友联机。")
        if action in ("self", "blank", "pack", "folder"):
            if state.data.get("demo") and action == "self":
                raise Invalid("示例数据无法导出为真实的个人清单。")
            return share.export(raw, state.data["games"], state.inventory)
        if action == "check":
            return inventory.friend_card(raw.get("card"))
        return update(state, raw, store)


def update(state, raw, store):
    # Re-read the stamp after acquiring the lock, and keep it until the replace finishes.
    with paths.profile_lock(state.party_file):
        action = raw.get("action")
        current = read(state.party_file)
        if raw.get("stamp") != current.get("stamp"):
            raise Invalid("另一个窗口已更新联机资料。请刷新后再操作。")
        members = current["members"]
        active = current["active"]
        uid = raw.get("uid")
        target = next((m for m in members if m["uid"] == uid), None)
        if action == "member":
            card = inventory.friend_card(raw.get("card"))
            if any(
                m["uid"] != uid and m["card"]["name"].casefold() == card["name"].casefold()
                for m in members
            ):
                raise Invalid("已有同名好友。请换个昵称，或在该好友的编辑页更新清单。")
            if not uid:
                if len(members) >= 99:
                    raise Invalid("最多保留 99 位好友。")
                target = {"uid": secrets.token_hex(8)}
                members.append(target)
                active.append(target["uid"])
            if target is None:
                raise Invalid("找不到这位好友，请刷新再试。")
            target.update(card=card, changed=int(time.time()))
        elif action == "remove":
            if target is None:
                raise Invalid("这位好友已移除。")
            if uid in active:
                active.remove(uid)
            members.remove(target)
        elif action == "select":
            keys = raw.get("ids")
            if (
                not isinstance(keys, list)
                or not all(isinstance(k, str) for k in keys)
                or len(keys) != len(set(keys))
                or not set(keys) <= {m["uid"] for m in members}
            ):
                raise Invalid("请重新选择好友。")
            current["active"] = keys
        elif action == "range":
            app = raw.get("id")
            if not isinstance(app, str) or app not in share.allowed(state.data["games"]):
                raise Invalid("找不到这款游戏。")
            if raw.get("value") is None:
                current["overrides"].pop(app, None)
            else:
                val = raw["value"]
                if (
                    not isinstance(val, list)
                    or len(val) != 2
                    or not all(valid_count(n) for n in val)
                    or val[0] > val[1]
                ):
                    raise Invalid("请填写 2 到 100 之间的有效人数范围。")
                current["overrides"][app] = val
        else:
            raise Invalid("无法识别这项操作。")
        current["stamp"] = secrets.token_hex(8)
        if len(json.dumps(current, ensure_ascii=False).encode("utf8")) > 16 * 1024 * 1024:
            raise Invalid("好友资料已满，请精简清单。")
        store(state.party_file, current)
        return current
