// Index ticker (FTSE 100, S&P 500, Nasdaq) from Yahoo Finance's free chart endpoint. No key needed.

import { cached } from "./cache";
import { errorMessage, fetchJson } from "./http";
import { INDEXES } from "./sources";
import type { MarketQuote, MarketsResponse } from "./types";

interface YahooChart {
  chart: {
    result?: {
      meta: {
        symbol: string;
        currency?: string;
        regularMarketPrice?: number;
        chartPreviousClose?: number;
        previousClose?: number;
        regularMarketTime?: number;
        marketState?: string;
      };
      indicators?: { quote?: { close?: (number | null)[] }[] };
    }[];
    error?: { description?: string } | null;
  };
}

async function loadQuote(symbol: string, name: string): Promise<MarketQuote> {
  const path = `/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=5m`;
  // Yahoo sometimes rate-limits one host, so try the second host if the first fails.
  let data: YahooChart | null = null;
  let lastErr: unknown;
  for (const host of ["https://query2.finance.yahoo.com", "https://query1.finance.yahoo.com"]) {
    try {
      data = await fetchJson<YahooChart>(host + path, { headers: { "User-Agent": "Mozilla/5.0" }, timeoutMs: 8000 });
      break;
    } catch (err) {
      lastErr = err;
    }
  }
  if (!data) throw lastErr;
  const r = data.chart.result?.[0];
  if (!r) throw new Error(data.chart.error?.description || "no data");

  const price = r.meta.regularMarketPrice ?? null;
  const prev = r.meta.chartPreviousClose ?? r.meta.previousClose ?? null;
  const change = price !== null && prev !== null ? price - prev : null;
  const spark = (r.indicators?.quote?.[0]?.close ?? []).filter((v): v is number => typeof v === "number");

  return {
    symbol,
    name,
    price,
    change,
    changePercent: change !== null && prev ? (change / prev) * 100 : null,
    currency: r.meta.currency,
    marketTime: r.meta.regularMarketTime ? new Date(r.meta.regularMarketTime * 1000).toISOString() : undefined,
    marketState: r.meta.marketState,
    spark,
    link: `https://finance.yahoo.com/quote/${encodeURIComponent(symbol)}/`,
  };
}

export async function getMarkets(): Promise<MarketsResponse> {
  const results = await Promise.allSettled(
    INDEXES.map((ix) => cached(`markets:${ix.symbol}`, 2 * 60_000, () => loadQuote(ix.symbol, ix.name))),
  );
  const quotes: MarketQuote[] = [];
  const errors: string[] = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled") quotes.push(r.value);
    else {
      errors.push(`${INDEXES[i].name}: ${errorMessage(r.reason)}`);
      quotes.push({
        symbol: INDEXES[i].symbol, name: INDEXES[i].name, price: null, change: null, changePercent: null, spark: [],
        link: `https://finance.yahoo.com/quote/${encodeURIComponent(INDEXES[i].symbol)}/`,
      });
    }
  });
  return {
    fetchedAt: new Date().toISOString(),
    source: "Yahoo Finance",
    quotes,
    error: errors.length ? errors.join("; ") : undefined,
  };
}
