// Prayer times for London, from the London Unified Prayer Timetable that Pulse uses (Pulse's src/data/prayer-times.json),
// from 14 Dec 2026 to 31 Dec 2027. Each day is 6 times (Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha) as minutes after
// midnight, London clock time, 2 letters each. The countdown runs live; the picture changes at each prayer and midnight.
const TT = "9ebAi0kgnzqc9fbBi1kgnzqc9hbCi1kgnzqc9hbCi2khnzqc9ibDi2khnzqc9jc0i3khnAqd9kc0i3kinAqd9lc1i4kinBqe9lc1i4kjnBqe9mc2i5kjnCqf9mc2i5kknCqf9nc3i6klnDqg9pc3i6klo0qh9pc3i7kmo0qh9pc3i7kno1qi9qc3i8koo2qj9qc3i8koo3qk9qc3i9kpo4ql9qc3i9kro5qm9qc3i9kso6qn9qc3iakto7qo9qc3iakuo8qp9pc2ibkvo9qq9pc2ibkwoaqr9pc2ickxocqt9oc1ickyodqu9oc1idkAoeqv9nc0idkBogqx9mbDidkCohqy9mbDiekDojqA9lbCiel0okqB9kbBiel2omqD9kbBifl3onr09jbAifl4opr29ibzigl5oqr39hbyigl7osr59gbxigl8our79fbwiglaovr89ebvihlboxra9cbtihlcozrc9bbsihleoArd9abriilfoCrf99bqiilgp0rh98bpiilip1ri96bniiljp3rk95bmiillp5rm93bkijlmp7ro92bjijlop9rq90bhijlpparr8Dbgijlrpcrs8Bbeijlspert8Abdijltpgru8ybbijlvpirw8xbaijlwpjrw8vb8iklyplry8tb6iklzpnrz8rb4iklBpprB8qb3iklCprrC8ob1ikm0pts08maDikm1pus18kaBikm2pws38iazikm4pys48gaxikm5pAs68fawikm7pCs88dauikm8q0sa8basikmaq1sa89aqijmbq3sc87aoijmcq5se85amijmeq7sg83akijmfq9sh81aiijmgqasi7Dagijmiqcsk7Aadijmjqesm7yabijmkqgsn7wa9iimmqisp7ua7iimnqjsq7sa5iimoqlss7qa3iimpqnst7oa1iimrqpsv7m9Dihmsqqsv7j9Aihmtqssx7h9yihmuqusy7f9wihmwqwsA7d9uihmxqxsA7a9rigmyqzsC789pigmzqBsD769nigmAqDt1749ligmBr0t2729jifmDr2t46D9gifn0r4t56B9eifn1r5t66z9cien2r7t86w99ien3r9ta6u97ien4rbtb6s95ien5rctc6q93idn6rete6o90idn7rgtg6m8Cidn8rhtg6l8Aicn9rjti6i8xicnarltk6g8vicnbrmtl6e8ticncrotm6d8ribndrqto6a8oibnerrtp7ta2jvozt9v77ra0juoAtbv87p9CjuoBtdva7n9zjuoCtevb7l9xjtoDtgvd7j9vjtp0tivf7g9sjtp1tjvf7e9qjtp1tlvh7c9ojsp2tnvj7a9mjsp3tovk779jjsp4tqvm759hjrp5tsvo739fjrp6ttvo719djrp6tvvq6D9bjrp7txvs6A98jqp8tyvt6y96jqp9tAvv6w94jqpatCvx6u92jqpatDvy6s90jppbu1vA6q8Cjppcu3vB6m8zjppdu4vC6k8xjppeu6w06i8vjopeu8w26f8tjopfu9w36d8rjopgubw56b8pjopgudw6688njophuew7668ljopiugw9648jjnpjuiwa618hjnpjujwb5D8fjnpkulwd5B8djnplunwe5y8bjnpluowf5v89jnpmuqwh5u88jnpnuswj5r86jmpnutwk5p84jmpouvwm5m82jmppuwwn5k80jmppuywp5i7DjmpquAwr5g7BjmpruBws5d7zjmpruDwu5c7yjmpsv0wv597wjmpsv2wx577ujmptv3wy557tjmpuv5wz537rjmpuv7wB517qjmpvv8wC4D7ojmpwvax14B7njmpwvbx24z7ljmpxvdx44x7kjmpxvex64w7jjmpyvfx74t7hjmpyvhx94s7gjmpzvixb4q7fjmpzvkxd4o7ejmpAvlxe4m7djmpBvmxg4l7cjnpBvoxi4j7bjnpCvpxj4i7ajnpCvqxl4g79jnpDvrxm4f78jnpDvsxn4d77jnq0vuxq4c76jnq0vvxr4a75jnq0vwxt4a75joq1vxxu4874joq1vyxv4773joq2vzxx4673joq2vAxy4572joq3vBxz4472jpq3vBxz4371jpq3vCxB4271jpq4vDxC4271jpq4w0y04070jpq5w0y03D70jqq5w1y23D70jqq5w2y33D70jqq6w2y33D70jqq6w3y43D70jqq6w3y33D70jrq6w4y33D70jrq7w4y34070jrq7w4y34070jrq7w4y24070jsq7w5y24271jsq8w5y24271jsq8w5y14271jsq8w5y14472jsq8w5y14472jtq8w5y04673jtq8w5y04673jtq8w5xD4774jtq8w4xB4975jtq8w4xA4a75juq8w4xA4b76juq8w3xz4d77juq8w3xy4e78juq8w2xx4f79juq8w2xx4g79juq8w1xv4h7ajvq8w1xv4j7bjvq8w0xu4k7cjvq8vDxs4l7djvq8vDxs4o7fjvq8vCxr4p7gjvq7vBxp4r7hjvq7vAxo4s7ijwq7vzxn4t7jjwq7vyxl4v7kjwq6vxxk4x7mjwq6vwxj4z7njwq6vvxh4A7ojwq5vuxg4C7qjwq5vsxe507rjwq4vrxc517sjwq4vqxb547ujwq3vox9557vjwq3vnx7577wjwq2vmx6597yjwq2vkx45b7zjwq1vjx25d7Bjwq1vhx05f7Cjwq0vgwD5h80jwpDvewB5j81jwpDvdwB5l83jwpCvbwz5n84jwpBv9wx5p86jwpBv8ww5r87jwpAv6wu5t89jvpzv4wt5u8ajvpyv2wr5x8cjvpxv0wp5z8ejvpwuDwo5A8fjvpwuBwm5D8hjvpvuzwl608ijvpuuxwj628kjuptuvwh648ljupsutwf668njuprurwd688pjupqupwc6a8qjuppunwa6c8sjtpnulw86d8tjtpmujw66g8vjtpluhw46i8xjtpkufw36j8yjspjudw16m8AjspiubvD6n8Bjspgu9vB6p8Djspfu6vz6r90jrpeu4vx6t92jrpdu2vv6v94jrpbu0vt6x95jrpatCvs6z97jqp9tAvq6A98jqp7txvn6C9ajqp6tvvm709cjpp5ttvk719djpp3trvi739fjpp2tovg749gjop0tmve769ijooDtkvc789kjooBtivb799ljnoAtfv87b9njnoztdv67c9ojnoxtbv47e9qjmovt9v37g9sjmout6v07h9tjmost4uC7j9vjlort2uA7k9wjlopsDuy7n9yjkoosBuw7p9Ajkomszuu7q9Bjkokswur7t9Djjojsuup7ua0jjohssun7wa2jjogspul7za4jioesnuj7Aa5jiocsluh7Ca7jiobsjuf80a8jho9sgud82aajho7seub84acjho6scu986adjgo4s9u688afjgo2s7u489agjgo1s5u28aaijfnDs2u08cakjfnBs0tC8daljfnzrCtB8fanjenyrAtz8gapjenwrxtw8haqjenurvtu8jasjdntrttu8kaujdnrrrts8lavjdnprotp8naxjdnormtn8oazjcnmrktl8paAjcnkritj8raCjcnirgtj8sb0jcnhrdtg8tb1jbnfrbte8vb3jbndr9tc8wb5jbncr7ta8xb6jbnar5t88zb8jan9r3t68Bbajan7r1t48Cbcjan5qDt48Dbdjan4qBt290bfjan2qzt092bhjan1qxsC94bjjamDqvsC94bkj9mBqtsA96bmj9mAqrsy98boj9myqpsw99bqj9mxqnsu9abrj9mvqlss7wa9htlaoDr67yabhtl8oBr57Aadhtl7ozr37Baehtl6oyr37Caghtl4owr180aihtl3our082akhtl2otqD82alhtl0orqC84anhtkDopqA86aphtkCooqA87arhtkBomqy88ashtkzolqx8aauhukyojqv8bawhukxoiqv8dayhukwogqt8eazhukvofqs8faBhukuodqq8haDhuktocqq8ib0hvksobqp8kb2hvkroaqo8mb4hvkqo8qm8nb5hvkpo7qm8pb7hwkoo6ql8rb9hwkoo5qk8sbahwkno4qj8ubchwkmo3qj8vbdhxkmo2qi8xbfhxklo1qh8ybghxkko0qg8Abihykko0qh8BbjhykjnDqg8DblhykjnCqf90bmhzkjnCqf91bnhzkinBqe93bphAkinBqe94bqhAkinAqd95brhAkhnAqd96bshBkhnzqc98buhBkhnzqc99bvhCkhnzqc9abwhCkhnzqc9bbxhDkhnyqb9cbyhDkhnyqb9dbzi0khnyqb9ebAi0khnyqb9fbBi1khnyqb9gbBi1kinzqc9hbCi1kinzqc9ibDi2kinzqc9jc0i2kjnzqc9kc0i3kjnAqd9lc1i3kjnAqd9lc1i4kknBqe9mc2i4kknBqe9mc2i5klnCqf9mc2i5kmnDqg9pc3i6kmnDqg9pc3i6kno0qh9pc3i7koo1qi9qc3i7koo2qj9qc3i8kpo3qk9qc3i8kqo4ql";
const ABC = "0123456789abcdefghijklmnopqrstuvwxyzABCD", ZONE = "Europe/London";
const NAMES = [["Fajr", "الفجر"], ["Sunrise", "الشروق"], ["Dhuhr", "الظهر"], ["Asr", "العصر"], ["Maghrib", "المغرب"], ["Isha", "العشاء"]];

