// SPDX-License-Identifier: MPL-2.0
// About(Noraneko について)。問いは一つ:「このねこは誰?」(docs/decisions/0009)
// 名札の形: 名前、版、中の Firefox、ねこに入れた Drop、ことば、更新。裏では build の id など。
// 更新の動き(AppUpdater)は前と同じ。リンクの字は data-l10n-id で Firefox の訳が上書きする。

import { useEffect, useState, useRef, useMemo } from "preact/hooks";
import { Group, Mark, Page, Row } from "@nora/shared/nora-ui/parts.tsx";
import { lang, t } from "@nora/shared/nora-ui/i18n/mod.ts";

declare const ChromeUtils: any;
declare const Services: any;
declare const Ci: any;
declare const Cc: any;
declare const openHelpLink: any;
declare const openFeedbackPage: any;
declare const openTrustedLinkIn: any;

// ─── Types ─────────────────────────────────────────────────────────────────

type UpdatePanel =
  | "idle"
  | "checking"
  | "checkFailed"
  | "upToDate"
  | "available"
  | "downloading"
  | "applying"
  | "readyToRestart"
  | "restarting"
  | "policyDisabled"
  | "downloadFailed"
  | "noUpdater";

interface UpdateStatus {
  panel: UpdatePanel;
  downloadProgress?: string; // e.g. "4.2 MB of 80 MB"
  availableVersion?: string;
}

// ─── 更新の様子 → 言葉。ok はうまくいった印、caution は気をつけて ──────────────

function updateLabel(status: UpdateStatus): { text: string; busy?: boolean; kind?: "ok" | "caution" } {
  switch (status.panel) {
    case "checking":
      return { text: t("about.update.checking"), busy: true };
    case "checkFailed":
      return { text: t("about.update.checkFailed"), kind: "caution" };
    case "upToDate":
      return { text: t("about.update.upToDate"), kind: "ok" };
    case "downloading":
      return { text: t("about.update.downloading", { progress: status.downloadProgress ?? "" }), busy: true };
    case "applying":
      return { text: t("about.update.applying"), busy: true };
    case "readyToRestart":
      return { text: t("about.update.ready"), kind: "ok" };
    case "restarting":
      return { text: t("about.update.restarting"), busy: true };
    case "policyDisabled":
      return { text: t("about.update.policy") };
    case "downloadFailed":
      return { text: t("about.update.downloadFailed"), kind: "caution" };
    case "noUpdater":
      return { text: t("about.update.external") };
    default:
      return { text: "" };
  }
}

/** ねこに入れた Drop の数(読めなければ null) */
function dropCount(): number | null {
  try {
    const d = ChromeUtils.importESModule("resource://noraneko/modules/Drops.sys.mjs");
    return Object.keys(d.listDrops()).length;
  } catch {
    return null;
  }
}

/** ことばの名前を、そのことばで(日本語、English…)。関西は x-kansai を足す */
function langName(code: string): string {
  try {
    const base = code.replace(/-x-.*/, "");
    const name = new Intl.DisplayNames([base], { type: "language" }).of(base) ?? code;
    return code.includes("-x-kansai") ? `${name}(${t("about.kansai")})` : name;
  } catch {
    return code;
  }
}

const open = (url: string) => (e: Event) => {
  e.preventDefault();
  if (typeof openTrustedLinkIn === "function") openTrustedLinkIn(url, "tab");
};

// ─── Component ─────────────────────────────────────────────────────────────

