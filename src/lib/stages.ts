// The Transfers tracker's deal stages and club finder. Pure TypeScript with no other imports, safe in the browser.
//
// Deal stages use Fabrizio Romano's own wording (from Scout's study of 800 of his posts). A post gets the highest
// stage it matches, in this order:
//   1 Interest     keen, interest, considering
//   2 Talks        contacts, talks, negotiations, approach (also "working on a new deal")
//   3 Bid          bid, official bid, proposal, offer, bid rejected
//   4 Advanced     advanced talks, close to (signing...), set to (sign, join...), personal terms agreed
//   5 Agreement    verbal agreement, agreement in place / reached, deal agreed / done, all done, green light
//   6 HERE WE GO   "here we go!" (not "the Here We Go podcast")
//   7 Final steps  medical booked / tests, documents being exchanged, contract signed, "signs new deal"
//   8 Official     starts with "OFFICIAL:" and has transfer words (he also writes "OFFICIAL: starting XI")
// "Off" (deal off, collapsed, fell through, ❌, ⛔️) overrides everything, but only on a post about a transfer
// (❌ also marks injuries). "BREAKING:" and "EXCLUSIVE:" are just prefixes, and 🚨 and the coloured circles
// (club colours) mean nothing on their own.
// Words like "interest", "talks" or "offer" only count when the post also talks about a deal, a contract, a fee...,
// so a quote like "we were open to talks with the referee" isn't a transfer.

import type { TransferStage } from "./types";

type DealStage = Exclude<TransferStage, "off" | "rumour">;

export const STAGE_ORDER: DealStage[] = ["interest", "talks", "bid", "advanced", "agreement", "herewego", "final", "official"];

export const STAGE_LABEL: Record<TransferStage, string> = {
  interest: "Interest",
  talks: "Talks",
  bid: "Bid",
  advanced: "Advanced",
  agreement: "Agreement",
  herewego: "HERE WE GO",
  final: "Final steps",
  official: "Official",
  off: "Off",
  rumour: "Rumour",
};

/** The tracker's filter chips, and which stages each one shows. */
export const STAGE_CHIPS: { id: string; label: string; stages: TransferStage[] | null; hint?: string }[] = [
  { id: "all", label: "All", stages: null },
  { id: "herewego", label: "HERE WE GO", stages: ["herewego", "final"], hint: "Includes medicals and signed contracts" },
  { id: "agreement", label: "Agreement", stages: ["agreement"] },
  { id: "advanced", label: "Advanced", stages: ["advanced", "bid"], hint: "Includes bids and offers" },
  { id: "talks", label: "Talks", stages: ["talks", "interest"], hint: "Includes early interest" },
  { id: "rumours", label: "Rumours", stages: ["rumour"], hint: "BBC Sport's gossip column" },
  { id: "official", label: "Official", stages: ["official"] },
  { id: "off", label: "Off", stages: ["off"] },
];

/**
 * Words that show a post is about a deal (a signing, a contract, a fee, a manager's job...). "Offer", "proposal"
 * and "medical" aren't here on purpose: they're the words being checked ("medical tests confirmed an injury").
 */
const DEAL_WORDS =
  /[€£$]\s?\d|\b(\d+(\.\d+)?\s?m\b|million|sign(s|ed|ing|ings)?|deal|contract|transfer|join(s|ed|ing)?|move|loan|fee|bids?|negotiat\w*|agreement|personal terms|clause|buy|sell|sale|exit|leave|leaving|depart\w*|extension|extend\w*|renew\w*|target|replace\w*|candidate|head coach|manager|director|january|summer|window|free agent)\b/i;

/**
 * One way of saying a stage. `weak`: only counts when the post is clearly about a deal (see DEAL_WORDS).
 * `pending`: doesn't count when it's still only hoped for ("closer to a deal done", "hope to get the deal done").
 */
type Cue = { re: RegExp; weak?: true; pending?: true };
const weak = (re: RegExp, pending = false): Cue => ({ re, weak: true, ...(pending ? { pending: true as const } : {}) });
const strong = (re: RegExp, pending = false): Cue => ({ re, ...(pending ? { pending: true as const } : {}) });

