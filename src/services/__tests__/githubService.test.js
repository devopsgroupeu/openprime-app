import { http, HttpResponse } from "msw";
import { server } from "../../mocks/server";
import {
  RETURN_TO_KEY,
  listInstallations,
  openInstallPage,
} from "../githubService";

const INSTALL_URL =
  "https://github.com/apps/openprime-app/installations/new?state=s1";

describe("openInstallPage", () => {
  beforeEach(() => {
    server.use(
      http.get("*/github/install-url", () =>
        HttpResponse.json({ url: INSTALL_URL, state: "s1" }),
      ),
    );
  });
  afterEach(() => vi.restoreAllMocks());

  it("opens the tab before asking for the address, then sends it there", async () => {
    const tab = { opener: window, location: { href: "" }, close: vi.fn() };
    let storedWhenOpened = null;
    const open = vi.spyOn(window, "open").mockImplementation(() => {
      storedWhenOpened = sessionStorage.getItem(RETURN_TO_KEY);
      return tab;
    });

    const pending = openInstallPage("/settings/git");
    // Opened in the click, before the request, so popup blockers allow it.
    expect(open).toHaveBeenCalledWith("", "_blank");
    await pending;

    expect(tab.location.href).toBe(INSTALL_URL);
    expect(tab.opener).toBeNull();
    // The new tab copies it when it opens; this tab does not keep it.
    expect(storedWhenOpened).toBe("/settings/git");
    expect(sessionStorage.getItem(RETURN_TO_KEY)).toBeNull();
  });

  it("opens the address directly when the blank tab was blocked", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    await openInstallPage("/settings/git");
    expect(open).toHaveBeenLastCalledWith(
      INSTALL_URL,
      "_blank",
      "noopener,noreferrer",
    );
  });

  it("closes the blank tab when the address cannot be had", async () => {
    server.use(
      http.get("*/github/install-url", () =>
        HttpResponse.json({ error: "GitHub App is off" }, { status: 503 }),
      ),
    );
    const tab = { opener: window, location: { href: "" }, close: vi.fn() };
    vi.spyOn(window, "open").mockReturnValue(tab);

    await expect(openInstallPage("/settings/git")).rejects.toBeTruthy();
    expect(tab.close).toHaveBeenCalled();
    expect(tab.location.href).toBe("");
  });
});

describe("listInstallations", () => {
  beforeEach(() => {
    server.use(
      http.get("*/github/installations", () =>
        HttpResponse.json({
          installations: [
            { id: "a", revoked: false },
            { id: "b", revoked: true },
          ],
        }),
      ),
    );
  });

  it("leaves out revoked connections by default", async () => {
    expect((await listInstallations()).map((i) => i.id)).toEqual(["a"]);
  });

  it("keeps them when asked", async () => {
    expect(
      (await listInstallations({ includeRevoked: true })).map((i) => i.id),
    ).toEqual(["a", "b"]);
  });
});
