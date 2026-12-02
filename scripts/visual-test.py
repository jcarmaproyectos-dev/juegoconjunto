"""Smoke test de Chromium. Requiere playwright para Python y Chromium instalado."""
import argparse
import functools
import http.server
import re
import shutil
import socketserver
import threading
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]


class QuietHTTP(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        # Emulate the repository subpath used by GitHub Pages.
        if not path.startswith("/juegoconjunto/"):
            return str(ROOT / "docs" / "__missing__")
        return super().translate_path(path.removeprefix("/juegoconjunto"))

    def log_message(self, *_):
        pass


def screenshot(page, folder, name):
    if folder:
        folder.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=folder / (name + ".png"), animations="disabled")


def run(folder):
    handler = functools.partial(QuietHTTP, directory=str(ROOT / "docs"))
    with socketserver.ThreadingTCPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        origin = "http://127.0.0.1:" + str(server.server_address[1])
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])
        context = browser.new_context(viewport={"width": 1440, "height": 900}, locale="es-ES")
        page = context.new_page()
        page.set_default_timeout(5000)
        errors = []
        external = []
        page.on("pageerror", lambda error: errors.append(str(error)))

        def intercept(route):
            if urlsplit(route.request.url).netloc == urlsplit(origin).netloc:
                route.continue_()
            else:
                external.append(route.request.url)
                route.abort()

        context.route("**/*", intercept)
        try:
            page.goto(origin + "/juegoconjunto/v2.2.html")
            assert page.locator("body").evaluate("(body) => getComputedStyle(body).backgroundImage").find("/v2.2/assets/bruma.png") >= 0
            exercise(page, context, folder)
            check_legacy(page)
            page.set_viewport_size({"width": 390, "height": 844})
            expect(page.locator("#hud")).to_be_visible()
            screenshot(page, folder, "movil")
            assert not errors, errors
            assert not external, external
            print("Flujo local verificado en Chromium sin peticiones externas.")
        finally:
            browser.close()
            server.shutdown()


def exercise(page, context, folder):
    expect(page.locator("#local")).to_be_visible()
    page.wait_for_function("document.querySelector('#map').width > 300")
    screenshot(page, folder, "menu")
    for label in ("Configuración", "Controles", "Créditos"):
        page.get_by_role("button", name=label, exact=True).click()
        expect(page.locator("#dialog").get_by_role("heading", name=label)).to_be_visible()
        page.get_by_role("button", name="Volver", exact=True).click()
        expect(page.locator("#dialog")).to_be_hidden()
    page.locator("#online").click()
    expect(page.locator("#dialog")).to_be_visible()
    screenshot(page, folder, "seleccion-online")
    page.keyboard.press("Escape")
    page.locator("#local").click()
    expect(page.locator("#dialog")).to_be_visible()
    screenshot(page, folder, "seleccion-local")
    page.get_by_role("button", name=re.compile("Nueva partida", re.I)).click()
    page.get_by_label("Nombre del mundo").fill("Valle de prueba")
    screenshot(page, folder, "fundacion")
    page.get_by_role("button", name="Fundar reino").click()
    expect(page.locator("#hud")).to_be_visible()
    expect(page.locator("#mini")).to_be_visible()
    screenshot(page, folder, "mundo")
    page.keyboard.press("b")
    expect(page.get_by_role("img", name="Vista previa de Cabaña")).to_be_visible()
    expect(page.get_by_text("Madera 10 / 4", exact=True)).to_be_visible()
    info = page.locator("#drawer").get_by_role("button", name="Información", exact=True)
    info.click()
    expect(info).to_have_attribute("aria-expanded", "true")
    expect(page.locator("#panel-ayuda")).to_contain_text("materiales")
    info.click()
    page.get_by_role("button", name="Colocar Cabaña", exact=True).click()
    page.mouse.click(720, 450)
    expect(page.locator("#notice")).to_contain_text("Cabaña en servicio")
    screenshot(page, folder, "construccion")
    page.get_by_label("Edificio").select_option("well")
    expect(page.get_by_role("img", name="Vista previa de Pozo")).to_be_visible()
    expect(page.get_by_text("Piedra 6 / 4", exact=True)).to_be_visible()
    page.mouse.click(778, 450)
    expect(page.locator("#notice")).to_contain_text("Pozo en servicio")
    page.locator("#closeDrawer").click()
    for label in ("Salud", "Comida", "Agua", "Energía"):
        expect(page.get_by_role("progressbar", name=label, exact=True)).to_be_visible()
    page.keyboard.press("c")
    expect(page.get_by_role("progressbar", name="Comida")).to_have_attribute("value", "100")
    page.keyboard.press("v")
    expect(page.get_by_role("progressbar", name="Agua")).to_have_attribute("value", "100")
    page.keyboard.press("x")
    expect(page.locator("#day-turn")).to_contain_text("Jornada 2")
    expect(page.locator("#phase")).to_have_text("Amanecer")
    page.keyboard.press("m")
    screenshot(page, folder, "atlas")
    page.locator("#pause").click()
    page.get_by_role("button", name="Guardar partida").click()
    check_saves(page)
    page.reload()
    page.locator("#continue").click()
    expect(page.locator("#realm")).to_contain_text("Marca de Bruma")
    page.locator("#missionButton").click()
    current = page.locator("#panel .mission-current .mission-title")
    expect(current).to_have_text("El primer paso")
    page.keyboard.down("a")
    try:
        expect(current).to_have_text("Leña de Bruma")
    finally:
        page.keyboard.up("a")
    screenshot(page, folder, "diario")
    page.get_by_role("button", name="Pausar guía", exact=True).click()
    expect(page.get_by_role("button", name="Reanudar guía", exact=True)).to_be_visible()
    page.locator("#pause").click()
    page.get_by_role("button", name="Guardar partida").click()
    expect(page.locator("#dialog")).to_contain_text("Partida guardada")
    page.reload()
    page.locator("#continue").click()
    page.locator("#missionButton").click()
    expect(page.get_by_role("button", name="Reanudar guía", exact=True)).to_be_visible()
    page.get_by_role("button", name="Reanudar guía", exact=True).click()
    expect(current).to_have_text("Leña de Bruma")