const PATTERNS: Record<DealStage, Cue[]> = {
  interest: [weak(/\bkeen\b/i), weak(/\binterest(ed)?\b/i), weak(/\bconsidering\b/i), weak(/\bmonitoring\b/i)],
  talks: [
    weak(/\bcontacts\b/i),
    weak(/\bcontact with\b/i),
    weak(/\btalks\b/i),
    strong(/\bnegotiat(ed|ing|ions?)\b/i),
    // "made an approach", "approached for", "have approached": not "the approach that defines my work".
    weak(/\b(an|first|formal|official|concrete|new) approach\b|\bapproach(ed)? (for|to sign|about|over|regarding)\b|\b(has|have|had) approached\b|\bapproach made\b/i),
    strong(/\bworking on (a |the )?(new )?(deal|contract|signing|move|extension)\b/i),
  ],
  bid: [strong(/\bbids?\b/i), weak(/\bproposals?\b/i), weak(/\boffers?\b/i), weak(/\boffered\b/i)],
  advanced: [
    strong(/\badvanced (talks|negotiations|stages?)\b/i),
    strong(/\btalks (are |now )?(at an |in )?advanced\b/i),
    strong(/\b(final|last) stages?\b/i),
    weak(/\bclose to (sign|join|complet|agree|seal|final|reach|an? (agreement|deal)|the deal|becom|replac|be(ing)? (the )?new)/i),
    weak(/\b(getting |now )?closer to\b/i),
    weak(/\bclosing in on\b/i),
    weak(/\bset to (sign|join|complete|leave|become|be (the )?new|extend|renew|undergo|travel|replace|seal|finali[sz]e|agree|move|depart|stay|take over)\b/i),
    strong(/\bpersonal terms\b/i),
    strong(/\bagreed (personal )?terms\b|\bterms agreed\b/i),
    strong(/\bwaiting for (the )?green light\b/i),
  ],
  agreement: [
    strong(/\bverbal agreement\b/i, true),
    strong(/\bagreement (now )?(is )?(in place|reached|done|agreed|sealed|found)\b/i, true),
    strong(/\b(full|total|final|club[- ]to[- ]club|complete) agreement\b/i, true),
    strong(/\breach(ed|es)? (an? |full |total |verbal |final )?(agreement|deal)\b/i, true),
    strong(/\bdeal (has |have )?(now )?(been )?(agreed|done|reached|sealed|in place|struck)\b/i, true),
    weak(/\b(all|it'?s|it is|everything) done\b/i, true),
    strong(/\bdone deal\b/i, true),
    weak(/\bgreen light\b(?! (needed|awaited|still|required|pending))/i, true),
    strong(/\bagree[sd]? (to )?(a |the |new |his |on )?(sign|deal|contract|move|join|fee|extension)/i, true),
    weak(/\bha(s|ve) agreed\b/i, true),
    strong(/\bclosed (now )?(the )?(agreement|deal)\b|\bdeals? (has |have )?(now )?(been )?closed\b/i, true),
  ],
  herewego: [strong(/\bhere we go\b(?!\s*(podcast|show|episode))/i)],
  final: [
    strong(/\bmedicals? (are |is )?(now )?(booked|scheduled|planned|underway|completed|done|today|tomorrow)\b/i, true),
    strong(/\b(completed|done|passed|undergone) (a |his |the )?medical\b/i),
    weak(/\bmedical tests?\b/i, true),
    weak(/\bundergo(es|ing)? (the |his |a )?medical\b/i, true),
    strong(/\bdocuments? (are |is |being |now |have |has |been |all )*(exchanged|signed|prepared|checked)\b/i, true),
    strong(/\b(signed|exchanging) (all )?(the )?documents\b/i),
    strong(/\b(contracts?|deal|papers) (are |is |has |have )?(now )?(been |being )?signed\b/i, true),
    strong(/\bsigned (his |her |the |a |new )?([\p{L}.'-]+ ){0,3}(contract|deal|papers)\b/iu),
    strong(/\bsigns (his |her |the |a |new )?([\p{L}.'-]+ ){0,3}(contract|deal)\b/iu),
    strong(/\bsign(s|ed)? (in )?as (the |a )?new\b/i),
    strong(/\bnew \p{Lu}[\p{L}.'-]*( \p{Lu}[\p{L}.'-]*){0,2} (player|signing|goalkeeper|striker|defender|midfielder|winger|head coach|manager)\b/u),
    weak(/\bha(s|ve) joined\b/i),
    strong(/\bcompleted (\w+ )?(signings?|deal|move|transfer)\b/i),
    strong(/\bwill sign (today|tonight|now)\b/i),
    // "by signing new contract until 2034" (but "close to signing a new contract" is still Advanced)
    strong(/\bsigning (a |his |the )?new (long[- ]term )?(contract|deal)\b/i, true),
    strong(/\b(deal|move|transfer|signing) (has been |is |now )*(completed|complete)\b/i, true),
  ],
  official: [], // checked separately: the post has to start with "OFFICIAL"
};

/** Words an "OFFICIAL:" post needs to be a transfer (and not "OFFICIAL: starting XI" or an award). */
const OFFICIAL_DEAL =
  /\b(sign(s|ed|ing)?|joins?|joined|contract|deal|loan|transfer|fee|permanent|until (june |july )?20\d\d|new (head )?coach|new manager|appoint(ed|s)?|unveil\w*|extension|extends?|renew\w*|complete[sd]?|arrives?|departure|leaves?|leaving|released|sacked|part(s|ed)? ways|replac\w*|takes? over|move)\b/i;

/** A deal that's off. These count on a post about a deal... */
const OFF = [
  /\b(deal|move|transfer|talks|negotiations|bid|it|everything)( is| are|'s| has| have)? (now |currently )?(off|collapsed|dead)\b/i,
  /\b(deal|move|transfer|talks|negotiations)\b[^.]{0,60}\b(off|collaps\w*|fell through|falls through|broke down|break down|called off|cancel+ed)\b/i,
];
/** ...and these only on a post that already has a deal stage ("He collapsed in training" and ❌ for injuries aren't). */
const OFF_MARKS = [/\bOFF\b/, /[❌⛔]/u];

/** "no negotiations", "not close to signing": the words are there, but they say it isn't happening. */
const NEGATED = /\b(no|not|never|nothing|without|den(y|ies|ied))\b[^.,;:!?]{0,24}$/i;
/** "closer to ... deal done", "hope to get the deal done", "can reach an agreement": not done yet. */
const HOPED = /\b(clos(e|er|ing)( in)? (to|on)|near(ing|s)?|hopes?|hoping|try(ing)?|wants?|aim(ing|s)?|getting|could|would|can|might|if|in case|expect(ed|s)?|waiting)\b[^.,;:!?]{0,30}$/i;

/** "move in jeopardy after medical tests": something went wrong, so it isn't a step forward. */
const TROUBLE = /\b(jeopardy|doubts?|at risk|problems?|issues?|failed|failing)\b[^.]{0,30}$/i;
/** For "off": "in case the deal collapses" isn't off. */
const IF_OFF = /\b(if|in case|could|might|would|risk)\b[^.,;:!?]{0,30}$/i;

function says(t: string, cue: Cue): boolean {
  const m = cue.re.exec(t);
  if (!m) return false;
  const before = t.slice(Math.max(0, m.index - 40), m.index);
  return !NEGATED.test(before) && !(cue.pending && (HOPED.test(before) || TROUBLE.test(before)));
}

/** The text without its opening emoji and "BREAKING:" / "EXCLUSIVE:" / "EXCL:" prefix. */
function opening(text: string): string {
  return text.replace(/^[^\p{L}\p{N}]+/u, "").replace(/^(BREAKING|EXCLUSIVE|EXCL|Breaking|Exclusive)\s*[:!-]?\s*/, "").replace(/^[^\p{L}\p{N}]+/u, "");
}

/** The deal stage a post or headline is at, or null when it isn't about a transfer. */
export function dealStage(text: string): TransferStage | null {
  const t = text.replace(/\s+/g, " ");
  const aboutDeal = DEAL_WORDS.test(t);
  let best: DealStage | null = null;
  if (/^official\b/i.test(opening(t)) && OFFICIAL_DEAL.test(t)) best = "official";
  else {
    // From the last stage back to the first: the first one that matches is the highest.
    for (let i = STAGE_ORDER.length - 1; i >= 0 && !best; i--) {
      const stage = STAGE_ORDER[i];
      if (PATTERNS[stage].some((c) => (aboutDeal || !c.weak) && says(t, c))) best = stage;
    }
  }
  return isOff(text, best, aboutDeal) ? "off" : best;
}

/**
 * Off overrides everything, when it's about this deal: in the first paragraph ("BREAKING: deal OFF"), or anywhere
 * when nothing else was found. A later "after the Hull City deal collapsed" under a new "here we go!" is history.
 */
function isOff(text: string, best: DealStage | null, aboutDeal: boolean): boolean {
  const offIn = (s: string) => {
    const t = s.replace(/\s+/g, " ");
    const words = OFF.some((re) => {
      const m = re.exec(t);
      if (!m) return false;
      const before = t.slice(Math.max(0, m.index - 40), m.index);
      // "deal, NOT off yet" says no inside the match itself.
      return !NEGATED.test(before) && !IF_OFF.test(before) && !/\b(not|no|never)\b/i.test(m[0]);
    });
    return ((best !== null || aboutDeal) && words) || (best !== null && OFF_MARKS.some((re) => re.test(t)) && !/\bnot\s+off\b/i.test(t));
  };
  const first = text.split(/\n\s*\n|\n/)[0] ?? text;
  if (offIn(first)) return true;
  return best === null && offIn(text);
}

// ---------- clubs ----------

export interface ClubNames {
  /** How it's shown in the club filter, e.g. "Man Utd". */
  name: string;
  /** Every way of writing it, e.g. "Manchester United", "Man United", "Man Utd". */
  aliases: string[];
}

/**
 * Big clubs and the short forms people use (including Fabrizio's hashtags like #MUFC and "OL" for Lyon). The Premier League, LaLiga, Serie A, Bundesliga and Ligue 1 teams from
 * ESPN's tables are added to these at run time (see src/lib/social/transfers.ts). Names that are also ordinary words
 * or places ("Villa", "Palace", "Forest", "Nice", "Paris", "City", "United", "Real") are only matched in full.
 */
export const CLUBS: ClubNames[] = [
  { name: "Arsenal", aliases: ["Arsenal", "#AFC"] },
  { name: "Aston Villa", aliases: ["Aston Villa", "#AVFC"] },
  { name: "Bournemouth", aliases: ["AFC Bournemouth", "Bournemouth", "#AFCB"] },
  { name: "Brentford", aliases: ["Brentford"] },
  { name: "Brighton", aliases: ["Brighton & Hove Albion", "Brighton"] },
  { name: "Chelsea", aliases: ["Chelsea", "#CFC"] },
  { name: "Crystal Palace", aliases: ["Crystal Palace", "#CPFC"] },
  { name: "Everton", aliases: ["Everton", "#EFC"] },
  { name: "Fulham", aliases: ["Fulham"] },
  { name: "Leeds", aliases: ["Leeds United", "Leeds", "#LUFC"] },
  { name: "Liverpool", aliases: ["Liverpool", "#LFC"] },
  { name: "Man City", aliases: ["Manchester City", "Man City", "#MCFC"] },
  { name: "Man Utd", aliases: ["Manchester United", "Man United", "Man Utd", "#MUFC"] },
  { name: "Newcastle", aliases: ["Newcastle United", "Newcastle", "#NUFC"] },
  { name: "Nottm Forest", aliases: ["Nottingham Forest", "Nottm Forest", "#NFFC"] },
  { name: "Spurs", aliases: ["Tottenham Hotspur", "Tottenham", "Spurs", "#THFC", "#COYS"] },
  { name: "West Ham", aliases: ["West Ham United", "West Ham", "#WHUFC"] },
  { name: "Wolves", aliases: ["Wolverhampton Wanderers", "Wolverhampton", "Wolves", "#WWFC"] },
  { name: "Sunderland", aliases: ["Sunderland", "#SAFC"] },
  { name: "Real Madrid", aliases: ["Real Madrid"] },
  { name: "Barcelona", aliases: ["FC Barcelona", "Barcelona", "Barça", "Barca"] },
  { name: "Atlético Madrid", aliases: ["Atlético Madrid", "Atletico Madrid", "Atlético de Madrid", "Atlético", "Atletico", "Atleti", "Atléti"] },
  { name: "Athletic Club", aliases: ["Athletic Club", "Athletic Bilbao"] },
  { name: "Real Sociedad", aliases: ["Real Sociedad"] },
  { name: "Real Betis", aliases: ["Real Betis", "Betis"] },
  { name: "Sevilla", aliases: ["Sevilla"] },
  { name: "Villarreal", aliases: ["Villarreal"] },
  { name: "Valencia", aliases: ["Valencia"] },
  { name: "Girona", aliases: ["Girona"] },
  { name: "Inter Miami", aliases: ["Inter Miami"] },
  { name: "Inter", aliases: ["Internazionale", "Inter Milan", "Inter"] },
  { name: "AC Milan", aliases: ["AC Milan", "Milan"] },
  { name: "Juventus", aliases: ["Juventus", "Juve"] },
  { name: "Napoli", aliases: ["Napoli"] },
  { name: "Roma", aliases: ["AS Roma", "Roma"] },
  { name: "Lazio", aliases: ["Lazio"] },
  { name: "Atalanta", aliases: ["Atalanta"] },
  { name: "Fiorentina", aliases: ["Fiorentina"] },
  { name: "Como", aliases: ["Como"] },
  { name: "Bayern", aliases: ["Bayern Munich", "Bayern München", "FC Bayern", "Bayern"] },
  { name: "Dortmund", aliases: ["Borussia Dortmund", "Dortmund", "BVB"] },
  { name: "Leverkusen", aliases: ["Bayer Leverkusen", "Leverkusen"] },
  { name: "RB Leipzig", aliases: ["RB Leipzig", "Leipzig"] },
  { name: "Stuttgart", aliases: ["VfB Stuttgart", "Stuttgart"] },
  { name: "Frankfurt", aliases: ["Eintracht Frankfurt", "Frankfurt"] },
  { name: "PSG", aliases: ["Paris Saint-Germain", "Paris Saint Germain", "PSG"] },
  { name: "Marseille", aliases: ["Olympique de Marseille", "Marseille"] },
  { name: "Lyon", aliases: ["Olympique Lyonnais", "Olympique Lyon", "Lyon", "OL"] },
  { name: "Monaco", aliases: ["AS Monaco", "Monaco"] },
  { name: "Lille", aliases: ["Lille"] },
  { name: "Nice", aliases: ["OGC Nice"] },
  { name: "Benfica", aliases: ["Benfica"] },
  { name: "Porto", aliases: ["FC Porto", "Porto"] },
  { name: "Sporting CP", aliases: ["Sporting CP", "Sporting Lisbon", "Sporting"] },
  { name: "Ajax", aliases: ["Ajax"] },
  { name: "PSV", aliases: ["PSV Eindhoven", "PSV"] },
  { name: "Feyenoord", aliases: ["Feyenoord"] },
  { name: "Celtic", aliases: ["Celtic"] },
  { name: "Rangers", aliases: ["Rangers"] },
  { name: "Galatasaray", aliases: ["Galatasaray"] },
  { name: "Fenerbahçe", aliases: ["Fenerbahçe", "Fenerbahce"] },
  { name: "Al Nassr", aliases: ["Al Nassr", "Al-Nassr"] },
  { name: "Al Hilal", aliases: ["Al Hilal", "Al-Hilal"] },
  { name: "Al Ittihad", aliases: ["Al Ittihad", "Al-Ittihad"] },
  { name: "Al Ahli", aliases: ["Al Ahli", "Al-Ahli"] },
  { name: "Club Brugge", aliases: ["Club Brugge"] },
  { name: "Flamengo", aliases: ["Flamengo"] },
  { name: "Palmeiras", aliases: ["Palmeiras"] },
];

/** Short names that are also ordinary words or places, so they're never matched on their own. */
const TOO_VAGUE = new Set(["Real", "City", "United", "Athletic", "Palace", "Forest", "Villa", "Nice", "Paris", "Sporting", "Union", "Olympique", "Inter"]);

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Adds ESPN's team names (e.g. "Brighton & Hove Albion" / "Brighton") to the list, skipping clubs it already has.
 * `teams`: [full name, short name] pairs.
 */
export function withEspnTeams(base: ClubNames[], teams: [string, string][]): ClubNames[] {
  const known = new Set(base.flatMap((c) => c.aliases.map((a) => a.toLowerCase())));
  const out = [...base];
  for (const [full, short] of teams) {
    const names = [full, short].filter((n, i, all) => n && n.length >= 3 && all.indexOf(n) === i && !TOO_VAGUE.has(n));
    if (names.length === 0 || names.some((n) => known.has(n.toLowerCase()))) continue;
    names.forEach((n) => known.add(n.toLowerCase()));
    out.push({ name: short && !TOO_VAGUE.has(short) ? short : full, aliases: names });
  }
  return out;
}

/**
 * A function that finds the clubs named in a text, in the order they first appear. Names are matched as whole
 * words, as written (so "Lens" the club but not "lens"), or in capitals ("BARCELONA"). Longer names are matched
 * first and taken out, so "Inter Miami" isn't also "Inter" and "Real Madrid" isn't also "Madrid".
 */
export function clubFinder(clubs: ClubNames[]): (text: string) => string[] {
  const entries = clubs
    .flatMap((c) => c.aliases.map((alias) => ({ alias, name: c.name })))
    .sort((a, b) => b.alias.length - a.alias.length)
    .map(({ alias, name }) => {
      const body = alias.toUpperCase() === alias ? escapeRe(alias) : `(?:${escapeRe(alias)}|${escapeRe(alias.toUpperCase())})`;
      return { name, re: new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, "gu") };
    });
  return (text: string) => {
    let rest = text;
    const found: { name: string; at: number }[] = [];
    for (const { name, re } of entries) {
      re.lastIndex = 0;
      rest = rest.replace(re, (m: string, at: number) => {
        found.push({ name, at });
        return " ".repeat(m.length);
      });
    }
    const seen = new Set<string>();
    return found
      .sort((a, b) => a.at - b.at)
      .map((f) => f.name)
      .filter((n) => (seen.has(n) ? false : (seen.add(n), true)));
  };
}
