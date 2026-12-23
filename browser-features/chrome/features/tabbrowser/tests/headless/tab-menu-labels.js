// タブの右クリックに、名前の無い行が無いこと。写しでも、Firefox のタブのままでも。
return (async () => {
  const menu = document.getElementById("tabContextMenu");
  const tab = window.gBrowser.selectedTab;
  const at = tab.getBoundingClientRect();
  const shown = new Promise((r) => menu.addEventListener("popupshown", r, { once: true }));
  tab.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, button: 2, clientX: at.x + 20, clientY: at.y + 10 }));
  await shown;
  const rows = () => [...menu.children].filter((n) => n.localName !== "menuseparator" && n.getBoundingClientRect().height > 0);
  const nameless = () => rows().filter((n) => !n.getAttribute("label")).map((n) => n.id);
  for (let i = 0; i < 30 && nameless().length; i++) await new Promise((r) => setTimeout(r, 100));
  const missing = nameless();
  const labels = rows().map((n) => n.getAttribute("label"));
  menu.hidePopup();
  if (missing.length) throw new Error(`名前の無い行: ${missing.join(", ")}`);
  return JSON.stringify({ gBrowser: window.gBrowser.constructor.name, count: labels.length, labels });
})();
