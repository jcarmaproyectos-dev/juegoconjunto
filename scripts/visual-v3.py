"""Prueba de aceptación V3 en Chromium con el prefijo real de GitHub Pages."""
import argparse
import functools
import re
import runpy
import shutil
import socketserver
import threading
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect

HERE = Path(__file__).resolve().parent
COMMON = runpy.run_path(str(HERE / "visual-test.py"))
snap = COMMON["screenshot"]


def run(folder):
    handler = functools.partial(COMMON["QuietHTTP"], directory=str(HERE.parent / "docs"))
    with socketserver.ThreadingTCPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        origin = "http://127.0.0.1:" + str(server.server_address[1])
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])
        for faction in ("cristiano", "moro"):
            mobile = faction == "moro"
            context = browser.new_context(viewport={"width": 390 if mobile else 1440, "height": 844 if mobile else 900}, has_touch=mobile)
            errors, external = [], []
            page = context.new_page()
            page.set_default_timeout(5000)
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("response", lambda r: errors.append(f"{r.status} {r.url}") if r.status >= 400 and "/juegoconjunto/v3.1/" in r.url else None)

            def intercept(route):
                if urlsplit(route.request.url).netloc == urlsplit(origin).netloc:
                    route.continue_()
                else:
                    external.append(route.request.url)
                    route.abort()

            context.route("**/*", intercept)
            page.goto(origin + "/juegoconjunto/")
            if not mobile:
                expect(page.get_by_text("Moros y Cristianos", exact=True)).to_be_visible()
                expect(page.locator("#campaign")).to_be_enabled()
                page.wait_for_function("document.querySelector('.sigil img')?.naturalWidth === 192")
                assert page.locator("link[rel=icon]").get_attribute("href") == "./v3.1/assets/escudo.png"
                snap(page, folder, "menu")
            exercise(page, folder, faction)
            assert not errors, errors
            assert not external, external
            context.close()
        browser.close()
        server.shutdown()
    print("V3: ambos bandos, asedio visible, guardado en combate y reconstrucción verificados en Chromium.")


def exercise(page, folder, faction):
    page.locator("#campaign").click()
    page.locator("#faction-" + faction).click()
    page.get_by_label("Dificultad", exact=True).select_option("facil")
    page.get_by_label("Nombre del reino", exact=True).fill("Marca de ensayo")
    page.get_by_label("Semilla", exact=True).fill("71443")
    page.get_by_label("Duración de la jornada", exact=True).select_option("120")
    page.get_by_label("Avance manual de prueba", exact=True).select_option("1")
    snap(page, folder, "fundacion-" + faction)
    page.get_by_role("button", name="Fundar reino", exact=True).click()
    expect(page.locator("#hud")).to_be_visible()
    expect(page.locator("#realm")).to_contain_text("Marca de ensayo")
    snap(page, folder, "mundo-" + faction)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    expect(page.locator("#map")).to_be_visible()
    page.keyboard.press("e")
    expect(page.locator(".pickup")).to_contain_text("Almacén:")
    expect(page.locator(".pickup img")).to_be_visible()
    snap(page, folder, "recoleccion-" + faction)
    page.keyboard.press("f")
    expect(page.locator("#notice")).to_contain_text("No hay enemigos al alcance")
    snap(page, folder, "ataque-" + faction)
    page.keyboard.press("p")
    expect(page.locator("#notice")).to_contain_text("Rutas y obstáculos visibles")
    snap(page, folder, "depuracion-" + faction)
    page.keyboard.press("p")
    page.keyboard.press("i")
    expect(page.get_by_text("Almacén del reino", exact=True)).to_be_visible()
    page.wait_for_function("""() => [...document.querySelectorAll('.stock-slot img')]
      .length === 10 && [...document.querySelectorAll('.stock-slot img')].every(img => img.naturalWidth === 24)""")
    snap(page, folder, "almacen-" + faction)
    page.locator("#closeDrawer").click()
    page.locator("#army").click()
    snap(page, folder, "ejercito-" + faction)
    expect(page.get_by_role("button", name="Reclutar miliciano", exact=False)).to_be_visible()
    if faction == "cristiano":
        siege(page, folder)
        return
    page.locator("#closeDrawer").click()
    page.locator("#pause").click()
    page.get_by_role("button", name="Guardar partida", exact=True).click()
    expect(page.locator("#dialog")).to_contain_text("Partida guardada")
    page.reload()
    page.locator("#continue").click()
    expect(page.locator("#realm")).to_contain_text("Marca de ensayo")


def siege(page, folder):
    for _ in range(3):
        page.get_by_role("button", name="Reclutar miliciano", exact=False).click()
        expect(page.locator("#notice")).to_contain_text("Comienza el entrenamiento")
    page.keyboard.press("b")
    page.get_by_label("Edificio", exact=True).select_option("tower")
    page.get_by_role("button", name="Colocar Torre", exact=True).click()
    # The two eastern vertices of the capital at the initial camera scale.
    for y in (396, 504):
        page.mouse.click(814, y)
        expect(page.locator("#notice")).to_contain_text("Torre en servicio")
    page.get_by_role("button", name="Reino", exact=False).click()
    page.get_by_label("Velocidad", exact=True).select_option("4")
    page.get_by_role("button", name="Avanzar jornada", exact=True).click()
    expect(page.locator("#stats")).to_contain_text("Jornada 2")
    expect(page.locator("#campaignStatus")).to_contain_text("exploradores", timeout=14000)
    page.locator("#closeDrawer").click()
    snap(page, folder, "asedio")
    page.locator("#pause").click()
    page.get_by_role("button", name="Guardar partida", exact=True).click()
    expect(page.locator("#dialog")).to_contain_text("Partida guardada")
    assert page.evaluate("""async () => {
      const storage=await import('./v3.1/saves.js');
      const [slot]=await storage.listSaves();
      const state=await storage.loadSave(slot.id);
      return state.day===2&&state.war.units.some(unit=>unit.side==='enemy');
    }""")
    page.reload()
    page.locator("#continue").click()
    expect(page.locator("#campaignStatus")).to_contain_text(re.compile("exploradores|infantería|arqueros|capitán"))
    page.get_by_role("button", name="Reino", exact=False).click()
    page.get_by_label("Velocidad", exact=True).select_option("4")
    expect(page.locator("#campaignStatus")).to_contain_text("El reino ha resistido", timeout=30000)
    page.get_by_role("button", name="Avanzar jornada", exact=True).click()
    expect(page.locator("#stats")).to_contain_text("Jornada 3")
    page.locator("#army").click()
    page.get_by_role("button", name="Reunir al consejo de reconstrucción").click()
    expect(page.locator("#notice")).to_contain_text("reconstrucción completado")
    snap(page, folder, "reconstruccion")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--screenshots", type=Path)
    run(parser.parse_args().screenshots)
