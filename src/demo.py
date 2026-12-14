"""Example-only library. Synthetic usage, no Steam account reads, original generated scenery."""

import time

import library

SAMPLES = [
    ("3527290", "PEAK", 1600, 414, 1, "冒险"),
    ("413150", "Stardew Valley", 3320, 210, 2, "模拟"),
    ("3241660", "R.E.P.O.", 1338, 96, 2, "动作"),
    ("892970", "Valheim", 2296, 63, 4, "冒险"),
    ("1966720", "Lethal Company", 765, 32, 6, "冒险"),
    ("1557740", "ROUNDS", 206, 23, 7, "动作"),
    ("632360", "Risk of Rain 2", 233, 0, 16, "动作"),
    ("880940", "Pummel Party", 408, 0, 17, "休闲"),
    ("1426210", "It Takes Two", 1140, 0, 21, "冒险"),
    ("3164500", "Schedule I", 92, 0, 24, "模拟"),
    ("620", "Portal 2", 580, 0, 28, "解谜"),
    ("728880", "Overcooked! 2", 135, 0, 35, "休闲"),
]
COLORS = [
    ("302461", "b86caf", "ffd4a0", "673884", "382361", "191b38"),
    ("175368", "67b595", "ffee9b", "2c8075", "155b58", "123e4b"),
    ("411c32", "c54d59", "ffbf85", "8f3744", "5c2639", "21162a"),
    ("1d3152", "5383a0", "b9eeed", "36567e", "20304f", "0f1c35"),
    ("592942", "dd754e", "ffdf85", "a5483c", "732d3a", "282138"),
    ("482973", "ae74d4", "c8ebff", "604595", "342d69", "262246"),
]


def library_data():
    now = int(time.time())
    items, images = [], {}
    for index, (app, english, minutes, recent, age, genre) in enumerate(SAMPLES):
        p = library.CATALOG[app]
        modes = ["multi", "online", "versus" if app in {"1557740", "880940"} else "coop"]
        if p.get("local"):
            modes += ["local", "remote"]
        if app not in {"1557740", "880940"}:
            modes.append("solo")
        if app == "880940":
            modes.append("workshop")
        items.append(
            dict(
                id=app,
                name=p["title"],
                english=english,
                size=(index + 3) * 1111111111,
                groups=p.get("online"),
                groupNote=p["note"],
                plan=p,
                genres=[genre],
                modes=modes,
                last=now - 86400 * age,
                minutes=minutes,
                recent=recent,
                update=False,
                pictures=["hero", "banner", "cover"],
                scene=index,
            )
        )
        for kind in ("hero", "banner", "cover"):
            images[f"{app}/{kind}"] = (index, kind)
    return (
        dict(
            games=items,
            profile="体验模式 · 虚构记录",
            demo=True,
            categories=len(items),
            excluded=0,
            scanned=now,
        ),
        images,
        "demo",
    )


