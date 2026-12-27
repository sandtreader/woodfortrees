/** Opens links to other sites in a new tab. It looks at each link as it is clicked, and not at the page beforehand, so
 *  that it covers links that React draws, and nobody has to remember a target when they write one. */
export function openNewTabs(): void {
  // In the capture phase, so that nothing on the page can stop the click before it gets here
  document.addEventListener("click", aimElsewhere, { capture: true });
}

/** Whether a link is to a web page on a different host from the page at `here`. */
export function isElsewhere(href: string, here: string): boolean {
  try {
    const to = new URL(href, here);
    return /^https?:$/.test(to.protocol) && to.host !== new URL(here).host;
  } catch {
    return false;
  }
}

function aimElsewhere({ target }: MouseEvent): void {
  const link = target instanceof Element && target.closest("a[href]");
  if (!link || link.hasAttribute("target")) return;
  // Attributes, as the properties of a link in an SVG are not strings
  if (isElsewhere(link.getAttribute("href")!, location.href)) link.setAttribute("target", "_blank");
}
