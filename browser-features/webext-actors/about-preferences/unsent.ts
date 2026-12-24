// SPDX-License-Identifier: MPL-2.0
// 送っていない利用データの行。noraneko の設定(settings/src/firefox)と about:preferences の両方が、これを見る。

/**
 * 送る部分を組み立てで切ってある Firefox では、出さない行。入れても切っても、何も送らないので。
 * 技術データと対話データ、毎日の使用頻度、その送信を止めたという札。
 * クラッシュレポートの行は、送る部分が無ければ Firefox が自分で隠す
 */
export const UNSENT_ROWS: string[] = ["submitHealthReportBox", "submitUsagePingBox", "telemetryContainer"];

/** その行だけを外す。中にあった行(おすすめ、調査)は、一段上に出す。もとの config には触らない */
export function withoutRows(config: any, ids: string[]): any {
  if (!config.items) return config;
  const left = (items: any[]): any[] => items.flatMap((i) => (ids.includes(i.id) ? left(i.items ?? []) : [withoutRows(i, ids)]));
  return { ...config, items: left(config.items) };
}
