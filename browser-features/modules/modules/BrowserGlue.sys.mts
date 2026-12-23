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
// Gone so far: NRAboutNewTab (the newtab built-in has no old JSActor to fall back to;
// its pref now only turns the new tab data off).
const WEBEXT_REPLACED_ACTORS: { [actorName: string]: string } = {
  NRSettings: "noraneko.webext-actors.settings-bridge.enabled",
  NRAboutPreferences: "noraneko.webext-actors.about-preferences.enabled",
};

for (const [actorName, pref] of Object.entries(WEBEXT_REPLACED_ACTORS)) {
  if (Services.prefs.getBoolPref(pref, true)) {
    delete JS_WINDOW_ACTORS[actorName];
  }
}

ActorManagerParent.addJSWindowActors(JS_WINDOW_ACTORS);
