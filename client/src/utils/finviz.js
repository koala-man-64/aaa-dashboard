export function openFinvizForSymbol(symbol) {
  if (!symbol) return;
  const url = `https://finviz.com/quote.ashx?t=${encodeURIComponent(symbol)}&p=d`;
  window.open(url, "_blank", "noopener,noreferrer");
}