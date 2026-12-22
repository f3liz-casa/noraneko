// SPDX-License-Identifier: MPL-2.0

// @ts-ignore
import { ActorManagerParent } from "resource://gre/modules/ActorManagerParent.sys.mjs";

function localPathToResourceURI(path: string) {
  const re = new RegExp(/\.\.\/([a-zA-Z0-9-_\/]+)\.sys\.mts/);
  const result = re.exec(path);
  if (!result || result.length != 2) {
    throw Error(
      `[nora-browserGlue] localPathToResource URI match failed : ${path}`,
    );
  }
  const resourceURI = `resource://noraneko/${result[1]}.sys.mjs`;
  return resourceURI;
}

const JS_WINDOW_ACTORS: {
  [k: string]: WindowActorOptions;
} = {
  //https://searchfox.org/mozilla-central/rev/3a34b4616994bd8d2b6ede2644afa62eaec817d1/browser/components/BrowserGlue.sys.mjs#310
  NRAboutNewTab: {
    parent: {
      esModuleURI: localPathToResourceURI(
        "../actors/NRAboutNewTabParent.sys.mts",
      ),
    },
    child: {
      esModuleURI: localPathToResourceURI(
        "../actors/NRAboutNewTabChild.sys.mts",
      ),

      events: {
        DOMContentLoaded: {},
      },
    },
    // The wildcard on about:newtab is for the # parameter
    // that is used for the newtab devtools. The wildcard for about:home
    // is similar, and also allows for falling back to loading the
    // about:home document dynamically if an attempt is made to load
    // about:home?jscache from the AboutHomeStartupCache as a top-level
    // load.
    matches: ["about:home*", "about:welcome", "about:newtab*"],
    remoteTypes: ["privilegedabout"],
  },
  NRAboutPreferences: {
    child: {
      esModuleURI: localPathToResourceURI(
        "../actors/NRAboutPreferencesChild.sys.mts",
      ),
      events: {
        DOMContentLoaded: {},
      },
    },
    matches: ["about:preferences*", "about:settings*"],
  },
  NRSettings: {
    parent: {
      esModuleURI: localPathToResourceURI("../actors/NRSettingsParent.sys.mts"),
    },
    child: {
      esModuleURI: localPathToResourceURI("../actors/NRSettingsChild.sys.mts"),
      events: {
        /**
         * actorCreated seems to require any of events for init
         */
        DOMDocElementInserted: {},
      },
    },
    //* port seems to not be supported
    //https://searchfox.org/mozilla-central/rev/3966e5534ddf922b186af4777051d579fd052bad/dom/chrome-webidl/JSWindowActor.webidl#99
    //https://searchfox.org/mozilla-central/rev/3966e5534ddf922b186af4777051d579fd052bad/dom/chrome-webidl/MatchPattern.webidl#17
    matches: ["*://localhost/*", "chrome://noraneko-settings/*"],
  },
};

// Mutually exclusive with the WebExtension-based actors: when a builtin
// WebExtension version is enabled (see webext-actors), skip the JSActor so the
// two don't both expose the same page API.
// The webext-actors are ON by default (docs/decisions/0007). Setting the pref to
// false falls back to these JSActors; they go away one by one once checked.
const WEBEXT_REPLACED_ACTORS: { [actorName: string]: string } = {
  NRSettings: "noraneko.webext-actors.settings-bridge.enabled",
  NRAboutPreferences: "noraneko.webext-actors.about-preferences.enabled",
  NRAboutNewTab: "noraneko.webext-actors.newtab.enabled",
};

for (const [actorName, pref] of Object.entries(WEBEXT_REPLACED_ACTORS)) {
  if (Services.prefs.getBoolPref(pref, true)) {
    delete JS_WINDOW_ACTORS[actorName];
  }
}

ActorManagerParent.addJSWindowActors(JS_WINDOW_ACTORS);
