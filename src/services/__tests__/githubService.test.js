import { http, HttpResponse } from "msw";
import { server } from "../../mocks/server";
import { openInstallPage } from "../githubService";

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
    const open = vi.spyOn(window, "open").mockReturnValue(tab);

    const pending = openInstallPage();
    // Opened in the click, before the request, so popup blockers allow it.
    expect(open).toHaveBeenCalledWith("", "_blank");
    await pending;

    expect(tab.location.href).toBe(INSTALL_URL);
    expect(tab.opener).toBeNull();
  });

  it("opens the address directly when the blank tab was blocked", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    await openInstallPage();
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

    await expect(openInstallPage()).rejects.toBeTruthy();
    expect(tab.close).toHaveBeenCalled();
    expect(tab.location.href).toBe("");
  });
});
