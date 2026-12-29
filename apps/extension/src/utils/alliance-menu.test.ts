import { describe, expect, it, vi } from "vitest";
import { addAllianceMenuEntry, addColonyMenuEntry, addCommunityMenuEntry } from "./alliance-menu";

const ICON = `<svg xmlns="http://www.w3.org/2000/svg"></svg>`;

function menu() {
  const doc = document.implementation.createHTMLDocument();
  doc.body.innerHTML = `<ul id="menuAlliance"><li><a class="boutonMembres">Membres</a></li><li><a>Forum</a></li></ul>`;
  return doc;
}

const labels = (doc: Document) => [...doc.querySelectorAll("#menuAlliance a")].map((a) => a.textContent);

describe("addAllianceMenuEntry", () => {
  it("keeps the Optizzz entries in order after Membres, whichever are on", () => {
    const doc = menu();
    addAllianceMenuEntry(doc, { className: "optizzz-history", href: "#h", label: "Historique", icon: ICON });
    addAllianceMenuEntry(doc, { className: "optizzz-alliance-map", href: "#c", label: "Carte", icon: ICON });
    expect(labels(doc)).toEqual(["Membres", "Carte", "Historique", "Forum"]);
  });

  it("adds an entry only once", () => {
    const doc = menu();
    const entry = { className: "optizzz-tdc-chain", href: "#ch", label: "Chaîne", icon: ICON } as const;
    addAllianceMenuEntry(doc, entry);
    addAllianceMenuEntry(doc, entry);
    expect(labels(doc)).toEqual(["Membres", "Chaîne", "Forum"]);
  });

  it("puts the Partage entry after Historique", () => {
    const doc = menu();
    addAllianceMenuEntry(doc, { className: "optizzz-alliance-sharing", href: "#p", label: "Partage", icon: ICON });
    addAllianceMenuEntry(doc, { className: "optizzz-history", href: "#h", label: "Historique", icon: ICON });
    expect(labels(doc)).toEqual(["Membres", "Historique", "Partage", "Forum"]);
  });
});

describe("addColonyMenuEntry", () => {
  it("adds the entry once to the Fourmilière menu, after « Ma Fourmilière »", () => {
    const doc = document.implementation.createHTMLDocument();
    doc.body.innerHTML = `<ul id="menuFourmiliere"><li><a class="boutonArmee">Armée</a></li><li><a class="boutonMaFourmiliere">Ma Fourmilière</a></li></ul>`;
    const entry = { className: "optizzz-my-state", href: "#e", label: "Mon état", icon: ICON } as const;
    addColonyMenuEntry(doc, entry);
    addColonyMenuEntry(doc, entry);
    expect([...doc.querySelectorAll("#menuFourmiliere a")].map((a) => a.textContent)).toEqual([
      "Armée",
      "Ma Fourmilière",
      "Mon état",
    ]);
  });

  it("puts the site's entry after « Mon état », whichever comes first, in a new tab", () => {
    const doc = document.implementation.createHTMLDocument();
    doc.body.innerHTML = `<ul id="menuFourmiliere"><li><a class="boutonMaFourmiliere">Ma Fourmilière</a></li></ul>`;
    addColonyMenuEntry(doc, {
      className: "optizzz-site",
      href: "https://optizzz.fr/s5",
      label: "Optizzz.fr",
      icon: ICON,
      newTab: true,
    });
    addColonyMenuEntry(doc, { className: "optizzz-my-state", href: "#e", label: "Mon état", icon: ICON });
    const links = [...doc.querySelectorAll<HTMLAnchorElement>("#menuFourmiliere a")];
    expect(links.map((a) => a.textContent)).toEqual(["Ma Fourmilière", "Mon état", "Optizzz.fr"]);
    expect(links[2]?.target).toBe("_blank");
    expect(links[1]?.target).toBe("");
  });
});

describe("addCommunityMenuEntry", () => {
  it("adds the entry once after « Classement Alliances », running its action instead of following the link", () => {
    const doc = document.implementation.createHTMLDocument();
    doc.body.innerHTML = `<ul id="menuCommunaute"><li><a class="boutonClassementJoueurs">Classement Joueurs</a></li><li><a class="boutonClassementAlliance">Classement Alliances</a></li><li><a class="boutonProfil">Mon Profil</a></li></ul>`;
    const onClick = vi.fn();
    const entry = { className: "optizzz-server-map-entry", href: "#", label: "Carte du serveur", icon: ICON, onClick };
    addCommunityMenuEntry(doc, entry);
    addCommunityMenuEntry(doc, entry);
    const links = [...doc.querySelectorAll<HTMLAnchorElement>("#menuCommunaute a")];
    expect(links.map((a) => a.textContent)).toEqual([
      "Classement Joueurs",
      "Classement Alliances",
      "Carte du serveur",
      "Mon Profil",
    ]);
    const click = new Event("click", { cancelable: true });
    links[2]?.dispatchEvent(click);
    expect(onClick).toHaveBeenCalledOnce();
    expect(click.defaultPrevented).toBe(true);
  });
});