def scenery(index, sun, high, low, near):
    """Small landscapes, drawn entirely from primitives in a 1200 by 600 view box."""
    palette = f'fill="#{near}"'
    scene = index % 6
    if scene == 1:
        # Rolling fields, a cottage and the four sails of a hilltop mill.
        blades = "".join(
            f'<path transform="rotate({a} 690 207)" d="M686 207V72H712L699 168H694V207Z"/>'
            for a in (28, 118, 208, 298)
        )
        fields = "".join(
            f'<path d="M{n} 630Q{(n + 580) // 2} 475 586 403" fill="none" stroke="#{sun}" stroke-width="14" opacity=".22"/>'
            for n in range(-440, 1710, 190)
        )
        return f"""<path fill="#{high}" d="M0 313Q184 141 426 300T908 246Q1060 164 1200 215V600H0Z"/>
        <path fill="#{low}" d="M0 302Q300 459 690 336T1200 303V600H0Z"/>
        <g {palette}><path d="M637 371L659 207H721L742 371ZM640 215L690 159L740 215Z"/>
        <path d="M390 400V285L459 227L533 286V400ZM506 278H581V406H506ZM374 290L459 211L530 288H505L459 243L410 290ZM459 211H562L610 288H530Z"/>
        <path fill="#{sun}" d="M434 288H456V315H434ZM465 288H487V315H465ZM682 258H698V284H682ZM682 304H698V330H682Z"/>{blades}</g>
        <circle fill="#{sun}" cx="690" cy="207" r="7"/>
        <path fill="#{near}" d="M0 422Q458 306 861 411T1200 427V600H0Z"/>{fields}"""
    if scene == 2:
        towers = []
        for i in range(19):
            y = 195 + (i * 103 + index * 49) % 189
            x = i * 70 - 25
            towers.append(f'<path fill="#{low}" d="M{x} 500V{y}h65V500Z"/>')
            for j in range(4):
                towers.append(
                    f'<rect fill="#{sun}" opacity=".72" x="{x + 10 + 24 * (j % 2)}" y="{y + 20 + j * 22}" width="14" height="8"/>'
                )
        return f"""<path fill="#{high}" d="M0 260H142V194H213V295H367V164H452V211H509V242H687V178H868V300H980V238H1200V600H0Z"/>
        {"".join(towers)}
        <path {palette} d="M0 326H196V393H300V349H492V414H680V340H823V356H950V300H1200V600H0Z"/>
        <path stroke="#{near}" stroke-width="14" fill="none" d="M430 360V188H848V390M442 188L530 264L615 188L686 264L779 188L842 257M448 266H852"/>
        <circle fill="#{sun}" cx="429" cy="182" r="12"/>
        <path stroke="#{sun}" stroke-width="6" d="M698 371H778M698 389H778M361 391H455"/>"""
    if scene == 3:
        waves = "".join(
            f'<rect x="{(i * 351) % 1200}" y="{371 + (i * 41) % 227}" width="{18 + i * 27 % 109}" height="4" rx="2" fill="#{sun}" opacity=".32"/>'
            for i in range(42)
        )
        return f"""<path fill="#{high}" d="M0 223 123 102 383 286 497 215 633 314 784 258 971 112 1200 309V384H0Z"/>
        <path fill="#{sun}" opacity=".67" d="M971 112L850 253L931 192L973 217L980 165L1046 200Z"/>
        <path fill="#{low}" d="M0 357H1200V600H0Z"/>{waves}
        <path {palette} d="M0 420L391 349 214 241 75 233 0 181ZM1200 378 928 350 1050 230 1200 161Z"/>
        <path fill="#{sun}" d="M592 323L727 102 714 330Z"/><path fill="#{near}" d="M728 93V350H744V100ZM748 121L837 325H751ZM549 338Q748 374 860 328L802 399H612Z"/>
        <path fill="#{near}" opacity=".5" d="M608 418H806L756 440H630ZM693 456H786L674 472Z"/>"""
    if scene == 4:
        return f"""<path fill="#{high}" d="M0 346L122 173 216 176 272 264 409 236 508 329 828 268 991 224 1080 118H1200V600H0Z"/>
        <path fill="#{low}" d="M0 252L340 306 640 415 858 362 1200 261V600H0Z"/>
        <g {palette}><path d="M0 430L381 350H710L791 397 1200 353V600H0Z"/>
        <path d="M487 361V274A101 101 0 0 1 689 274V366ZM458 265H715V285H458Z"/>
        <path d="M572 213L787 70 807 101 595 240ZM339 382V80H353V386ZM282 208L345 87 409 208Z"/>
        <path fill="#{sun}" d="M512 309H556V324H512ZM569 309H614V324H569ZM629 309H666V324H629ZM322 180L345 121 371 180Z"/></g>"""
    lines = "".join(f'<path d="M600 319L{i} 616"/>' for i in range(-1150, 2460, 164))
    return f"""<path fill="#{high}" d="M0 168L327 290 526 216 713 302 1023 118 1200 212V600H0Z"/>
    <path {palette} d="M0 321H1200V600H0Z"/>
    <g fill="none" stroke="#{sun}" opacity=".43" stroke-width="4">{lines}
    <path d="M0 340H1200M0 365H1200M0 403H1200M0 461H1200M0 553H1200"/></g>
    <path fill="#{near}" stroke="#{sun}" stroke-width="13" d="M378 325L520 100 650 325Z"/>
    <circle fill="#{low}" cx="726" cy="305" r="112" stroke="#{sun}" stroke-width="17"/>"""