// from start.js, as they are
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o });
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };

// Pulse's look: near-black, its gold for prayer, soft white ink. The same in Light and Dark mode, as in Pulse.
const GOLD = "#FFD36B", LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const { t, second, muted, root: base } = system({ ground: "#05060B", well: "#121624", ink: "#EEF1F8", gray: "#EEF1F8B3", accent: GOLD, muted: "#EEF1F88C" });

// London time: the offset from UTC at a moment (GMT or BST), and the moment of a London clock time on a day.
const offsetIn = (zone, ms) => { const p = {}; for (const { type, value } of formatOf("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(new Date(ms))) p[type] = +value; return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute) - ms) / 60000) * 60000; };
const momentOf = (day, minutes) => { const guess = day * DAY + minutes * 60000; return guess - offsetIn(ZONE, guess); };
const FIRST = dayAt(2026, 12, 14), COUNT = TT.length / 12;
const clock = m => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");

// The 6 times of a London day, or null when the timetable doesn't have it.
const timesOf = day => {
  const i = day - FIRST;
  if (!(i >= 0 && i < COUNT)) return null;
  return NAMES.map(([name, ar], k) => { const c = TT.substr((i * 6 + k) * 2, 2), m = ABC.indexOf(c[0]) * 40 + ABC.indexOf(c[1]); return { k, name, ar, clock: clock(m), at: momentOf(day, m) }; });
};
// What to show at a moment: today's times, the next prayer (after Isha: tomorrow's Fajr) and the last one.
const snapshot = now => {
  const day = dayOf(now, ZONE), today = timesOf(day);
  if (!today) return null;
  const prayers = today.filter(p => p.k !== 1), next = prayers.find(p => p.at > now);
  if (next) return { today, next, tomorrow: false, prev: [...prayers].reverse().find(p => p.at <= now) ?? timesOf(day - 1)?.[5] ?? { at: momentOf(day, 0) }, day };
  const fajr = timesOf(day + 1)?.[0];
  return fajr ? { today, next: fajr, tomorrow: true, prev: today[5], day } : null;
};

// Parts shared by the sizes.
// "London" is added when the phone is on another time zone: the times stay London's.
const away = ctx => offsetIn(ctx.timeZone, ctx.now) !== offsetIn(ZONE, ctx.now);
const label = (s, ctx) => (s.tomorrow ? "Tomorrow" : "Next prayer") + (away(ctx) ? " · London" : "");
const countdown = (s, ctx, font) => Text({ timerInterval: [ctx.now, s.next.at], countsDown: true, font, weight: "bold", color: GOLD, monospacedDigit: true, lineLimit: 1, minScale: 0.7, accentable: true });
const bar = s => Progress({ timerInterval: [s.prev.at, s.next.at], tint: GOLD });
// Today's times: the next one in gold and semibold, past ones faded.
const rows = (s, ctx, font, pitch) => s.today.map(p => {
  const next = !s.tomorrow && p.k === s.next.k, past = p.at <= ctx.now, o = { color: next ? GOLD : past ? muted : "#EEF1F8", weight: next ? "semibold" : "regular" };
  return HStack({ spacing: 8, height: pitch }, t(p.name, font, o.weight, { ...o, ...LEFT }), t(p.clock, font, o.weight, { ...o, monospacedDigit: true }));
});
// In small the words are shorter: "Next" or "Tomorrow", and "13:36 London" when away.
const lead = (s, ctx, small) => VStack({ align: "leading", spacing: 2, ...LEFT },
  second(small ? (s.tomorrow ? "Tomorrow" : "Next") : label(s, ctx), 15), t(s.next.name, 28, "bold", { minScale: 0.8 }),
  second(small ? s.next.clock + (away(ctx) ? " London" : "") : "at " + s.next.clock, 15, { minScale: 0.7 }));
const missing = () => VStack({ align: "leading", spacing: 6, ...FULL, frameAlign: "topLeading" },
  t("Prayer times", 17, "semibold"), second("The timetable has ended. Ask Claude to add the new year.", 15, { lineLimit: 4 }));

widget = {
  layout: 2,
  initialState: {},
  refreshMinutes: 720,
  // A new picture at each prayer, sunrise and London midnight, for the next 2 days; the countdown runs by itself.
  timeline(ctx) {
    const day = dayOf(ctx.now, ZONE), out = [];
    for (let d = day; d <= day + 2; d++) {
      for (const p of timesOf(d) ?? []) out.push(p.at + 1000);
      out.push(momentOf(d + 1, 0) + 1000);
    }
    return [...new Set(out)].filter(at => at > ctx.now && at <= ctx.now + 2 * DAY).sort((a, b) => a - b).slice(0, 40).map(at => ({ at, state: {} }));
  },
  render(ctx) {
    const s = snapshot(ctx.now), f = ctx.family, H = ctx.height, root = { ...base, spacing: 0, align: "leading" };
    if (!s) return VStack(root, missing());
    if (f === "small")
      return VStack(root, lead(s, ctx, true), Spacer({ minLength: 4 }), countdown(s, ctx, 28), VStack({ height: 10, frameAlign: "bottom", maxWidth: "infinity" }, bar(s)));
    if (f === "medium")
      return HStack({ ...root, spacing: 16, align: "top" },
        VStack({ align: "leading", spacing: 0, ...LEFT, maxHeight: "infinity" }, lead(s, ctx), Spacer({ minLength: 4 }), countdown(s, ctx, 28), VStack({ height: 10, frameAlign: "bottom" }, bar(s))),
        VStack({ spacing: 0, width: 128 }, rows(s, ctx, 13, (H - 40) / 6)));
    // Large and extra large: the next prayer with its Arabic name, the countdown and the bar, then today's times.
    const top = VStack({ align: "leading", spacing: 2, ...LEFT },
      second(label(s, ctx), 15),
      HStack({ spacing: 8, align: "baseline" }, t(s.next.name, 34, "bold"), t(s.next.ar, 20, "semibold", { color: GOLD }), Spacer()),
      second("at " + s.next.clock + (s.tomorrow ? " tomorrow" : ""), 15),
      countdown(s, ctx, 34),
      VStack({ height: 12, frameAlign: "bottom", maxWidth: "infinity" }, bar(s)));
    const today = VStack({ spacing: 0, maxWidth: "infinity" }, rows(s, ctx, 15, f === "large" ? (H - 40 - 156) / 6 : 26));
    if (f === "large") return VStack({ ...root, spacing: 16 }, top, today);
    // Extra large adds the week ahead: each day's Fajr, Maghrib and Isha.
    const cols = (a, b, c, d, o) => HStack({ spacing: 8, height: 22 }, t(a, 13, "regular", { ...o, ...LEFT }), ...[b, c, d].map(v => t(v, 13, "regular", { ...o, width: 58, frameAlign: "trailing", monospacedDigit: true })));
    const week = Array.from({ length: 7 }, (_, i) => s.day + 1 + i).map(d => ({ d, times: timesOf(d) })).filter(x => x.times);
    return VStack({ ...root, spacing: 16 }, top, today,
      VStack({ spacing: 0, maxWidth: "infinity" }, cols("Week ahead", "Fajr", "Maghrib", "Isha", { color: "#EEF1F8B3" }),
        week.map(({ d, times }) => cols(sayDay(d, ctx.locale), times[0].clock, times[4].clock, times[5].clock, {}))));
  },
  lockScreen: {
    circular: ctx => { const s = snapshot(ctx.now); return s ? VStack({ spacing: 0 }, Text(s.next.name, { font: 13, weight: "semibold", lineLimit: 1, minScale: 0.6 }), Text(s.next.clock, { font: 15, monospacedDigit: true, lineLimit: 1, minScale: 0.6 })) : Text("Ended", { font: 13, lineLimit: 1 }); },
    rectangular: ctx => { const s = snapshot(ctx.now); return s
      ? VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" },
          Text(s.next.name + " · " + s.next.clock + (s.tomorrow ? " tomorrow" : ""), { font: 15, weight: "semibold", lineLimit: 1, minScale: 0.6 }),
          Text({ timerInterval: [ctx.now, s.next.at], countsDown: true, font: 15, monospacedDigit: true, lineLimit: 1 }),
          Progress({ timerInterval: [s.prev.at, s.next.at] }))
      : Text("Prayer timetable ended", { font: 15, lineLimit: 2 }); },
    inline: ctx => { const s = snapshot(ctx.now); return s ? HStack(Text(s.next.name + " in"), Text({ date: s.next.at, style: "timer" })) : Text("Prayer times ended"); },
  },
};
