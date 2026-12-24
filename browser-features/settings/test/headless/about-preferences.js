// Firefox の側の設定画面でも、送っていない利用データの行を出さない(docs/decisions/0011)
return (async () => {
  const steps = [];
  const until = async (name, get) => {
    for (let i = 0; i < 100; i++) {
      const v = get();
      if (v) return v;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`${name}: 待っても来なかった`);
  };
  const { AppConstants } = ChromeUtils.importESModule("resource://gre/modules/AppConstants.sys.mjs");
  const tab = gBrowser.addTab("about:preferences#permissionsData", { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });
  gBrowser.selectedTab = tab;
  const row = (id) => tab.linkedBrowser.contentDocument?.getElementById(`setting-control-${id}`);
  // 中にあった行は残る。これが見えたら、同じ一枚は描き終わっている
  await until("おすすめと調査の行", () => ["addonRecommendationEnabled", "optOutStudiesEnabled"].every((id) => row(id)?.getBoundingClientRect().height));
  steps.push("おすすめと調査の行は残る");
  // 三つそろって見つかることは、Firefox で名前が変わっていないことも確かめる
  const found = ["submitHealthReportBox", "submitUsagePingBox", "telemetryContainer"].filter(row);
  if (found.length !== (AppConstants.MOZILLA_OFFICIAL ? 3 : 0)) throw new Error(`送るときだけ、送る行がある: ${JSON.stringify([found, AppConstants.MOZILLA_OFFICIAL])}`);
  steps.push("送るときだけ、送る行がある");
  gBrowser.removeTab(tab);
  return JSON.stringify({ steps });
})();