export function AboutDialog() {
  const [distroAbout, setDistroAbout] = useState("");
  const [distroId, setDistroId] = useState("");
  const [version, setVersion] = useState("");
  const [isNightly, setIsNightly] = useState(false);
  const [isEsr, setIsEsr] = useState(false);
  const [releaseNotesUrl, setReleaseNotesUrl] = useState("");
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>({
    panel: "noUpdater",
  });

  const appUpdaterRef = useRef<any>(null);
  const actionButtonRef = useRef<HTMLButtonElement>(null);

  const AppConstants = useMemo(() => {
    try {
      const { AppConstants } = ChromeUtils.importESModule(
        "resource://gre/modules/AppConstants.sys.mjs",
      );
      return AppConstants;
    } catch {
      return {
        MOZ_UPDATER: false,
        IS_ESR: false,
        MOZ_APP_VERSION_DISPLAY: "unknown",
      };
    }
  }, []);

  // ── Initialise ──────────────────────────────────────────────────────────────

  useEffect(() => {
    const onKeydown = (e: KeyboardEvent) => {
      if (e.key === "Escape") window.close();
    };
    window.addEventListener("keydown", onKeydown);

    try {
      // Distribution info
      const defaults = Services.prefs.getDefaultBranch(null);
      const dId = defaults.getCharPref("distribution.id", "");
      if (dId) {
        const dAbout = defaults.getStringPref("distribution.about", "");
        const dVersion = defaults.getCharPref("distribution.version", "");
        if (dAbout) setDistroAbout(dAbout);
        if (!dId.startsWith("mozilla-") || dAbout)
          setDistroId(dVersion ? `${dId} — ${dVersion}` : dId);
      }

      // Version string
      const rawVersion = Services.appinfo.version;
      setVersion(AppConstants.MOZ_APP_VERSION_DISPLAY);
      if (/a\d+$/.test(rawVersion)) setIsNightly(true);
      if (AppConstants.IS_ESR) setIsEsr(true);

      // Release notes
      if (
        Services.prefs.getPrefType("app.releaseNotesURL.aboutDialog") !==
        Services.prefs.PREF_INVALID
      ) {
        const url = Services.urlFormatter.formatURLPref(
          "app.releaseNotesURL.aboutDialog",
        );
        if (url !== "about:blank") setReleaseNotesUrl(url);
      }

      // Updater
      if (!AppConstants.MOZ_UPDATER) return;

      const { AppUpdater } = ChromeUtils.importESModule(
        "resource://gre/modules/AppUpdater.sys.mjs",
      );
      const { DownloadUtils } = ChromeUtils.importESModule(
        "resource://gre/modules/DownloadUtils.sys.mjs",
      );
      const updater = new AppUpdater();
      appUpdaterRef.current = updater;

      const onUpdate = (status: any, ...args: any[]) => {
        switch (status) {
          case AppUpdater.STATUS.UPDATE_DISABLED_BY_POLICY:
            setUpdateStatus({ panel: "policyDisabled" });
            break;
          case AppUpdater.STATUS.READY_FOR_RESTART:
            setUpdateStatus({ panel: "readyToRestart" });
            break;
          case AppUpdater.STATUS.DOWNLOADING: {
            const [progress = 0] = args;
            const max = updater.update?.selectedPatch?.size ?? -1;
            setUpdateStatus({
              panel: "downloading",
              downloadProgress: DownloadUtils.getTransferTotal(progress, max),
            });
            break;
          }
          case AppUpdater.STATUS.STAGING:
            setUpdateStatus({ panel: "applying" });
            break;
          case AppUpdater.STATUS.CHECKING:
            setUpdateStatus({ panel: "checking" });
            break;
          case AppUpdater.STATUS.CHECKING_FAILED:
            setUpdateStatus({ panel: "checkFailed" });
            break;
          case AppUpdater.STATUS.NO_UPDATES_FOUND:
            setUpdateStatus({ panel: "upToDate" });
            break;
          case AppUpdater.STATUS.DOWNLOAD_AND_INSTALL:
            setUpdateStatus({
              panel: "available",
              availableVersion: updater.update?.displayVersion,
            });
            break;
          case AppUpdater.STATUS.DOWNLOAD_FAILED:
            setUpdateStatus({ panel: "downloadFailed" });
            break;
          case AppUpdater.STATUS.NEVER_CHECKED:
            setUpdateStatus({ panel: "idle" });
            break;
          default:
            setUpdateStatus({ panel: "noUpdater" });
        }
      };

      updater.addListener(onUpdate);
      updater.check();
      return () => {
        updater.removeListener(onUpdate);
        updater.stop();
        window.removeEventListener("keydown", onKeydown);
      };
    } catch {}
    return () => window.removeEventListener("keydown", onKeydown);
  }, [AppConstants]);

  // Focus the action button whenever the update panel changes
  useEffect(() => {
    actionButtonRef.current?.focus();
  }, [updateStatus.panel]);

  // ── Actions ─────────────────────────────────────────────────────────────────

  const checkForUpdates = () => appUpdaterRef.current?.check();
  const downloadUpdate = () => appUpdaterRef.current?.allowUpdateDownload();

  const restartToUpdate = () => {
    const aus = Cc["@mozilla.org/updates/update-service;1"].getService(
      Ci.nsIApplicationUpdateService,
    );
    if (aus.currentState !== Ci.nsIApplicationUpdateService.STATE_PENDING)
      return;

    setUpdateStatus({ panel: "restarting" });

    const cancelQuit = Cc["@mozilla.org/supports-PRBool;1"].createInstance(
      Ci.nsISupportsPRBool,
    );
    Services.obs.notifyObservers(
      cancelQuit,
      "quit-application-requested",
      "restart",
    );
    if (cancelQuit.data) {
      setUpdateStatus({ panel: "readyToRestart" });
      return;
    }

    if (Services.appinfo.inSafeMode) {
      Services.startup.restartInSafeMode(Ci.nsIAppStartup.eAttemptQuit);
      return;
    }
    if (
      !Services.startup.quit(
        Ci.nsIAppStartup.eAttemptQuit | Ci.nsIAppStartup.eRestart,
      )
    )
      setUpdateStatus({ panel: "readyToRestart" });
  };

  // ── 更新の段 ─────────────────────────────────────────────────────────────

  const renderUpdate = () => {
    const button = (label: string, onClick: () => void) => (
      <button ref={actionButtonRef} class="nu-btn primary" onClick={onClick}>{label}</button>
    );
    if (updateStatus.panel === "idle") return button(t("about.update.check"), checkForUpdates);
    if (updateStatus.panel === "available") {
      return button(
        updateStatus.availableVersion
          ? t("about.update.downloadVersion", { v: updateStatus.availableVersion })
          : t("about.update.download"),
        downloadUpdate,
      );
    }
    const { text, busy, kind } = updateLabel(updateStatus);
    if (updateStatus.panel === "readyToRestart") {
      return (
        <span class="ab-update">
          <Mark kind="ok">{text}</Mark>
          {button(t("about.update.restart"), restartToUpdate)}
        </span>
      );
    }
    if (updateStatus.panel === "checkFailed" || updateStatus.panel === "downloadFailed") {
      return (
        <span class="ab-update">
          {/* role="alert" は、待たずにすぐ読み上げる */}
          <span role="alert"><Mark kind="caution">{text}</Mark></span>
          <button class="nu-btn" onClick={checkForUpdates}>{t("about.update.retry")}</button>
        </span>
      );
    }
    if (!text) return null;
    return kind ? <Mark kind={kind}>{text}</Mark> : <span class="nu-desc" aria-busy={busy}>{text}</span>;
  };

  const channel = isNightly ? t("about.nightly") : isEsr ? t("about.esr") : undefined;
  const drops = useMemo(dropCount, []);
  const gecko = (() => {
    try {
      return Services.appinfo.platformVersion as string;
    } catch {
      return "";
    }
  })();
  const build = (() => {
    try {
      return `${Services.appinfo.appBuildID} · ${Services.appinfo.OS} ${Services.appinfo.XPCOMABI}`;
    } catch {
      return "";
    }
  })();

  return (
    <div>
      <Page title="Noraneko" sub={channel}>
        <div class="ab-tag">
          <img src="chrome://branding/content/about-logo@2x.png" width={72} height={72} alt="" aria-hidden="true" />
          <dl class="ab-facts">
            <dt>{t("about.version")}</dt>
            <dd>
              <span class="ab-version">{version || "—"}</span>
              {releaseNotesUrl && (
                <a href={releaseNotesUrl} target="_blank" rel="noopener noreferrer" data-l10n-id="releaseNotes-link">
                  {t("about.whatsNew")}
                </a>
              )}
            </dd>
            <dt>{t("about.gecko")}</dt>
            <dd>{gecko || "—"}</dd>
            <dt>{t("about.drops")}</dt>
            <dd>
              {drops === null ? "—" : drops === 0 ? t("about.dropsNone") : t("about.dropsCount", { n: drops })}
              {" "}<a href="about:nora:drops" onClick={open("about:nora:drops")}>{t("about.toDrops")}</a>
            </dd>
            <dt>{t("about.language")}</dt>
            <dd>{langName(lang)}</dd>
          </dl>
        </div>

        <Group title={t("about.update.title")}>
          {/* aria-live: 様子が変わったら、いまの作業が終わってから全部を読み上げる */}
          <div class="ab-status" aria-live="polite" aria-atomic="true">{renderUpdate()}</div>
        </Group>

        <nav class="ab-links" aria-label={t("about.links")}>
          <a href="#" onClick={(e) => { e.preventDefault(); typeof openHelpLink === "function" && openHelpLink("firefox-help"); }}
            data-l10n-id="aboutdialog-help-user">{t("about.help")}</a>
          <a href="#" onClick={(e) => { e.preventDefault(); typeof openFeedbackPage === "function" && openFeedbackPage(); }}
            data-l10n-id="aboutdialog-submit-feedback">{t("about.feedback")}</a>
          <a href="about:nora:settings" onClick={open("about:nora:settings")}>{t("about.settings")}</a>
        </nav>

        <Group ura title={t("about.ura.title")}>
          <Row label={t("about.ura.build")}><code class="nu-key">{build || "—"}</code></Row>
          {distroId && <Row label={t("about.ura.distribution")}><code class="nu-key">{distroId}</code></Row>}
          <Row label={t("about.ura.language")}><code class="nu-key">{lang}</code></Row>
        </Group>

        <footer class="ab-foot" aria-label={t("about.legal")}>
          {distroAbout && <p class="ab-distro">{distroAbout}</p>}
          <nav class="ab-links small">
            <a href="about:license" data-l10n-id="bottomLinks-license">{t("about.license")}</a>
            <a href="https://www.mozilla.org/about/legal/terms/firefox/" data-l10n-id="bottom-links-terms">{t("about.terms")}</a>
            <a href="https://www.mozilla.org/privacy/firefox/" data-l10n-id="bottom-links-privacy">{t("about.privacy")}</a>
          </nav>
          <p class="ab-trademark" data-l10n-id="trademarkInfo" />
        </footer>
      </Page>
    </div>
  );
}