def illustration(index, kind):
    sky, horizon, sun, high, low, near = COLORS[index % len(COLORS)]
    x = 780 if kind != "cover" else 649
    y = 172 + (index * 23) % 99
    n = 56 * (index % 5)
    stars = "".join(
        f'<circle cx="{(i * 721 + 31 * index) % 1200}" cy="{(17 * i * i + 43 * i) % 245}" r="{1 + (i % 4) / 3}" fill="#fff" opacity=".52"/>'
        for i in range(45)
    )
    pines = "".join(
        f'<use href="#tree" transform="translate({i * 31} {465 + int(((i - 19) / 2) ** 2) + ((i * 83) % 31)}) scale({0.34 + ((i * 57) % 24) / 18:.2f})"/>'
        for i in range(40)
    )
    backdrop = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 600" width="1200" height="600" preserveAspectRatio="xMidYMid slice">
    <defs>
    <linearGradient id="sky" x1="0" y1="0" x2=".18" y2="1"><stop stop-color="#{sky}"/><stop offset=".63" stop-color="#{horizon}"/><stop offset="1" stop-color="#{sun}"/></linearGradient>
    <linearGradient id="glow" x1="0" y1="0" x2="0" y2="1"><stop stop-color="white" stop-opacity=".55"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient>
    <path id="tree" d="M-17 0 -7 -17H-13L-5 -31H-10L0 -57 10 -31H5L13 -17H7L17 0Z" fill="#{near}"/>
    </defs>
    <rect width="1200" height="600" fill="url(#sky)"/>{stars}
    <circle cx="{x}" cy="{y}" r="144" fill="#{sun}" opacity=".09"/>
    <circle cx="{x}" cy="{y}" r="115" fill="#{sun}" opacity=".14"/>
    <circle cx="{x}" cy="{y}" r="89" fill="#{sun}"/>
    <circle cx="{x}" cy="{y}" r="89" fill="url(#glow)"/>
    """
    if index % 6:
        view = scenery(index, sun, high, low, near)
        if index >= 6:
            view = f'<g transform="translate(1200) scale(-1 1)">{view}</g>'
        return (backdrop + view + "</svg>").encode("utf8")
    return (
        backdrop
        + f"""<path d="M0 305 208 265 305 282 437 222 492 232 705 323 900 253 1200 292V600H0Z" fill="#{sun}" opacity=".34"/>
    <path fill="#{high}" d="M0 373 118 323 173 338 341 211 450 335 530 280 590 341 748 273 841 214 917 {100 + n // 4} 960 180 989 202 1078 319 1200 248V600H0Z"/>
    <path d="M540 356 748 273 841 214 917 {100 + n // 4} 871 211 846 244 825 241 795 281 740 292 678 340Z" fill="#{sun}" opacity=".75"/>
    <path d="M917 {100 + n // 4} 947 272 990 360 874 294Z" fill="#{low}" opacity=".76"/>
    <path d="M0 380 Q230 310 524 412 T950 372 L1200 286V600H0Z" fill="#{low}"/>
    <path d="M0 290 210 371 340 445 480 452 640 505 840 468 1200 387V600H0Z" fill="#{near}" opacity=".84"/>
    {pines}
    <path d="M0 504Q315 464 673 490T1200 467V600H0Z" fill="#{near}"/>
    </svg>"""
    ).encode("utf8")