def check_saves(page):
    result = page.evaluate("""async () => {
      const saves = await import('./v2.2/saves.js');
      const slots = await saves.listSaves();
      if (!slots.length) throw Error('No se ha guardado la partida');
      const {id, name} = slots[0];
      const original = await saves.loadSave(id);
      const file = new File([JSON.stringify({
        format:'kingdoms-of-ash', version:2, name, state:original
      })], 'partida.json');
      const importedId = await saves.importSave(file);
      const imported = await saves.loadSave(importedId);
      const copy = structuredClone(imported);
      copy.day++;
      await saves.saveGame(importedId, name, copy);
      const restored = await saves.restoreBackup(importedId);
      await saves.deleteSave(importedId);
      const remaining = await saves.listSaves();
      return importedId !== id && imported.seed === original.seed &&
        imported.stock.wood === original.stock.wood &&
        restored.day === original.day && remaining.length === slots.length;
    }""")
    assert result, "Error de importación, copia de seguridad o borrado de la copia"


def check_legacy(page):
    migrated = page.evaluate("""async () => {
      const {create} = await import('./v2.2/world.js');
      const {loadSave} = await import('./v2.2/saves.js');
      const legacy = create(87);
      delete legacy.version;
      delete legacy.player;
      delete legacy.stock.grain;
      delete legacy.stock.flour;
      delete legacy.npc.grain;
      delete legacy.npc.flour;
      legacy.cells[legacy.pos].build = 'house';
      legacy.cells.forEach(cell => delete cell.structures);
      localStorage.setItem('kingdoms-of-ash-v1', JSON.stringify(legacy));
      // A fresh module instance runs the one-time migration again.
      const fresh = await import('./v2.2/saves.js?check=migration');
      await fresh.listSaves();
      const world = await loadSave('legacy');
      return world?.version === 2 && world.stock.grain === 0 &&
        world.cells[world.pos].structures[0]?.key === 'house' &&
        Boolean(localStorage.getItem('kingdoms-of-ash-v1'));
    }""")
    assert migrated, "La migración debe conservar edificios y el original de V1."


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--screenshots", type=Path)
    options = parser.parse_args()
    run(options.screenshots)
